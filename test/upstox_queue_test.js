'use strict';
// Requests a person is waiting for must not queue behind background downloads. Stand-in Upstox that takes 300 ms per call.
// node test/upstox_queue_test.js
const http = require('http'), assert = require('assert');
let now = 0, peak = 0, fail429 = false; const seen = [];
const srv = http.createServer((req, res) => {
  const bulk = req.url.includes('bulk'); seen.push(bulk ? 'bulk' : 'user'); now++; peak = Math.max(peak, now);
  setTimeout(() => { now--; res.writeHead(fail429 ? 429 : 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ status: 'success', data: {} })); }, 300);
});
srv.listen(0, async () => {
  process.env.UPSTOX_TOKEN = 'test'; process.env.UPSTOX_API = 'http://127.0.0.1:' + srv.address().port; process.env.UPSTOX_GAP_MS = '100';
  const U = require('../lab/upstox.js');
  try {
    const back = Array.from({ length: 20 }, () => U._get('/bulk', 5000, 0)); await new Promise(r => setTimeout(r, 450));
    const t0 = Date.now(); await Promise.all([U._get('/user1', 5000, 2), U._get('/user2', 5000, 2)]); const waited = Date.now() - t0;
    assert.ok(waited < 700, 'two user requests behind 20 background ones took ' + waited + ' ms');
    assert.ok(seen.filter(x => x === 'bulk').length < 10, 'the background requests were overtaken');
    await Promise.all(back); assert.ok(peak <= 4, 'background holds two slots at most (peak ' + peak + ')');
    // after a 429 background work rests, a person does not
    fail429 = true; await U._get('/x', 5000, 1).catch(() => {}); fail429 = false;
    let ran = false; U._get('/bulk', 5000, 0).then(() => { ran = true; }, () => {});
    await U._get('/user3', 5000, 2); await new Promise(r => setTimeout(r, 600)); assert.ok(!ran, 'background held back after a 429');
    console.log('upstox queue checks passed (user requests waited ' + waited + ' ms)');
  } catch (e) { console.error(e.message); process.exitCode = 1; }
  srv.close(); process.exit(process.exitCode || 0);
});
