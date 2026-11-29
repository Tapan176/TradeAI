'use strict';
// Reachable profit targets vs the live placeholder target for the daily index book. Rules: research_ml/PREREG_TARGETS.md
// Run: node test/target_study.js <targetATR> <main|holdout>   (writes one JSON line)
const path = require('path');
const tp = +process.argv[2], hold = process.argv[3] === 'holdout';
process.env.PB_IDX_DIR = path.join(__dirname, hold ? '../data/idx_hf_2007' : '../data/idx_hf');
const PB = require('../engine.js'), R = require('./research.js');
const U = R.build(), names = U.names, H = 260, at = d => U.dates.findIndex(x => x >= d);
const from = H, to = hold ? at('2013-01-01') : U.dates.length;
const out = [];
for (const adaptive of [false, true]) for (const cost of [1, 2]) {
  const hist = {}; names.forEach((n, k) => { hist[n] = U.C[k].slice(from - H, from).map(c => ({ o: c, h: c, l: c, c })); });
  const cfg = Object.assign({}, PB.PRESETS.indices, { symbols: names.map(id => ({ id, price: 1, vol: 0.01 })), enabled: ['trendvote'], adaptive, feeRate: 0.0005 * cost, slippage: 0.0005 * cost });
  const b = PB.createBot({ seed: 1, cfg, history: hist, now: () => 0 });
  b.STRATEGIES.trendvote.plan = Object.assign({}, b.STRATEGIES.trendvote.plan, { tpAtr: tp });
  for (let i = from; i < to; i++) { const cm = {}; names.forEach((n, k) => { const c = U.C[k][i]; cm[n] = { o: c, h: c, l: c, c }; }); b.stepCandle(cm); }
  const m = b.metrics(), yrs = (to - from) / 252, reasons = {};
  b.state.trades.forEach(t => { const k = t.reason.startsWith('Trend vote') ? 'vote flip' : t.reason; reasons[k] = (reasons[k] || 0) + 1; });
  out.push({ tp, w: hold ? 'pre-2013' : '2013-26', adaptive, cost, cagr: +((Math.pow(1 + m.totalPnlPct, 1 / yrs) - 1) * 100).toFixed(2), dd: +(m.maxDD * 100).toFixed(1), trades: m.trades, win: Math.round((m.winRate || 0) * 100), reasons });
}
console.log(JSON.stringify(out));
