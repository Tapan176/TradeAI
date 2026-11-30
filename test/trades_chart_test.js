'use strict';
// Trades screen totals, CSV cells, crypto chart intervals and the live chart bar.  node test/trades_chart_test.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), sleep = ms => new Promise(r => setTimeout(r, ms)), near = (a, b, w) => assert.ok(Math.abs(a - b) < 1e-6, w + ': ' + a + ' vs ' + b);
const app = fs.readFileSync(path.join(ROOT, 'dashboard/app.js'), 'utf8');

async function intervals() {
  const asked = []; const real = globalThis.fetch;
  globalThis.fetch = async u => { const url = new URL(String(u)); asked.push(url.searchParams.get('granularity')); const g = +url.searchParams.get('granularity');
    return { ok: true, json: async () => Array.from({ length: 300 }, (_, i) => [1800000000 - i * g, 1, 2, 1.5, 1.6, 3]) }; };
  try {
    const CF = require('../lab/cryptofeeds.js');
    for (const [tf, s] of [['1m', 60], ['5m', 300], ['15m', 900], ['1h', 3600], ['1d', 86400]]) {
      const r = await CF.candles('BTC-USD', tf), c = r.candles; assert.strictEqual(c[c.length - 1].t - c[c.length - 2].t, s, tf + ' spacing'); assert.strictEqual(asked[asked.length - 1], String(s), tf + ' asked the exchange for the right interval');
    }
    await assert.rejects(() => CF.candles('BTC-USD', '3m'), /unsupported/, 'an unknown interval is an error, not 15m');
  } finally { globalThis.fetch = real; }
}

function liveBar() {
  const src = app.slice(app.indexOf('/*LIVEBAR-START*/'), app.indexOf('/*LIVEBAR-END*/'));
  const run = (tf, lastT, nowS, price) => {
    const C = { sym: 'X', tf, data: { tf, candles: [{ t: lastT, o: 100, h: 101, l: 99, c: 100, v: 1 }] } }; let reloaded = 0;
    new Function('LAB', 'liveFresh', 'ui', 'chObj', 'chDraw', 'chLoad', 'Date', src + ';chApplyLive()')({ ch: C, live: { X: { p: price } } }, () => true, { tab: 'charts' }, null, () => {}, () => { reloaded++; }, { now: () => nowS * 1000 });
    return { cs: C.data.candles, reloaded };
  };
  const day = Date.UTC(2026, 10, 30) / 1000, h = (hh, mm) => day + hh * 3600 + mm * 60;
  let r = run('1m', h(10, 0), h(10, 0) + 30, 105); assert.strictEqual(r.cs.length, 1); near(r.cs[0].c, 105, 'same minute moves the bar'); near(r.cs[0].h, 105, 'high');
  r = run('1m', h(10, 0), h(10, 1) + 5, 98); assert.strictEqual(r.cs.length, 2); assert.strictEqual(r.cs[1].t, h(10, 1)); near(r.cs[1].c, 98, 'next minute starts a bar');
  // NSE 1h bars start at 09:15 IST = 03:45 UTC: 04:05 UTC is still inside that bar
  r = run('1h', h(3, 45), h(4, 5), 107); assert.strictEqual(r.cs.length, 1, 'no extra bar on the UTC hour'); near(r.cs[0].c, 107, '1h moves');
  // Indian daily bars start at midnight IST = 18:30 UTC the day before
  r = run('1d', day - 5.5 * 3600, h(5, 0), 108); assert.strictEqual(r.cs.length, 1, 'no second bar for the same Indian day'); near(r.cs[0].c, 108, '1d moves');
  r = run('1m', h(10, 0), h(10, 30), 110); assert.strictEqual(r.cs.length, 1); assert.strictEqual(r.reloaded, 1, 'a history gap reloads instead of freezing'); near(r.cs[0].c, 100, 'old bar untouched');
}

