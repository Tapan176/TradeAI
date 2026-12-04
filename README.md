# PaperBot v3 — always-on paper-trading server + installable dashboard

Zero dependencies (Node >= 18). **Paper money only. No profit guarantee.**

## What runs 24/7 on the server (even when no page is open)
| Slot | What it trades | When |
|---|---|---|
| `fno` | **Index futures + options** (NIFTY, BANKNIFTY): futures trend long/short, bull-call / bear-put spreads, iron condor, long call/put. Live NSE option chain when reachable, else modeled (Black-Scholes from live spot + India VIX). Lots: Nifty 65, Bank Nifty 30. | Mon–Fri 09:15–15:30 IST |
| `instocks` | ~70 NSE stocks (Nifty 50 + others), live Yahoo, ₹ | NSE hours |
| `gstocks` | ~85 US-listed stocks incl. global ADRs, live Yahoo, $ | NYSE/Nasdaq hours |
| `nse` | **24 NSE indices, LIVE from NSE's free public index feed** (no key; paper-trades index levels at the ~15:20 IST close) | Mon–Fri 09:15–15:30 IST |
| `india` | 6 NSE ETFs (Nifty 50, Junior, Bank, IT, PSU Bank, Gold), live Yahoo prices | Mon–Fri 09:15–15:30 IST |
| `crypto` | BTC/ETH/SOL… sim on live Coinbase (Kraken fallback) prices | 24/7 |
| `practice` | 24 NSE indices, real history replayed endlessly; learning carries across passes | 24/7 |

Learning is ON by default (`LEARNING=off` to disable). Closing the dashboard does NOT stop the bots; the browser demo mode (artifact) does stop, the server does not.

## Check the live feeds (do this first after deploy)
Open `https://<your-app>/api/feedtest` (also tests the NSE option chain and Yahoo stock quotes) — it calls NSE, Yahoo, Coinbase and Kraken once and shows ok/error for each. The `nse` slot needs only the NSE line to be ok; `india` needs Yahoo; `crypto` needs Coinbase or Kraken.

## Deploy on Render (free)
1. Push this folder to a GitHub repo. Render → New → Blueprint (uses `render.yaml`) or Web Service → Docker.
2. Env: set `SELF_URL` to your `https://<name>.onrender.com` (self-ping keeps it awake; free tier sleeps after ~15 min idle — also add a free UptimeRobot ping on `/healthz`).
3. State persistence: the free disk is ephemeral. Create a free Upstash Redis DB and set `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`; otherwise state resets on redeploy/restart.
4. `ADMIN_TOKEN` (auto-generated) protects pause/resume/close-all/reset (sent as `x-admin-token`).

## Install on Android home screen (PWA)
Open your Render `https://…onrender.com` URL in Chrome → ⋮ menu → **Install app** / **Add to Home screen**. It opens full-screen like an app.

## Desktop
`node server.js` then open http://localhost:3000, or use the standalone exe/launcher (see `desktop/`).

## Upstox (Indian market data, read-only)
Set UPSTOX_TOKEN (Analytics Token). Used for: live prices over the Upstox WebSocket (NSE books are marked to market and stops checked every 2 s while NSE is open), chart history (1m to 1d, NSE indices, stocks, futures, MCX futures), instrument search, the Option chain screen (price, OI, IV, greeks; NSE/BSE indices, stocks and MCX commodity options such as crude oil, gold, silver and their minis) and the F&O bot's chain. The bots do not trade MCX. Chart search covers every instrument in Upstox's NSE, BSE and MCX files (options need two words, e.g. NIFTY 26000 CE); scrolling a chart left loads older candles (minutes from 2022, daily from 2000). CHART_REQ_PER_MIN (90) caps chart calls to Upstox so viewers cannot use up the bots' quota. Needs Node 22 (the Dockerfile uses it); without WebSocket or token the older REST feeds are used. Status: GET /api/feeds (stream). US stocks are not on Upstox and stay on Yahoo. The India stock and ETF books take prices and warm-up history from Upstox (INDIA_POLL_MS 30000 for stocks); Yahoo is used only for what Upstox cannot answer, and a Yahoo price older than 20 minutes is ignored.

