# Pre-registration: all intervals, trailing exits and multi-interval ML (written 2026-11-29, before any result)

This replaces a 15-minute-only trailing-stop plan written earlier the same day. It was widened while the data was still being
built; no study had been run.

## Data
1-minute candles 2022-01 to 2026-11. India: NIFTY, BANKNIFTY, RELIANCE, HDFCBANK, ICICIBANK, TCS, INFY, SBIN. Crypto: BTC, ETH,
SOL, XRP, DOGE, ADA, AVAX, LINK (Binance). 5m, 15m, 1h and 1d are rolled up from these.

## Study A: the rule bot and trailing exits on every interval (`test/interval_study.js`)
- Entries: `lab/backtest.js` `rule` signal. Intervals 1m, 5m, 15m, 1h, 1d. One position per symbol, max hold 48 bars.
- India intraday: entries 09:15-15:00, flat at 15:15. Daily bars are positional (held overnight).
- Exits (stop / target / trail, ATR): X0 1.5/2.5/none (live); X1 1.5/-/1.5; X2 2/-/2; X3 3/-/3; X4 1.5/-/1.5 after +1R, stop then at
  least breakeven; X5 1.5/2.5/1.0 after +1R, stop then at least breakeven.
- Costs: zero (shows what the signal knows), live, and 2x live. Cost gate 0.2R as live; an ungated run is reported for information.
- Pass (60 combinations = 5 intervals x 6 exits x 2 markets): expectancy at 2x costs above 0 AND the mean daily R has a one-sided
  lower bound above 0 at 0.05/60. A trailing exit also has to beat X0 on the same interval (daily difference, 0.05/50).

## Study B: does information from several intervals predict anything? (`research_ml/intraday_ml.py`)
- Features at the decision time from fully closed bars only: seven per interval. Sets: 15m only, or 1m+5m+15m+1h+1d.
- Decisions: India every 15 minutes (not in the last hour), crypto every hour. Horizons: India 1h and until 15:15; crypto 1h and 24h.
- Models: logistic, LightGBM. 2 x 2 feature sets x 2 horizons x 2 markets = 16 configs. Hyperparameters fixed in the script.
- Walk-forward: train from 2022-01, test from 2023-01, refit each quarter, rows whose outcome ends after the refit are excluded.
- Trade rule: long when the predicted probability is above the 90th percentile of the training predictions, short below the 10th.
  Enter at the next 1-minute open, exit at the horizon. One position per symbol at a time.
- Costs per round trip: India 12 bps, crypto 16 bps; also 2x.
- Pass: mean daily net return at 2x costs above 0 with a one-sided bootstrap p below 0.05/16 (resampling days).
- Reported for information: AUC, gross return per trade, and what the extra intervals add over 15m alone.

## Known limits
Fills at bar prices with flat costs (no spread, impact or outages). Shorting crypto and stocks is assumed possible at the same cost,
funding and borrow are ignored. Symbols were chosen knowing they survived. One passing combination would still need forward paper
trading before it meant anything.
