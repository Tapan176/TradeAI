'use strict';
// Checks the AI Lab return figure and trade records.  node test/ledger_test.js
const assert = require('assert');
const P = require('../lab/paper.js');
const near = (a, b, what, tol) => assert.ok(Math.abs(a - b) <= (tol || 1e-9), what + ': ' + a + ' vs ' + b);
const mk = () => P.newBot('A', 'Rule bot', '');
const meta = { book: 'IN', name: 'X' };
P.CFG.start.IN = 100000; P.CFG.riskPct = 0.005; P.CFG.maxNotional = 1;

// 1. one losing trade at the large size, then the start amount is cut by ten
const b = mk();
const p = P.open(b, { sym: 'X', meta, side: 1, price: 1000, stopDist: 10, targetDist: 20, t: 1000 });
const t = P.close(b, p, 990, 2000, 'stop');
const before = P.performance(b, 'IN').ret;
near(before, t.pnl / 100000, 'return on the account it was traded on');
assert.strictEqual(t.eq0, 100000, 'trade remembers the account size');
P.CFG.start.IN = 10000;
near(P.performance(b, 'IN').ret, before, 'changing the start amount must not change the return');
const m = P.metrics(b).books.IN;
near(m.pnlPct, Math.round(before * 1e4) / 1e4, 'metrics report the time-weighted return');
near(m.simplePct, Math.round((P.equity(b, 'IN') / 10000 - 1) * 1e4) / 1e4, 'money/start is still available');
assert.ok(Math.abs(m.simplePct) > 5 * Math.abs(m.pnlPct), 'the old figure was many times larger');

// 2. trades saved before eq0 existed are estimated from the sizing rule: risk-limited and size-capped cases
P.CFG.start.IN = 100000;
for (const stopDist of [10, 1]) {          // 10: risk decides the size; 1: the notional cap decides it
  const c = mk(), q = P.open(c, { sym: 'X', meta, side: 1, price: 1000, stopDist, targetDist: 20, t: 1000 }), u = P.close(c, q, 1005, 2000, 'x');
  const legacy = Object.assign({}, u); delete legacy.eq0; delete legacy.riskAmt; delete legacy.sizeMult;
  near(P.sizedFrom(legacy), 100000, 'estimated account size, stop ' + stopDist, 100);
}

// 3. compounding and drawdown; no trades; open position counted
const d = mk(); assert.deepStrictEqual(P.performance(d, 'IN'), { ret: 0, maxDD: 0 });
d.trades.push({ book: 'IN', closeT: 1, pnl: 1000, eq0: 100000 }, { book: 'IN', closeT: 2, pnl: -2020, eq0: 101000 }, { book: 'CRYPTO', closeT: 3, pnl: 50, eq0: 100 });
near(P.performance(d, 'IN').ret, 1.01 * 0.98 - 1, 'compounded'); near(P.performance(d, 'IN').maxDD, 0.02, 'drawdown from the peak');
near(P.performance(d, 'CRYPTO').ret, 0.5, 'books are separate');
d.pos.push({ book: 'IN', sym: 'X', side: -1, qty: 10, entry: 100, last: 90, feeIn: 0, eq0: 10000 });
near(P.performance(d, 'IN').ret, 1.01 * 0.98 * 1.01 - 1, 'open short in profit');

