'use strict';
// Rule bot + trailing exits on 1m, 5m, 15m, 1h and 1d. Rules: research_ml/PREREG_INTERVALS.md (study A).
// Data: python -I research_ml/fetch_bars.py      Run: node --max-old-space-size=6144 test/interval_study.js
const fs = require('fs'), path = require('path');
const BT = require('../lab/backtest.js'), P = require('../lab/paper.js');
const DIR = path.join(__dirname, '../data/m1');
const BOOKS = { IN: ['^NSEI', '^NSEBANK', 'RELIANCE.NS', 'HDFCBANK.NS', 'ICICIBANK.NS', 'TCS.NS', 'INFY.NS', 'SBIN.NS'], CRYPTO: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD', 'DOGE-USD', 'ADA-USD', 'AVAX-USD', 'LINK-USD'] };
const TFS = [['1m', 60], ['5m', 300], ['15m', 900], ['1h', 3600], ['1d', 86400]];
const V = [
  ['X0 live 1.5/2.5', { stop: 1.5, tgt: 2.5 }], ['X1 trail 1.5', { stop: 1.5, tgt: 0, trail: 1.5 }], ['X2 trail 2', { stop: 2, tgt: 0, trail: 2 }],
  ['X3 trail 3', { stop: 3, tgt: 0, trail: 3 }], ['X4 BE+1R trail 1.5', { stop: 1.5, tgt: 0, trail: 1.5, trailAfter: 1 }], ['X5 tgt+BE trail 1', { stop: 1.5, tgt: 2.5, trail: 1, trailAfter: 1 }]];
const RUNS = [['gross', 0, 0.2], ['x1', 1, 0.2], ['x2', 2, 0.2], ['ungated', 1, 0]];   // [label, cost multiple, cost gate] (the gate is judged at live costs for 'gross')
const FEE0 = Object.assign({}, P.CFG.feeBps), SLIP0 = Object.assign({}, P.CFG.slipBps);
const day = t => new Date((t + 19800) * 1000).toISOString().slice(0, 10);
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
function load(name) {
  const buf = fs.readFileSync(path.join(DIR, name + '.bin')), a = new Float64Array(buf.buffer, buf.byteOffset, buf.length / 8), n = a.length / 6, out = new Array(n);
  for (let i = 0; i < n; i++) { const j = i * 6; out[i] = { t: a[j], o: a[j + 1], h: a[j + 2], l: a[j + 3], c: a[j + 4], v: a[j + 5] }; }
  return out;
}
function lowerBound(x, alpha, iters) {       // one-sided bootstrap lower bound of the mean, resampling days
  const n = x.length, out = new Float64Array(iters);
  for (let i = 0; i < iters; i++) { let s = 0; for (let j = 0; j < n; j++) s += x[Math.floor(rnd() * n)]; out[i] = s / n; }
  out.sort(); return out[Math.floor(iters * alpha)];
}
const only = (process.env.TFS || '').split(',').filter(Boolean);
const result = { meta: {}, rows: [] };
for (const [book, syms] of Object.entries(BOOKS)) {
  const acc = {}, calendar = new Set(); let first = Infinity, last = -Infinity;
  for (const sym of syms) {
    const t0 = Date.now(), m1 = load(sym); first = Math.min(first, m1[0].t); last = Math.max(last, m1[m1.length - 1].t);
    for (let i = 0; i < m1.length; i += 200) calendar.add(day(m1[i].t));
    for (const [tf, secs] of TFS) {
      if (only.length && !only.includes(tf)) continue;
      const cs = secs === 60 ? m1 : BT.aggregate(m1, book, secs), sr = BT.prep(cs, book, secs), sig = BT.signals(sr, 'rule');
      for (const [vn, cfg] of V) for (const [rn, mult, gate] of RUNS) {
        // 'gross' keeps the same trades the live cost gate would allow, but charges nothing
        P.CFG.feeBps[book] = FEE0[book] * mult; P.CFG.slipBps[book] = SLIP0[book] * mult;
        const g = rn === 'gross' ? 0 : rn === 'x2' ? gate * 2 : gate;
        const tr = BT.simulate(sr, sig, Object.assign({ gate: g, win: 'live', hold: 48, daily: secs === 86400 }, cfg));
        const k = tf + '|' + vn + '|' + rn, a = acc[k] || (acc[k] = { n: 0, w: 0, sum: 0, cost: 0, days: {} });
        for (const t of tr) { a.n++; if (t.r > 0) a.w++; a.sum += t.r; a.cost += t.costR; if (rn === 'x2' || rn === 'x1') { const d = day(t.t1); a.days[d] = (a.days[d] || 0) + t.r; } }
      }
      P.CFG.feeBps[book] = FEE0[book]; P.CFG.slipBps[book] = SLIP0[book];
    }
    console.log(book, sym, m1.length, 'minutes done in', Math.round((Date.now() - t0) / 1000) + 's');
  }
  const days = [...calendar].sort(), years = (last - first) / 86400 / 365.25;
  result.meta[book] = { symbols: syms.length, from: day(first), to: day(last), years: +years.toFixed(2) };
  for (const [tf] of TFS) {
    if (only.length && !only.includes(tf)) continue;
    const base = acc[tf + '|' + V[0][0] + '|x2'];
    for (const [vn] of V) {
      const g = r => acc[tf + '|' + vn + '|' + r], pick = a => ({ n: a.n, hit: a.n ? a.w / a.n : null, expR: a.n ? a.sum / a.n : null, rPerYear: a.sum / years, costR: a.n ? a.cost / a.n : null });
      const row = { book, tf, exit: vn, gross: pick(g('gross')), x1: pick(g('x1')), x2: pick(g('x2')), ungated: pick(g('ungated')), pass: false };
      const series = days.map(d => g('x2').days[d] || 0);
      if (row.x2.n >= 30 && row.x2.expR > 0) { row.dailyLower = lowerBound(series, 0.05 / 60, 40000); row.pass = row.dailyLower > 0; }
      if (vn !== V[0][0]) {
        const diff = days.map(d => (g('x2').days[d] || 0) - (base.days[d] || 0)), mean = diff.reduce((a, b) => a + b, 0) / diff.length;
        row.vsX0 = { meanDailyR: mean }; if (mean > 0) row.vsX0.lower = lowerBound(diff, 0.05 / 50, 20000);
        row.beatsX0 = !!(row.vsX0.lower > 0);
      }
      result.rows.push(row);
    }
  }
}
fs.writeFileSync(path.join(__dirname, '../research_ml/results_intervals.json'), JSON.stringify(result, null, 1));
const f = (x, d) => x == null ? '-' : (x >= 0 ? '+' : '') + x.toFixed(d);
for (const book of Object.keys(BOOKS)) {
  console.log('\n== ' + book + ' ' + result.meta[book].from + ' -> ' + result.meta[book].to + '   net R per trade (cost gate as live)');
  console.log('tf   exit                 trades(1x)  gross R   1x R    2x R   2x R/year | no-gate: trades, 1x R, cost per trade | beats X0  pass');
  for (const r of result.rows.filter(r => r.book === book))
    console.log(r.tf.padEnd(4), r.exit.padEnd(20), String(r.x1.n).padStart(8), f(r.gross.expR, 3).padStart(9), f(r.x1.expR, 3).padStart(7), f(r.x2.expR, 3).padStart(7), f(r.x2.rPerYear, 0).padStart(9), '|',
      String(r.ungated.n).padStart(8), f(r.ungated.expR, 3).padStart(7), (r.ungated.costR == null ? '-' : r.ungated.costR.toFixed(2) + 'R').padStart(7), '|', (r.beatsX0 === undefined ? ' -' : r.beatsX0 ? 'yes' : ' no').padStart(6), r.pass ? ' PASS' : ' fail');
}
const passed = result.rows.filter(r => r.pass);
console.log('\nVERDICT: ' + (passed.length ? 'passed: ' + passed.map(r => r.book + ' ' + r.tf + ' ' + r.exit).join('; ') : 'no interval and exit combination passed'));
console.log('trailing exits that beat the live exit: ' + (result.rows.filter(r => r.beatsX0).map(r => r.book + ' ' + r.tf + ' ' + r.exit).join('; ') || 'none'));
