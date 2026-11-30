'use strict';
// Upstox end to end against a fake exchange on this machine: instrument files, REST, and a WebSocket speaking protobuf.
// The real server must (1) stop out a position on a streamed tick, (2) search and chart Upstox instruments incl. MCX,
// (3) serve option chains with greeks (NSE, and MCX built from quotes), (4) show live prices, (5) search every instrument and page back through history.  node test/upstox_stream_test.js
const http = require('http'), crypto = require('crypto'), zlib = require('zlib'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), TOKEN = 'stream-test-token', sleep = ms => new Promise(r => setTimeout(r, ms));
const F = require('../lab/upstox-feed.js');

/* protobuf encoder (just enough for FeedResponse) */
const varint = n => { const o = []; do { let b = n % 128; n = Math.floor(n / 128); o.push(n ? b | 128 : b); } while (n); return Buffer.from(o); };
const tag = (f, w) => varint(f * 8 + w), V = (f, n) => Buffer.concat([tag(f, 0), varint(n)]);
const D = (f, x) => { const b = Buffer.alloc(8); b.writeDoubleLE(x); return Buffer.concat([tag(f, 1), b]); };
const L = (f, ...parts) => { const b = Buffer.concat(parts.map(p => typeof p === 'string' ? Buffer.from(p) : p)); return Buffer.concat([tag(f, 2), varint(b.length), b]); };
const ltpcMsg = (ltp, cp) => Buffer.concat([D(1, ltp), V(2, Date.now()), D(4, cp)]);
const feedResponse = (feeds, market) => Buffer.concat([V(1, market ? 2 : 1), ...Object.entries(feeds).map(([k, f]) => L(2, L(1, k), L(2, f))), V(3, Date.now()), market ? L(4, L(1, L(1, 'NSE_EQ'), V(2, 2))) : Buffer.alloc(0)]);

// decoder unit check: all three feed shapes
{
  const full = L(2, L(1, L(1, ltpcMsg(101.5, 100)), L(2, L(1, V(1, 10), D(2, 101.4), V(3, 12), D(4, 101.6))), L(3, D(1, 0.52), D(2, -3.1), D(3, 0.001), D(4, 7.5)), D(7, 12345), D(8, 0.14)));
  const index = L(2, L(2, L(1, ltpcMsg(26000, 25900)), L(2, L(1, L(1, '1d'), D(2, 25950), D(3, 26100), D(4, 25900), D(5, 26000)))));
  const d = F.decode(feedResponse({ 'A|full': full, 'B|index': index, 'C|ltpc': L(1, ltpcMsg(5, 4)) }));
  assert.strictEqual(d.feeds['A|full'].ltp, 101.5); assert.strictEqual(d.feeds['A|full'].bid, 101.4); assert.strictEqual(d.feeds['A|full'].ask, 101.6);
  assert.strictEqual(d.feeds['A|full'].delta, 0.52); assert.strictEqual(d.feeds['A|full'].oi, 12345); assert.strictEqual(d.feeds['A|full'].iv, 0.14);
  assert.strictEqual(d.feeds['B|index'].day.h, 26100); assert.strictEqual(d.feeds['C|ltpc'].cp, 4); assert.ok(d.feeds['C|ltpc'].ltt > 1e12);
  assert.strictEqual(F.decode(feedResponse({}, true)).markets.NSE_EQ, 'NORMAL_OPEN');
}

/* the fake exchange */
const day = ms => new Date(ms + 19800e3).toISOString().slice(0, 10), soon = n => Date.now() + n * 86400e3;
const NSE = [
  { segment: 'NSE_INDEX', name: 'Nifty 50', trading_symbol: 'NIFTY', instrument_key: 'NSE_INDEX|Nifty 50', instrument_type: 'INDEX' },
  { segment: 'NSE_EQ', instrument_type: 'EQ', name: 'RELIANCE INDUSTRIES', trading_symbol: 'RELIANCE', instrument_key: 'NSE_EQ|INE002A01018', lot_size: 1 },
  { segment: 'NSE_FO', instrument_type: 'FUT', name: 'RELIANCE', underlying_symbol: 'RELIANCE', trading_symbol: 'RELIANCE FUT TEST', instrument_key: 'NSE_FO|1', expiry: soon(20) },
  { segment: 'NSE_FO', instrument_type: 'CE', name: 'RELIANCE', underlying_symbol: 'RELIANCE', underlying_key: 'NSE_EQ|INE002A01018', trading_symbol: 'RELIANCE 1000 CE SOON', instrument_key: 'NSE_FO|2', expiry: soon(20), strike_price: 1000 }];
