# Pre-registration: momentum shares on untouched years (written 2026-11-30, before any 2004-2009 result was computed)

Question: does holding the 20 strongest of 200 liquid NSE shares, with a small account and real delivery charges, beat
holding all 200 in years the earlier work never traded? This decides whether a momentum paper account is built.

## Why this is only partly independent
The idea was found on 2010-2026 (exploratory, after PREREG_OPTIONS.md failed), and 20 names was preferred to 10 after
seeing those numbers. No decision was ever computed for 2004-2009 (2008-06 onward was read only to warm up averages).

## Changes from what the owner was told, forced by the data (checked by counting rows, not returns)
- 2001-2003 cannot be tested: before 2003 the file has 2-4 shares. The first day with 200 usable shares is 2004-02-03.
- Whole shares cannot be tested: prices are split/bonus adjusted, so a historical price is not what was paid then.
  Fractional shares are used; whether today's picks fit Rs 5,000 each is reported separately.
- The old "price at least Rs 50" filter is dropped: on adjusted prices it excludes shares that split later.

## Rules (nothing is tuned)
- Data: NSE daily candles (Hugging Face mirror of Upstox, adjusted). EQ series only. Days with 200 or fewer shares are
  dropped. A daily move beyond +-40% is a data fault (counted as 0). A gap keeps the last price; the move across it counts.
- Every one of the 2763 shares in the file is still listed in 2026. Failed and delisted companies are absent.
- Decision every 21 trading days from 2004-02-03; trade at the next day's close; the last holding period ends by 2009-12-31.
- Universe on a decision day: shares priced that day, with 273+ days of history, the 200 highest median traded value
  over 126 days. Signal: the 20 highest returns from day t-252 to t-21.
- Account: Rs 1,00,000. Sell holdings that left the top 20, then buy each new name with the smaller of equity/20 and an
  equal share of the free cash. Names that stay are not re-weighted. Everything is sold at the end.
- Costs per order (Upstox delivery rates as published in 2026): brokerage Rs 20; STT 0.1%; exchange 0.00297%; SEBI
  0.0001%; GST 18% on brokerage+exchange+SEBI; stamp 0.015% on buys; depository charge Rs 20 + GST per sale; slippage
  0.20% (assumed).
- Comparison: all 200 universe shares in equal weight, re-formed on the same days, NO costs.
- Yearly return from first to last mark; Sharpe from 21-day returns x sqrt(12), no risk-free rate; worst fall from daily closes.

## Pass rule (all five, 2004-2009)
1. Yearly return after costs above 0.
2. Yearly return after costs above the comparison's.
3. Sharpe no lower than the comparison's minus 0.05.
4. Yearly return still above 0 with every charge and the slippage doubled.
5. Before costs, fewer than 0.5% of 2000 random 20-share portfolios (same days, same universe) do as well as the picks
   (p < 0.05 / 10: about ten stock-picking variants were tried before this one).
Rules 1-3 are what the owner was told; 4 and 5 come from the project's evidence gate and were added before any run.

## Reported, but deciding nothing
Worst fall; 2004-2007 and 2008-2009 separately; zero-brokerage costs; the Rs 50 filter put back; a 25% worst-fall stop; the same account on 2010-2026 (already
seen, so not evidence); today's picks priced above Rs 5,000.

## What happens next
Pass: build a separate momentum paper account with Rs 1,00,000. Fail: do not build it.

## Result (added after the run)
FAIL on rules 2, 3 and 5. 2004-2009: picks 21.2% a year after costs against 27.4% for the list, Sharpe 0.67 against 0.79,
worst fall 80% against 71%, and 53% of random portfolios did as well before costs. No momentum account is built.
One change after the first run: the Rs 50 side check starts with only 75 shares and tripped a "100 or more" guard; the guard
was relaxed for that check only. The deciding figures printed before the crash and were identical in the rerun.
