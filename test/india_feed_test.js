'use strict';
// India stocks come from Upstox; Yahoo is only the fallback, and an old Yahoo price never moves a position.
// node test/india_feed_test.js
const http = require('http'), zlib = require('zlib'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), sleep = ms => new Promise(r => setTimeout(r, ms)), SYMS = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF'];
let upstoxDown = false, yahooAge = 0, upstoxHistory = 0, yahooCalls = 0;
const iso = ms => new Date(ms + 19800e3).toISOString().slice(0, 19) + '+05:30';
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), send = (j, c) => { res.writeHead(c || 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
  if (u.pathname.endsWith('NSE.json.gz')) return res.end(zlib.gzipSync(JSON.stringify(SYMS.map(s => ({ segment: 'NSE_EQ', instrument_type: 'EQ', trading_symbol: s, name: s, instrument_key: 'NSE_EQ|' + s, lot_size: 1, tick_size: 5 })))));
  if (u.pathname.endsWith('.json.gz')) return res.end(zlib.gzipSync('[]'));
  if (u.pathname.startsWith('/yahoo/')) {                       // stand-in Yahoo: 200 per share
    yahooCalls++; const t = Math.floor((Date.now() - yahooAge) / 1000), n = 260, ts = Array.from({ length: n }, (_, i) => t - (n - i) * 86400), c = ts.map((x, i) => 150 + i / 5);
    return send({ chart: { result: [{ meta: { regularMarketPrice: 200, regularMarketTime: t }, timestamp: ts, indicators: { quote: [{ open: c, high: c, low: c, close: c }] } }] } });
  }
  if (upstoxDown) return send({ status: 'error' }, 500);
  if (u.pathname === '/v2/market-quote/quotes') return send({ status: 'success', data: Object.fromEntries(u.searchParams.get('instrument_key').split(',').map(k => [k.replace('|', ':'), { instrument_token: k, last_price: 100, net_change: 1, last_trade_time: String(Date.now()), depth: {} }])) });
  if (u.pathname.includes('/historical-candle/') && u.pathname.includes('/days/') && !u.pathname.includes('/intraday/')) {
    upstoxHistory++; const gap = u.pathname.includes('FFF');   // one symbol with a demerger-sized drop
    return send({ status: 'success', data: { candles: Array.from({ length: 300 }, (_, i) => { const p = gap && i > 150 ? 40 : 90 + i / 30; return [iso(Date.now() - (300 - i) * 86400e3), p, p + 1, p - 1, p, 1000, 0]; }) } });
  }
  send({ status: 'success', data: { candles: [] } });
});
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const API = 'http://127.0.0.1:' + srv.address().port, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pbin-')), block = path.join(dir, 'block.js');
  fs.writeFileSync(block, `const real = globalThis.fetch; globalThis.fetch = (u, o) => { u = String(u); if (u.includes('finance.yahoo.com')) return real('${API}/yahoo/' + u.split('/chart/')[1], o); return u.startsWith('http://127.0.0.1') ? real(u, o) : Promise.reject(new Error('blocked in test')); };
for (const m of ['https']) { const x = require(m); for (const f of ['request', 'get']) x[f] = () => { throw new Error('blocked in test'); }; }
globalThis.WebSocket = undefined;`);
  const port = 3500 + Math.floor(Math.random() * 90), B = 'http://127.0.0.1:' + port, j = async p => (await fetch(B + p)).json();
  const child = spawn(process.execPath, ['-r', block, 'server.js'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: String(port), DATA_DIR: path.join(dir, 'disk'), SLOTS: 'instocks', INSTOCKS: SYMS.join(','), BACKTEST: 'off', LAB: 'off', FRESH_START: 'off', MANUAL_ACCOUNT: 'off', FORCE_MARKET_OPEN: '1', UPSTOX_TOKEN: 'in-token', UPSTOX_API: API, UPSTOX_ASSETS: API, UPSTOX_GAP_MS: '1', INDIA_POLL_MS: '300', YAHOO_GAP_MS: '1' } });
  let log = ''; child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  const acct = () => j('/api/acct?slot=instocks');
  const until = async (f, what) => { for (let i = 0; i < 80; i++) { try { if (await f()) return; } catch (e) { } await sleep(250); } throw new Error('timed out: ' + what + '\n' + JSON.stringify((await acct()).feed) + '\n' + log.slice(-1500)); };
  try {
    await until(async () => /LIVE Upstox · 6 of 6/.test((await acct()).feed.note), 'prices from Upstox');
    assert.strictEqual(upstoxHistory, 6, 'history asked of Upstox for every symbol');
    assert.strictEqual(yahooCalls, 1, 'Yahoo only for the symbol with the broken history (' + yahooCalls + ' calls)');
    upstoxDown = true;
    await until(async () => /Yahoo \(Upstox unavailable\)/.test((await acct()).feed.note), 'fallback to Yahoo');
    yahooAge = 2 * 3600e3; await sleep(46000);                   // past the 45 s quote cache: Yahoo now serves a two-hour-old price
    await until(async () => /no fresh quotes/.test((await acct()).feed.note), 'an old Yahoo price is refused');
    upstoxDown = false;
    await until(async () => /LIVE Upstox · 6 of 6/.test((await acct()).feed.note), 'back to Upstox');
    assert.ok(!log.includes('in-token'), 'token never logged'); console.log('india feed checks passed');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
  child.kill('SIGKILL'); srv.close(); srv.closeAllConnections(); await sleep(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { }
})();
