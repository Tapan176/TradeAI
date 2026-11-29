# Pre-registration: BTC/ETH walk-forward (written 2026-11-28, before any model was fitted on this data)

Nothing below may be changed after looking at test results. A changed rule is a new experiment, and its variants add to the
multiple-testing count.

## Question
Do hourly price/volume features, with or without perpetual funding rate and open interest, give a long/cash timing edge on BTC and ETH?

## Configs: 12
models {logistic, lightgbm, mlp} x label horizon {24 h, 168 h} x features {price, price+funding+OI}.
Hyperparameters are fixed in `walkforward_crypto.py` (`make_model`) and are not searched.

## Protocol
- Data: Binance spot 1 h candles (from 2017-08), USD-M funding (from 2019/2020), open interest (BTC from 2020-09, ETH from 2021-12).
- Features at a bar use only data stamped at or before that bar's close (funding and OI: at least 5 minutes before it).
- Label: 1 when the h-hour log return, entered one hour after the signal, exceeds a 0.2% round trip.
- Training: expanding window, every 4th hourly row, refit every 30 days, embargo of h+2 hours.
- Test window: 2022-01-01 to the last complete day in the data. All 12 configs use the same rows and window.
- Decisions: once a day at 00:00 UTC. Orders fill at the 01:00 UTC close.
- Position: long when predicted probability exceeds the training base rate, else cash. Spot only, no leverage, no shorting.
- Portfolio: 50% per asset when long, rebalanced daily, cost charged on the traded share including drift. Cash earns 0.
- Costs: 0.1% per side, and 2x (0.2%).

## Baselines (same cost model, same decision times)
Buy and hold 50/50; close above 200-day SMA; close above 200-hour SMA.

## Null
Circular shift of the daily signal, the same offset for both assets, every offset from 30 to N-30 days.
p = (1 + shifts with Sharpe >= real) / (1 + shifts).

## Gate: a config passes only if all hold
1. CAGR > 0 and Sharpe > 0 at 2x costs.
2. p < 0.05/12 = 0.00417 at 1x costs and at 2x costs.
3. Sharpe at 2x costs above buy-and-hold Sharpe at 2x costs. (Stricter than the CLAUDE.md gate.)

A pass earns shadow paper trading only. It does not earn real money.

## Reported for information, never used to pass a config
Out-of-sample AUC, Sharpe per calendar year, the Sharpe the null requires, price vs price+funding+OI differences.

## Known limits, stated in advance
- BTC and ETH were chosen knowing they survived and rose. Buy-and-hold and long-biased results are flattered.
- Roughly five test years and two highly correlated assets: only a large edge is detectable.
- The 12-way correction ignores earlier experiments on other markets.
- Drawdown is measured on daily marks, so intraday drawdown is understated.
- Fills at the hourly close with a flat cost; no order book, outage or exchange-risk model.
