'use strict';
/* Upstox Market Data Feed V3: live prices over one WebSocket (READ-ONLY, Analytics Token). No dependencies.
 * Needs a global WebSocket (Node 22+). Messages are protobuf (MarketDataFeed.proto V3); only the fields used here are decoded.
 * get(key) returns the last quote; fresh(key, ms) is true only while the connection is alive and the exchange traded recently.
 * Everything fails soft: without a token or a connection the callers keep using the REST feeds. */
const E = process.env;
const UPX = require('./upstox.js');
const MAX_KEYS = +E.UPSTOX_STREAM_MAX || 1500;
const quotes = new Map(), want = new Map();   // key -> {ltp, cp, ltt, at, ...} ; key -> {mode, until}
const S = { connected: false, connects: 0, messages: 0, lastMsgAt: 0, lastError: null, markets: {}, backoff: 2000, started: false, decodeErrors: 0 };
let ws = null, timer = null, watchdog = null, opening = null, connecting = false;
const OPEN_MS = +E.UPSTOX_STREAM_OPEN_MS || 20000, SILENT_MS = 120000;
const available = () => typeof WebSocket === 'function';

/* ---------- protobuf (wire format) ---------- */
function reader(buf) {
  let p = 0; const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const varint = () => { let r = 0, m = 1, b; do { if (p >= buf.length) throw new Error('truncated'); b = buf[p++]; r += (b & 127) * m; m *= 128; } while (b & 128); return r; };
  return {
    more: () => p < buf.length,
    next() {
      const tag = varint(), f = Math.floor(tag / 8), w = tag % 8;
      if (w === 0) return { f, v: varint() };
      if (w === 1) { const v = view.getFloat64(p, true); p += 8; return { f, v }; }
      if (w === 2) { const n = varint(); if (p + n > buf.length) throw new Error('truncated'); const v = buf.subarray(p, p + n); p += n; return { f, v }; }
      if (w === 5) { const v = view.getFloat32(p, true); p += 4; return { f, v }; }
      throw new Error('wire type ' + w);
    }
  };
}
const fields = (buf, fn) => { const r = reader(buf); while (r.more()) { const x = r.next(); fn(x.f, x.v); } };
const text = b => Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString('utf8');
function ltpc(b, q) { fields(b, (f, v) => { if (f === 1) q.ltp = v; else if (f === 2) q.ltt = v; else if (f === 4) q.cp = v; }); }
function bidAsk(b, q) { fields(b, (f, v) => { if (f === 1) q.bidQ = v; else if (f === 2) q.bid = v; else if (f === 3) q.askQ = v; else if (f === 4) q.ask = v; }); }
function greeks(b, q) { fields(b, (f, v) => { const n = [null, 'delta', 'theta', 'gamma', 'vega', 'rho'][f]; if (n) q[n] = v; }); }
function dayOhlc(b, q) { fields(b, (f, v) => { if (f !== 1) return; const o = {}; fields(v, (g, x) => { const n = [null, 'interval', 'o', 'h', 'l', 'c', 'vol', 'ts'][g]; if (n) o[n] = g === 1 ? text(x) : x; }); if (o.interval === '1d') q.day = o; }); }
function marketFull(b, q) { let seenDepth = false; fields(b, (f, v) => { if (f === 1) ltpc(v, q); else if (f === 2) fields(v, (g, x) => { if (g === 1 && !seenDepth) { seenDepth = true; bidAsk(x, q); } }); else if (f === 3) greeks(v, q); else if (f === 4) dayOhlc(v, q); else if (f === 5) q.atp = v; else if (f === 6) q.volume = v; else if (f === 7) q.oi = v; else if (f === 8) q.iv = v; }); }
function indexFull(b, q) { fields(b, (f, v) => { if (f === 1) ltpc(v, q); else if (f === 2) dayOhlc(v, q); }); }
function firstLevel(b, q) { fields(b, (f, v) => { if (f === 1) ltpc(v, q); else if (f === 2) bidAsk(v, q); else if (f === 3) greeks(v, q); else if (f === 4) q.volume = v; else if (f === 5) q.oi = v; else if (f === 6) q.iv = v; }); }
function feed(b, q) { fields(b, (f, v) => { if (f === 1) ltpc(v, q); else if (f === 2) fields(v, (g, x) => { if (g === 1) marketFull(x, q); else if (g === 2) indexFull(x, q); }); else if (f === 3) firstLevel(v, q); }); }
const MARKET = ['PRE_OPEN_START', 'PRE_OPEN_END', 'NORMAL_OPEN', 'NORMAL_CLOSE', 'CLOSING_START', 'CLOSING_END'];
function decode(buf) {   // FeedResponse -> { type, feeds: {key: partial quote}, markets }
  const out = { type: 0, feeds: {}, markets: null };
  fields(buf, (f, v) => {
    if (f === 1) out.type = v;
    else if (f === 2) { let key = null, body = null; fields(v, (g, x) => { if (g === 1) key = text(x); else if (g === 2) body = x; }); if (key && body) { const q = {}; feed(body, q); out.feeds[key] = q; } }
    else if (f === 4) fields(v, (g, x) => { if (g !== 1) return; let seg = null, st = 0; fields(x, (h, y) => { if (h === 1) seg = text(y); else if (h === 2) st = y; }); if (seg) (out.markets || (out.markets = {}))[seg] = MARKET[st] || String(st); });
  });
  return out;
}