const BSE = [{ segment: 'BSE_EQ', instrument_type: 'A', name: 'ONLY ON BOMBAY LTD', trading_symbol: 'ONLYBSE', instrument_key: 'BSE_EQ|INE000000001' },
  { segment: 'BSE_FO', instrument_type: 'CE', name: 'BANKEX', underlying_symbol: 'BANKEX', underlying_key: 'BSE_INDEX|BANKEX', trading_symbol: 'BANKEX 60000 CE SOON', instrument_key: 'BSE_FO|9', expiry: soon(9), strike_price: 60000 }];
const MCX = [
  { segment: 'MCX_FO', instrument_type: 'FUT', name: 'GOLD', underlying_symbol: 'GOLD', trading_symbol: 'GOLD FUT NEAR', instrument_key: 'MCX_FO|100', expiry: soon(10) },
  { segment: 'MCX_FO', instrument_type: 'FUT', name: 'GOLD', underlying_symbol: 'GOLD', trading_symbol: 'GOLD FUT FAR', instrument_key: 'MCX_FO|101', expiry: soon(70) },
  { segment: 'MCX_FO', instrument_type: 'FUT', name: 'GOLD', underlying_symbol: 'GOLD', trading_symbol: 'GOLD FUT OLD', instrument_key: 'MCX_FO|99', expiry: soon(-5) },
  { segment: 'MCX_FO', instrument_type: 'FUT', name: 'CRUDE OIL', underlying_symbol: 'CRUDEOILM', trading_symbol: 'CRUDEOILM FUT NEAR', instrument_key: 'MCX_FO|500', expiry: soon(18) }];
