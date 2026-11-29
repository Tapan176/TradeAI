"""Walk-forward test of long/cash ML signals on BTC and ETH. The rules and the pass gate are fixed in PREREG_CRYPTO.md.

    python walkforward_crypto.py        writes results_crypto.json next to this file (tens of minutes, mostly the MLP)
"""
import hashlib, json, os, platform, sys, time, warnings
import numpy as np, pandas as pd
import sklearn, lightgbm as lgb
from sklearn.exceptions import ConvergenceWarning
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
import crypto_common as c

HERE = os.path.dirname(os.path.abspath(__file__))
TEST_START = pd.Timestamp('2022-01-01', tz='UTC')
REFIT_DAYS = 30
TRAIN_STRIDE = 4
MODELS = ('logit', 'lgbm', 'mlp')
HORIZONS = (24, 168)
FEATURE_SETS = {'price': c.PRICE_FEATS, 'full': c.PRICE_FEATS + c.DERIV_FEATS}
ALPHA = 0.05 / (len(MODELS) * len(HORIZONS) * len(FEATURE_SETS))

class Ensemble:
    def __init__(self, members):
        self.members = members
    def fit(self, X, y):
        for m in self.members:
            m.fit(X, y)
        return self
    def predict_proba(self, X):
        return np.mean([m.predict_proba(X) for m in self.members], axis=0)

def make_model(kind):
    prep = lambda: (SimpleImputer(strategy='median', keep_empty_features=True), StandardScaler())
    if kind == 'logit':
        return make_pipeline(*prep(), LogisticRegression(C=0.01, max_iter=500))
    if kind == 'lgbm':
        return lgb.LGBMClassifier(n_estimators=150, learning_rate=0.03, num_leaves=7, min_child_samples=1000, subsample=0.7,
                                  subsample_freq=1, colsample_bytree=0.7, reg_lambda=10, random_state=3, n_jobs=4,
                                  deterministic=True, force_row_wise=True, verbose=-1)
    return Ensemble([make_pipeline(*prep(), MLPClassifier(hidden_layer_sizes=(16, 8), alpha=0.1, batch_size=512,
                                                          learning_rate_init=0.001, max_iter=20, random_state=s))
                     for s in (3, 4, 5)])

def decision_days(index, test_start):
    """23:00 UTC bars (they close at midnight) in the test window whose one-day return is fully inside the data."""
    d = index[(index.hour == 23) & (index >= test_start - c.HOUR)]
    last = index[-1] - 25 * c.HOUR
    return d[d <= last]

def train_cut(t0, h):
    """Last training row whose label is complete before the decision bar t0."""
    return t0 - (h + 2) * c.HOUR

def design(panel, h):
    parts = []
    for s, f in panel.items():
        g = f.copy(); g['y'] = c.labels(f['close'], h); g['symbol'] = s
        parts.append(g)
    D = pd.concat(parts); D.index.name = 'time'
    return D.set_index('symbol', append=True).sort_index()

def predict(kind, h, feats, D, days, symbols):
    """-> (signal DataFrame(day x asset), AUC over decision rows)."""
    t = D.index.get_level_values('time')
    usable = D['y'].notna() & D['present'].astype(bool) & D['r720'].notna() & (t.hour % TRAIN_STRIDE == 3)
    train_all = D[usable]; tt = train_all.index.get_level_values('time')
    sig = pd.DataFrame(0.0, index=days, columns=symbols); seen_p, seen_y = [], []
    for i in range(0, len(days), REFIT_DAYS):
        block = days[i:i + REFIT_DAYS]
        tr = train_all[tt <= train_cut(block[0], h)]
        m = make_model(kind).fit(tr[feats].to_numpy(float), tr['y'].to_numpy(int)); base = tr['y'].mean()
        te = D[t.isin(block)]
        p = pd.Series(m.predict_proba(te[feats].to_numpy(float))[:, 1], index=te.index)
        sig.loc[block] = (p.unstack('symbol').reindex(index=block, columns=symbols) > base).astype(float).to_numpy()
        ok = te['y'].notna()
        seen_p.append(p[ok] - base); seen_y.append(te['y'][ok])
    y = pd.concat(seen_y); p = pd.concat(seen_p)
    sig = hold_through_gaps(sig, D, days, symbols)
    return sig, round(float(roc_auc_score(y, p)), 4) if y.nunique() > 1 else None

def hold_through_gaps(sig, D, days, symbols):
    """No new order when the decision bar or the fill bar is missing: keep the previous position."""
    for s in symbols:
        present = D.xs(s, level='symbol')['present'].astype(bool)
        ok = present.reindex(days).to_numpy(bool) & present.reindex(days + c.HOUR, fill_value=False).to_numpy(bool)
        sig[s] = sig[s].where(ok).ffill().fillna(0.0)
    return sig

def score(sig, ret, null=True):
    row, nets = {}, {}
    for mult in (1, 2):
        row['x%d' % mult], nets[mult] = c.evaluate(sig, ret, c.COST_SIDE * mult)
        if null:
            row['null_x%d' % mult] = c.shift_null(sig, ret, c.COST_SIDE * mult, ALPHA)
    n = nets[2]
    row['sharpe_by_year_x2'] = {str(y): round(float(c.sharpe(g.to_numpy())), 2) for y, g in n.groupby(n.index.year) if len(g) > 30}
    return row

