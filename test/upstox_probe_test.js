'use strict';
// Upstox feed test: no token, a working fake Upstox, and a failing one that echoes the auth header. The token must never appear in the output.
// node test/upstox_probe_test.js
const http = require('http'), path = require('path'), assert = require('assert'), { execFile } = require('child_process');
const SECRET = 'test-secret-token-123';
// a child process (the module reads its env at load); async, so the fake server below can answer meanwhile
const run = env => new Promise((ok, fail) => execFile(process.execPath, ['-e', 'require(' + JSON.stringify(path.join(__dirname, '../lab/upstox.js')) + ').feedTest().then(r => console.log(JSON.stringify(r)))'],
  { env: Object.assign({ PATH: process.env.PATH, SystemRoot: process.env.SystemRoot }, env), encoding: 'utf8' }, (e, out) => e ? fail(e) : ok(JSON.parse(out))));

(async () => {
  // 1. no token: no network call at all
  assert.deepStrictEqual(await run({}), { feed: 'upstox', ok: false, note: 'no token' });

  // 2. a fake Upstox that answers like the real API, and records what it was asked
  const seen = [];
  let mode = 'ok';
  const srv = http.createServer((req, res) => {
    seen.push({ url: decodeURIComponent(req.url), auth: req.headers.authorization });
    if (mode === 'fail') { res.writeHead(401, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ status: 'error', errors: [{ message: 'Invalid token used to access API: ' + req.headers.authorization }] })); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.url.startsWith('/v3/market-quote/ltp')) return res.end(JSON.stringify({ status: 'success', data: { 'NSE_INDEX:Nifty 50': { last_price: 26123.45, instrument_token: 'NSE_INDEX|Nifty 50', cp: 26000 } } }));
    if (req.url.startsWith('/v3/historical-candle/')) return res.end(JSON.stringify({ status: 'success', data: { candles: [['2026-11-27T00:00:00+05:30', 26050, 26200, 25990, 26100.5, 0, 0], ['2026-11-26T00:00:00+05:30', 25900, 26080, 25880, 26040, 0, 0]] } }));
    res.writeHead(404); res.end('{}');
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const API = 'http://127.0.0.1:' + srv.address().port;
  try {
    const ok = await run({ UPSTOX_TOKEN: SECRET, UPSTOX_API: API });
    assert.strictEqual(ok.ok, true, JSON.stringify(ok)); assert.deepStrictEqual(ok.status, { quote: 200, candle: 200 });
    assert.strictEqual(ok.sample.nifty50, 26123.45); assert.strictEqual(ok.sample.candleDate, '2026-11-27', 'newest candle'); assert.strictEqual(ok.error, null); assert.ok(ok.ms >= 0);
    assert.strictEqual(seen.length, 2, 'exactly two calls'); assert.ok(seen.every(s => s.auth === 'Bearer ' + SECRET), 'token sent to Upstox only in the header');
    assert.ok(/instrument_key=NSE_INDEX\|Nifty 50/.test(seen[0].url) && /\/historical-candle\/NSE_INDEX\|Nifty 50\/days\/1\//.test(seen[1].url), 'read-only quote and daily candle');

    mode = 'fail';
    const bad = await run({ UPSTOX_TOKEN: SECRET, UPSTOX_API: API }), text = JSON.stringify(bad);
    assert.strictEqual(bad.ok, false); assert.deepStrictEqual(bad.status, { quote: 401, candle: 401 }); assert.ok(/HTTP 401/.test(bad.error), bad.error);
    assert.ok(!text.includes(SECRET) && !/Bearer\s+(?!\*\*\*)/.test(text), 'token never in the output: ' + text);

    const down = await run({ UPSTOX_TOKEN: SECRET, UPSTOX_API: 'http://127.0.0.1:1' });
    assert.strictEqual(down.ok, false); assert.deepStrictEqual(down.status, { quote: null, candle: null }); assert.ok(down.error && !JSON.stringify(down).includes(SECRET));
    console.log('upstox probe checks passed');
  } finally { srv.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
