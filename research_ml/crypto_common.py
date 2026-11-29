"""Loading, features, labels, portfolio accounting and the timing null for the hourly crypto walk-forward.
Index convention: a row is labelled with the bar OPEN time (UTC) and holds only what is known at that bar's CLOSE."""
import os
import numpy as np, pandas as pd

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'crypto')
SYMBOLS = ('BTCUSDT', 'ETHUSDT')
COST_SIDE = 0.001
LAG = pd.Timedelta(minutes=5)          # funding / open interest must be at least this old at the bar close
HOUR = pd.Timedelta(hours=1)
DAYS = 365

PRICE_FEATS = ['r1', 'r4', 'r24', 'r72', 'r168', 'r720', 'sma24', 'sma168', 'sma720', 'sma4800', 'rsi14', 'rsi168',
               'vol24', 'vol168', 'volratio', 'range24', 'dd720', 'volz', 'taker24', 'other_r24', 'rel168', 'is_eth']
DERIV_FEATS = ['fund_last', 'fund_3d', 'fund_30d', 'fund_z', 'oi_d24', 'oi_d168', 'oi_z', 'oi_to_vol']

def load_raw(data_dir=DATA):
    out = {}
    for s in SYMBOLS:
        def read(name):
            d = pd.read_csv(os.path.join(data_dir, '%s_%s.csv' % (s, name)))
            d['time'] = pd.to_datetime(d.pop('time_utc'), utc=True, format='ISO8601').astype('datetime64[ns, UTC]')
            return d.set_index('time').sort_index()
        out[s] = {'klines': read('1h'), 'funding': read('funding'), 'oi': read('oi_5m')}
    return out

def common_index(raw):
    start = max(raw[s]['klines'].index[0] for s in raw); end = min(raw[s]['klines'].index[-1] for s in raw)
    return pd.date_range(start, end, freq='h').as_unit('ns')

def regular_bars(k, idx):
    """Complete hourly grid. A missing bar keeps the last price with no volume, so the move shows up when trading resumes."""
    d = k.reindex(idx); present = d['close'].notna()
    d['close'] = d['close'].ffill()
    for col in ('open', 'high', 'low'):
        d[col] = d[col].fillna(d['close'])
    for col in ('volume', 'quote_volume', 'taker_base', 'trades'):
        d[col] = d[col].fillna(0)
    d['present'] = present
    return d

def asof(values, idx, max_age):
    """Latest row of `values` stamped at or before (bar close - LAG); NaN when older than max_age. Result is indexed like idx."""
    left = pd.DataFrame({'t': idx + HOUR - LAG})
    right = values.copy(); right['t'] = values.index
    m = pd.merge_asof(left, right.reset_index(drop=True), on='t', direction='backward', tolerance=max_age)
    m.index = idx
    return m.drop(columns='t')

def rsi(c, n):
    d = c.diff(); up = d.clip(lower=0).rolling(n).mean(); dn = (-d.clip(upper=0)).rolling(n).mean()
    return 100 * up / (up + dn).replace(0, np.nan)

def price_features(d):
    c = d['close']; lc = np.log(c); r = lc.diff()
    f = pd.DataFrame(index=d.index)
    for k in (1, 4, 24, 72, 168, 720):
        f['r%d' % k] = lc.diff(k)
    for k in (24, 168, 720, 4800):
        f['sma%d' % k] = c / c.rolling(k).mean() - 1
    f['rsi14'] = rsi(c, 14); f['rsi168'] = rsi(c, 168)
    f['vol24'] = r.rolling(24).std(); f['vol168'] = r.rolling(168).std()
    f['volratio'] = f['vol24'] / r.rolling(720).std().replace(0, np.nan)
    f['range24'] = ((d['high'] - d['low']) / c).rolling(24).mean()
    f['dd720'] = c / c.rolling(720).max() - 1
    qv = d['quote_volume']
    f['volz'] = np.log(qv.rolling(24).mean().replace(0, np.nan) / qv.rolling(720).mean().replace(0, np.nan))
    f['taker24'] = d['taker_base'].rolling(24).sum() / d['volume'].rolling(24).sum().replace(0, np.nan)
    return f

