# Pre-registration: signals for positional option spreads on F&O stocks and commodities (written 2026-11-30, before the run)

Question: does any simple, published daily signal pick stocks or commodities well enough that a limited-loss option spread
makes money after costs? This decides what the new options bot trades. Nothing is tuned; every number below is fixed now.

## Stocks
- Data: NSE daily candles 2000-2026-11 (Hugging Face mirror of Upstox, split/bonus adjusted). Daily moves beyond +-40% are
  treated as data faults (set to 0).
- Universe on each decision date: the 200 NSE `EQ` shares with the highest median traded value over the last 126 days,
  price at least Rs 50, at least 273 days of history. This stands in for the F&O list, which has no point-in-time history.
- Decision every 21 trading days, 2010-01 to 2026-10. Enter at the next day's close, exit 21 trading days later (no overlap).
- Variants (10 names each):
  1. M12: highest return from day t-252 to t-21.  2. M6: highest return t-126 to t-21.
  3. H52: closest to the 252-day high.            4. BRK: at a 55-day high and above the 200-day average, ranked by 126-day return.
  5. REV: above the 200-day average, worst 5-day return.
  6. BEAR: below the 200-day average, lowest t-252 to t-21 return (bear put spread; the others are bull call spreads).
- Option model: long at the money, short 6% away; 45 calendar days to expiry at entry; Black-Scholes, rate 6.5%,
  volatility = 60-day realised x 1.15 (at entry and exit, each from the data then). Costs per leg per side: slippage 1% of
  the premium (stress: 2%), charges 0.2% of premium, plus 0.15% tax on premium sold.
- Result of one trade: (value at exit - value at entry - costs) / money paid.
- Null: 2000 runs picking 10 random names from the same universe on the same dates, same option rules.

## Commodities
- Data: Yahoo daily closes of COMEX gold, silver, copper and NYMEX crude, natural gas, 2005-2026 (global proxies for MCX).
- Every 21 days per commodity: C55 = bull spread if at a 55-day high, bear spread if at a 55-day low, otherwise none.
  CMOM = bull spread if the t-252 to t-21 return is positive, else bear spread. Same option model, volatility = 60-day
  realised x 1.10, strikes 5% apart.
- Null: same dates, direction chosen at random, 2000 runs.

## Pass rule (all of these)
- Mean trade result positive at the stress cost, over 2010-2026 and also over 2021-2026 alone.
- Beats the null with p < 0.05 / 8 = 0.00625 (8 variants in total).
A pass means "worth forward paper testing", not proof: model option prices ignore real spreads, liquidity and early exits,
and delisted shares before 2026 are missing from the data (the random-pick null shares that bias).

## What happens next
The bot trades the passing variant with the highest stress-cost mean. If none passes, it trades M12 (the best documented in
the literature) as a plainly labelled trial with small risk per trade.
