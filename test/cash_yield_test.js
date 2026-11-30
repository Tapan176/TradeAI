'use strict';
// Live accounts earn no interest on idle cash: interest already credited is removed once, and none is added later.
// Real server, saved accounts seeded on disk, all outbound requests blocked.  node test/cash_yield_test.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const enc = o => 'gz:' + zlib.gzipSync(JSON.stringify(o)).toString('base64');
const dec = s => JSON.parse(zlib.gunzipSync(Buffer.from(s.slice(3), 'base64')));

function seed(dir) {
  const FNO = require('../fno.js'), H = require('../replay/fno_hist.json'), PB = require('../engine.js');
  const f = FNO.create({ quiet: true, cfg: { startBalance: 100000, underlyings: ['NIFTY', 'BANKNIFTY'] }, history: { NIFTY: H.NIFTY, BANKNIFTY: H.BANKNIFTY }, vixHist: H.VIX.map(x => x.c), date: '2026-11-27' }).state;
  f.realized = 9.92; f.interest = 9.92;                                      // what the live F&O account had: one day of 5% interest, no trades
  const c = PB.createBot({ quiet: true, cfg: { startBalance: 500, cashYieldPa: 0.04, symbols: [{ id: 'BTC-USD', price: 100, vol: 0.002 }] } }).state;
  c.cash += 1.5; c.interest = 1.5;
  fs.writeFileSync(path.join(dir, 'state-fno.json'), enc(f)); fs.writeFileSync(path.join(dir, 'state-crypto.json'), enc(c));
}
async function run(dir, extra) {
  const block = path.join(dir, 'block.js');
  fs.writeFileSync(block, `globalThis.fetch = () => Promise.reject(new Error('blocked in test'));
for (const m of ['http', 'https']) { const x = require(m); for (const f of ['request', 'get']) x[f] = () => { throw new Error('blocked in test'); }; }`);
  const port = 3600 + Math.floor(Math.random() * 90);
  const env = Object.assign({ PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: String(port), DATA_DIR: dir, SLOTS: 'fno,crypto', BACKTEST: 'off', FRESH_START: 'off', LAB: 'off', SAVE_MS: '1000' }, extra);
  const child = spawn(process.execPath, ['-r', block, 'server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  try {
    let books = null;
    for (let i = 0; i < 80; i++) {
      await sleep(500);
      try { const j = await (await fetch('http://127.0.0.1:' + port + '/api/funds')).json(); if (j.books.every(b => b.ready)) { books = j.books; break; } } catch (e) { }
    }
    assert.ok(books, 'server did not start\n' + log.slice(-1500));
    await sleep(2500);                                                         // a save cycle
    return { books: (await (await fetch('http://127.0.0.1:' + port + '/api/funds')).json()).books, log };
  } finally { child.kill(); await sleep(400); }
}
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pbyield-'));
  try {
    seed(dir);
    const a = await run(dir, {});
    const fno = a.books.find(b => b.slot === 'fno'), cr = a.books.find(b => b.slot === 'crypto');
    assert.ok(Math.abs(fno.equity - 100000) < 1e-6 && Math.abs(fno.realized) < 1e-6, 'F&O back to its start with no trades: ' + fno.equity);
    assert.ok(Math.abs(cr.equity - 500) < 1e-6, 'crypto back to its start: ' + cr.equity);
    assert.ok(/removed 9.92 of simulated cash interest from fno/.test(a.log) && /removed 1.50 of simulated cash interest from crypto/.test(a.log));
    const saved = dec(fs.readFileSync(path.join(dir, 'state-fno.json'), 'utf8'));
    assert.strictEqual(saved.interest, 0); assert.strictEqual(saved.cfg.cashYieldPa, 0); assert.ok(Math.abs(saved.interestRemoved - 9.92) < 1e-9);

    const b = await run(dir, {});                                              // restart: nothing removed twice
    assert.ok(!/removed .* simulated cash interest/.test(b.log), 'removed only once');
    assert.ok(Math.abs(b.books.find(x => x.slot === 'fno').equity - 100000) < 1e-6);

    seed(dir);
    const c = await run(dir, { CASH_YIELD: 'on' });                             // switched back on: left alone
    assert.ok(Math.abs(c.books.find(x => x.slot === 'fno').equity - 100009.92) < 1e-6, 'CASH_YIELD=on keeps interest');
    console.log('cash yield checks passed');
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
})().catch(e => { console.error(e.message); process.exit(1); });
