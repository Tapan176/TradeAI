"""Momentum shares on 2004-2009, exactly as written in PREREG_MOMENTUM.md.

    python research_ml/momentum_holdout.py --selftest     (checks the account arithmetic on made-up prices)
    python research_ml/momentum_holdout.py                (writes research_ml/results_momentum.json)"""
import json, os, sys
import numpy as np, pandas as pd
from math import sqrt

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'data', 'hf', 'upstox_nse')
START_CASH, HOLD, TOP, UNIV, SLIP, SIMS = 100000.0, 21, 20, 200, 0.002, 2000


def cost(value, side, brokerage=20.0, mult=1.0):
    """all charges and slippage of one delivery order, in rupees"""
    ex, sebi = value * 0.0000297, value * 0.000001
    c = brokerage + ex + sebi + 0.18 * (brokerage + ex + sebi) + value * (0.001 + SLIP)
    return mult * (c + (value * 0.00015 if side > 0 else 20 * 1.18))


def spend(budget, brokerage, mult=1.0):
    """the share value that, with its buying costs, uses exactly the budget"""
    fixed = cost(0.0, 1, brokerage, mult)
    return (budget - fixed) / (1 + (cost(1e6, 1, brokerage, mult) - fixed) / 1e6)


def account(px, has, trades, end, brokerage=20.0, halt=None, mult=1.0):
    """px: days x shares, last price carried. has: priced that day. trades: {day: picks}. Returns daily equity and counts."""
    cash, hold, peak, stopped, orders, paid = START_CASH, {}, START_CASH, None, 0, 0.0
    first = min(trades)
    equity = np.empty(end - first + 1)

    def sell(j, t):
        nonlocal cash, orders, paid
        v = hold.pop(j) * px[t, j]
        c = cost(v, -1, brokerage, mult)
        cash += v - c
        orders += 1
        paid += c

    def worth(t):
        return cash + sum(u * px[t, j] for j, u in hold.items())

    for t in range(first, end + 1):
        if stopped is None and halt and worth(t) < (1 - halt) * peak:
            for j in list(hold):
                sell(j, t)
            stopped = t
        if t in trades and stopped is None and t < end:
            picks = list(trades[t])
            for j in [j for j in hold if j not in picks]:
                sell(j, t)
            new = [j for j in picks if j not in hold and has[t, j]]
            slot = worth(t) / TOP
            for k, j in enumerate(new):
                v = spend(min(slot, cash / (len(new) - k)), brokerage, mult)
                if v <= 0:
                    continue
                c = cost(v, 1, brokerage, mult)
                cash -= v + c
                hold[j] = v / px[t, j]
                orders += 1
                paid += c
        if t == end:
            for j in list(hold):
                sell(j, t)
        equity[t - first] = worth(t)
        peak = max(peak, equity[t - first])
    return equity, dict(orders=orders, costs=paid, stopped=stopped)


def stats(daily, marks, start_value):
    """daily: equity per day from the first trade day. marks: positions in it of the later trade days and the end."""
    v = np.concatenate([[start_value], daily[marks]])
    r = v[1:] / v[:-1] - 1
    peak = np.maximum.accumulate(np.maximum(daily, start_value))
    return dict(cagr=float((daily[-1] / start_value) ** (252 / (len(daily) - 1)) - 1), sharpe=float(r.mean() / r.std(ddof=1) * sqrt(12)),
                maxdd=float(np.max(1 - daily / peak)), end=float(daily[-1]), periods=len(r))