/* ---------- connection ---------- */
const send = (method, keys, mode) => { if (!ws || ws.readyState !== 1 || !keys.length) return; for (let i = 0; i < keys.length; i += 100) ws.send(new TextEncoder().encode(JSON.stringify({ guid: 'pb' + Date.now().toString(36) + i, method, data: mode ? { mode, instrumentKeys: keys.slice(i, i + 100) } : { instrumentKeys: keys.slice(i, i + 100) } }))); };
function sendAll() { const by = {}; want.forEach((w, k) => (by[w.mode] || (by[w.mode] = [])).push(k)); Object.keys(by).forEach(m => send('sub', by[m], m)); }
function onMessage(data) {
  S.messages++; S.lastMsgAt = Date.now();
  let d; try { d = decode(new Uint8Array(data)); } catch (e) { S.decodeErrors++; S.lastError = 'decode: ' + e.message; return; }
  if (d.markets) Object.assign(S.markets, d.markets);
  const now = Date.now();
  Object.keys(d.feeds).forEach(k => { const q = quotes.get(k) || {}; Object.assign(q, d.feeds[k]); q.at = now; quotes.set(k, q); });
}
/* A socket is finished: forget it and try again. Node reports a failed handshake with 'error' only (no 'close' ever follows),
 * so every way of losing a socket must end here; retrying only on 'close' once left the stream dead for days. */
