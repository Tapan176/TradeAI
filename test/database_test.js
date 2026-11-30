'use strict';
// Postgres storage against a stand-in for Supabase's REST interface on this machine: candle encoding, the history collector,
// and the real server restoring an account from the database and writing it back.  node test/database_test.js
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), assert = require('assert'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), KEY = 'db-test-secret', sleep = ms => new Promise(r => setTimeout(r, ms));
const tables = { pb_state: [], pb_candles: [] }, pk = { pb_state: ['name'], pb_candles: ['instrument_key', 'tf', 'period'] }; let bytes = 5e6, unauth = 0;
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), send = (code, j) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(j === undefined ? '' : JSON.stringify(j)); };
  if (req.headers.apikey !== KEY || req.headers.authorization !== 'Bearer ' + KEY) { unauth++; return send(401, { message: 'bad key' }); }
  let body = ''; req.on('data', d => { body += d; }); req.on('end', () => {
    const name = u.pathname.replace('/rest/v1/', '');
    if (name === 'rpc/pb_db_bytes') return send(200, bytes);
    const T = tables[name]; if (!T) return send(404, { message: 'no table' });
    if (req.method === 'POST') { assert.ok(/merge-duplicates/.test(req.headers.prefer || ''), 'upsert'); const row = JSON.parse(body), i = T.findIndex(r => pk[name].every(k => r[k] === row[k])); if (i < 0) T.push(row); else T[i] = row; return send(201); }
    let rows = T.slice();
    for (const [k, v] of u.searchParams) { const m = /^(eq|gte|lte)\.(.*)$/.exec(v); if (m && !['select', 'order', 'limit', 'offset'].includes(k)) rows = rows.filter(r => m[1] === 'eq' ? String(r[k]) === m[2] : m[1] === 'gte' ? String(r[k]) >= m[2] : String(r[k]) <= m[2]); }
    const order = (u.searchParams.get('order') || '').split(',').filter(Boolean); rows.sort((a, b) => { for (const k of order) { if (a[k] < b[k]) return -1; if (a[k] > b[k]) return 1; } return 0; });
    const off = +u.searchParams.get('offset') || 0, lim = +u.searchParams.get('limit') || 1000, cols = (u.searchParams.get('select') || '').split(',');
    send(200, rows.slice(off, off + lim).map(r => Object.fromEntries(cols.map(c => [c, r[c]]))));
  });
});

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const API = 'http://127.0.0.1:' + srv.address().port;
  Object.assign(process.env, { SUPABASE_URL: API, SUPABASE_SERVICE_KEY: KEY, HISTORY_GAP_MS: '1', HISTORY_MAX_MB: '400' });
  const DB = require('../lab/pgstore.js'), UPX = require('../lab/upstox.js'), H = require('../lab/history.js');
  // 1. encoding keeps every price, including 4-decimal currency prices
  const odd = [{ t: 100, o: 83.0025, h: 83.01, l: 82.9975, c: 83.005, v: 0 }, { t: 160, o: 26000.05, h: 26010, l: 25990.55, c: 26001.3, v: 12345678 }];
  assert.deepStrictEqual(DB.decode(DB.encode(odd)), odd); assert.deepStrictEqual(DB.decode(null), []);
  // 2. the plan: newest first, from 2022, months interleaved across instruments, daily by decade
  const now = Date.parse('2022-03-10T12:00:00+05:30'), plan = H.plan(['A', 'B'], now);
  assert.deepStrictEqual(plan.filter(j => j.tf === '1m').map(j => j.key + j.period), ['A2022-03-01', 'B2022-03-01', 'A2022-02-01', 'B2022-02-01', 'A2022-01-01', 'B2022-01-01']);
  const feb = plan.find(j => j.period === '2022-02-01'); assert.strictEqual(new Date(feb.from + 19800e3).toISOString().slice(0, 10), '2022-02-01'); assert.strictEqual(new Date(feb.to + 19800e3).toISOString().slice(0, 10), '2022-02-28'); assert.strictEqual(feb.open, false);
  assert.deepStrictEqual(plan.filter(j => j.tf === '1d' && j.key === 'A').map(j => j.period), ['2020-01-01', '2010-01-01', '2000-01-01']);
  assert.strictEqual(H.needed(feb, { complete: true }, now), false); assert.strictEqual(H.needed(plan.find(j => j.period === '2022-03-01'), { complete: false, updated_at: new Date(now - 3600e3).toISOString() }, now), false, 'the running month is not refetched every pass');
  // 3. collector: fetches what is missing once, resumes, and stops at the size cap
  let calls = 0; UPX.configured = () => true;
  UPX.candlesRange = async (key, unit, n, from) => { calls++; const t = Math.floor(from / 1000) + 9.25 * 3600; return Array.from({ length: 30 }, (_, i) => ({ t: t + i * 60, o: 100 + i, h: 102 + i, l: 99 + i, c: 101 + i, v: 10 })); };
  await H.pass(['NSE_EQ|X'], { anytime: true });
  const total = H.plan(['NSE_EQ|X'], Date.now()).length; assert.strictEqual(calls, total); assert.strictEqual(tables.pb_candles.length, total);
  assert.strictEqual(tables.pb_candles.filter(r => !r.complete).length, 2, 'only the running month and the running decade stay open');
  await H.pass(['NSE_EQ|X'], { anytime: true }); assert.strictEqual(calls, total, 'nothing is fetched twice');
  const back = await DB.loadCandles('NSE_EQ|X', '1m', '2022-01-01', '2022-02-01'); assert.strictEqual(back.length, 60); assert.ok(back[0].t < back[59].t);
  const q = await H.stored15('NSE_EQ|X', 90); assert.ok(q && q.length >= 4 && q[0].v === 150 && q[0].o === 100 && q[0].c === 115, JSON.stringify(q && q.slice(0, 2)));
  assert.strictEqual(await H.stored15('NSE_EQ|Y', 90), null, 'an instrument that is not stored falls back to Upstox');
  bytes = 450e6; await H.pass(['NSE_EQ|Z'], { anytime: true }); assert.strictEqual(calls, total, 'stops when the database is full'); assert.ok(H.status().full);
  UPX.candlesRange = async () => { throw new Error('boom'); }; bytes = 1e6; await H.pass(['NSE_EQ|Z'], { anytime: true }); assert.strictEqual(H.status().failed, 5, 'gives up after repeated errors');

  // 4. the real server: restores an account from the database and saves changes back
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pbdb-')), FAKE = path.join(dir, 'fake.js');
  fs.writeFileSync(FAKE, `const real = globalThis.fetch; const res = j => Promise.resolve({ ok: true, status: 200, headers: { get: () => null, getSetCookie: () => [] }, json: async () => j, text: async () => JSON.stringify(j) });
globalThis.fetch = (u, o) => { const url = new URL(String(u)); if (url.hostname === '127.0.0.1') return real(u, o); if (url.hostname === 'api.exchange.coinbase.com') { if (url.pathname.endsWith('/ticker')) return res({ price: '100' }); return res(Array.from({ length: 300 }, (_, i) => [Math.floor(Date.now() / 1000) - i * 900, 99, 101, 100, 100, 5])); } return Promise.reject(new Error('blocked in test')); };
for (const m of ['https']) { const x = require(m); for (const f of ['request', 'get']) x[f] = () => { throw new Error('blocked in test'); }; }`);
  const PB = require('../engine.js'), ids = ['BTC-USD', 'ETH-USD', 'SOL-USD'], t0 = Math.floor(Date.now() / 1000), hist = {};
  ids.forEach(id => { hist[id] = Array.from({ length: 300 }, (_, i) => ({ t: t0 - (300 - i) * 900, o: 100, h: 101, l: 99, c: 100 })); });
  const b = PB.createBot({ quiet: true, cfg: { startBalance: 500, symbols: ids.map(id => ({ id, price: 100, vol: 0.002 })) }, history: hist }); b.state.feed = { mode: 'live', name: 'coinbase', note: '' };
  b.state.positions.push({ id: 7, symbol: 'BTC-USD', strategy: 'trend', qty: 1, entry: 100, entryFee: 0.1, cost: 100.1, stop: 90, stop0: 90, tp: 130, high: 100, atr0: 1, trail: 1.5, stopDist0: 10, openCandle: b.state.candleIdx, openTs: Date.now() }); b.state.cash -= 100.1;
  tables.pb_state.push({ name: 'crypto', data: 'gz:' + zlib.gzipSync(JSON.stringify(Object.assign(b.state, { savedAt: Date.now() - 1000 }))).toString('base64') });
  const port = 3400 + Math.floor(Math.random() * 90), env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, PORT: String(port), DATA_DIR: path.join(dir, 'disk'), SLOTS: 'crypto', BACKTEST: 'off', FRESH_START: 'off', LAB: 'off', ADMIN_TOKEN: 'db-admin', POLL_MS: '2000', VAULT_TRADE_SEC: '1', SUPABASE_URL: API, SUPABASE_SERVICE_KEY: KEY };
  const child = spawn(process.execPath, ['-r', FAKE, 'server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] }); let log = ''; child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  const B = 'http://127.0.0.1:' + port, until = async (f, what) => { for (let i = 0; i < 80; i++) { try { if (await f()) return; } catch (e) { } await sleep(500); } throw new Error('timed out: ' + what + '\n' + log.slice(-1500)); };
  const stored = () => { const r = tables.pb_state.find(x => x.name === 'crypto'); return JSON.parse(zlib.gunzipSync(Buffer.from(r.data.slice(3), 'base64'))); };
  try {
    await until(async () => /restored crypto from database/.test(log) && (await (await fetch(B + '/api/funds')).json()).books[0].open === 1, 'restored from the database');
    await until(async () => (await fetch(B + '/api/trade/close', { method: 'POST', headers: { 'x-admin-token': 'db-admin' }, body: '{"key":"book:crypto:7"}' })).status === 200, 'manual exit');
    await until(() => stored().positions.length === 0 && stored().trades.length === 1, 'the closed trade reaches the database');
    const h = await (await fetch(B + '/api/history/status')).json(); assert.ok(h.db && h.db.configured);
    assert.ok(!log.includes(KEY) && !JSON.stringify(h).includes(KEY), 'the key is never logged or served'); assert.strictEqual(unauth, 0);
    console.log('database checks passed');
  } finally { child.kill('SIGKILL'); await sleep(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
  srv.close(); process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
