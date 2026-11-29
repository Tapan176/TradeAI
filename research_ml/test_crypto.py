"""Checks on synthetic data that the harness does not peek ahead, charges costs correctly, can find an edge that exists and
does not find one in noise.      python test_crypto.py          (a few minutes)"""
import sys, warnings
import numpy as np, pandas as pd
import crypto_common as c
import walkforward_crypto as w

warnings.filterwarnings('ignore', message='X does not have valid feature names')
FAILED = []

def check(name, ok, note=''):
    print('%-4s %s %s' % ('ok' if ok else 'FAIL', name, note), flush=True)
    if not ok:
        FAILED.append(name)

def synth(seed, hours, edge=0.0, start='2020-06-01'):
    """Two correlated assets. With edge > 0 the funding regime moves the following hours' mean return by -/+ edge."""
    rng = np.random.default_rng(seed); idx = pd.date_range(start, periods=hours, freq='h', tz='UTC').as_unit('ns')
    n8 = hours // 8 + 2
    regime = np.where(np.cumsum(rng.random(n8) < 0.12) % 2 == 0, 1.0, -1.0)           # flips about every 3 days
    shared = rng.normal(0, 0.005, hours); raw = {}
    for s in c.SYMBOLS:
        rate = pd.Series(0.0004 * regime + rng.normal(0, 0.00005, n8), index=pd.date_range(start, periods=n8, freq='8h', tz='UTC').as_unit('ns'))
        state = regime[np.minimum((np.arange(hours) + 1) // 8, n8 - 1)]               # regime published by the previous bar
        state = np.concatenate([[state[0]], state[:-1]])
        r = shared + rng.normal(0, 0.003, hours) - edge * state
        close = 100 * np.exp(np.cumsum(r))
        k = pd.DataFrame({'open': np.r_[close[0], close[:-1]], 'close': close}, index=idx)
        k['high'] = k[['open', 'close']].max(axis=1) * 1.001; k['low'] = k[['open', 'close']].min(axis=1) * 0.999
        k['volume'] = rng.lognormal(5, 0.5, hours); k['quote_volume'] = k['volume'] * close
        k['taker_base'] = k['volume'] * rng.uniform(0.3, 0.7, hours); k['trades'] = 1000
        oi_t = pd.date_range(start, periods=hours * 12, freq='5min', tz='UTC').as_unit('ns')
        oi = pd.DataFrame({'oi': 1e5 * np.exp(np.cumsum(rng.normal(0, 0.001, len(oi_t))))}, index=oi_t); oi['oi_value'] = oi['oi'] * 100
        raw[s] = {'klines': k, 'funding': rate.to_frame('rate'), 'oi': oi}
    return raw

def test_no_lookahead():
    raw = synth(1, 7000)
    raw['BTCUSDT']['klines'] = raw['BTCUSDT']['klines'].drop(raw['BTCUSDT']['klines'].index[5500:5505])
    base = c.build_panel(raw)
    T = base['BTCUSDT'].index[6000]; close_t = T + c.HOUR
    alt = {s: {k: v.copy() for k, v in d.items()} for s, d in raw.items()}
    for s in alt:                       # scramble everything stamped after the information cut of bar T
        k = alt[s]['klines']; k.loc[k.index > T, ['open', 'high', 'low', 'close', 'volume', 'quote_volume', 'taker_base']] *= 7.3
        f = alt[s]['funding']; f.loc[f.index > close_t - c.LAG, 'rate'] = 0.5
        o = alt[s]['oi']; o.loc[o.index > close_t - c.LAG, ['oi', 'oi_value']] *= 11
    new = c.build_panel(alt)
    cols = c.PRICE_FEATS + c.DERIV_FEATS
    for s in base:
        a = base[s].loc[:T, cols]; b = new[s].loc[:T, cols]
        bad = [x for x in cols if not np.allclose(a[x], b[x], equal_nan=True)]
        check('no lookahead in features, ' + s, not bad, str(bad) if bad else '')
        check('every feature has values, ' + s, a.iloc[-500:].notna().all().all())
        after = new[s].loc[T + 2 * c.HOUR:T + 50 * c.HOUR, cols]
        check('the scramble does reach later rows, ' + s, not np.allclose(after, base[s].loc[after.index, cols], equal_nan=True))

def test_labels_and_embargo():
    idx = pd.date_range('2022-01-01', periods=400, freq='h', tz='UTC')
    close = pd.Series(np.exp(np.random.default_rng(2).normal(0, 0.01, 400).cumsum()), index=idx)
    for h in (24, 168):
        t0 = idx[300]; cut = w.train_cut(t0, h)
        a = c.labels(close, h); moved = close.copy(); moved[moved.index > t0] *= 5
        b = c.labels(moved, h)
        check('training labels end before the decision, h=%d' % h, a[:cut].equals(b[:cut]))
    y = c.labels(close, 24)
    check('label uses next-bar entry', y.iloc[10] == float(np.log(close.iloc[35] / close.iloc[11]) > 0.002))
    check('unfinished labels are blank', y.iloc[-25:].isna().all() and not np.isnan(y.iloc[-26]))

def test_accounting():
    days = pd.date_range('2022-01-01', periods=4, freq='D', tz='UTC')
    ret = pd.DataFrame({'a': [0.10, 0.0, -0.05, 0.02]}, index=days)
    st, net = c.evaluate(pd.DataFrame({'a': [1.0, 1, 0, 0]}, index=days), ret, 0.001)
    want = [(1 - 0.001) * 1.10 - 1, 0.0, -0.001, 0.0]
    check('entry and exit costs, cash earns nothing', np.allclose(net, want), str(net.round(6).tolist()))
    two = pd.DataFrame({'a': [0.2, 0.0], 'b': [0.0, 0.0]}, index=days[:2])
    _, net = c.evaluate(pd.DataFrame(1.0, index=days[:2], columns=['a', 'b']), two, 0.001)
    check('rebalancing drift is charged', np.isclose(net.iloc[1], -0.001 * 2 * abs(0.5 - 0.6 / 1.1)))
    panel = {'a': pd.DataFrame({'close': np.arange(1.0, 101)}, index=pd.date_range('2022-01-01', periods=100, freq='h', tz='UTC'))}
    d = panel['a'].index[[23]]
    check('fill is one bar after the signal', np.isclose(c.daily_returns(panel, d).iloc[0, 0], 49 / 25 - 1))

def test_null():
    rng = np.random.default_rng(3); days = pd.date_range('2022-01-01', periods=700, freq='D', tz='UTC')
    ret = pd.DataFrame(rng.normal(0, 0.03, (700, 2)), index=days, columns=['a', 'b'])
    oracle = (ret > 0).astype(float)
    check('null rejects an oracle', c.shift_null(oracle, ret, 0.001, 0.004)['p'] < 0.004)
    check('constant signal is never significant', c.shift_null(oracle * 0 + 1, ret, 0.001, 0.004)['p'] > 0.99)
    ps = []
    for k in range(200):
        r = pd.DataFrame(rng.normal(0, 0.03, (400, 2)), index=days[:400], columns=['a', 'b'])
        s = pd.DataFrame(np.repeat(rng.integers(0, 2, (40, 2)), 10, axis=0), index=days[:400], columns=['a', 'b']).astype(float)
        ps.append(c.shift_null(s, r, 0.001, 0.004)['p'])
    frac = float(np.mean(np.array(ps) < 0.05))
    check('null is calibrated on noise', 0.01 <= frac <= 0.11, '(share of p<0.05 = %.3f)' % frac)

def test_end_to_end():
    start = pd.Timestamp('2022-01-01', tz='UTC')
    for label, edge in (('planted edge', 0.0006), ('pure noise', 0.0)):
        panel = c.build_panel(synth(11, 26000, edge))
        res = w.experiment(panel, test_start=start, models=('logit', 'lgbm'), horizons=(24,), log=lambda s: None)
        print(w.table(res))
        passed = {k for k, r in res['cfg'].items() if r['gate']['PASS']}
        if edge:
            check('planted funding edge passes with funding features', {'logit_h24_full', 'lgbm_h24_full'} <= passed, str(passed))
        else:
            check('noise produces no pass', not passed, str(passed))

if __name__ == '__main__':
    for t in (test_no_lookahead, test_labels_and_embargo, test_accounting, test_null, test_end_to_end):
        t()
    print('\n%s' % ('ALL CHECKS PASSED' if not FAILED else 'FAILED: ' + ', '.join(FAILED)))
    sys.exit(1 if FAILED else 0)