def gate(row, hold):
    checks = {'positive_at_2x': row['x2']['cagr'] > 0 and row['x2']['sharpe'] > 0,
              'beats_null': row['null_x1']['p'] < ALPHA and row['null_x2']['p'] < ALPHA,
              'beats_hold_sharpe_2x': row['x2']['sharpe'] > hold['x2']['sharpe']}
    return {**{k: bool(v) for k, v in checks.items()}, 'PASS': bool(all(checks.values()))}

def experiment(panel, test_start=TEST_START, models=MODELS, horizons=HORIZONS, feature_sets=FEATURE_SETS, log=print):
    symbols = list(panel); index = panel[symbols[0]].index
    days = decision_days(index, test_start); ret = c.daily_returns(panel, days)
    assert not ret.isna().any().any(), 'missing returns on decision days'
    res = {'alpha': ALPHA, 'test_days': len(days), 'first_decision': str(days[0]), 'last_decision': str(days[-1]), 'base': {}, 'cfg': {}}
    ones = pd.DataFrame(1.0, index=days, columns=symbols)
    res['base']['hold_50_50'] = score(ones, ret, null=False)
    for name, win in (('trend_200day', 4800), ('trend_200hour', 200)):
        full = pd.DataFrame({s: (panel[s]['close'] > panel[s]['close'].rolling(win).mean()).astype(float) for s in symbols})
        res['base'][name] = score(full.reindex(days), ret)
    for h in horizons:
        D = design(panel, h)
        for kind in models:
            for fs, feats in feature_sets.items():
                name = '%s_h%d_%s' % (kind, h, fs); t = time.time()
                sig, auc = predict(kind, h, feats, D, days, symbols)
                row = score(sig, ret); row['auc'] = auc; row['gate'] = gate(row, res['base']['hold_50_50'])
                res['cfg'][name] = row
                log('done %-18s %5.0fs' % (name, time.time() - t))
    return res

def table(res):
    head = '%-20s %7s %6s %6s %5s %6s | %7s %6s | %7s %7s %6s %6s  %s' % (
        'config', 'CAGR', 'Sharpe', 'maxDD', 'expo', 'turn', 'CAGR2x', 'Sh2x', 'p(1x)', 'p(2x)', 'needSh', 'AUC', 'gate')
    out = [head, '-' * len(head)]
    for name, r in list(res['base'].items()) + list(res['cfg'].items()):
        a, b = r['x1'], r['x2']; n1, n2 = r.get('null_x1'), r.get('null_x2')
        out.append('%-20s %7.2f %6.2f %6.1f %4.0f%% %5.0f%% | %7.2f %6.2f | %7s %7s %6s %6s  %s' % (
            name, a['cagr'], a['sharpe'], a['maxdd'], a['expo'], a['turn'], b['cagr'], b['sharpe'],
            '%.4f' % n1['p'] if n1 else '-', '%.4f' % n2['p'] if n2 else '-', '%.2f' % n1['sharpe_needed'] if n1 else '-',
            '%.3f' % r['auc'] if r.get('auc') is not None else '-', ('PASS' if r['gate']['PASS'] else 'fail') if 'gate' in r else 'base'))
    return '\n'.join(out)

def sha(name):
    with open(os.path.join(HERE, name), 'rb') as f:
        return hashlib.sha256(f.read().replace(b'\r\n', b'\n')).hexdigest()[:16]

def main():
    warnings.filterwarnings('ignore', category=ConvergenceWarning)       # the MLP epoch cap is part of the fixed config
    warnings.filterwarnings('ignore', message='X does not have valid feature names')
    raw = c.load_raw(); panel = c.build_panel(raw)
    idx = panel[c.SYMBOLS[0]].index
    print('bars %d  %s -> %s' % (len(idx), idx[0], idx[-1]), flush=True)
    res = experiment(panel, log=lambda s: print(s, flush=True))
    res['meta'] = {'bars': len(idx), 'first_bar': str(idx[0]), 'last_bar': str(idx[-1]),
                   'missing_bars': {s: int((~panel[s]['present']).sum()) for s in panel},
                   'versions': {'python': platform.python_version(), 'numpy': np.__version__, 'pandas': pd.__version__,
                                'sklearn': sklearn.__version__, 'lightgbm': lgb.__version__},
                   'sha256_16': {n: sha(n) for n in ('PREREG_CRYPTO.md', 'crypto_common.py', 'walkforward_crypto.py')}}
    with open(os.path.join(HERE, 'results_crypto.json'), 'w') as f:
        json.dump(res, f, indent=1)
    print('\nTest %s -> %s (%d days), significance threshold p < %.5f\n' % (res['first_decision'][:10], res['last_decision'][:10], res['test_days'], ALPHA))
    print(table(res))
    passed = [k for k, r in res['cfg'].items() if r['gate']['PASS']]
    print('\nVERDICT: ' + ('passed the gate: ' + ', '.join(passed) if passed else 'NO EDGE FOUND. No config passed the gate.'))

if __name__ == '__main__':
    main()