def deriv_features(d, funding, oi):
    idx = d.index
    fu = funding[['rate']].sort_index()
    t = pd.DataFrame({'fund_last': fu['rate'], 'fund_3d': fu['rate'].rolling(9).mean(), 'fund_30d': fu['rate'].rolling(90).mean()})
    t['fund_z'] = (t['fund_3d'] - t['fund_30d']) / fu['rate'].rolling(90).std().replace(0, np.nan)
    f = asof(t, idx, pd.Timedelta(hours=24))
    o = oi[['oi', 'oi_value']].where(oi[['oi', 'oi_value']] > 0).dropna().sort_index()
    h = asof(o, idx, pd.Timedelta(hours=6))                    # hourly open interest as known at each close
    loi = np.log(h['oi'])
    f['oi_d24'] = loi - loi.shift(24); f['oi_d168'] = loi - loi.shift(168)
    roll = loi.rolling(720, min_periods=576)
    f['oi_z'] = (loi - roll.mean()) / roll.std().replace(0, np.nan)
    f['oi_to_vol'] = np.log(h['oi_value'] / d['quote_volume'].rolling(24).sum().replace(0, np.nan))
    return f

def build_panel(raw):
    """-> {symbol: DataFrame(close, present, PRICE_FEATS, DERIV_FEATS)} on one common hourly index."""
    idx = common_index(raw)
    bars = {s: regular_bars(raw[s]['klines'], idx) for s in raw}
    pf = {s: price_features(bars[s]) for s in raw}
    panel = {}
    syms = list(raw)
    for s in syms:
        other = syms[1 - syms.index(s)]
        f = pf[s].copy()
        f['other_r24'] = pf[other]['r24']; f['rel168'] = pf[s]['r168'] - pf[other]['r168']; f['is_eth'] = float(s.startswith('ETH'))
        f = f.join(deriv_features(bars[s], raw[s]['funding'], raw[s]['oi']))
        f['close'] = bars[s]['close']; f['present'] = bars[s]['present']
        panel[s] = f.replace([np.inf, -np.inf], np.nan)
    return panel

def labels(close, h, cost_side=COST_SIDE):
    """1 when entering at the next bar's close and leaving h bars later beats a round trip of costs."""
    lc = np.log(close)
    fwd = lc.shift(-(h + 1)) - lc.shift(-1)
    return (fwd > 2 * cost_side).astype(float).where(fwd.notna())

def daily_returns(panel, days):
    """days: decision bar open times (23:00 UTC bars). Return earned from the next bar's close to the same point a day later."""
    out = {}
    for s, f in panel.items():
        fill = f['close'].shift(-1)
        out[s] = fill.shift(-24) / fill - 1
    return pd.DataFrame(out).reindex(days)

def _net(w, ret, cost_side):
    """w, ret: arrays (..., days, assets). Rebalance to w each day; cost applies to the distance from the drifted weights."""
    g = (w * ret).sum(axis=-1)
    drift = w * (1 + ret) / (1 + g)[..., None]
    prev = np.concatenate([np.zeros_like(drift[..., :1, :]), drift[..., :-1, :]], axis=-2)
    turn = np.abs(w - prev).sum(axis=-1)
    return (1 - cost_side * turn) * (1 + g) - 1, turn

def sharpe(net):
    sd = net.std(axis=-1, ddof=1)
    return np.where(sd > 0, net.mean(axis=-1) / np.where(sd > 0, sd, 1) * np.sqrt(DAYS), 0.0)

def evaluate(sig, ret, cost_side):
    """sig: DataFrame(day x asset) of 0/1. -> (stats dict, daily net Series)."""
    w = sig.to_numpy(float) / sig.shape[1]
    net, turn = _net(w, ret.to_numpy(float), cost_side)
    eq = np.cumprod(1 + net); yrs = len(net) / DAYS
    peak = np.maximum.accumulate(np.maximum(eq, 1.0))
    st = dict(cagr=round(float(eq[-1] ** (1 / yrs) - 1) * 100, 2), sharpe=round(float(sharpe(net)), 3),
              maxdd=round(float((1 - eq / peak).max()) * 100, 1), expo=round(float(w.sum(axis=1).mean()) * 100, 1),
              turn=round(float(turn.sum()) / yrs * 100, 0))
    return st, pd.Series(net, index=sig.index)

def shift_null(sig, ret, cost_side, alpha, min_shift=30):
    """Shift the whole signal (all assets together) by every offset: keeps exposure, persistence and cross-asset timing."""
    w = sig.to_numpy(float) / sig.shape[1]; R = ret.to_numpy(float); n = len(w)
    ks = np.arange(min_shift, n - min_shift + 1)
    rows = (np.arange(n)[None, :] - ks[:, None]) % n
    null = np.concatenate([sharpe(_net(w[rows[i:i + 400]], R, cost_side)[0]) for i in range(0, len(ks), 400)])
    real = float(sharpe(_net(w, R, cost_side)[0]))
    return dict(p=round(float((1 + (null >= real - 1e-12).sum()) / (1 + len(null))), 5), null_median=round(float(np.median(null)), 3),
                sharpe_needed=round(float(np.quantile(null, 1 - alpha)), 3), shifts=int(len(ks)))
