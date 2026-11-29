# Pre-registration: reachable profit targets for the daily trend books (written 2026-11-29, before the run)

Question: should the daily `trendvote` books get a reachable profit target (to free money sooner) instead of the placeholder
(200 ATR) that leaves exits to the trailing stop and the trend vote?

- Engine and data as in `test/exit_study.js` (24 NSE indices, daily closes, 0.05% fee + 0.05% slippage per side, and 2x).
- Variants: target at 3, 6, 10, 20 ATR above entry; baseline 200 ATR (live). Nothing else changes.
- Windows: 2013-2026, and the earlier 2008-12 to 2012-12 window. Learning off and on. 8 comparisons per variant.
- A target is recommended only if it earns a higher CAGR than the baseline in all 8 comparisons. Higher CAGR per unit of
  drawdown is reported, for information.