function drop(sock, why) {
  if (ws !== sock) return;
  clearTimeout(opening); ws = null; if (S.connected) console.log('upstox stream closed', why); S.connected = false;
  try { sock.close(); } catch (e) { /* never opened */ }
  retry();
}
async function connect() {
  clearTimeout(timer); timer = null;
  if (ws || connecting) return;   // one socket at a time: Upstox limits the connections per account
  if (!UPX.configured() || !want.size) { retry(30000); return; }
  connecting = true;
  try {
    const j = await UPX._get('/v3/feed/market-data-feed/authorize', 15000, 2);
    const url = j && j.data && (j.data.authorized_redirect_uri || j.data.authorizedRedirectUri); if (!url) throw new Error('no feed address in the authorize reply');
    if (!S.started) return;
    const sock = new WebSocket(url); sock.binaryType = 'arraybuffer'; ws = sock;
    opening = setTimeout(() => { if (ws === sock && !S.connected) { S.lastError = 'connection timed out'; drop(sock, 'timeout'); } }, OPEN_MS); if (opening.unref) opening.unref();
    sock.onopen = () => { if (ws !== sock) return; clearTimeout(opening); S.connected = true; S.connects++; S.backoff = 2000; S.lastMsgAt = Date.now(); S.lastError = null; sendAll(); console.log('upstox stream connected,', want.size, 'instruments'); };
    sock.onmessage = m => { if (ws === sock && typeof m.data !== 'string') onMessage(m.data); };
    sock.onerror = () => { if (ws !== sock) return; S.lastError = 'connection error'; drop(sock, 'error'); };
    sock.onclose = ev => drop(sock, ev.code);
  } catch (e) { S.lastError = String(e.message).slice(0, 200); retry(); }
  finally { connecting = false; }
}
function retry(ms) { if (timer || !S.started) return; const w = ms || S.backoff; if (!ms) S.backoff = Math.min(S.backoff * 2, 60000); timer = setTimeout(connect, w); if (timer.unref) timer.unref(); }
function sweep() {
  const now = Date.now(), gone = [];
  want.forEach((w, k) => { if (w.until && now > w.until) { want.delete(k); gone.push(k); } });
  if (gone.length) { send('unsub', gone); gone.forEach(k => quotes.delete(k)); }
  // the exchange is open but nothing arrived for 2 minutes: the connection is dead even if it still looks open.
  // NSE hours are checked by the clock too, because the last status heard before a silent death may say "closed".
  if (ws && S.connected && now - S.lastMsgAt > SILENT_MS && (Object.keys(S.markets).some(m => S.markets[m] === 'NORMAL_OPEN') || nseHours(now))) { S.lastError = 'no data for 2 minutes, reconnecting'; drop(ws, 'silent'); }
  if (S.started && !ws && !timer && !connecting) retry();   // last line of defence: never sit without a socket or a retry
}
const nseHours = now => { const t = new Date(now + 19800e3), d = t.getUTCDay(), m = t.getUTCHours() * 60 + t.getUTCMinutes(); return d >= 1 && d <= 5 && m >= 555 && m <= 930; };
function start() {
  if (S.started) return true;
  if (!available()) { S.lastError = 'this Node version has no WebSocket (needs Node 22)'; return false; }
  if (!UPX.configured()) return false;
  S.started = true; watchdog = setInterval(sweep, 15000); if (watchdog.unref) watchdog.unref(); connect(); return true;
}
function stop() { S.started = false; clearTimeout(opening); clearTimeout(timer); timer = null; clearInterval(watchdog); if (ws) { const s = ws; ws = null; S.connected = false; try { s.close(); } catch (e) { /* closing */ } } }
/* subscribe(keys, {mode:'ltpc'|'full', ttl}) — without ttl the subscription is permanent; a permanent one is never turned into a temporary one */
function subscribe(keys, o) {
  const mode = (o && o.mode) || 'ltpc', until = o && o.ttl ? Date.now() + o.ttl : 0, add = [], up = [];
  (keys || []).forEach(k => {
    if (!k) return; const w = want.get(k);
    if (!w) { if (want.size >= MAX_KEYS) return; want.set(k, { mode, until }); add.push(k); return; }
    if (w.until) w.until = until ? Math.max(w.until, until) : 0;
    if (mode === 'full' && w.mode !== 'full') { w.mode = 'full'; up.push(k); }
  });
  if (add.length) send('sub', add, mode); if (up.length) send('change_mode', up, 'full');
  if (add.length && S.started && !ws && !timer) retry(500);
}
const get = key => quotes.get(key) || null;
function fresh(key, maxAgeMs) {   // usable for trading decisions: live connection, and a trade time (or update) within maxAgeMs
  const q = quotes.get(key); if (!S.connected || !q || !(q.ltp > 0)) return null;
  const t = q.ltt > 1e12 ? q.ltt : q.at; return Date.now() - t <= (maxAgeMs || 60000) ? q : null;
}
const status = () => ({ available: available(), started: S.started, connected: S.connected, subscribed: want.size, quotes: quotes.size, messages: S.messages, lastMsgAt: S.lastMsgAt || null, connects: S.connects, decodeErrors: S.decodeErrors, lastError: S.lastError, markets: S.markets });
module.exports = { start, stop, subscribe, get, fresh, status, decode };
