"""Walk-forward test: do features from 1m, 5m, 15m, 1h and 1d candles predict short moves, beyond costs?
Rules: PREREG_INTERVALS.md (study B).      python intraday_ml.py [--selftest]"""
import json, os, sys, warnings
import numpy as np, pandas as pd
import lightgbm as lgb
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', 'data', 'm1')
BOOKS = {'IN': ['^NSEI', '^NSEBANK', 'RELIANCE.NS', 'HDFCBANK.NS', 'ICICIBANK.NS', 'TCS.NS', 'INFY.NS', 'SBIN.NS'],
         'CRYPTO': ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD', 'DOGE-USD', 'ADA-USD', 'AVAX-USD', 'LINK-USD']}
COST = {'IN': 0.0012, 'CRYPTO': 0.0016}              # round trip
HORIZONS = {'IN': ('1h', 'eod'), 'CRYPTO': ('1h', '24h')}
TFS = {'1m': 60, '5m': 300, '15m': 900, '1h': 3600, '1d': 86400}
NAMES = ('r1', 'r5', 'r20', 'smaz', 'rsi', 'pos', 'volz')
SETS = {'15m': ['15m'], 'all': list(TFS)}
ALPHA = 0.05 / 16
TEST_START = pd.Timestamp('2023-01-01')
OPEN, EOD = 555, 915                                  # IST minutes: session open, flat time

def load(name):
    a = np.fromfile(os.path.join(DATA, name + '.bin'), dtype='<f8').reshape(-1, 6)
    return pd.DataFrame(a, columns=['t', 'o', 'h', 'l', 'c', 'v']).astype({'t': 'int64'})

def rollup(m1, book, secs):
    """Bars of `secs` seconds; `end` is when the bar is complete. Indian bars are anchored at 09:15 IST."""
    if book == 'IN':
        ist = m1.t + 19800; day = ist // 86400; mins = (ist % 86400) // 60
        if secs == 86400:
            key, end = day, day * 86400 - 19800 + 930 * 60
        else:
            k = (mins - OPEN) // (secs // 60); key = day * 10000 + k
            end = day * 86400 - 19800 + np.minimum(OPEN + (k + 1) * (secs // 60), 930) * 60
    else:
        key = m1.t // secs; end = (key + 1) * secs
    g = m1.assign(key=key, end=end).groupby('key', sort=True)
    return g.agg(end=('end', 'first'), o=('o', 'first'), h=('h', 'max'), l=('l', 'min'), c=('c', 'last'), v=('v', 'sum')).reset_index(drop=True)

def features(b):
    c = b.c; r = np.log(c).diff(); vol = r.rolling(50, min_periods=20).std().replace(0, np.nan)
    f = pd.DataFrame({'end': b.end})
    for k in (1, 5, 20):
        f['r%d' % k] = np.log(c).diff(k) / (vol * np.sqrt(k))
    sd = c.rolling(20).std().replace(0, np.nan)
    f['smaz'] = (c - c.rolling(20).mean()) / sd
    d = c.diff(); up = d.clip(lower=0).rolling(14).mean(); dn = (-d.clip(upper=0)).rolling(14).mean()
    f['rsi'] = up / (up + dn).replace(0, np.nan)
    hi = b.h.rolling(20).max(); lo = b.l.rolling(20).min()
    f['pos'] = (c - lo) / (hi - lo).replace(0, np.nan)
    lv = np.log1p(b.v)
    f['volz'] = (lv - lv.rolling(20).mean()) / lv.rolling(20).std().replace(0, np.nan)
    return f.replace([np.inf, -np.inf], np.nan)

def decisions(m1, book):
    """Decision times (unix seconds): every completed 15m bar in India outside the last hour, every full hour for crypto."""
    if book == 'IN':
        bars = rollup(m1, book, 900); mins = ((bars.end + 19800) % 86400) // 60
        return bars.end[mins <= 870].to_numpy()
    bars = rollup(m1, book, 3600)
    return bars.end.to_numpy()

def outcomes(m1, book, t, horizon):
    """Enter at the first minute open at or after t; exit at the last minute close before the horizon end. -> (return, exit time)"""
    mt = m1.t.to_numpy(); o = m1.o.to_numpy(); c = m1.c.to_numpy()
    day_end = ((t + 19800) // 86400) * 86400 - 19800 + EOD * 60
    if horizon == 'eod':
        end = day_end
    else:
        end = t + {'1h': 3600, '24h': 86400}[horizon]
        if book == 'IN':
            end = np.minimum(end, day_end)
    i = np.searchsorted(mt, t, 'left'); j = np.searchsorted(mt, end, 'left') - 1
    ok = (i < len(mt)) & (j >= i)
    i = np.where(ok, i, 0); j = np.where(ok, j, 0)
    # a missing entry minute or a hole before the horizon ends makes the outcome unusable
    ok &= (mt[i] - t <= 120) & (end - (mt[j] + 60) <= 300)
    return np.where(ok, c[j] / o[i] - 1, np.nan), end

def symbol_rows(m1, book, symbol):
    t = decisions(m1, book)
    base = pd.DataFrame({'t': t, 'symbol': symbol})
    for tf, secs in TFS.items():
        f = features(rollup(m1, book, secs)).sort_values('end')
        m = pd.merge_asof(base[['t']], f, left_on='t', right_on='end', direction='backward')
        for n in NAMES:
            base['%s_%s' % (tf, n)] = m[n].astype('float32')
    for h in HORIZONS[book]:
        base['ret_' + h], base['end_' + h] = outcomes(m1, book, t, h)
    return base

def make_model(kind):
    if kind == 'logit':
        return make_pipeline(SimpleImputer(strategy='median', keep_empty_features=True), StandardScaler(), LogisticRegression(C=0.01, max_iter=400))
    return lgb.LGBMClassifier(n_estimators=200, learning_rate=0.03, num_leaves=15, min_child_samples=2000, subsample=0.7, subsample_freq=1,
                              colsample_bytree=0.7, reg_lambda=10, random_state=3, n_jobs=4, deterministic=True, force_row_wise=True, verbose=-1)

def walk(D, kind, cols, h, test_start):
    """-> DataFrame of trades (symbol, t, side, gross) and the out-of-sample AUC."""
    D = D[D['ret_' + h].notna()].sort_values(['t', 'symbol'])
    y = (D['ret_' + h] > 0).astype(int).to_numpy(); X = D[cols].to_numpy('float32'); t = D.t.to_numpy(); end = D['end_' + h].to_numpy()
    ts = lambda x: int((x - pd.Timestamp('1970-01-01')) // pd.Timedelta(seconds=1))
    cuts = pd.date_range(test_start, pd.to_datetime(t.max(), unit='s') + pd.offsets.QuarterBegin(1, startingMonth=1), freq='QS')
    side = np.zeros(len(D)); p_all = np.full(len(D), np.nan)
    for a, b in zip(cuts[:-1], cuts[1:]):
        train = end <= ts(a); test = (t >= ts(a)) & (t < ts(b))
        if not test.any():
            continue
        m = make_model(kind).fit(X[train], y[train])
        ptr = m.predict_proba(X[train][::5])[:, 1]; hi, lo = np.quantile(ptr, 0.9), np.quantile(ptr, 0.1)
        p = m.predict_proba(X[test])[:, 1]; p_all[test] = p
        side[test] = np.where(p > hi, 1, np.where(p < lo, -1, 0))
    seen = ~np.isnan(p_all)
    auc = roc_auc_score(y[seen], p_all[seen])
    out = D.loc[:, ['symbol', 't']].assign(side=side, gross=side * D['ret_' + h].to_numpy(), end=end)
    out = out[out.side != 0]
    keep = np.zeros(len(out), bool); busy = {}
    for k, (s, when, until) in enumerate(zip(out.symbol, out.t, out['end'])):
        if when >= busy.get(s, 0):
            keep[k] = True; busy[s] = until
    return out[keep], float(auc), D.t[seen]

def judge(trades, all_t, book, nsym, rng):
    days = np.unique((all_t.to_numpy() + 19800) // 86400)
    res = {'trades': int(len(trades)), 'long_share': float((trades.side > 0).mean()) if len(trades) else None,
           'gross_bps': float(trades.gross.mean() * 1e4) if len(trades) else None,
           'hit': float((trades.gross > 0).mean()) if len(trades) else None}
    for mult in (1, 2):
        net = trades.gross - COST[book] * mult
        daily = net.groupby((trades.t + 19800) // 86400).sum().reindex(days, fill_value=0).to_numpy() / nsym     # each symbol gets an equal slice
        boot = daily[rng.integers(0, len(daily), (20000, len(daily)))].mean(axis=1)
        res['x%d' % mult] = {'net_bps': float(net.mean() * 1e4) if len(trades) else None, 'annual_pct': float(daily.mean() * (252 if book == 'IN' else 365) * 100),
                             'p': float((1 + (boot <= 0).sum()) / (1 + len(boot)))}
    res['pass'] = bool(len(trades) >= 30 and res['x2']['annual_pct'] > 0 and res['x2']['p'] < ALPHA)
    return res

def selftest():
    rng = np.random.default_rng(1)
    def fake(edge, seed, days=260):
        g = np.random.default_rng(seed); n = days * 1440; t = 1640995200 + 60 * np.arange(n)
        step = g.normal(0, 0.0006, n)
        if edge:                                        # momentum: the last hour's direction pushes the next minutes
            for i in range(60, n):
                step[i] += edge * np.sign(step[i - 60:i].sum()) if i % 1 == 0 else 0
        c = 100 * np.exp(np.cumsum(step)); o = np.r_[c[0], c[:-1]]
        return pd.DataFrame({'t': t, 'o': o, 'h': np.maximum(o, c) * 1.0001, 'l': np.minimum(o, c) * 0.9999, 'c': c, 'v': g.lognormal(3, 1, n)})
    m = fake(0, 5, 40); full = symbol_rows(m, 'CRYPTO', 'X'); cut = full.t.iloc[len(full) // 2]
    alt = m.copy(); alt.loc[alt.t >= cut, ['o', 'h', 'l', 'c', 'v']] *= 3.7
    again = symbol_rows(alt, 'CRYPTO', 'X'); cols = [c for c in full.columns if c.split('_')[0] in TFS]
    same = np.allclose(full[full.t <= cut][cols], again[again.t <= cut][cols], equal_nan=True)
    changed = not np.allclose(full[full.t > cut + 7200][cols], again[again.t > cut + 7200][cols], equal_nan=True)
    ok = [('features ignore the future', same and changed), ('every interval produces values', bool(full[cols].tail(50).notna().all().all()))]
    for label, edge in (('planted', 0.00012), ('noise', 0.0)):
        D = pd.concat([symbol_rows(fake(edge, 10 + k), 'CRYPTO', str(k)) for k in range(3)], ignore_index=True)
        tr, auc, seen = walk(D, 'lgbm', ['%s_%s' % (tf, n) for tf in TFS for n in NAMES], '1h', pd.Timestamp('2022-05-01'))
        r = judge(tr, seen, 'CRYPTO', 3, rng)
        print('  %s: AUC %.3f, trades %d, gross %.1f bps, 2x p %.4f' % (label, auc, r['trades'], r['gross_bps'], r['x2']['p']))
        ok.append(('finds a planted edge' if edge else 'finds nothing in noise', r['pass'] if edge else not r['pass']))
    for name, good in ok:
        print('%-4s %s' % ('ok' if good else 'FAIL', name))
    sys.exit(0 if all(g for _, g in ok) else 1)

def main():
    warnings.filterwarnings('ignore', message='X does not have valid feature names')
    if '--selftest' in sys.argv:
        selftest()
    rng = np.random.default_rng(7); res = {'alpha': ALPHA, 'cfg': {}}
    for book, syms in BOOKS.items():
        D = pd.concat([symbol_rows(load(s), book, s) for s in syms], ignore_index=True)
        print('%s: %d decision rows' % (book, len(D)), flush=True)
        for h in HORIZONS[book]:
            for setname, tfs in SETS.items():
                cols = ['%s_%s' % (tf, n) for tf in tfs for n in NAMES]
                for kind in ('logit', 'lgbm'):
                    tr, auc, seen = walk(D, kind, cols, h, TEST_START)
                    r = judge(tr, seen, book, len(syms), rng); r['auc'] = round(auc, 4)
                    res['cfg']['%s %s %s %s' % (book, h, setname, kind)] = r
                    print('%-26s AUC %.3f  trades %6d  gross %+6.1f bps  net1x %+6.1f  net2x %+6.1f  yearly2x %+7.1f%%  p %.4f  %s' % (
                        '%s %s %s %s' % (book, h, setname, kind), auc, r['trades'], r['gross_bps'] or 0, r['x1']['net_bps'] or 0,
                        r['x2']['net_bps'] or 0, r['x2']['annual_pct'], r['x2']['p'], 'PASS' if r['pass'] else 'fail'), flush=True)
    with open(os.path.join(HERE, 'results_intraday_ml.json'), 'w') as f:
        json.dump(res, f, indent=1)
    passed = [k for k, r in res['cfg'].items() if r['pass']]
    print('\nVERDICT: ' + ('passed: ' + ', '.join(passed) if passed else 'NO EDGE FOUND. No config passed the gate.'))

if __name__ == '__main__':
    main()
