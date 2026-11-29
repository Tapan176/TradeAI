"""Shared loading, features and cost model for the ML research harness (daily NSE indices).
Rules: every feature at row t uses data up to and including the close of day t only; a signal made at close t earns the return of day t+1."""
import glob, os
import numpy as np, pandas as pd

DATA = os.environ.get('PB_IDX_DIR') or os.path.join(os.path.dirname(__file__), '..', 'data', 'idx')
CASH_Y = 0.05 / 252          # liquid-fund style yield on uninvested cash (same as research/research.js)
COST_SIDE = 0.001            # fee+slippage per side per unit of turnover (about 0.20% round trip, same as research.js)

def load_universe(min_rows=3600):
    frames = {}
    for f in sorted(glob.glob(os.path.join(DATA, '*.csv'))):
        name = os.path.basename(f)[:-4]
        if 'vix' in name:
            continue
        d = pd.read_csv(f, parse_dates=['Date']).set_index('Date')
        d = d[d['Close'] > 0]
        if len(d) >= min_rows:
            frames[name] = d
    names = sorted(frames)
    idx = frames[names[0]].index
    for n in names[1:]:
        idx = idx.intersection(frames[n].index)
    return names, {n: frames[n].loc[idx] for n in names}, idx

def load_vix(idx):
    v = pd.read_csv(os.path.join(DATA, 'india_vix.csv'), parse_dates=['Date']).set_index('Date')['Close']
    return v.reindex(idx).ffill()

def rsi(c, n=14):
    d = c.diff(); up = d.clip(lower=0).rolling(n).mean(); dn = (-d.clip(upper=0)).rolling(n).mean()
    return 100 - 100 / (1 + up / dn.replace(0, np.nan))

def feature_frame(names, fr, idx):
    """One long frame (date, index) -> features. Cross-sectional features use only same-day information."""
    vix = load_vix(idx)
    C = pd.DataFrame({n: fr[n]['Close'] for n in names})
    per = {}
    for n in names:
        d = fr[n]; c = d['Close']; r = np.log(c).diff()
        f = pd.DataFrame(index=idx)
        for k in (1, 5, 20, 60, 120):
            f['r%d' % k] = np.log(c).diff(k)
        for k in (20, 50, 200):
            f['sma%d' % k] = c / c.rolling(k).mean() - 1
        f['rsi'] = rsi(c)
        f['vol20'] = r.rolling(20).std(); f['volratio'] = f['vol20'] / r.rolling(100).std()
        f['atrp'] = ((d['High'] - d['Low']) / c).rolling(14).mean()
        f['dd252'] = c / c.rolling(252).max() - 1
        pe = d['P/E'].where(d['P/E'] > 0)
        f['pe_z'] = (pe - pe.rolling(756, min_periods=252).mean()) / pe.rolling(756, min_periods=252).std()
        per[n] = f
    above = pd.DataFrame({n: (C[n] > C[n].rolling(200).mean()).astype(float) for n in names})
    breadth = above.mean(axis=1)
    r20 = pd.DataFrame({n: per[n]['r20'] for n in names}); rank20 = r20.rank(axis=1, pct=True)
    out = []
    for n in names:
        f = per[n].copy()
        f['vix'] = vix; f['vix_chg5'] = vix.pct_change(5); f['breadth'] = breadth; f['rs20'] = rank20[n]
        f['index'] = n
        out.append(f)
    X = pd.concat(out).reset_index().rename(columns={'index_': 'Date'})
    X = X.rename(columns={X.columns[0]: 'Date'})
    return X, C

FEATS = ['r1', 'r5', 'r20', 'r60', 'r120', 'sma20', 'sma50', 'sma200', 'rsi', 'vol20', 'volratio', 'atrp', 'dd252', 'pe_z', 'vix', 'vix_chg5', 'breadth', 'rs20']

def labels(C, h):
    """y=1 when the h-day forward return beats cash and a round trip of costs."""
    fwd = np.log(C).shift(-h) - np.log(C)
    thr = CASH_Y * h + 2 * COST_SIDE
    y = (fwd > thr).astype(float).where(fwd.notna())
    return y

def portfolio(sig, C, cost_side=COST_SIDE):
    """sig: DataFrame(date x index) of 0/1 chosen at close t. Equal weight 1/N per index when on, rest in cash. Returns daily net return series."""
    N = sig.shape[1]
    ret = C.pct_change().shift(-1)            # return earned by a position held from close t to close t+1
    w = sig / N
    gross = (w * ret).sum(axis=1) + (1 - w.sum(axis=1)) * CASH_Y
    turn = w.diff().abs().sum(axis=1).fillna(0)
    net = gross - cost_side * turn
    return net.iloc[:-1], w.sum(axis=1).iloc[:-1], turn.iloc[:-1]

def stats(net, expo=None, turn=None):
    net = net.dropna(); yrs = len(net) / 252
    eq = (1 + net).cumprod(); cagr = eq.iloc[-1] ** (1 / yrs) - 1
    ex = net - CASH_Y; sharpe = ex.mean() / ex.std() * np.sqrt(252) if ex.std() > 0 else 0
    dd = (eq / eq.cummax() - 1).min()
    return dict(cagr=round(cagr * 100, 2), sharpe=round(sharpe, 2), maxdd=round(-dd * 100, 1),
                expo=round(float(expo.loc[net.index].mean()) * 100, 0) if expo is not None else None,
                turn=round(float(turn.loc[net.index].sum()) / yrs * 100, 0) if turn is not None else None)
