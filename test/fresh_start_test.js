'use strict';
// The one-time fresh start, on the real server with made-up market data (nothing leaves this machine).  node test/fresh_start_test.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), ID = '2026-11-29-small-capital', sleep = ms => new Promise(r => setTimeout(r, ms));
const AMOUNTS = { nse: 100000, fno: 100000, instocks: 100000, gstocks: 1000, macro: 500, india: 100000, crypto: 500 }, OLD = 999999;
const FAKE = `
const ok = j => Promise.resolve({ ok: true, status: 200, headers: { getSetCookie: () => [], get: () => null }, json: async () => j, text: async () => JSON.stringify(j) });
const R = require(${JSON.stringify(path.join(ROOT, 'replay', 'indices_replay.json'))});
const NOW = () => Math.floor(Date.now() / 1000);
globalThis.fetch = (u) => {
  const url = new URL(String(u)), h = url.hostname;
  if (h.includes('nseindia')) {
    if (process.env.FAKE_NSE_DOWN) return Promise.reject(new Error('NSE blocked'));
    if (url.pathname === '/api/allIndices') return ok({ data: R.syms.map(id => ({ index: id.replace(/_/g, ' '), last: R.C[id][R.C[id].length - 1], previousClose: R.C[id][R.C[id].length - 2], previousDay: '13-Nov-2026' })).concat([{ index: 'INDIA VIX', last: 14 }]) });
    return ok({});
  }
  if (h.includes('finance.yahoo')) {
    const t = [], o = [], hi = [], lo = [], c = []; for (let i = 320; i > 0; i--) { const p = 100 + Math.sin(i / 9) * 5 + (320 - i) * 0.05; t.push(NOW() - i * 86400); o.push(p); hi.push(p * 1.01); lo.push(p * 0.99); c.push(p); }
    return ok({ chart: { result: [{ timestamp: t, indicators: { quote: [{ open: o, high: hi, low: lo, close: c, volume: c }] }, meta: { regularMarketPrice: 116, regularMarketTime: NOW(), chartPreviousClose: 115 } }] } });
  }
  if (h === 'api.exchange.coinbase.com') {
    if (url.pathname.endsWith('/ticker')) return ok({ price: '100' });
    return ok(Array.from({ length: 300 }, (_, i) => [NOW() - i * 900, 99, 101, 100, 100 + (i % 7) * 0.1, 5]));
  }
  return Promise.reject(new Error('blocked in test'));
};
for (const m of ['http', 'https']) { const mod = require(m); for (const f of ['request', 'get']) mod[f] = () => { throw new Error('blocked in test'); }; }`;

const enc = o => 'gz:' + zlib.gzipSync(JSON.stringify(o)).toString('base64');
const readState = (dir, n) => { const s = fs.readFileSync(path.join(dir, 'state-' + n + '.json'), 'utf8'); return JSON.parse(zlib.gunzipSync(Buffer.from(s.slice(3), 'base64'))); };
const writeState = (dir, n, o) => fs.writeFileSync(path.join(dir, 'state-' + n + '.json'), enc(o));

function seed(dir) {                                     // accounts as they might be saved today: old amount, one open and one closed trade, no fresh-start id
  const PB = require('../engine.js'), FNO = require('../fno.js'), H = require('../replay/fno_hist.json');
  for (const n of Object.keys(AMOUNTS)) {
    let state;
    if (n === 'fno') state = FNO.create({ quiet: true, cfg: { startBalance: OLD, underlyings: ['NIFTY', 'BANKNIFTY'] }, history: { NIFTY: H.NIFTY, BANKNIFTY: H.BANKNIFTY }, vixHist: H.VIX.map(x => x.c), date: '2026-11-13' }).state;
    else { state = PB.createBot({ quiet: true, cfg: { startBalance: OLD, symbols: ['A', 'B', 'C'].map(id => ({ id, price: 100, vol: 0.01 })) } }).state; state.v = 2; state.positions.push({ id: 1, symbol: 'A', strategy: 'trend', qty: 1, entry: 100, cost: 100, stop: 1, stop0: 1, tp: 9999, high: 100, atr0: 1, trail: 8, stopDist0: 99, openCandle: 0, openTs: Date.now() }); }
    state.trades.push({ id: 7, symbol: 'OLD', strategy: 'trend', pnl: 5, r: 1, fees: 1, entry: 1, exit: 2, qty: 1, reason: 'old trade', closeTs: Date.now() });
    writeState(dir, n, state);
  }
  const P = require('../lab/paper.js'), bots = {}; for (const id of ['A', 'B', 'C', 'C0', 'Q']) bots[id] = P.newBot(id, id, '');
  bots.A.trades.push({ id: 'A-1', bot: 'A', sym: 'BTC-USD', name: 'Bitcoin', book: 'CRYPTO', cur: '$', side: 'LONG', qty: 1, entry: 1, exit: 2, stop: 0.5, pnl: 1, r: 1, fees: 0, openT: 1, closeT: 2, reason: 'target' });
  writeState(dir, 'lab', { v: 1, bots, lessons: [{ id: 'L-1', status: 'retired', claim: 'keep me', cond: {}, support: 0, contra: 0, sumR: 0, expires: 4e12, created: 0 }], cfgOver: { startIN: 10000, startCRYPTO: 100, maxPos: 4 } });
}

