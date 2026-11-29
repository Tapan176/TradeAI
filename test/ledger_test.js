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
console.log('ledger and return checks passed');