## Database (Postgres on Supabase, optional)
1. Run [db/schema.sql](db/schema.sql) once in the project (SQL editor).
2. In Render set SUPABASE_URL (the project URL) and SUPABASE_SERVICE_KEY (a secret key: server only, never in git, chat or a page).

Then every account is also backed up to Postgres, and Upstox history is copied in while NSE is closed: 1-minute candles from 2022 and daily candles from 2000 for the traded instruments (HISTORY_SYMS replaces the list, HISTORY_FROM_YEAR, HISTORY_MAX_MB 400, HISTORY_GAP_MS 4000). The backtester reads the stored history once it covers the span. Progress: GET /api/history/status.

## Your own paper trades
With UPSTOX_TOKEN set there is a separate account, "Your trades" (START_BALANCE_MANUAL 100000, editable on its page; MANUAL_ACCOUNT=off removes it). Tap a price in the Option chain, or "Trade" on a chart, to buy or sell a stock, future or option (NSE, BSE, MCX, NSE currency). Orders need the admin token and are accepted only while that market is open. A market order fills at the live ask (buy) or bid (sell). A limit order that is already reachable fills at once at that price; otherwise it holds the money and waits until the market closes (day order, cancel it on Trades or the account page), filling at its limit when the ask (buy) or bid (sell) reaches it or a later trade goes beyond it. A touch of the last price alone does not fill, and prices are checked every few seconds, so a very brief spike can be missed. Optional stop and target are checked every few seconds; expiring contracts are settled at their value against the underlying. Each trade keeps your tag and note, so results can be compared by idea. Charges and margins are estimates, not your broker's. This account is never mixed into the bots' totals.

