"""Signals for positional option spreads, exactly as written in PREREG_OPTIONS.md.

    python research_ml/options_signals.py            (writes research_ml/results_options.json)

Option prices are modelled (Black-Scholes from realised volatility), so results are upper bounds."""
import json, os, sys, time, urllib.request
import numpy as np, pandas as pd
from math import log, sqrt

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'data', 'hf', 'upstox_nse')
GLOB = os.path.join(ROOT, 'data', 'global_cmd')
R, HOLD, DAYS, SIMS, PICK = 0.065, 21, 45, 2000, 10
ALPHA = 0.05 / 8
rng = np.random.default_rng(20261130)


def ncdf(x):
    t = 1 / (1 + 0.2316419 * np.abs(x))
    d = 0.3989423 * np.exp(-x * x / 2)
    p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
    return np.where(x > 0, 1 - p, p)


def bs(call, s, k, tau, vol):
    sq = vol * np.sqrt(tau)
    d1 = (np.log(s / k) + (R + vol * vol / 2) * tau) / sq
    d2 = d1 - sq
    if call:
        return s * ncdf(d1) - k * np.exp(-R * tau) * ncdf(d2)
    return k * np.exp(-R * tau) * ncdf(-d2) - s * ncdf(-d1)


def spread_result(bull, s0, s1, v0, v1, width, slip):
    """Result of one debit spread, as a share of the money paid. bull: bool or array."""
    out = np.full(np.shape(s0), np.nan)
    bull = np.broadcast_to(bull, np.shape(s0))
    for side in (True, False):
        m = bull == side
        if not m.any():
            continue
        a, b, va, vb = s0[m], s1[m], v0[m], v1[m]
        k1, k2 = a, a * (1 + width if side else 1 - width)
        t0, t1 = DAYS / 365, (DAYS - 31) / 365          # 21 trading days is about 31 calendar days
        l0, h0 = bs(side, a, k1, t0, va), bs(side, a, k2, t0, va)
        l1, h1 = bs(side, b, k1, t1, vb), bs(side, b, k2, t1, vb)
        paid = l0 - h0
        got = l1 - h1
        fee = 0.002
        cost = (l0 + h0 + l1 + h1) * (slip + fee) + 0.0015 * (h0 + l1)   # tax on the premium sold: short leg at entry, long leg at exit
        out[m] = np.where(paid > a * 0.002, (got - paid - cost) / np.maximum(paid, 1e-9), np.nan)
    return out


def summarise(name, per_date, dates, null_means_all, null_means_hold, holdout_from):
    """per_date: list of arrays of trade results (stress cost) for each decision date."""
    flat = np.concatenate([x for x in per_date if len(x)]) if per_date else np.array([])
    hold = np.concatenate([x for x, d in zip(per_date, dates) if len(x) and d >= holdout_from] or [np.array([])])
    mean, hmean = float(np.nanmean(flat)), float(np.nanmean(hold))
    p = float((np.sum(null_means_all >= mean) + 1) / (len(null_means_all) + 1))
    ph = float((np.sum(null_means_hold >= hmean) + 1) / (len(null_means_hold) + 1))
    return dict(name=name, trades=int(np.sum(~np.isnan(flat))), mean=mean, median=float(np.nanmedian(flat)), win=float(np.mean(flat[~np.isnan(flat)] > 0)),
                null_mean=float(np.mean(null_means_all)), p=p, holdout_trades=int(len(hold)), holdout_mean=hmean, holdout_null=float(np.mean(null_means_hold)), holdout_p=ph,
                passed=bool(mean > 0 and hmean > 0 and p < ALPHA))


