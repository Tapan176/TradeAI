'use strict';
// Your own paper trades: the money maths with a fixed clock, then the real server taking orders against a stand-in Upstox.
// node test/manual_test.js
const http = require('http'), zlib = require('zlib'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { spawn } = require('child_process');
const M = require('../lab/manual.js'), ROOT = path.join(__dirname, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const near = (a, b, what, tol) => assert.ok(Math.abs(a - b) <= (tol || 1e-6), what + ': ' + a + ' vs ' + b);
const ist = s => Date.parse(s + '+05:30'), NOW = ist('2026-11-30T11:00:00');   // a Monday
const q = (ltp, now, bid, ask) => ({ ltp, bid: bid == null ? ltp - 0.5 : bid, ask: ask == null ? ltp + 0.5 : ask, ltt: now - 1000, at: now });
const CALL = { key: 'NSE_FO|C', sym: 'NIFTY 26000 CE', seg: 'NSE_FO', kind: 'CE', units: 65, tick: 0.05, expiry: '2026-12-01', strike: 26000, underKey: 'NSE_INDEX|Nifty 50' };
const GOLD = { key: 'MCX_FO|G', sym: 'GOLD FUT', seg: 'MCX_FO', kind: 'FUT', units: 100, tick: 1, expiry: '2026-12-04', strike: 0, underKey: 'MCX_COM|1' };
const SHARE = { key: 'NSE_EQ|R', sym: 'RELIANCE', seg: 'NSE_EQ', kind: 'EQ', units: 1, tick: 0.05, expiry: null, strike: 0, underKey: null };

{ // market hours by segment
  assert.ok(M.marketOpen('NSE_FO', NOW)); assert.ok(!M.marketOpen('NSE_FO', ist('2026-11-30T15:31:00'))); assert.ok(M.marketOpen('MCX_FO', ist('2026-11-30T23:40:00')), 'MCX runs to 23:55 in winter'); assert.ok(!M.marketOpen('MCX_FO', ist('2026-07-06T23:40:00')), 'and to 23:30 in summer'); assert.ok(!M.marketOpen('NSE_EQ', ist('2026-11-29T11:00:00')), 'Sunday');
}
{ // buying an option: fill at the ask, exact P&L, stop closes at the bid
  const a = M.create({ startBalance: 100000 }), r = a.open({ side: 'BUY', lots: 2, stop: 80, target: 150, tag: 'test', why: 'because' }, CALL, q(100, NOW), 26010, NOW);
  assert.ok(r.ok, r.error); near(r.p.entry, 100.5, 'filled at the ask'); near(r.p.margin, 100.5 * 130, 'premium paid');
  const fee = M.charges(CALL, 1, 100.5, 2); assert.ok(fee > 23.6 && fee < 40, 'charges ' + fee); near(a.metrics().equity, 100000 + (100 - 100.5) * 130 - fee, 'marked at the last price');
  near(a.metrics().cash, a.metrics().equity - 100.5 * 130, 'free money');
  a.tick({ [CALL.key]: q(95, NOW + 1000) }, NOW + 1000); assert.strictEqual(a.state.positions.length, 1, 'above the stop');
  a.tick({ [CALL.key]: q(79, NOW + 2000, 78.2, 79.4) }, NOW + 2000); assert.strictEqual(a.state.positions.length, 0, 'stopped');
  const t = a.state.trades[0], exitFee = M.charges(CALL, -1, 78.2, 2); near(t.exit, 78.2, 'a gap fills at the bid, not at the stop'); near(t.pnl, (78.2 - 100.5) * 130 - fee - exitFee, 'net P&L'); near(t.r, t.pnl / ((100.5 - 80) * 130), 'R against the first stop');
  near(a.metrics().equity, 100000 + t.pnl, 'account matches the trade'); assert.strictEqual(a.byTag()[0].tag, 'test'); assert.strictEqual(t.reason, 'Stop-loss');
}
{ // selling an option: margin on the underlying, profit when it falls; moving the stop keeps R on the first risk
  const a = M.create({ startBalance: 500000 }), r = a.open({ side: 'SELL', lots: 1, stop: 130 }, CALL, q(100, NOW), 26000, NOW);
  assert.ok(r.ok, r.error); near(r.p.entry, 99.5, 'sold at the bid'); near(r.p.margin, 0.12 * 26000 * 65 + 99.5 * 65, 'index option margin');
  assert.ok(!a.update(r.p.id, { stop: 90 }).ok, 'a stop on the wrong side is refused'); assert.ok(a.update(r.p.id, { stop: 110, why: 'trail' }).ok);
  a.tick({ [CALL.key]: q(60, NOW + 1000) }, NOW + 1000); near(a.metrics().unrealized, (99.5 - 60) * 65 - r.p.entryFee, 'short gains as it falls');
  const x = a.exitAt(r.p.id, q(60, NOW + 2000), null, NOW + 2000); assert.ok(x.ok, x.error); near(x.trade.exit, 60.5, 'bought back at the ask'); near(x.trade.riskAmt, (130 - 99.5) * 65, 'risk of the first stop');
}
{ // commodity lot value uses the multiplier; shorts allowed
  const a = M.create({ startBalance: 5000000 }), r = a.open({ side: 'SELL', lots: 1 }, GOLD, q(124000, NOW, 123999, 124001), null, NOW); assert.ok(r.ok, r.error);
  a.tick({ [GOLD.key]: q(123000, NOW + 1000) }, NOW + 1000); near(a.metrics().unrealized, 1000 * 100 - 1 * r.p.entryFee - 0, 'gold: 1000 rupees on one lot is 1 lakh', 100.01);
}
{ // refusals
  const a = M.create({ startBalance: 10000 }), no = (o, c, quote, now, why) => { const r = a.open(o, c, quote, null, now); assert.ok(!r.ok && why.test(r.error), String(r.error) + ' !~ ' + why); };
  no({ side: 'SELL', lots: 1 }, SHARE, q(100, NOW), NOW, /only be bought/); no({ side: 'BUY', lots: 1.5 }, SHARE, q(100, NOW), NOW, /whole number/); no({ side: 'HOLD', lots: 1 }, SHARE, q(100, NOW), NOW, /BUY or SELL/);
  no({ side: 'BUY', lots: 1 }, SHARE, q(100, NOW), ist('2026-11-30T20:00:00'), /closed/); no({ side: 'BUY', lots: 1 }, SHARE, { ltp: 100, bid: 0, ask: 0, ltt: NOW - 86400e3, at: NOW }, NOW, /no live price/);
  no({ side: 'BUY', lots: 1 }, SHARE, { ltp: 100, bid: 99, ask: 101, ltt: NOW, at: NOW - 600e3 }, NOW, /no live price/); no({ side: 'BUY', lots: 1, stop: 120 }, SHARE, q(100, NOW), NOW, /below/); no({ side: 'BUY', lots: 1000 }, SHARE, q(100, NOW), NOW, /not enough/);
  no({ side: 'BUY', lots: 1 }, Object.assign({}, CALL, { expiry: '2026-11-27' }), q(10, NOW), NOW, /expired/); assert.strictEqual(a.state.positions.length, 0);
}
{ // expiry: an option is settled against the underlying after the close, a stale price never triggers a stop
  const a = M.create({ startBalance: 100000 }), r = a.open({ side: 'BUY', lots: 1, stop: 50 }, CALL, q(100, NOW), 26010, NOW); assert.ok(r.ok);
  a.tick({ [CALL.key]: { ltp: 10, bid: 9, ask: 11, ltt: NOW - 3600e3, at: NOW + 1000 } }, NOW + 1000); assert.strictEqual(a.state.positions.length, 1, 'an old trade price does not stop you out');
  const close = ist('2026-12-01T15:40:00'); a.tick({ [CALL.underKey]: { ltp: 26200, at: close } }, close);
  assert.strictEqual(a.state.positions.length, 0); near(a.state.trades[0].exit, 200, 'intrinsic value'); assert.ok(/Expired/.test(a.state.trades[0].reason));
  const again = M.create({ state: JSON.parse(JSON.stringify(a.state)) }); near(again.metrics().equity, a.metrics().equity, 'a restored account is the same');
}
{ // limit orders: marketable fills at the market; a waiting one holds money and fills at its limit
  const buy = (a, extra, quote, now) => a.open(Object.assign({ side: 'BUY', lots: 1, type: 'LIMIT' }, extra), SHARE, quote, null, now || NOW);
  const a = M.create({ startBalance: 100000 });
  assert.ok(!buy(a, {}, q(100, NOW)).ok && !buy(a, { limit: -1 }, q(100, NOW)).ok && !buy(a, { limit: 'x' }, q(100, NOW)).ok, 'no price, no order (never a silent market order)');
  assert.ok(!a.open({ side: 'BUY', lots: 1, type: 'STOP' }, SHARE, q(100, NOW), null, NOW).ok, 'unknown type refused');
  near(buy(a, { limit: 105 }, q(100, NOW)).p.entry, 100.5, 'marketable: filled at the ask, better than the limit');
  assert.ok(/limit price/.test(buy(a, { limit: 90, stop: 95 }, q(100, NOW)).error), 'stop is checked against the limit');
  const before = a.metrics().cash, w = buy(a, { limit: 90, lots: 10, stop: 80 }, q(100, NOW));
  assert.ok(w.ok && w.order && a.state.positions.length === 1 && a.state.orders.length === 1, JSON.stringify(w));
  near(a.metrics().cash, before - w.order.reserve, 'money held'); near(a.metrics().reserved, w.order.reserve, 'reported');
  assert.deepStrictEqual(a.keys(), [SHARE.key], 'the price of a waiting order is fetched');
  const at = (ltp, t, bid, ask, ltt) => ({ [SHARE.key]: { ltp, bid, ask, ltt: ltt || NOW + t - 100, at: NOW + t } });
  a.tick(at(95, 1000, 94.5, 95.5), NOW + 1000); assert.strictEqual(a.state.orders.length, 1, 'above the limit: waits');
  a.tick(at(90, 2000, 89.5, 90.5), NOW + 2000); assert.strictEqual(a.state.orders.length, 1, 'a trade AT the limit is not enough');
  a.tick(at(85, 3000, 84.5, 105, NOW - 60e3), NOW + 3000); assert.strictEqual(a.state.orders.length, 1, 'a trade from before the order cannot fill it');
  assert.ok(a.tick(at(89, 4000, 88.5, 89.5), NOW + 4000)); const p = a.state.positions[1]; near(p.entry, 90, 'filled at the limit'); assert.strictEqual(p.id, w.order.id); assert.strictEqual(p.stop, 80);
  assert.strictEqual(a.state.orders.length, 0); near(a.metrics().reserved, 0, 'nothing held after the fill');
  const g = buy(a, { limit: 80, stop: 75 }, q(100, NOW)); assert.ok(g.ok);
  a.tick(at(70, 5000, 69.5, 70.5), NOW + 5000); const t = a.state.trades[a.state.trades.length - 1]; assert.ok(t.id === g.order.id && t.entry === 80 && t.exit === 69.5 && t.reason === 'Stop-loss', 'a gap through the limit and the stop: ' + JSON.stringify(t));
  const c = buy(a, { limit: 60 }, q(100, NOW)); assert.ok(a.cancel(c.order.id).ok && !a.cancel(c.order.id).ok && a.state.orders.length === 0);
  const d = buy(a, { limit: 60 }, q(100, NOW)); assert.ok(d.ok);
  const saved = M.create({ state: JSON.parse(JSON.stringify(a.state)) }); assert.strictEqual(saved.state.orders.length, 1, 'waiting orders survive a restart');
  assert.ok(saved.tick({}, ist('2026-11-30T15:31:00'))); assert.strictEqual(saved.state.orders.length, 0, 'day order expires at the close');
  assert.ok(a.tick(at(50, 86400e3 + 10, 49.5, 50.5), NOW + 86400e3 + 10)); assert.ok(!a.state.positions.some(x => x.id === d.order.id), 'and never fills the next day');
  const old = M.create({ state: { kind: 'manual', cfg: { startBalance: 1000 }, positions: [], trades: [], log: [], equity: [], nextId: 1, peak: 1000, maxDD: 0, eqAt: 0 } }); assert.deepStrictEqual(old.state.orders, [], 'account saved before limit orders');
}
{ // a sell limit waits above the market; with no live quote a limit order can still be left waiting
  const a = M.create({ startBalance: 500000 }), r = a.open({ side: 'SELL', lots: 1, type: 'LIMIT', limit: 120 }, CALL, null, 26000, NOW);
  assert.ok(r.ok && r.order, JSON.stringify(r));
  a.tick({ [CALL.key]: { ltp: 121, bid: 119, ask: 122, ltt: NOW + 500, at: NOW + 1000 } }, NOW + 1000); near(a.state.positions[0].entry, 120, 'a later trade beyond the limit fills it');
}

/* the real server */
const day = n => Date.now() + n * 86400e3, price = { 'NSE_FO|50': 100, 'NSE_INDEX|Nifty 50': 26000 };
const NSE = [{ segment: 'NSE_INDEX', name: 'Nifty 50', trading_symbol: 'NIFTY', instrument_key: 'NSE_INDEX|Nifty 50', instrument_type: 'INDEX' },
  { segment: 'NSE_FO', instrument_type: 'CE', name: 'NIFTY', underlying_symbol: 'NIFTY', underlying_key: 'NSE_INDEX|Nifty 50', trading_symbol: 'NIFTY 26000 CE SOON', instrument_key: 'NSE_FO|50', expiry: day(9), strike_price: 26000, lot_size: 65, qty_multiplier: 1, tick_size: 5 }];
const fake = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), send = (j, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
  if (u.pathname.endsWith('NSE.json.gz')) return res.end(zlib.gzipSync(JSON.stringify(NSE)));
  if (u.pathname.endsWith('.json.gz')) return res.end(zlib.gzipSync('[]'));
  if (u.pathname === '/v2/market-quote/quotes') return send({ status: 'success', data: Object.fromEntries(u.searchParams.get('instrument_key').split(',').filter(k => price[k]).map(k => [k.replace('|', ':'), { instrument_token: k, last_price: price[k], net_change: 1, last_trade_time: String(Date.now()), depth: { buy: [{ price: price[k] - 0.5 }], sell: [{ price: price[k] + 0.5 }] } }])) });
  send({ status: 'error' }, 404);
});
(async () => {
  await new Promise(r => fake.listen(0, '127.0.0.1', r));
  const API = 'http://127.0.0.1:' + fake.address().port, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pbman-')), block = path.join(dir, 'block.js');
  fs.writeFileSync(block, `const real = globalThis.fetch; globalThis.fetch = (u, o) => String(u).startsWith('http://127.0.0.1') ? real(u, o) : Promise.reject(new Error('blocked in test'));
for (const m of ['https']) { const x = require(m); for (const f of ['request', 'get']) x[f] = () => { throw new Error('blocked in test'); }; }
globalThis.WebSocket = undefined;`);
  const port = +process.env.TEST_PORT || 3300 + Math.floor(Math.random() * 90), env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: String(port), DATA_DIR: path.join(dir, 'disk'), SLOTS: 'none', BACKTEST: 'off', LAB: 'off', ADMIN_TOKEN: 'man-admin',
    UPSTOX_TOKEN: 'man-token', UPSTOX_API: API, UPSTOX_ASSETS: API, UPSTOX_GAP_MS: '1', FORCE_MARKET_OPEN: '1', MANUAL_POLL_MS: '500', VAULT_TRADE_SEC: '1' };
  let child, log = ''; const start = () => { child = spawn(process.execPath, ['-r', block, 'server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] }); child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; }); };
  const B = 'http://127.0.0.1:' + port, j = async p => (await fetch(B + p)).json();
  const post = async (p, body, token) => { const r = await fetch(B + p, { method: 'POST', headers: token === null ? {} : { 'x-admin-token': token || 'man-admin' }, body: JSON.stringify(body) }); return [r.status, await r.json()]; };
  const until = async (f, what) => { for (let i = 0; i < 60; i++) { try { if (await f()) return; } catch (e) { } await sleep(500); } throw new Error('timed out: ' + what + '\n' + log.slice(-1500)); };
  const me = async () => (await j('/api/funds')).books.find(x => x.slot === 'manual');
  try {
    start();
    await until(async () => (await me()).ready && !(await j('/api/manual/quote?key=' + encodeURIComponent('NSE_FO|50'))).error, 'manual account and contract list');
    const quote = await j('/api/manual/quote?key=' + encodeURIComponent('NSE_FO|50') + '&lots=2');
    assert.ok(quote.contract.units === 65 && quote.quote.ask === 100.5 && quote.buy.price === 100.5 && quote.underPrice === 26000 && quote.marketOpen, JSON.stringify(quote));
    assert.strictEqual((await fetch(B + '/api/manual/quote?key=' + encodeURIComponent('NSE_INDEX|Nifty 50'))).status, 404, 'an index cannot be traded');
    assert.strictEqual((await post('/api/manual/order', { key: 'NSE_FO|50', side: 'BUY', lots: 1 }, null))[0], 401, 'no token, no order'); assert.strictEqual((await post('/api/manual/order', { key: 'NSE_FO|50', side: 'BUY', lots: 1 }, 'wrong'))[0], 401);
    assert.strictEqual((await me()).open, 0);
    const [st, o] = await post('/api/manual/order', { key: 'NSE_FO|50', side: 'BUY', lots: 2, stop: 70, target: 120, tag: 'orb', why: 'opening range' }); assert.strictEqual(st, 200, JSON.stringify(o)); near(o.trade.entry, 100.5, 'entry');
    let led = await j('/api/ledger'); const open = led.open.find(t => t.acct === 'manual'); assert.ok(open && open.manual && open.chart === 'NSE_FO|50' && open.why === 'opening range' && open.lotSize === 65 && !open.cantExit && led.accounts.find(a => a.id === 'manual').kind === 'mine', JSON.stringify(open));
    assert.strictEqual((await post('/api/manual/update', { id: o.trade.id, stop: 90, target: 130 }))[0], 200); assert.strictEqual((await post('/api/manual/update', { id: o.trade.id, stop: 500 }))[0], 400);
    price['NSE_FO|50'] = 110; await until(async () => (await me()).unrealized > 1000, 'marked to the new price');
    child.kill('SIGKILL'); await sleep(500); start();                                       // a restart keeps the trade
    await until(async () => (await me()).open === 1, 'open trade restored after a restart');
    price['NSE_FO|50'] = 131; await until(async () => (await me()).open === 0, 'target reached');
    const acct = await j('/api/acct?slot=manual'); assert.ok(acct.trades[0].reason === 'Target' && acct.byTag[0].tag === 'orb' && acct.metrics.trades === 1 && acct.edit.editable && acct.edit.values.maxInvestedPct === undefined, JSON.stringify([acct.trades[0], acct.byTag]));
    const [s2, o2] = await post('/api/manual/order', { key: 'NSE_FO|50', side: 'SELL', lots: 1 }); assert.ok(s2 === 409 && /not enough/.test(o2.error), 'short margin larger than the account: ' + JSON.stringify(o2));
    const [, o3] = await post('/api/manual/order', { key: 'NSE_FO|50', side: 'BUY', lots: 1 }); await until(async () => (await post('/api/trade/close', { key: 'book:manual:' + o3.trade.id }))[0] === 200, 'exit by hand');
    led = await j('/api/ledger'); assert.strictEqual(led.closed.filter(t => t.acct === 'manual').length, 2);
    assert.strictEqual((await post('/api/funds/set', { slot: 'manual', startBalance: 500000 }))[0], 200); assert.strictEqual((await me()).start, 500000);
    // limit orders through the server
    price['NSE_FO|50'] = 100; await sleep(4500);   // let the short quote cache pass
    const lq = await j('/api/manual/quote?key=' + encodeURIComponent('NSE_FO|50') + '&limit=90'); assert.ok(lq.limit === 90 && lq.buy.resting && lq.buy.price === 90 && !lq.sell.resting && lq.sell.price === 99.5, JSON.stringify(lq));
    assert.strictEqual((await post('/api/manual/order', { key: 'NSE_FO|50', side: 'BUY', lots: 1, type: 'LIMIT', limit: '' }))[0], 409, 'empty limit refused');
    const [s4, o4] = await post('/api/manual/order', { key: 'NSE_FO|50', side: 'BUY', lots: 1, type: 'LIMIT', limit: 90 }); assert.ok(s4 === 200 && o4.order && !o4.trade, JSON.stringify(o4));
    led = await j('/api/ledger'); assert.ok(led.orders.length === 1 && led.orders[0].limit === 90 && (await j('/api/acct?slot=manual')).orders.length === 1 && (await me()).open === 0);
    assert.strictEqual((await post('/api/manual/cancel', { id: o4.order.id }, null))[0], 401);
    child.kill('SIGKILL'); await sleep(500); start();
    await until(async () => (await j('/api/ledger')).orders.length === 1, 'waiting order restored after a restart');
    price['NSE_FO|50'] = 85; await until(async () => (await me()).open === 1, 'limit order filled by the server');
    led = await j('/api/ledger'); assert.ok(led.orders.length === 0 && led.open.find(t => t.acct === 'manual').entry === 90, JSON.stringify(led.open));
    const [, o5] = await post('/api/manual/order', { key: 'NSE_FO|50', side: 'BUY', lots: 1, type: 'LIMIT', limit: 40 });
    assert.strictEqual((await post('/api/manual/cancel', { id: o5.order.id }))[0], 200); assert.strictEqual((await post('/api/manual/cancel', { id: o5.order.id }))[0], 404); assert.strictEqual((await j('/api/ledger')).orders.length, 0);
    assert.ok(!log.includes('man-token'), 'token never logged'); console.log('manual trading checks passed');
    if (process.env.KEEP_MS) { await post('/api/manual/order', { key: 'NSE_FO|50', side: 'BUY', lots: 1, stop: 90, tag: 'view' }); await sleep(+process.env.KEEP_MS); }
  } finally { child && child.kill('SIGKILL'); fake.close(); await sleep(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
})().catch(e => { console.error(e.message); process.exit(1); });