def selftest():
    px = np.ones((70, 40))
    has = np.ones((70, 40), bool)
    trades = {1: range(20), 22: range(20), 43: range(20)}
    eq, info = account(px, has, trades, 64)
    v = spend(5000.0, 20.0)                                       # flat prices: 20 buys of Rs 5000 each, 20 sales
    want = 100000 - 20 * cost(v, 1) - 20 * cost(v, -1)
    assert info['orders'] == 40 and abs(eq[-1] - want) < 1e-6, (eq[-1], want, info)
    assert abs(v + cost(v, 1) - 5000) < 1e-6
    by_hand = 20 + 5000 * 0.0000307 + 0.18 * (20 + 5000 * 0.0000307) + 5000 * 0.003 + 0.75      # one Rs 5000 buy
    assert abs(cost(5000, 1) - by_hand) < 1e-9, (cost(5000, 1), by_hand)
    px[22:, :20] = 2.0                                            # the first picks double, then are swapped out
    eq, info = account(px, has, {1: range(20), 22: range(20, 40), 43: range(20, 40)}, 64)
    assert info['orders'] == 80 and eq[-1] > 190000, (eq[-1], info)
    eq, info = account(np.concatenate([np.ones((10, 40)), np.full((60, 40), 0.5)]), has, trades, 64, halt=0.25)
    assert info['stopped'] == 10 and info['orders'] == 40 and abs(eq[-1] - eq[-30]) < 1e-9, info
    assert abs(cost(5000, -1, mult=2.0) - 2 * cost(5000, -1)) < 1e-9
    v = spend(5000.0, 20.0, 2.0)
    assert abs(v + cost(v, 1, 20.0, 2.0) - 5000) < 1e-6
    print('selftest passed')


def load():
    sym = pd.read_csv(os.path.join(RAW, 'symbols.csv'))
    eq = set(sym[sym['type'] == 'EQ']['symbol'])
    d = pd.read_parquet(os.path.join(RAW, 'day', 'train-00000.parquet'), columns=['symbol', 'timestamp', 'close', 'volume'])
    d = d[d['symbol'].isin(eq)]
    d['date'] = (d['timestamp'] + pd.Timedelta(hours=5, minutes=30)).dt.date
    close = d.pivot_table(index='date', columns='symbol', values='close', aggfunc='last').astype('float64')
    vol = d.pivot_table(index='date', columns='symbol', values='volume', aggfunc='last').reindex_like(close)
    close = close[close.notna().sum(axis=1) > 200]
    vol = vol.loc[close.index]
    ret = close.ffill().pct_change(fill_method=None)
    ret = ret.where(ret.abs() <= 0.40, 0.0)
    px = (1 + ret.fillna(0)).cumprod().where(close.notna().cumsum() > 0)
    return dict(close=close, px=px, value=(close * vol).rolling(126, min_periods=100).median(),
                m12=px.shift(21) / px.shift(252) - 1, age=close.notna().cumsum(), dates=[str(x) for x in close.index])


def run(D, since, until, floor=None, extras=False):
    close, dates = D['close'], D['dates']
    px, has = D['px'].values, close.notna().values
    value, m12, age, raw = D['value'].values, D['m12'].values, D['age'].values, close.values
    first = next(i for i, x in enumerate(dates) if x >= since)
    last = max(i for i, x in enumerate(dates) if x <= until)
    trades, universe = {}, {}
    for i in range(first, last - HOLD, HOLD):
        ok = has[i] & (age[i] >= 273) & ~np.isnan(value[i]) & ~np.isnan(m12[i])
        if floor:
            ok &= np.nan_to_num(raw[i]) >= floor
        c = np.where(ok)[0]
        c = c[np.argsort(-value[i][c])][:UNIV]
        assert len(c) >= (2 * TOP if floor else 100), (dates[i], len(c))      # the Rs 50 side check starts with fewer names
        universe[i + 1] = c
        trades[i + 1] = [int(j) for j in c[np.argsort(-m12[i][c])][:TOP]]
    days = sorted(trades)
    end = days[-1] + HOLD
    marks = [t - days[0] for t in days[1:]] + [end - days[0]]
    bench = np.empty(end - days[0] + 1)
    level = 1.0
    for a, b in zip(days, days[1:] + [end]):
        c = universe[a]
        path = (px[a:b + 1][:, c] / px[a, c]).mean(axis=1) * level
        bench[a - days[0]:b - days[0] + 1] = path
        level = path[-1]
    out = dict(first=dates[days[0]], last=dates[end], decisions=len(days), smallest_universe=int(min(len(c) for c in universe.values())),
               universe=stats(bench * START_CASH, marks, START_CASH))
    for name, kw in [('picks', {})] + ([('double_costs', dict(mult=2.0)), ('zero_brokerage', dict(brokerage=0.0)), ('halt25', dict(halt=0.25))] if extras else []):
        eq, info = account(px, has, trades, end, **kw)
        out[name] = dict(stats(eq, marks, START_CASH), orders=info['orders'], costs=round(info['costs']), stopped=None if info['stopped'] is None else dates[info['stopped']])
    if extras:
        rng = np.random.default_rng(20261130)
        gross, sims = 1.0, np.ones(SIMS)
        for a, b in zip(days, days[1:] + [end]):
            fwd = px[b, universe[a]] / px[a, universe[a]] - 1
            gross *= 1 + np.mean(px[b, trades[a]] / px[a, trades[a]] - 1)
            draw = np.argsort(rng.random((SIMS, len(fwd))), axis=1)[:, :TOP]
            sims *= 1 + fwd[draw].mean(axis=1)
        years = (end - days[0]) / 252
        out['random'] = dict(picks_gross_cagr=float(gross ** (1 / years) - 1), random_median_cagr=float(np.median(sims) ** (1 / years) - 1),
                             share_of_random_beating=float((np.sum(sims >= gross) + 1) / (SIMS + 1)))
    return out