for (let k = 3000; k <= 9000; k += 50) ['CE', 'PE'].forEach(t => MCX.push({ segment: 'MCX_FO', instrument_type: t, name: 'CRUDE OIL', underlying_symbol: 'CRUDEOILM', underlying_key: 'MCX_FO|500', trading_symbol: 'CRUDEOILM ' + k + ' ' + t + ' SOON', instrument_key: 'MCX_FO|' + t + k, expiry: soon(15), strike_price: k, lot_size: 10 }));
const asked = { quotes: [], greeks: [] };
const price = { 'NSE_EQ|INE002A01018': 1000, 'NSE_INDEX|Nifty 50': 26000, 'MCX_FO|100': 98000 };
let sockets = [], subs = new Set(), authSeen = [];
const candles = () => Array.from({ length: 40 }, (_, i) => [new Date(Date.now() - i * 900e3).toISOString(), 100, 102, 99, 101, 1000, 0]);
const frame = buf => { const n = buf.length, h = n < 126 ? Buffer.from([0x82, n]) : n < 65536 ? Buffer.from([0x82, 126, n >> 8, n & 255]) : null; return Buffer.concat([h, buf]); };
function readFrames(sock, onMsg) {
  let acc = Buffer.alloc(0);
  sock.on('data', d => {
    acc = Buffer.concat([acc, d]);
    for (;;) {
      if (acc.length < 2) return; let len = acc[1] & 127, p = 2; if (len === 126) { if (acc.length < 4) return; len = acc.readUInt16BE(2); p = 4; }
      const masked = acc[1] & 128, need = p + (masked ? 4 : 0) + len; if (acc.length < need) return;
      const mask = masked ? acc.subarray(p, p + 4) : null, body = Buffer.from(acc.subarray(need - len, need)); if (mask) for (let i = 0; i < body.length; i++) body[i] ^= mask[i % 4];
      const op = acc[0] & 15; acc = acc.subarray(need); if (op === 2 || op === 1) onMsg(body, op);
    }
  });
}
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), send = (j, code) => { res.writeHead(code || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
  if (u.pathname.endsWith('NSE.json.gz')) return res.end(zlib.gzipSync(JSON.stringify(NSE)));
  if (u.pathname.endsWith('MCX.json.gz')) return res.end(zlib.gzipSync(JSON.stringify(MCX)));
  if (u.pathname.endsWith('BSE.json.gz')) return res.end(zlib.gzipSync(JSON.stringify(BSE)));
  if (req.headers.authorization !== 'Bearer ' + TOKEN) return send({ status: 'error' }, 401);
  authSeen.push(u.pathname);
  if (u.pathname === '/v3/feed/market-data-feed/authorize') return send({ status: 'success', data: { authorized_redirect_uri: 'ws://127.0.0.1:' + srv.address().port + '/feed?code=once' } });
  if (u.pathname.startsWith('/v3/historical-candle/')) {   // dated requests answer with bars inside the asked dates, like Upstox
    const m = /\/(\d{4}-\d\d-\d\d)\/\d{4}-\d\d-\d\d$/.exec(u.pathname), end = m ? Math.min(Date.now(), Date.parse(m[1] + 'T15:00:00+05:30')) : Date.now();
    return send({ status: 'success', data: { candles: m ? Array.from({ length: 40 }, (_, i) => [new Date(end - i * 900e3).toISOString(), 100, 102, 99, 101, 1000, 0]) : candles() } });
  }
  if (u.pathname === '/v2/market-quote/quotes') { const keys = u.searchParams.get('instrument_key').split(','); asked.quotes.push(keys.length);
    return send({ status: 'success', data: Object.fromEntries(keys.map(k => [k.replace('|', ':'), { instrument_token: k, last_price: k === 'MCX_FO|500' ? 5520 : 42, net_change: 2, oi: /PE\d/.test(k) ? 300 : 100, volume: 7, depth: { buy: [{ price: 41 }], sell: [{ price: 43 }] } }])) }); }
  if (u.pathname === '/v3/market-quote/option-greek') { const keys = u.searchParams.get('instrument_key').split(','); asked.greeks.push(keys.length);
    return send({ status: 'success', data: Object.fromEntries(keys.map(k => [k.replace('|', ':'), { instrument_token: k, iv: 0.31, delta: 0.4, theta: -2, gamma: 0.001, vega: 3, cp: 40 }])) }); }
  if (u.pathname === '/v2/option/contract') return send({ status: 'success', data: [{ expiry: day(soon(7)) }, { expiry: day(soon(14)) }] });
  if (u.pathname === '/v2/option/chain') {
    const data = []; for (let k = 25000; k <= 27000; k += 100) data.push({ strike_price: k, underlying_spot_price: 26010, call_options: { instrument_key: 'NSE_FO|C' + k, market_data: { ltp: Math.max(5, 26010 - k + 80), oi: 1000, close_price: 90, bid_price: 1, ask_price: 2 }, option_greeks: { iv: 14.2, delta: 0.5, theta: -9, gamma: 0.001, vega: 8 } }, put_options: { instrument_key: 'NSE_FO|P' + k, market_data: { ltp: Math.max(5, k - 26010 + 80), oi: 2000, close_price: 70 }, option_greeks: { iv: 15, delta: -0.5 } } });
    return send({ status: 'success', data });
  }
  if (u.pathname.startsWith('/v3/market-quote/ltp')) return send({ status: 'success', data: {} });
  send({ status: 'error' }, 404);
});
srv.on('upgrade', (req, sock) => {
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  sock.on('error', () => {}); sockets.push(sock);
  readFrames(sock, (body, op) => { const m = JSON.parse(body.toString()); assert.strictEqual(op, 2, 'subscribe requests are binary'); if (m.method === 'sub') m.data.instrumentKeys.forEach(k => subs.add(k)); sock.write(frame(feedResponse({}, true))); });
});
const tick = () => { const feeds = {}; subs.forEach(k => { if (price[k]) feeds[k] = L(1, ltpcMsg(price[k], price[k] * 0.99)); }); if (Object.keys(feeds).length) sockets.forEach(s => { if (!s.destroyed) s.write(frame(feedResponse(feeds))); }); };

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const API = 'http://127.0.0.1:' + srv.address().port, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pbstream-')), port = +process.env.TEST_PORT || 3500 + Math.floor(Math.random() * 90);
  const PB = require('../engine.js'), b = PB.createBot({ quiet: true, cfg: Object.assign({}, PB.PRESETS.indices, { currency: '₹', integerQty: true, startBalance: 100000, cashYieldPa: 0, symbols: [{ id: 'RELIANCE', price: 1000, vol: 0.01 }] }) });
  b.state.v = 2; b.state.positions = [{ id: 5, symbol: 'RELIANCE', strategy: 'trendvote', qty: 10, entry: 1000, entryFee: 5, cost: 10005, stop: 950, stop0: 950, tp: 3000, high: 1000, atr0: 6, trail: 8, stopDist0: 50, openCandle: b.state.candleIdx, openTs: Date.now() }]; b.state.cash -= 10005;
  fs.writeFileSync(path.join(dir, 'state-instocks.json'), 'gz:' + zlib.gzipSync(JSON.stringify(b.state)).toString('base64'));
  const block = path.join(dir, 'block.js');
  fs.writeFileSync(block, `const real = globalThis.fetch; globalThis.fetch = (u, o) => String(u).startsWith('http://127.0.0.1') ? real(u, o) : Promise.reject(new Error('blocked in test'));
for (const m of ['https']) { const x = require(m); for (const f of ['request', 'get']) x[f] = () => { throw new Error('blocked in test'); }; }`);
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: String(port), DATA_DIR: dir, SLOTS: 'instocks', BACKTEST: 'off', FRESH_START: 'off', FORCE_MARKET_OPEN: '1', STOCKS_POLL_MS: '3600000',
    UPSTOX_TOKEN: TOKEN, UPSTOX_API: API, UPSTOX_ASSETS: API, UPSTOX_GAP_MS: '1', STREAM_FIRST_MS: '1500', STREAM_STOP_MS: '500', LAB_SYMS: 'RELIANCE.NS', LAB_SYMS_EXTRA: 'off', CHART_SYMS: 'RELIANCE.NS', CHART_SYMS_EXTRA: 'off' };
  const child = spawn(process.execPath, ['-r', block, 'server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  const B = 'http://127.0.0.1:' + port, j = async p => (await fetch(B + p)).json(), ticker = setInterval(tick, 300);
  const until = async (f, what) => { for (let i = 0; i < 60; i++) { try { if (await f()) return; } catch (e) { } await sleep(500); } throw new Error('timed out: ' + what + '\n' + log.slice(-2000)); };
  try {
    await until(async () => (await j('/api/feeds')).stream.connected && subs.has('NSE_EQ|INE002A01018'), 'stream connected and subscribed');
    assert.ok(subs.has('MCX_FO|100') && !subs.has('MCX_FO|99'), 'nearest live MCX future subscribed, expired one not');
    await until(async () => (await j('/api/funds')).books[0].unrealized > -200, 'account marked at the streamed price');
    price['NSE_EQ|INE002A01018'] = 940;                                          // through the stop
    await until(async () => (await j('/api/funds')).books[0].open === 0, 'stop-loss on a streamed tick');
    const led = await j('/api/ledger'), t = led.closed.find(x => x.key === 'book:instocks:5');
    assert.ok(t && /Stop-loss/.test(t.exitReason) && Math.abs(t.exit - 940 * (1 - 0.0005)) < 1, 'closed at the live price: ' + JSON.stringify(t && [t.exitReason, t.exit]));

    const s = await j('/api/universe/search?q=gold'); assert.ok(s.some(x => x.sym === 'MCX_FO|100') && !s.some(x => x.sym === 'MCX_FO|99'), 'MCX search: ' + JSON.stringify(s.slice(0, 4)));
    assert.strictEqual(s.find(x => x.src === 'upstox').sym, 'MCX_FO|100', 'nearest contract first');
    const cd = await j('/api/candles?sym=' + encodeURIComponent('MCX_FO|100') + '&tf=1m'); assert.ok(cd.src === 'upstox' && cd.candles.length > 30 && cd.cur === '₹' && /GOLD/.test(cd.name), JSON.stringify({ src: cd.src, n: cd.candles && cd.candles.length, name: cd.name, e: cd.error }));
    const cdr = await j('/api/candles?sym=RELIANCE.NS&tf=1d'); assert.strictEqual(cdr.src, 'upstox', 'NSE charts use Upstox history');
    {   // the app's live stream carries the streamed prices (the first message is a snapshot; later ones follow every 2 s)
      const rd = (await fetch(B + '/api/live', { signal: AbortSignal.timeout(20000) })).body.getReader(); let text = '', found = false;
      while (!found) { const { value, done } = await rd.read(); assert.ok(!done, 'live stream ended'); text += Buffer.from(value).toString(); found = /"MCX_FO\|100":\{"p":98000,"src":"upstox"\}/.test(text); }
      rd.cancel();
    }

    const ch = await j('/api/optionchain?u=NIFTY&n=5');
    assert.ok(ch.spot === 26010 && ch.rows.length === 11 && ch.expiries.length === 2 && ch.rows[5].k === 26000, JSON.stringify([ch.error, ch.spot, ch.rows && ch.rows.length]));
    assert.ok(ch.rows[5].ce.delta === 0.5 && ch.rows[5].ce.iv === 14.2 && ch.rows[5].pe.oi === 2000 && Math.abs(ch.pcr - 2) < 1e-9);
    assert.ok(ch.underlyings.includes('BANKEX') && ch.stocks.includes('RELIANCE') && ch.commodities.some(c => c.id === 'CRUDEOILM' && c.label === 'Crude oil mini'), 'every option underlying is offered: ' + JSON.stringify([ch.underlyings, ch.stocks, ch.commodities]));
    const mc = await j('/api/optionchain?u=CRUDEOILM&n=5');
    assert.ok(mc.commodity && mc.spot === 5520 && mc.lot === 10 && mc.rows.length === 11 && mc.totalStrikes === 121 && Math.abs(mc.pcr - 3) < 1e-9, JSON.stringify([mc.error, mc.spot, mc.rows && mc.rows.length, mc.totalStrikes, mc.pcr]));
    const row = mc.rows[5]; assert.ok(row.k === 5500 && row.ce.ltp === 42 && row.ce.bid === 41 && row.ce.oi === 100 && Math.abs(row.ce.iv - 31) < 1e-9 && row.ce.delta === 0.4 && row.pe.prevClose === 40, JSON.stringify(row));
    assert.ok(asked.quotes.every(n => n <= 200) && asked.greeks.every(n => n <= 50) && asked.greeks.reduce((a, b) => a + b, 0) <= 102, 'request limits respected: ' + JSON.stringify(asked));
    const before = asked.quotes.length; await j('/api/optionchain?u=CRUDEOILM'); assert.strictEqual(asked.quotes.length, before, 'commodity chain cached between refreshes');
    const found = async q => (await j('/api/universe/search?q=' + encodeURIComponent(q))).map(x => x.sym);
    assert.ok((await found('onlybse')).includes('BSE_EQ|INE000000001'), 'BSE stock found'); assert.ok((await found('crudeoilm 5500 ce')).includes('MCX_FO|CE5500'), 'commodity option found'); assert.ok((await found('reliance 1000')).includes('NSE_FO|2'), 'stock option found');
    assert.ok(!(await found('crudeoilm')).some(k => /\|(CE|PE)/.test(k)), 'one word does not list thousands of strikes');
    const opt = await j('/api/candles?sym=' + encodeURIComponent('BSE_FO|9') + '&tf=15m'); assert.ok(opt.candles && opt.candles.length && /BANKEX 60000 CE/.test(opt.name), JSON.stringify([opt.error, opt.name]));
    const first = cd.candles[0].t, old = await j('/api/candles?sym=' + encodeURIComponent('MCX_FO|100') + '&tf=15m&before=' + (first - 40 * 86400));
    assert.ok(old.candles.length > 0 && old.candles.every(c => c.t < first - 40 * 86400) && old.done === false, 'older page: ' + JSON.stringify([old.error, old.done, old.candles && old.candles.length]));
    assert.strictEqual((await fetch(B + '/api/candles?sym=RELIANCE.NS&tf=15m&before=abc')).status, 400);
    assert.ok(!log.includes(TOKEN), 'token never logged');
    console.log('upstox stream checks passed');
    if (process.env.KEEP_MS) { price['NSE_EQ|INE002A01018'] = 960; await sleep(+process.env.KEEP_MS); }   // for looking at the screens by hand
  } finally { clearInterval(ticker); child.kill(); sockets.forEach(s => s.destroy()); srv.close(); await sleep(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
})().catch(e => { console.error(e.message); process.exit(1); });