function csv() {
  const src = app.slice(app.indexOf('function tCsvCell'), app.indexOf('function tCsv(){'));
  const F = new Function(src + ';return {tCsvCell,tCsvText}')();
  assert.strictEqual(F.tCsvCell(-12.5), '-12.5', 'negative numbers stay numbers'); assert.strictEqual(F.tCsvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"', 'formula text is neutralised'); assert.strictEqual(F.tCsvCell('a,b\nc'), '"a,b\nc"');
  const text = F.tCsvText([{ acctName: 'F&O', symbol: 'NIFTY', side: 'SPREAD', cur: '₹', pnl: -5, closeTs: Date.UTC(2026, 10, 30, 4, 0), legs: [{ act: 'BUY', kind: 'CE', K: 26000, exp: '2026-12-01', inPx: 10, exitAct: 'SELL', outPx: 12 }] }]).split('\r\n');
  assert.strictEqual(text.length, 2); assert.ok(text[1].includes('2026-11-30 09:30:00') && text[1].includes('BUY CE 26000 2026-12-01 @ 10 -> SELL @ 12'), text[1]);
}

async function ledger() {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pbled-')), FAKE = path.join(TMP, 'fake.js'), now = Date.now(), nowS = Math.floor(now / 1000);
  const put = (n, o) => fs.writeFileSync(path.join(TMP, 'state-' + n + '.json'), 'gz:' + zlib.gzipSync(JSON.stringify(o)).toString('base64'));
  fs.writeFileSync(FAKE, `const res = j => Promise.resolve({ ok: true, status: 200, headers: { get: () => null, getSetCookie: () => [] }, json: async () => j, text: async () => JSON.stringify(j) });
globalThis.fetch = u => { const url = new URL(String(u)); if (url.hostname === 'api.exchange.coinbase.com') { if (url.pathname.endsWith('/ticker')) return res({ price: '100' }); return res(Array.from({ length: 300 }, (_, i) => [Math.floor(Date.now() / 1000) - i * 900, 99, 101, 100, 100, 5])); } return Promise.reject(new Error('blocked in test')); };
for (const m of ['http', 'https']) { const x = require(m); for (const f of ['request', 'get']) x[f] = () => { throw new Error('blocked in test'); }; }`);
  const PB = require('../engine.js'), ids = ['BTC-USD', 'ETH-USD', 'SOL-USD'], hist = {};
  ids.forEach(id => { hist[id] = Array.from({ length: 300 }, (_, i) => ({ t: nowS - (300 - i) * 900, o: 100, h: 101, l: 99, c: 100 })); });
  const b = PB.createBot({ quiet: true, cfg: { startBalance: 500, symbols: ids.map(id => ({ id, price: 100, vol: 0.002 })) }, history: hist }); b.state.feed = { mode: 'live', name: 'coinbase', note: '' };
  for (let i = 0; i < 700; i++) b.state.trades.push({ id: i + 1, symbol: 'BTC-USD', strategy: 'trend', qty: 1, entry: 100, exit: 101, pnl: i % 2 ? 2 : -1, pnlPct: 0.01, r: 1, fees: 0.1, reason: 'x', openTs: now - 9e8 + i * 1000, closeTs: now - 8e8 + i * 1000 });
  put('crypto', b.state);
  // an AI Lab bot whose few trades are older than all 700 above: the shortened list must still show them
  const P = require('../lab/paper.js'), bots = {}; ['A', 'B', 'C', 'C0', 'Q'].forEach(id => { bots[id] = P.newBot(id, 'Bot ' + id, ''); });
  [['IN', '₹', 500], ['IN', '₹', -200], ['CRYPTO', '$', 7]].forEach((x, i) => bots.A.trades.push({ id: 'A-' + (i + 1), bot: 'A', sym: x[0] === 'IN' ? '^NSEI' : 'BTC-USD', name: 'n', book: x[0], cur: x[1], side: 'LONG', qty: 1, entry: 100, exit: 101, stop: 90, openT: nowS - 4e6, closeT: nowS - 3e6 + i, reason: 'stop', pnl: x[2], fees: 1, r: 1, extra: {} }));
  put('lab', { v: 1, bots });
  const port = 3500 + Math.floor(Math.random() * 90), env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: String(port), DATA_DIR: TMP, SLOTS: 'crypto', BACKTEST: 'off', FRESH_START: 'off', POLL_MS: '60000' };
  const child = spawn(process.execPath, ['-r', FAKE, 'server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] }); let log = ''; child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  try {
    const B = 'http://127.0.0.1:' + port, get = async q => (await fetch(B + '/api/ledger' + q)).json(); let j;
    for (let i = 0; i < 80; i++) { await sleep(500); try { j = await get(''); } catch (e) { continue; } const a = (j.accounts || []).find(x => x.id === 'A'); if (a && a.by[0].n && j.accounts.some(x => x.id === 'crypto')) break; }
    const acc = id => { const a = (j.accounts || []).find(x => x.id === id); assert.ok(a, 'account ' + id + ' listed\n' + log.slice(-1200)); return a; };
    const c = acc('crypto').by[0]; assert.strictEqual(c.n, 700, 'totals count the whole history'); near(c.pnl, 350 * 2 - 350, 'crypto P&L over all 700'); assert.strictEqual(c.wins, 350);
    const A = acc('A').by; near(A.find(x => x.cur === '₹').pnl, 300, 'bot A rupees'); near(A.find(x => x.cur === '$').pnl, 7, 'bot A dollars');
    assert.strictEqual(acc('Q').by.reduce((s, x) => s + x.n, 0), 0, 'a bot without trades is still listed');
    assert.ok(j.closed.length < 703, 'the page list is shortened'); assert.strictEqual(j.closed.filter(t => t.acct === 'A').length, 3, 'old trades of a quiet account are not crowded out'); assert.strictEqual(j.totalClosed, 703);
    const full = await get('?full=1'); assert.strictEqual(full.closed.length, 703, 'the download has every trade');
  } finally { child.kill('SIGKILL'); await sleep(300); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { } }
}

(async () => { await intervals(); liveBar(); csv(); await ledger(); console.log('trades and chart checks passed'); })().catch(e => { console.error(e.message); process.exit(1); });
