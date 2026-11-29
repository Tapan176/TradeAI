"""Walk-forward test of ML signals on 24 NSE indices (daily, long/cash, equal weight). Pre-registered configs only:
models {logistic, lightgbm} x horizons {5, 20 days} = 4 tests. A config counts as significant only if its Sharpe beats the
circular-shift random-signal null at p < 0.05/4 AND still wins at 2x costs. Baselines use the same cost model."""
import json, os, sys, warnings
import numpy as np, pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.impute import SimpleImputer
import lightgbm as lgb
import common as c
warnings.filterwarnings('ignore')

TEST_START = pd.Timestamp('2017-01-02'); REFIT = 63; NULLS = 300; rng = np.random.default_rng(7)

def make_model(kind):
    if kind == 'logit':
        return make_pipeline(SimpleImputer(strategy='median'), StandardScaler(), LogisticRegression(C=0.05, max_iter=300))
    return lgb.LGBMClassifier(n_estimators=120, learning_rate=0.04, num_leaves=6, min_child_samples=400, subsample=0.7, subsample_freq=1,
                              colsample_bytree=0.7, reg_lambda=10, verbose=-1, random_state=3, n_jobs=2)

def run(kind, h, X, C, names, dates):
    y = c.labels(C, h).stack(); y.index.names = ['Date', 'index']; y.name = 'y'
    D = X.set_index(['Date', 'index']).join(y, how='left')
    P = pd.DataFrame(np.nan, index=dates, columns=names)
    refits = [d for d in dates if d >= TEST_START][::REFIT]
    for k, t0 in enumerate(refits):
        t1 = refits[k + 1] if k + 1 < len(refits) else dates[-1] + pd.Timedelta(days=1)
        cut = dates[dates.get_loc(t0) - h - 1]          # embargo: labels of rows later than this peek at days >= t0
        tr = D[(D.index.get_level_values(0) <= cut)].dropna(subset=['y'])
        tr = tr.dropna(subset=['r120', 'sma200', 'dd252'])    # warm-up rows
        m = make_model(kind).fit(tr[c.FEATS], tr['y']); base = tr['y'].mean()
        te = D[(D.index.get_level_values(0) >= t0) & (D.index.get_level_values(0) < t1)]
        p = pd.Series(m.predict_proba(te[c.FEATS])[:, 1], index=te.index)
        P.loc[p.unstack().index, :] = p.unstack().reindex(columns=names).values - base      # edge over the training base rate
    return P

def null_dist(sig, C, cost_side):
    """Circular-shift each index's signal by a random offset: keeps its on-fraction and persistence, destroys timing."""
    out = []
    S = sig.values
    for _ in range(NULLS):
        if os.environ.get('PB_NULL') == 'shared':      # one offset for all indices: keeps how they move together
            sh = np.roll(S, rng.integers(60, len(S) - 60), axis=0)
        else:
            sh = np.column_stack([np.roll(S[:, j], rng.integers(60, len(S) - 60)) for j in range(S.shape[1])])
        net, e, t = c.portfolio(pd.DataFrame(sh, index=sig.index, columns=sig.columns), C, cost_side)
        out.append(c.stats(net)['sharpe'])
    return np.array(out)

def main():
    names, fr, idx = c.load_universe(); X, C = c.feature_frame(names, fr, idx); dates = idx
    res = {'cfg': {}, 'base': {}}
    test = C.index >= TEST_START
    def evalsig(sig, label, null=False):
        row = {}
        for mult in (1, 2):
            net, e, t = c.portfolio(sig, C, c.COST_SIDE * mult); sel = net.index >= TEST_START
            row['x%d' % mult] = c.stats(net[sel], e, t)
        if null:
            net, e, t = c.portfolio(sig, C, c.COST_SIDE); sel = net.index >= TEST_START
            sg = row['x1']['sharpe']; nd = null_dist(sig.loc[sig.index >= TEST_START], C.loc[C.index >= TEST_START], c.COST_SIDE)
            row['p_null'] = round(float((nd >= sg).mean()), 3); row['null_med'] = round(float(np.median(nd)), 2)
        return row
    ones = pd.DataFrame(1.0, index=dates, columns=names)
    res['base']['hold_all_equal'] = evalsig(ones, 'hold')
    h50 = pd.DataFrame(0.0, index=dates, columns=names); h50['nifty_50'] = 1.0
    res['base']['hold_nifty50_only(1/24 weight)'] = None
    sma = pd.DataFrame({n: (C[n] > C[n].rolling(200).mean()).astype(float) for n in names}).fillna(0)
    res['base']['trend_above_200dma'] = evalsig(sma, 'sma', null=True)
    for kind in ('logit', 'lgbm'):
        for h in (5, 20):
            print('running', kind, h, flush=True)
            P = run(kind, h, X, C, names, dates); sig = (P > 0).astype(float).where(P.notna(), 0.0)
            res['cfg']['%s_h%d' % (kind, h)] = evalsig(sig, kind, null=True)
            res['cfg']['%s_h%d' % (kind, h)]['months_active'] = int((P.notna().any(axis=1)).sum())
    res['base'].pop('hold_nifty50_only(1/24 weight)')
    json.dump(res, open(os.environ.get('PB_OUT', 'results_daily_india.json'), 'w'), indent=1)
    def line(k, r):
        a, b = r['x1'], r['x2']
        return '%-26s CAGR %5.2f / Sh %5.2f / DD %4.1f / expo %3.0f%% / turn %4.0f%%  | 2x costs: CAGR %5.2f Sh %5.2f | p(null) %s' % (k, a['cagr'], a['sharpe'], a['maxdd'], a['expo'], a['turn'], b['cagr'], b['sharpe'], r.get('p_null', '-'))
    print('\nTest window', TEST_START.date(), '->', dates[-1].date())
    for k, r in res['base'].items(): print(line(k, r))
    for k, r in res['cfg'].items(): print(line(k, r))
main()
