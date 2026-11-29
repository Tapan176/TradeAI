'use strict';
// Starts the real server with every outbound request blocked and checks that it answers.  node test/server_smoke_test.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pbsmoke-')), PORT = 3900 + Math.floor(Math.random() * 90);
const block = path.join(TMP, 'block.js');
fs.writeFileSync(block, `globalThis.fetch = () => Promise.reject(new Error('blocked in smoke test'));
for (const m of ['http', 'https']) { const mod = require(m); for (const f of ['request', 'get']) mod[f] = () => { throw new Error('blocked in smoke test'); }; }`);
const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: String(PORT), DATA_DIR: TMP, SLOTS: 'practice', BACKTEST: 'off', ADMIN_TOKEN: 'smoke-token' };   // no real tokens reach the child
const child = spawn(process.execPath, ['-r', block, 'server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
const B = 'http://127.0.0.1:' + PORT, sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let up = false;
  for (let i = 0; i < 120 && !up && child.exitCode === null; i++) { try { up = (await fetch(B + '/healthz')).ok; } catch (e) { await sleep(500); } }
  assert.ok(up, 'server did not come up (exit code ' + child.exitCode + ')\n' + log.slice(-1500));
  const page = await (await fetch(B + '/')).text(); assert.ok(page.length > 100000 && page.includes('PaperBot'), 'dashboard page served');
  for (const p of ['/api/slots', '/api/funds', '/api/positions', '/api/ledger', '/api/lab', '/manifest.webmanifest', '/sw.js']) assert.strictEqual((await fetch(B + p)).status, 200, p);
  const l = await (await fetch(B + '/api/ledger')).json(); assert.ok(Array.isArray(l.open) && Array.isArray(l.closed), 'ledger shape');
  const csv = await fetch(B + '/api/trades?bot=practice&format=csv', { signal: AbortSignal.timeout(15000) });   // used to hang forever
  assert.strictEqual(csv.status, 200); assert.ok((await csv.text()).startsWith('id,symbol,'), 'CSV export answers');
  const post = (h, body) => fetch(B + '/api/trade/close', { method: 'POST', headers: h, body });
  assert.strictEqual((await post({}, '{"key":"book:nse:1"}')).status, 401, 'manual exit needs the token');
  assert.strictEqual((await post({ 'x-admin-token': 'smoke-token' }, '{"key":"book:nse:1"}')).status, 404, 'unknown trade');
  console.log('server smoke test passed');
})().then(() => 0, e => { console.error(e.message); return 1; }).then(code => { child.kill(); setTimeout(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { } process.exit(code); }, 300); });
