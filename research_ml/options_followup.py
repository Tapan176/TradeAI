"""EXPLORATORY follow-up to options_signals.py (not pre-registered, so it decides nothing by itself):
(1) how much of the spread result is costs, (2) the momentum picks held as shares instead.

    python research_ml/options_followup.py"""
import json, os
import numpy as np, pandas as pd
from math import sqrt
import options_signals as S

# ---- shared matrices, built exactly as in options_signals.stocks() ----
sym = pd.read_csv(os.path.join(S.RAW, 'symbols.csv'))
eq = set(sym[sym['type'] == 'EQ']['symbol'])
d = pd.read_parquet(os.path.join(S.RAW, 'day', 'train-00000.parquet'), columns=['symbol', 'timestamp', 'close', 'volume'])
d = d[d['symbol'].isin(eq) & (d['timestamp'] >= '2008-06-01')]
d['date'] = (d['timestamp'] + pd.Timedelta(hours=5, minutes=30)).dt.date
close = d.pivot_table(index='date', columns='symbol', values='close', aggfunc='last').astype('float64')
vol = d.pivot_table(index='date', columns='symbol', values='volume', aggfunc='last').reindex_like(close)
close = close[close.notna().sum(axis=1) > 200]
vol = vol.loc[close.index]
ret = close.pct_change(fill_method=None)
ret = ret.where(ret.abs() <= 0.40, 0.0).where(close.notna())
px = (1 + ret.fillna(0)).cumprod().where(close.notna())
value = (close * vol).rolling(126, min_periods=100).median()
rvraw = ret.rolling(60, min_periods=50).std() * sqrt(252)
ma200 = px.rolling(200, min_periods=180).mean()
m12 = px.shift(21) / px.shift(252) - 1
hi252 = px.rolling(252, min_periods=200).max()
age = close.notna().cumsum()
idx = list(close.index)
start = next(i for i, x in enumerate(idx) if str(x) >= '2010-01-01')

# (1) option spreads with and without costs / volatility premium
print('(1) mean spread result per trade, share of money paid: M12 and H52 picks')
for label, ivm, slip, fee_on in [('no costs, fair volatility', 1.0, 0.0, False), ('no costs, volatility x1.15', 1.15, 0.0, False), ('charges only', 1.15, 0.0, True), ('1% slippage + charges', 1.15, 0.01, True)]:
    acc = {'M12': [], 'H52': [], 'all': []}
    for i in range(start, len(idx) - S.HOLD - 1, S.HOLD):
        ok = (age.iloc[i].values >= 273) & (close.iloc[i].values >= 50) & ~np.isnan(value.iloc[i].values)
        cand = np.where(ok)[0]
        cand = cand[np.argsort(-value.iloc[i].values[cand])][:200]
        s0, s1 = px.iloc[i + 1].values[cand], px.iloc[i + 1 + S.HOLD].values[cand]
        v0, v1 = rvraw.iloc[i].values[cand] * ivm, rvraw.iloc[i + S.HOLD].values[cand] * ivm
        good = ~np.isnan(s0 + s1 + v0 + v1) & (v0 > 0.05) & (v1 > 0.05)
        cand, s0, s1, v0, v1 = cand[good], s0[good], s1[good], np.clip(v0[good], 0.15, 1.5), np.clip(v1[good], 0.15, 1.5)
        if len(cand) < 50:
            continue
        if fee_on:
            r = S.spread_result(True, s0, s1, v0, v1, 0.06, slip)
        else:   # gross: value change only
            k1, k2 = s0, s0 * 1.06
            paid = S.bs(True, s0, k1, 45 / 365, v0) - S.bs(True, s0, k2, 45 / 365, v0)
            got = S.bs(True, s1, k1, 14 / 365, v1) - S.bs(True, s1, k2, 14 / 365, v1)
            r = np.where(paid > s0 * 0.002, (got - paid) / np.maximum(paid, 1e-9), np.nan)
        for n, score in [('M12', m12.iloc[i].values[cand]), ('H52', (px.iloc[i].values[cand] / hi252.iloc[i].values[cand]))]:
            j = np.where(~np.isnan(score))[0]
            acc[n].extend(r[j[np.argsort(-score[j])][:10]])
        acc['all'].extend(r)
    print('   %-28s M12 %+.3f   H52 %+.3f   every stock %+.3f' % (label, np.nanmean(acc['M12']), np.nanmean(acc['H52']), np.nanmean(acc['all'])))

# (2) momentum held as shares: top N by M12, rebalanced every 21 days, entered at the next close
print('\n(2) momentum as shares, rebalanced every 21 trading days; cost per side on what changes')
out = {}


def stats(r, dates, since):
    r = np.array([x for x, dd in zip(r, dates) if dd >= since])
    eqc = np.cumprod(1 + r)
    years = len(r) * 21 / 252
    dd = np.max(1 - eqc / np.maximum.accumulate(np.maximum(eqc, 1)))
    return dict(cagr=float(eqc[-1] ** (1 / years) - 1), sharpe=float(r.mean() / r.std(ddof=1) * sqrt(12)), maxdd=float(dd), months=int(len(r)))


for topn, cost, gate in [(10, 0.0015, False), (10, 0.003, False), (20, 0.003, False), (10, 0.003, True), (0, 0.0, False)]:
    held, rets, dates = set(), [], []
    breadth_ok = True
    for i in range(start, len(idx) - S.HOLD - 1, S.HOLD):
        ok = (age.iloc[i].values >= 273) & (close.iloc[i].values >= 50) & ~np.isnan(value.iloc[i].values)
        cand = np.where(ok)[0]
        cand = cand[np.argsort(-value.iloc[i].values[cand])][:200]
        s0, s1 = px.iloc[i + 1].values[cand], px.iloc[i + 1 + S.HOLD].values[cand]
        good = ~np.isnan(s0 + s1)
        cand, s0, s1 = cand[good], s0[good], s1[good]
        if len(cand) < 50:
            continue
        score = m12.iloc[i].values[cand]
        if topn == 0:
            pick = np.arange(len(cand))
        else:
            j = np.where(~np.isnan(score))[0]
            pick = j[np.argsort(-score[j])][:topn]
        if gate:   # market filter: hold cash when most of the universe is below its 200-day average
            above = np.nanmean((px.iloc[i].values[cand] > ma200.iloc[i].values[cand]).astype(float))
            if above < 0.4:
                pick = pick[:0]
        names = set(cand[pick])
        turn = len(names - held) / max(len(names), 1) + (len(held - names) / max(len(held), 1))
        held = names
        gross = float(np.mean(s1[pick] / s0[pick] - 1)) if len(pick) else 0.0
        rets.append(gross - cost * turn)
        dates.append(str(idx[i]))
    name = 'every stock in the universe (no costs)' if topn == 0 else 'top %d, cost %.2f%%/side%s' % (topn, cost * 100, ', cash in weak markets' if gate else '')
    a, b = stats(rets, dates, '2010-01-01'), stats(rets, dates, '2021-01-01')
    out[name] = dict(all=a, since2021=b)
    print('   %-42s 2010-26: CAGR %5.1f%% Sharpe %.2f maxDD %4.1f%% | 2021-26: CAGR %5.1f%% Sharpe %.2f maxDD %4.1f%%' % (name, 100 * a['cagr'], a['sharpe'], 100 * a['maxdd'], 100 * b['cagr'], b['sharpe'], 100 * b['maxdd']))
json.dump(out, open(os.path.join(S.ROOT, 'research_ml', 'results_options_followup.json'), 'w'), indent=1)
