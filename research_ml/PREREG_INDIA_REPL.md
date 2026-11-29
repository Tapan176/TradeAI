# Pre-registration: India replication on an independent copy of the data (written 2026-11-28, before any run on it)

## Data
Hugging Face `xxparthparekhxx/indian-stock-market-minute-data` (mirror of Upstox candles), daily, from 2012-01-01,
validated against and repaired from `replay/indices_replay.json` by `fetch_india.py`. No P/E, so `pe_z` is empty.

## A. ML walk-forward (replication, no new configs)
`walkforward.py` as published: logistic and LightGBM x 5 and 20 days, test from 2017-01-02, 0.1% and 0.2% per side.
Run twice: with the original null (own shift per index) and with the corrected null (one shift for all indices).
The corrected null is the one to quote. Gate: Sharpe > buy-and-hold is not required; p < 0.0125, positive at 2x costs.

## B. Exit study (replication)
`test/exit_study.js`, variants V0-V5 unchanged. Check: V0, learning off, 2013-26 was CAGR 10.4 / max drawdown 18.6.

## C. Exit study on earlier years (data not used by the original study)
Same variants on files starting 2007 (first usable trading day about 260 sessions later) up to 2012-12-31.
These years cannot be validated against the replay file. A variant is only worth shipping if it beats V0 on CAGR/drawdown
at 1x and 2x costs, with learning on and off, in this window AND in 2013-26.