// 4. the paper-book engine keeps the entry reason and levels, and logs its own currency
const PB = require('../engine.js');
const mkbot = cur => PB.createBot({ seed: 5, cfg: { currency: cur, startBalance: 100000, adaptive: false, warmupCandles: 260 } });
const rupee = mkbot('₹'), dollar = mkbot('$');          // creating the second used to switch the first one's symbol
for (let i = 0; i < 6000; i++) { rupee.step(1); dollar.step(1); if (rupee.state.trades.length > 3) break; }
const tr = rupee.state.trades[rupee.state.trades.length - 1];
assert.ok(tr, 'the engine traded'); assert.ok(typeof tr.why === 'string' && tr.why.length > 5, 'entry reason kept: ' + tr.why);
assert.ok(tr.stop > 0 && tr.stop < tr.entry && tr.tp > tr.entry, 'entry levels kept');
const money = rupee.state.log.filter(l => /fee|PnL/.test(l.msg)).map(l => l.msg);
assert.ok(money.length && money.every(s => s.includes('₹') && !s.includes('$')), 'rupee book logs rupees: ' + money.find(s => s.includes('$')));
// 5. manual exit of one trade: money settles, nothing is learned, no second exit
const m1 = PB.createBot({ seed: 11, cfg: { currency: '₹', startBalance: 100000, adaptive: true, warmupCandles: 260, maxConsecLosses: 1 } });
for (let i = 0; i < 8000 && !m1.state.positions.length; i++) m1.step(1);
assert.ok(m1.state.positions.length, 'a position to close');
const pos = m1.state.positions[0], others = m1.state.positions.length - 1, cash = m1.state.cash, learnBefore = JSON.stringify(m1.exportLearn()), pause = m1.state.pauseUntil, streak = m1.state.consecLosses;
m1.state.symbols[pos.symbol].price = pos.entry * 0.97;              // force a loss: it must not count as a strategy loss
const done = m1.closeOne(pos.id);
assert.strictEqual(done.reason, 'Manual exit'); assert.strictEqual(done.manual, true); assert.strictEqual(m1.state.positions.length, others);
near(m1.state.cash, cash + pos.qty * done.exit * (1 - m1.state.cfg.feeRate), 'cash returned net of the fee', 1e-6);
near(done.pnl, pos.qty * done.exit * (1 - m1.state.cfg.feeRate) - pos.cost, 'profit and loss', 1e-6);
assert.strictEqual(JSON.stringify(m1.exportLearn()), learnBefore, 'learner untouched'); assert.strictEqual(m1.state.pauseUntil, pause, 'no loss pause'); assert.strictEqual(m1.state.consecLosses, streak);
assert.strictEqual(m1.closeOne(pos.id), null, 'cannot close twice'); assert.strictEqual(m1.closeOne(999999), null);
assert.strictEqual(m1.snapshot().positions.filter(p => p.id === pos.id).length, 0);
// placeholder targets are flagged, real ones are not
const ph = PB.createBot({ seed: 2, cfg: Object.assign({}, PB.PRESETS.indices, { symbols: [{ id: 'A', price: 100, vol: 0.01 }] }) });
ph.state.positions.push({ id: 1, symbol: 'A', strategy: 'trendvote', qty: 1, entry: 100, cost: 100, stop: 92, stop0: 92, tp: 300, openCandle: 0 }, { id: 2, symbol: 'A', strategy: 'trend', qty: 1, entry: 100, cost: 100, stop: 98, stop0: 98, tp: 103, openCandle: 0 });
assert.deepStrictEqual(ph.snapshot().positions.map(p => p.noTarget), [true, false]);
const FNO = require('../fno.js'), H = require('../replay/fno_hist.json'), len = H.NIFTY.length, hist = { NIFTY: H.NIFTY.slice(0, len - 40), BANKNIFTY: H.BANKNIFTY.slice(0, len - 40) };
const f = FNO.create({ quiet: true, cfg: { adaptive: true, underlyings: ['NIFTY', 'BANKNIFTY'], startBalance: 1000000 }, history: hist, vixHist: H.VIX.slice(0, len - 40).map(x => x.c), date: H.NIFTY[len - 41].d });
for (let i = len - 40; i < len && !f.state.positions.length; i++) f.step({ date: H.NIFTY[i].d, spot: { NIFTY: H.NIFTY[i].c, BANKNIFTY: H.BANKNIFTY[i].c }, vix: H.VIX[i].c, newDay: true });
assert.ok(f.state.positions.length, 'an F&O position'); const fp = f.state.positions[0], arms = JSON.stringify(f.state.arms), eq = f.equity();
const ft = f.closeOne(fp.id); assert.strictEqual(ft.manual, true); assert.strictEqual(JSON.stringify(f.state.arms), arms, 'F&O learner untouched'); assert.ok(Math.abs(f.equity() - eq) < Math.abs(eq) * 0.02); assert.strictEqual(f.closeOne(fp.id), null);
// 6. AI Lab: targets are on by default; with LAB_TARGETS=off the stop trails finished bars and open trades that had a target lose it
assert.strictEqual(P.CFG.targets, true, 'targets are on unless LAB_TARGETS=off');
{ const z = mk(), zq = P.open(z, { sym: 'C', meta: { book: 'CRYPTO', name: 'C' }, side: 1, price: 1000, stopDist: 10, targetDist: 15, t: 900 }); assert.ok(Math.abs(zq.target - (zq.entry + 15)) < 1e-9, 'default trade has its target'); }
P.CFG.targets = false;
const crypto = { book: 'CRYPTO', name: 'C' }, bar = (i, o, h, l, c) => ({ t: 900 * i, o, h, l, c });
for (const side of [1, -1]) {
  const e = mk(), q = P.open(e, { sym: 'C', meta: crypto, side, price: 1000, stopDist: 10, targetDist: 15, t: 900 }), x = v => q.entry + side * v;   // x: price v points in the trade's favour
  assert.strictEqual(q.target, null);
  q.target = x(15);                                             // as saved by the old rule
  const B = (i, o, lo, hi, c) => bar(i, x(o), Math.max(x(lo), x(hi)), Math.min(x(lo), x(hi)), x(c));   // open, worst, best, close
  assert.strictEqual(P.manage(e, q, [B(2, 1, -2, 30, 25)], 900, 900 * 2 + 10), null, 'far beyond the old target: stays open');
  assert.strictEqual(q.target, null, 'old target dropped'); near(q.stop, x(-10), 'unfinished bar does not move the stop', 1e-6);
  assert.strictEqual(P.manage(e, q, [B(2, 1, -2, 30, 25)], 900, 900 * 3), null, 'its own low came before the stop moved');
  near(q.stop, x(20), 'stop follows 10 behind the best price', 1e-6);
  assert.strictEqual(P.manage(e, q, [B(3, 25, 22, 26, 24)], 900, 900 * 4), null); near(q.stop, x(20), 'stop never moves back', 1e-6);
  const out = P.manage(e, q, [B(4, 24, 15, 24, 18)], 900, 900 * 5);
  assert.ok(out && out.reason === 'trailing stop' && out.pnl > 0 && out.target === null, 'closed in profit on the trailing stop');
}
const g = mk(), gq = P.open(g, { sym: 'C', meta: crypto, side: 1, price: 1000, stopDist: 10, targetDist: 15, t: 900 });
assert.strictEqual(P.manage(g, gq, [bar(2, 999, 1000, 985, 986)], 900, 2700).reason, 'stop', 'untouched stop');
P.CFG.targets = true;
const h = mk(), hq = P.open(h, { sym: 'C', meta: crypto, side: 1, price: 1000, stopDist: 10, targetDist: 15, t: 900 });
assert.strictEqual(P.manage(h, hq, [bar(2, 1001, 1040, 1000, 1030)], 900, 2700).reason, 'target', 'with targets on the target exit works');
// 7. paper books with noTarget: no target exit, also for a trade saved with one; the trade record shows none
for (const noTarget of [false, true]) {
  const k = PB.createBot({ seed: 3, cfg: { currency: '$', startBalance: 1000, noTarget, symbols: [{ id: 'A', price: 100, vol: 0.0001 }] } });
  k.state.positions.push({ id: 1, symbol: 'A', strategy: 'breakout', qty: 1, entry: 90, cost: 90, entryFee: 0, stop: 80, stop0: 80, tp: 95, high: 90, atr0: 50, trail: 1.5, stopDist0: 10, openCandle: k.state.candleIdx });
  assert.strictEqual(k.snapshot().positions[0].tp, noTarget ? null : 95); assert.strictEqual(k.snapshot().positions[0].noTarget, noTarget);
  k.step(1);
  assert.strictEqual(k.state.trades.some(t => t.id === 1 && t.reason === 'Target hit'), !noTarget, 'target exit ' + (noTarget ? 'off' : 'on'));
  if (noTarget) { k.state.symbols.A.price = 70; const done2 = k.closeOne(1); assert.ok(!done2 || done2.tp === null); }
}
console.log('ledger, return, manual-exit and exit-rule checks passed');