def show(label, o):
    print('%s  %s to %s, %d decisions, smallest universe %d' % (label, o['first'], o['last'], o['decisions'], o['smallest_universe']))
    for k in ('universe', 'picks', 'double_costs', 'zero_brokerage', 'halt25'):
        if k in o:
            s = o[k]
            more = '  orders %d costs Rs %d%s' % (s['orders'], s['costs'], ', stopped ' + s['stopped'] if s['stopped'] else '') if 'orders' in s else ''
            print('   %-15s yearly %6.1f%%  Sharpe %5.2f  worst fall %5.1f%%  Rs %9.0f%s' % (k, 100 * s['cagr'], s['sharpe'], 100 * s['maxdd'], s['end'], more))
    if 'random' in o:
        r = o['random']
        print('   before costs: picks %.1f%% a year, median random 20 %.1f%%, share of random portfolios doing as well %.4f' % (
            100 * r['picks_gross_cagr'], 100 * r['random_median_cagr'], r['share_of_random_beating']))


if __name__ == '__main__':
    selftest()
    if '--selftest' in sys.argv:
        sys.exit()
    D = load()
    res = dict(rules='research_ml/PREREG_MOMENTUM.md')
    res['holdout'] = run(D, '2004-02-03', '2009-12-31', extras=True)
    h = res['holdout']
    res['checks'] = dict(positive=h['picks']['cagr'] > 0, beats_universe=h['picks']['cagr'] > h['universe']['cagr'],
                         sharpe=h['picks']['sharpe'] >= h['universe']['sharpe'] - 0.05,
                         positive_at_double_costs=h['double_costs']['cagr'] > 0, beats_random=h['random']['share_of_random_beating'] < 0.005)
    res['passed'] = all(res['checks'].values())
    show('HOLDOUT (decides)', h)
    print('   checks', res['checks'], '=> PASS' if res['passed'] else '=> FAIL')
    for key, label, since, until in [('y2004_2007', '2004-2007', '2004-02-03', '2007-12-31'), ('y2008_2009', '2008-2009', '2008-01-01', '2009-12-31')]:
        res[key] = run(D, since, until)
        show(label, res[key])
    res['with_rs50'] = run(D, '2004-02-03', '2009-12-31', floor=50)
    show('holdout with Rs 50 filter', res['with_rs50'])
    res['seen_2010_2026'] = run(D, '2010-01-01', D['dates'][-1], extras=True)
    show('2010-2026 (already seen)', res['seen_2010_2026'])
    close = D['close']
    i = len(close) - 1
    ok = close.notna().values[i] & (D['age'].values[i] >= 273) & ~np.isnan(D['value'].values[i]) & ~np.isnan(D['m12'].values[i])
    c = np.where(ok)[0]
    c = c[np.argsort(-D['value'].values[i][c])][:UNIV]
    picks = c[np.argsort(-D['m12'].values[i][c])][:TOP]
    today = {close.columns[j]: round(float(close.values[i, j]), 2) for j in picks}
    res['today'] = dict(date=D['dates'][i], picks=today, above_5000=sum(p > 5000 for p in today.values()))
    print('picks on %s priced above Rs 5,000: %d of %d' % (res['today']['date'], res['today']['above_5000'], TOP))
    print('  ', today)
    json.dump(res, open(os.path.join(ROOT, 'research_ml', 'results_momentum.json'), 'w'), indent=1)