async function run(dir, extraEnv, port, wait) {
  const block = path.join(dir, 'fake.js'); fs.writeFileSync(block, FAKE);
  const env = Object.assign({ PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: String(port), DATA_DIR: dir, BACKTEST: 'off', SLOTS: Object.keys(AMOUNTS).join(','), SAVE_MS: '3600000', NSE_POLL_MS: '3600000', STOCKS_POLL_MS: '3600000', POLL_MS: '3600000',
    INSTOCKS: 'AA,BB,CC,DD,EE,FF', GSTOCKS: 'AA,BB,CC,DD,EE,FF', MACRO: 'AA,BB,CC,DD,EE,FF' }, extraEnv);
  const child = spawn(process.execPath, ['-r', block, 'server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  const B = 'http://127.0.0.1:' + port, settled = () => Object.keys(AMOUNTS).every(n => new RegExp('fresh start (done|postponed) for ' + n + ' ').test(log) || /restored lab/.test(log) && !/fresh start (done|postponed)/.test(log));
  const done = wait || (() => /fresh start done for AI Lab|restored lab/.test(log) && /lab on/.test(log) && settled());
  try {
    let ready = false;
    for (let i = 0; i < 160 && !ready && child.exitCode === null; i++) { await sleep(500); ready = done(log); }
    assert.ok(ready, 'server did not finish starting\n' + log.slice(-2000));
    await sleep(1500);
    const funds = await (await fetch(B + '/api/funds')).json(), ledger = await (await fetch(B + '/api/ledger')).json();
    return { funds, ledger, log };
  } finally { child.kill(); await sleep(400); }
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pbfresh-')), port = 3800 + Math.floor(Math.random() * 90);
  try {
    // 1. first start after the update: every account restarts with its new amount, the old state is archived
    seed(dir);
    const a = await run(dir, {}, port);
    for (const [n, amt] of Object.entries(AMOUNTS)) {
      const b = a.funds.books.find(x => x.slot === n);
      assert.ok(b && b.ready, n + ' running'); assert.strictEqual(b.start, amt, n + ' start amount'); assert.strictEqual(b.trades, 0, n + ' history cleared'); assert.strictEqual(b.open, 0, n + ' no positions');
      const old = readState(dir, 'archive-' + n + '-' + ID); assert.strictEqual(old.cfg.startBalance, OLD, n + ' archived'); assert.ok(old.trades.some(t => t.symbol === 'OLD'), n + ' archive keeps trades');
      assert.strictEqual(readState(dir, n).epoch, ID, n + ' marked');
    }
    assert.ok(a.funds.lab.every(x => x.trades === 0 && x.open === 0 && x.start === (x.book === 'IN' ? 50000 : 500)), 'AI Lab restarted');
    const lab = readState(dir, 'lab'); assert.strictEqual(lab.epoch, ID); assert.strictEqual(lab.lessons[0].claim, 'keep me', 'lessons kept'); assert.strictEqual(lab.cfgOver.maxPos, 4, 'other settings kept');
    assert.strictEqual(readState(dir, 'archive-lab-' + ID).bots.A.trades.length, 1, 'AI Lab archived');

    // 2. next restart: nothing is reset again, new history survives
    const nse = readState(dir, 'nse'); nse.trades.push({ id: 99, symbol: 'NEW', strategy: 'trendvote', pnl: 1, r: 0.1, fees: 0, entry: 1, exit: 2, qty: 1, reason: 'after', closeTs: Date.now() }); writeState(dir, 'nse', nse);
    lab.bots.A.trades.push({ id: 'A-2', bot: 'A', sym: 'BTC-USD', name: 'Bitcoin', book: 'CRYPTO', cur: '$', side: 'LONG', qty: 1, entry: 1, exit: 2, stop: 0.5, pnl: 1, r: 1, fees: 0, openT: 1, closeT: 2, reason: 'target' }); writeState(dir, 'lab', lab);
    const stamp = fs.statSync(path.join(dir, 'state-archive-nse-' + ID + '.json')).mtimeMs;
    const b = await run(dir, {}, port + 1);
    assert.ok(!/fresh start done/.test(b.log), 'no second fresh start\n' + b.log.slice(-800));
    assert.strictEqual(b.funds.books.find(x => x.slot === 'nse').trades, 1, 'new paper trade kept'); assert.ok(b.ledger.closed.some(t => t.key === 'lab:A-2'), 'new lab trade kept');
    assert.strictEqual(fs.statSync(path.join(dir, 'state-archive-nse-' + ID + '.json')).mtimeMs, stamp, 'archive untouched');

    // 3. data feed down: the old account keeps running instead of being wiped
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir); seed(dir);
    const c = await run(dir, { FAKE_NSE_DOWN: '1' }, port + 2);
    for (const n of ['nse', 'fno']) { const x = c.funds.books.find(y => y.slot === n); assert.strictEqual(x.start, OLD, n + ' kept while its feed is down'); assert.strictEqual(x.trades, 1); assert.ok(!fs.existsSync(path.join(dir, 'state-archive-' + n + '-' + ID + '.json'))); }
    assert.strictEqual(c.funds.books.find(x => x.slot === 'crypto').start, AMOUNTS.crypto, 'others still restart'); assert.ok(/fresh start postponed for nse/.test(c.log));

    // 4. switched off
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir); seed(dir);
    const d = await run(dir, { FRESH_START: 'off' }, port + 3, log => /lab on/.test(log));
    assert.ok(d.funds.books.every(x => x.start === OLD && x.trades === 1), 'FRESH_START=off changes nothing');
    console.log('fresh start checks passed');
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
})().catch(e => { console.error(e.message); process.exit(1); });
