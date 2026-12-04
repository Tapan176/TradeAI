'use strict';
// The live stream must come back after any way of losing it. Stand-in Upstox: refuses the handshake, then never answers it, then accepts and drops.
// node test/stream_reconnect_test.js
const http = require('http'), crypto = require('crypto'), assert = require('assert');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let upgrades = 0; const socks = new Set();
const srv = http.createServer((q, r) => r.end(JSON.stringify({ status: 'success', data: { authorized_redirect_uri: 'ws://127.0.0.1:' + srv.address().port + '/ws' } })));
srv.on('upgrade', (q, s) => {
  upgrades++; socks.add(s); s.on('error', () => {});
  if (upgrades === 1) return s.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');   // refused: Node fires 'error' only
  if (upgrades === 2) return;                                                              // never answered: stuck connecting
  const accept = crypto.createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  s.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  if (upgrades === 3) setTimeout(() => s.destroy(), 300);                                   // dropped without a close frame
});
const until = async (f, what) => { for (let i = 0; i < 200; i++) { if (f()) return; await sleep(100); } throw new Error('timed out: ' + what); };
srv.listen(0, async () => {
  process.env.UPSTOX_TOKEN = 'test'; process.env.UPSTOX_API = 'http://127.0.0.1:' + srv.address().port; process.env.UPSTOX_GAP_MS = '1'; process.env.UPSTOX_STREAM_OPEN_MS = '1000';
  const F = require('../lab/upstox-feed.js');
  try {
    F.subscribe(['NSE_EQ|A']); F.start();
    await until(() => upgrades >= 2, 'retry after a refused handshake');
    await until(() => upgrades >= 3, 'retry after a handshake that never answers');
    await until(() => upgrades >= 4 && F.status().connected, 'reconnect after a dropped connection');
    F.subscribe(['NSE_EQ|B']); await sleep(1000);
    assert.strictEqual(upgrades, 4, 'one socket at a time');
    console.log('stream reconnect checks passed');
  } catch (e) { console.error(e.message, F.status()); process.exitCode = 1; }
  F.stop(); socks.forEach(s => s.destroy()); srv.close();
});