def stocks():
    t = time.time()
    sym = pd.read_csv(os.path.join(RAW, 'symbols.csv'))
    eq = set(sym[sym['type'] == 'EQ']['symbol'])
    d = pd.read_parquet(os.path.join(RAW, 'day', 'train-00000.parquet'), columns=['symbol', 'timestamp', 'close', 'volume'])
    d = d[d['symbol'].isin(eq) & (d['timestamp'] >= '2008-06-01')]
    d['date'] = (d['timestamp'] + pd.Timedelta(hours=5, minutes=30)).dt.date
    close = d.pivot_table(index='date', columns='symbol', values='close', aggfunc='last').astype('float64')
    vol = d.pivot_table(index='date', columns='symbol', values='volume', aggfunc='last').reindex_like(close)
    close = close[close.notna().sum(axis=1) > 200]
    vol = vol.loc[close.index]
    ret = close.pct_change(fill_method=None)
    ret = ret.where(ret.abs() <= 0.40, 0.0).where(close.notna())
    px = (1 + ret.fillna(0)).cumprod().where(close.notna())            # price path without the data faults
    value = (close * vol).rolling(126, min_periods=100).median()
    rv = ret.rolling(60, min_periods=50).std() * sqrt(252) * 1.15
    ma200 = px.rolling(200, min_periods=180).mean()
    hi252, hi55 = px.rolling(252, min_periods=200).max(), px.rolling(55, min_periods=50).max()
    m12 = px.shift(21) / px.shift(252) - 1
    m6 = px.shift(21) / px.shift(126) - 1
    r126, r5 = px / px.shift(126) - 1, px / px.shift(5) - 1
    age = close.notna().cumsum()
    idx = list(close.index)
    start = next(i for i, x in enumerate(idx) if str(x) >= '2010-01-01')
    print('stocks matrix', close.shape, 'loaded in %.0fs' % (time.time() - t), flush=True)

    names = ['M12', 'M6', 'H52', 'BRK', 'REV', 'BEAR']
    res = {n: {'base': [], 'stress': [], 'excess': []} for n in names}
    dates, null_pool = [], []
    for i in range(start, len(idx) - HOLD - 1, HOLD):
        row = lambda f: f.iloc[i].values
        ok = (age.iloc[i].values >= 273) & (row(close) >= 50) & ~np.isnan(row(value))
        cand = np.where(ok)[0]
        cand = cand[np.argsort(-row(value)[cand])][:200]
        s0, s1 = px.iloc[i + 1].values[cand], px.iloc[i + 1 + HOLD].values[cand]
        v0, v1 = rv.iloc[i].values[cand], rv.iloc[i + HOLD].values[cand]
        good = ~np.isnan(s0) & ~np.isnan(s1) & ~np.isnan(v0) & ~np.isnan(v1) & (v0 > 0.05) & (v1 > 0.05)
        cand, s0, s1, v0, v1 = cand[good], s0[good], s1[good], v0[good], v1[good]
        if len(cand) < 50:
            continue
        v0, v1 = np.clip(v0, 0.15, 1.5), np.clip(v1, 0.15, 1.5)
        bull = {s: spread_result(True, s0, s1, v0, v1, 0.06, s) for s in (0.01, 0.02)}
        bear = {s: spread_result(False, s0, s1, v0, v1, 0.06, s) for s in (0.01, 0.02)}
        fwd = s1 / s0 - 1
        g = lambda f: f.iloc[i].values[cand]
        p, m2, h2, h5, a12, a6, ra, rb = g(px), g(ma200), g(hi252), g(hi55), g(m12), g(m6), g(r126), g(r5)

        def top(score, mask):
            j = np.where(mask & ~np.isnan(score))[0]
            return j[np.argsort(-score[j])][:PICK]
        picks = {'M12': top(a12, np.ones(len(cand), bool)), 'M6': top(a6, np.ones(len(cand), bool)), 'H52': top(p / h2, np.ones(len(cand), bool)),
                 'BRK': top(ra, (p >= h5 * 0.9999) & (p > m2)), 'REV': top(-rb, p > m2), 'BEAR': top(-a12, p < m2)}
        dates.append(str(idx[i]))
        null_pool.append((bull[0.02], bear[0.02], fwd))
        for n, j in picks.items():
            src = bear if n == 'BEAR' else bull
            res[n]['base'].append(src[0.01][j])
            res[n]['stress'].append(src[0.02][j])
            res[n]['excess'].append(fwd[j] - fwd.mean() if len(j) else np.array([]))

    def null(which, counts, since=None):
        sums, cnt = np.zeros(SIMS), np.zeros(SIMS)
        for k, (bu, be, _) in enumerate(null_pool):
            if since and dates[k] < since:
                continue
            pool = (be if which else bu)
            pool = pool[~np.isnan(pool)]
            n = counts[k]
            if n == 0 or len(pool) < n:
                continue
            draw = pool[np.argsort(rng.random((SIMS, len(pool))), axis=1)[:, :n]]
            sums += draw.sum(axis=1)
            cnt += n
        return sums / np.maximum(cnt, 1)

    out = []
    for n in names:
        counts = [len(x) for x in res[n]['stress']]
        r = summarise(n, res[n]['stress'], dates, null(n == 'BEAR', counts), null(n == 'BEAR', counts, '2021-01-01'), '2021-01-01')
        r['mean_base_cost'] = float(np.nanmean(np.concatenate(res[n]['base'])))
        ex = np.array([np.mean(x) for x in res[n]['excess'] if len(x)])
        r['stock_excess_per_period'] = float(ex.mean())
        r['stock_excess_t'] = float(ex.mean() / (ex.std(ddof=1) / sqrt(len(ex))))
        out.append(r)
        print('%-5s trades %5d  option result stress %+.3f (base %+.3f, random %+.3f) p=%.4f | 2021+ %+.3f (random %+.3f) | stock excess %+.2f%%/month t=%.2f %s' % (
            n, r['trades'], r['mean'], r['mean_base_cost'], r['null_mean'], r['p'], r['holdout_mean'], r['holdout_null'], 100 * r['stock_excess_per_period'], r['stock_excess_t'], 'PASS' if r['passed'] else ''), flush=True)
    return dict(dates=[dates[0], dates[-1]], periods=len(dates), variants=out)