## LLM
Two separate sets of settings:
- NVIDIA: NVIDIA_API_KEY (starts with nvapi-). Optional NVIDIA_MODELS (comma list; names NVIDIA does not offer are skipped) and NVIDIA_BASE_URL (default https://integrate.api.nvidia.com/v1). When this key is set, it is used.
- OpenRouter or another service: LLM_API_KEY, LLM_BASE_URL, LLM_MODELS, LLM_FALLBACK. Used only while NVIDIA_API_KEY is empty.
LLM_PAUSED, LLM_DAILY_CAP, LLM_RPM and LLM_TIMEOUT_MS apply to whichever is in use.

## Env vars
Exits: the AI Lab uses a 1.5×ATR stop and a 2.5×ATR target; the daily books exit on a wide trailing stop or their exit signal (their very distant placeholder target is shown as "no target"). LAB_TARGETS=off makes the AI Lab trail its stop with no target; EXIT_TARGETS=off removes target exits from the paper books. Every trade open/close pushes the account state to the vault within VAULT_TRADE_SEC (60) seconds, so a restart or deploy restores it.
FNO_UNDERLYINGS (default NIFTY,BANKNIFTY), START_BALANCE_FNO (default 100000; a running ₹50,000 F&O account is raised to ₹1,00,000 once, keeping its history; a Nifty futures lot needs about ₹5,00,000). Defaults apply to new or reset accounts; FRESH_START=off disables the one-time fresh start, INSTOCKS / GSTOCKS (comma lists of tickers), START_BALANCE_INSTOCKS (100000), START_BALANCE_GSTOCKS (1000), STOCKS_POLL_MS (300000), FORCE_EVAL=1 (testing only).
LIVE_WARM=on copies practice learning into the live bots (default off: after a full replay the learner had every trend arm in 'shadow', so a warm-started live bot sat in cash). NSE_POLL_MS (default 30000). FORCE_MARKET_OPEN=1 is for testing only.
PORT, ADMIN_TOKEN, DATA_DIR, UPSTASH_REDIS_REST_URL/TOKEN, SELF_URL, SLOTS, CRYPTO_FEED, GRANULARITY, POLL_MS, PRACTICE_BARS_PER_POLL, START_BALANCE_INDIA (100000), START_BALANCE_CRYPTO (500), START_BALANCE_MACRO (500), LAB_START_INR (50000), LAB_START_USD (500), LEARNING.

## Honest caveats
Live Yahoo/Coinbase/Kraken feeds were only mock-tested from the build sandbox. Backtests: trend-vote on Indian indices ≈ buy-and-hold returns with ~half the drawdown; learning ON lowered return (~7% vs ~10% CAGR) for lower drawdown. Winners were chosen after seeing data; indices aren't directly tradable.

## Charts and third-party code
Charts use TradingView Lightweight Charts 5.3.0 (Apache-2.0), vendored at `public/vendor/lightweight-charts.js` with its licence in `public/vendor/LICENSE-lightweight-charts.txt`. Copyright © TradingView, Inc. https://www.tradingview.com/ — the on-chart attribution logo and the footer link must stay.

## Strategy research
`research/factory.js` (run with `PINE=1 node research/factory.js`) tests thousands of strategies plus hand-ported Pine-style ones on 24 NSE indices. Results: `research/factory_results.json`; the dashboard reads `server/replay/strategy_report.json`. `GET /api/strategies` lists what is in use, testing, rejected or available.

## Multi-market research (research/)
- `research/multi.js` – every strategy family on India indices/ETFs/gold, US indices/stocks, crude (results: `multi_results.json`). Needs the NSE CSVs in `data/idx` (not bundled) plus `data/global`.
- `research/indicator_tests.js` + `indicator_ref.py` – indicator audit vs the `ta` library and a no-lookahead test (results: `indicator_audit.json`).
- Slot `macro` = gold, silver, copper, crude, natgas, USD/INR, FX pairs, dollar index, global indices (Yahoo daily bars; edit with env `MACRO`).


## AI Lab (v4)

Four paper bots trade the same live 15-minute data with identical fees and risk, so they can be compared fairly, **separately for India and crypto**:

| Bot | What it does |
|---|---|
| A Rule | EMA20/50 + ADX + RSI trend rule with ATR stops. The benchmark. |
| B LLM-only | An LLM reads an anonymised indicator snapshot and decides; code sets size and enforces stops. |
| C Hybrid + memory | Takes only rule signals; the LLM may veto or shrink size; reflects on each closed trade and writes market-scoped lessons. |
| C0 Hybrid control | Same as C with memory off, to prove whether learning helps. |
| D Telegram | Follows a public channel (`t.me/s/<channel>`) or pasted calls, scores each call conservatively on live prices. |

Environment variables (set in Render -> Environment):

- `NVIDIA_API_KEY` or `LLM_API_KEY` (one is required for B, C, C0): see the LLM section above.
- `VAULT_REPO` (`owner/name`) and `VAULT_TOKEN` (fine-grained PAT, Contents read/write on that one private repo): bot writes Obsidian-ready notes under `Bot/` and restores its state from there after restarts.
- `TG_CHANNEL`: public channel username. Calls posted after the bot starts are tracked; old posts are ignored.
- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (optional): survives restarts without waiting for the vault.
- Tuning: `LAB_SYMS`, `LAB_RISK_PCT` (0.5), `LAB_MIN_CONF` (0.6), `LESSON_MIN_N` (20), `SAVE_MS` (120000), `VAULT_FLUSH_MIN` (15), `VAULT_STATE_MIN` (150).

Notes: LLM decisions cannot be back-tested (the model may have seen the history), so only forward paper results count; expect to need about 100+ trades per bot per market before comparing. Telegram data is used only at inference time. Free Render sleeps after 15 min idle unless `SELF_URL` is set; Starter ($7/mo) is the true 24x7 option.

## Free live India data + backtests
- `UPSTOX_TOKEN`: free Upstox **Analytics Token** (Developer Apps → Analytics tab; read-only, valid 1 year). Enables live NSE indices, F&O option chain and 2+ years of 15-minute history for backtests. NSE blocks cloud IPs, so without it India indices/F&O stay idle.
- `LAB_MAX_COST_R` (e.g. `0.25`): skip entries whose round-trip fees+slippage exceed that fraction of the stop distance.
- Backtests: open the **Backtest** tab or `GET /api/backtest`; they start ~2.5 min after boot and every 12 h. Tuning: `BT_SYMS_IN`, `BT_SYMS_CRYPTO`, `BT_DAYS_UPSTOX`, `BT_CRYPTO_DAYS`. `YAHOO_GAP_MS` paces Yahoo requests.
