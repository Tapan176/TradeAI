'use strict';
// The one-time F&O capital raise (50,000 to 1,00,000): money added once, history kept, an edited account left alone.  node test/capital_test.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const enc = o => 'gz:' + zlib.gzipSync(JSON.stringify(o)).toString('base64');
async function run(startBalance, restarts) {
  const FNO = require('../fno.js'), H = require('../replay/fno_hist.json'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pbcap-')), block = path.join(dir, 'block.js');
  const s = FNO.create({ quiet: true, cfg: { startBalance, underlyings: ['NIFTY', 'BANKNIFTY'] }, history: { NIFTY: H.NIFTY, BANKNIFTY: H.BANKNIFTY }, vixHist: H.VIX.map(x => x.c), date: '2026-11-27' }).state;
  s.realized = -1200; s.equity.push({ t: 1, eq: startBalance - 1200 }); s.peak = startBalance;
  fs.writeFileSync(path.join(dir, 'state-fno.json'), enc(s));
  fs.writeFileSync(block, `globalThis.fetch = () => Promise.reject(new Error('blocked in test')); for (const m of ['http', 'https']) { const x = require(m); for (const f of ['request', 'get']) x[f] = () => { throw new Error('blocked in test'); }; }`);
  const out = [];
  try {
    for (let i = 0; i < restarts; i++) {
      const port = 3200 + Math.floor(Math.random() * 90), child = spawn(process.execPath, ['-r', block, 'server.js'], { cwd: ROOT, env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: String(port), DATA_DIR: dir, SLOTS: 'fno', BACKTEST: 'off', FRESH_START: 'off', LAB: 'off', SAVE_MS: '700' }, stdio: 'ignore' });
      try {
        let b = null; for (let k = 0; k < 60 && !b; k++) { await sleep(500); try { const j = await (await fetch('http://127.0.0.1:' + port + '/api/funds')).json(); if (j.books[0].ready) b = j.books[0]; } catch (e) { } }
        assert.ok(b, 'server did not start'); await sleep(1800); out.push(b);
      } finally { child.kill(); await sleep(400); }
    }
    return out;
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
}
(async () => {
  const [a, b] = await run(50000, 2);
  for (const x of [a, b]) { assert.strictEqual(x.start, 100000); assert.ok(Math.abs(x.equity - 98800) < 1e-6, 'added once, the earlier loss stays: ' + x.equity); }
  const [c] = await run(70000, 1); assert.strictEqual(c.start, 70000, 'an amount edited by the owner is left alone');
  console.log('capital checks passed');
})().catch(e => { console.error(e.message); process.exit(1); });
