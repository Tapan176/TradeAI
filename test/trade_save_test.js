'use strict';
// A closed trade must survive a crash or redeploy: the server pushes account state to the vault soon after any trade change,
// and a new server on an empty disk restores it. Real server, fake GitHub vault and fake market data (nothing leaves this machine).
// node test/trade_save_test.js
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), sleep = ms => new Promise(r => setTimeout(r, ms));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pbsave-')), STORE = path.join(TMP, 'vault.json'), FAKE = path.join(TMP, 'fake.js');
fs.writeFileSync(FAKE, `
const fs = require('fs'), STORE = ${JSON.stringify(STORE)};
const load = () => { try { return JSON.parse(fs.readFileSync(STORE, 'utf8')); } catch (e) { return {}; } };
const res = (status, j, raw) => Promise.resolve({ ok: status < 300, status, headers: { getSetCookie: () => [], get: () => null }, json: async () => j, text: async () => raw != null ? raw : JSON.stringify(j) });
const NOW = () => Math.floor(Date.now() / 1000); let pending = null;
globalThis.fetch = (u, o) => {
  o = o || {}; const url = new URL(String(u)), m = (o.method || 'GET').toUpperCase();
  if (url.hostname === 'api.github.com') {
    const p = url.pathname.replace(/^\\/repos\\/[^/]+\\/[^/]+/, '');
    if (p.startsWith('/git/ref/')) return res(200, { object: { sha: 'head' } });
    if (p.startsWith('/git/commits/')) return res(200, { tree: { sha: 'base' } });
    if (p === '/git/trees') { pending = JSON.parse(o.body).tree; return res(201, { sha: 'tree' }); }
    if (p === '/git/commits') return res(201, { sha: 'commit' + Date.now() });
    if (p.startsWith('/git/refs/')) { const s = load(); (pending || []).forEach(e => { s[e.path] = e.content; }); fs.writeFileSync(STORE, JSON.stringify(s)); pending = null; return res(200, {}); }
    if (p.startsWith('/contents/')) { const k = decodeURIComponent(p.slice(10)), s = load(); return k in s ? res(200, null, s[k]) : res(404, { message: 'Not Found' }); }
    return res(404, {});
  }
  if (url.hostname === 'api.exchange.coinbase.com') {
    if (url.pathname.endsWith('/ticker')) return res(200, { price: '100' });
    return res(200, Array.from({ length: 300 }, (_, i) => [NOW() - i * 900, 99, 101, 100, 100 + (i % 7) * 0.1, 5]));
  }
  return Promise.reject(new Error('blocked in test'));
};
for (const mod of ['http', 'https']) { const x = require(mod); for (const f of ['request', 'get']) x[f] = () => { throw new Error('blocked in test'); }; }`);

// the vault starts with a crypto account that has one open trade
const PB = require('../engine.js'), CRYPTO = ['BTC-USD', 'ETH-USD', 'SOL-USD'], now = Math.floor(Date.now() / 1000), hist = {};
CRYPTO.forEach(id => { hist[id] = Array.from({ length: 300 }, (_, i) => ({ t: now - (300 - i) * 900, o: 100, h: 101, l: 99, c: 100 })); });
const b = PB.createBot({ quiet: true, cfg: { startBalance: 500, symbols: CRYPTO.map(id => ({ id, price: 100, vol: 0.002 })) }, history: hist });
b.state.feed = { mode: 'live', name: 'coinbase', note: '' };
b.state.positions.push({ id: 7, symbol: 'BTC-USD', strategy: 'trend', qty: 1, entry: 100, entryFee: 0.1, cost: 100.1, stop: 90, stop0: 90, tp: 130, high: 100, atr0: 1, trail: 1.5, stopDist0: 10, openCandle: b.state.candleIdx, openTs: Date.now() });
b.state.cash -= 100.1;
fs.writeFileSync(STORE, JSON.stringify({ 'Bot/State/slot-crypto.json.gz64': 'gz:' + zlib.gzipSync(JSON.stringify(b.state)).toString('base64') }));

function start(dir, port) {
  fs.mkdirSync(dir, { recursive: true });
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: String(port), DATA_DIR: dir, SLOTS: 'crypto', BACKTEST: 'off', FRESH_START: 'off', ADMIN_TOKEN: 'save-token',
    VAULT_REPO: 'test/vault', VAULT_TOKEN: 'fake', VAULT_TRADE_SEC: '1', POLL_MS: '2000', LAB: 'off' };
  const child = spawn(process.execPath, ['-r', FAKE, 'server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const o = { child, log: '', B: 'http://127.0.0.1:' + port }; child.stdout.on('data', d => { o.log += d; }); child.stderr.on('data', d => { o.log += d; });
  return o;
}
const until = async (f, what, o) => { for (let i = 0; i < 120; i++) { if (await f()) return; await sleep(500); } throw new Error('timed out: ' + what + '\n' + o.log.slice(-1500)); };
const funds = async o => (await (await fetch(o.B + '/api/funds')).json()).books.find(x => x.slot === 'crypto');

(async () => {
  const port = 3700 + Math.floor(Math.random() * 90);
  const a = start(path.join(TMP, 'disk1'), port);
  try {
    await until(async () => /restored crypto from vault/.test(a.log) && (await funds(a).catch(() => null) || {}).open === 1, 'first server restores the open trade', a);
    await until(async () => { const r = await fetch(a.B + '/api/trade/close', { method: 'POST', headers: { 'x-admin-token': 'save-token' }, body: '{"key":"book:crypto:7"}' }); return r.status === 200; }, 'manual exit accepted', a);
    await until(() => /vault: state pushed after trades in .*crypto/.test(a.log), 'state pushed after the trade', a);
  } finally { a.child.kill('SIGKILL'); await sleep(500); }   // no shutdown save: only what was already pushed counts

  const c = start(path.join(TMP, 'disk2'), port + 1);          // empty disk, as after a Render deploy
  try {
    await until(async () => /restored crypto from vault/.test(c.log) && (await funds(c).catch(() => null)) != null, 'second server restores from the vault', c);
    const f = await funds(c);
    assert.strictEqual(f.open, 0, 'the closed trade did not come back as open'); assert.strictEqual(f.trades, 1, 'the closed trade is in the history');
    const l = await (await fetch(c.B + '/api/ledger')).json();
    assert.ok(l.closed.some(t => t.key === 'book:crypto:7' && /Manual exit/.test(t.exitReason || '')), 'ledger shows the manual exit');
    console.log('trade save checks passed');
  } finally { c.child.kill('SIGKILL'); await sleep(300); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { } }
})().catch(e => { console.error(e.message); process.exit(1); });