CMD = {'gold': 'GC=F', 'silver': 'SI=F', 'copper': 'HG=F', 'crude': 'CL=F', 'natgas': 'NG=F'}


def commodity_prices():
    os.makedirs(GLOB, exist_ok=True)
    out = {}
    for name, s in CMD.items():
        f = os.path.join(GLOB, name + '.csv')
        if not os.path.exists(f):
            url = 'https://query1.finance.yahoo.com/v8/finance/chart/%s?period1=1104537600&period2=1796000000&interval=1d' % urllib.request.quote(s)
            j = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 research-fetch/1.0'}), timeout=60))
            r = j['chart']['result'][0]
            df = pd.DataFrame({'date': pd.to_datetime(r['timestamp'], unit='s').date, 'close': r['indicators']['quote'][0]['close']}).dropna()
            df.to_csv(f, index=False)
            time.sleep(2)
        out[name] = pd.read_csv(f).set_index('date')['close']
    return out


def commodities():
    prices = commodity_prices()
    names = ['C55', 'CMOM']
    trades = {n: [] for n in names}   # (date, direction, bull result, bear result)
    for name, c in prices.items():
        c = c[c > 0]
        ret = c.pct_change()
        ret = ret.where(ret.abs() <= 0.40, 0.0)
        rv = (ret.rolling(60).std() * sqrt(252) * 1.10).clip(0.10, 1.2)
        hi, lo = c.rolling(55).max(), c.rolling(55).min()
        mom = c.shift(21) / c.shift(252) - 1
        for i in range(260, len(c) - HOLD - 1, HOLD):
            s0, s1 = np.array([c.iloc[i + 1]]), np.array([c.iloc[i + 1 + HOLD]])
            v0, v1 = np.array([rv.iloc[i]]), np.array([rv.iloc[i + HOLD]])
            if np.isnan(v0).any() or np.isnan(v1).any() or str(c.index[i]) < '2010-01-01':
                continue
            bu = spread_result(True, s0, s1, v0, v1, 0.05, 0.02)[0]
            be = spread_result(False, s0, s1, v0, v1, 0.05, 0.02)[0]
            date = str(c.index[i])
            if c.iloc[i] >= hi.iloc[i]:
                trades['C55'].append((date, True, bu, be, name))
            elif c.iloc[i] <= lo.iloc[i]:
                trades['C55'].append((date, False, bu, be, name))
            trades['CMOM'].append((date, bool(mom.iloc[i] > 0), bu, be, name))
    out = []
    for n in names:
        t = [x for x in trades[n] if not (np.isnan(x[2]) or np.isnan(x[3]))]
        chosen = np.array([x[2] if x[1] else x[3] for x in t])
        bu, be = np.array([x[2] for x in t]), np.array([x[3] for x in t])
        recent = np.array([x[0] >= '2021-01-01' for x in t])
        flip = rng.random((SIMS, len(t))) < 0.5
        sims = np.where(flip, bu, be)
        r = summarise(n, [np.array([v]) for v in chosen], [x[0] for x in t], sims.mean(axis=1), sims[:, recent].mean(axis=1), '2021-01-01')
        r['by_commodity'] = {k: float(np.mean([v for v, x in zip(chosen, t) if x[4] == k])) for k in CMD}
        out.append(r)
        print('%-5s trades %5d  option result stress %+.3f (random %+.3f) p=%.4f | 2021+ %+.3f (random %+.3f) %s %s' % (
            n, r['trades'], r['mean'], r['null_mean'], r['p'], r['holdout_mean'], r['holdout_null'], 'PASS' if r['passed'] else '', {k: round(v, 3) for k, v in r['by_commodity'].items()}), flush=True)
    return dict(variants=out)


if __name__ == '__main__':
    result = dict(rules='research_ml/PREREG_OPTIONS.md', alpha=ALPHA, stocks=stocks(), commodities=commodities())
    json.dump(result, open(os.path.join(ROOT, 'research_ml', 'results_options.json'), 'w'), indent=1)
    print('passed:', [v['name'] for k in ('stocks', 'commodities') for v in result[k]['variants'] if v['passed']] or 'none')
