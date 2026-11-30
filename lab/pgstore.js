'use strict';
/* Postgres (Supabase) through its REST interface, no packages. Needs SUPABASE_URL and SUPABASE_SERVICE_KEY, server side only: that key
 * bypasses row security, so it never reaches a page, a log or git. Tables are in db/schema.sql.
 *   pb_state    a backup copy of every account (same compressed text as the other backups)
 *   pb_candles  long price history: one row per instrument, interval and period */
const zlib = require('zlib');
const E = process.env, BASE = (E.SUPABASE_URL || '').trim().replace(/\/+$/, ''), KEY = (E.SUPABASE_SERVICE_KEY || '').trim();
const S = { ok: 0, errs: 0, lastErr: null, lastOkAt: 0 };
const configured = () => !!(BASE && KEY);
const clean = s => (KEY ? String(s || '').split(KEY).join('***') : String(s || '')).slice(0, 200);
async function rest(path, opts, ms) {
  const o = opts || {}, c = new AbortController(), t = setTimeout(() => c.abort(), ms || 20000);
  try {
    const r = await fetch(BASE + '/rest/v1/' + path, { method: o.method || 'GET', body: o.body, signal: c.signal, headers: Object.assign({ apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Accept: 'application/json' }, o.prefer ? { Prefer: o.prefer } : {}) });
    const text = await r.text();
    if (!r.ok) { let m = text; try { m = JSON.parse(text).message || text; } catch (e) { /* plain text */ } throw new Error('database HTTP ' + r.status + ' ' + m); }
    S.ok++; S.lastOkAt = Date.now(); return text ? JSON.parse(text) : null;
  } catch (e) { S.errs++; S.lastErr = clean(e.name === 'AbortError' ? 'database timed out' : e.message); throw new Error(S.lastErr); } finally { clearTimeout(t); }
}
const upsert = (table, conflict, row) => rest(table + '?on_conflict=' + conflict, { method: 'POST', body: JSON.stringify(row), prefer: 'resolution=merge-duplicates,return=minimal' });

/* ---------- account backups ---------- */
const saveState = (name, data) => upsert('pb_state', 'name', { name, data, saved_at: new Date().toISOString() });
async function loadState(name) { const r = await rest('pb_state?select=data&name=eq.' + encodeURIComponent(name)); return r && r[0] ? r[0].data : null; }

/* ---------- candles: integer deltas, gzipped. A month of 1-minute bars takes a few tens of kilobytes ---------- */
function encode(cs) {
  let scale = 100; for (const b of cs) for (const x of [b.o, b.h, b.l, b.c]) while (scale < 1e4 && Math.abs(Math.round(x * scale) - x * scale) > 1e-6) scale *= 10;
  const k = x => Math.round(x * scale), col = { s: scale, t: [], c: [], o: [], h: [], l: [], v: [] }; let pt = 0, pc = 0;
  for (const b of cs) { const c = k(b.c); col.t.push(b.t - pt); col.c.push(c - pc); col.o.push(k(b.o) - c); col.h.push(k(b.h) - c); col.l.push(k(b.l) - c); col.v.push(Math.round(b.v || 0)); pt = b.t; pc = c; }
  return '\\x' + zlib.gzipSync(JSON.stringify(col), { level: 9 }).toString('hex');   // Postgres bytea literal
}
function decode(data) {
  if (!data) return [];
  const col = JSON.parse(zlib.gunzipSync(Buffer.from(String(data).replace(/^\\x/, ''), 'hex')).toString('utf8')), s = col.s, out = new Array(col.t.length); let t = 0, c = 0;
  for (let i = 0; i < out.length; i++) { t += col.t[i]; c += col.c[i]; out[i] = { t, o: (c + col.o[i]) / s, h: (c + col.h[i]) / s, l: (c + col.l[i]) / s, c: c / s, v: col.v[i] }; }
  return out;
}
const saveCandles = (key, tf, period, cs, complete) => upsert('pb_candles', 'instrument_key,tf,period', { instrument_key: key, tf, period, bars: cs.length, first_t: cs.length ? cs[0].t : null, last_t: cs.length ? cs[cs.length - 1].t : null, complete: !!complete, data: cs.length ? encode(cs) : null, updated_at: new Date().toISOString() });
/* which periods are stored (without the candles), for one instrument or all */
async function coverage(key) {
  const only = key ? '&instrument_key=eq.' + encodeURIComponent(key) : '';
  const out = []; for (let off = 0; ; off += 1000) { const r = await rest('pb_candles?select=instrument_key,tf,period,bars,complete,updated_at&order=instrument_key,tf,period&limit=1000&offset=' + off + only); out.push.apply(out, r || []); if (!r || r.length < 1000 || off > 200000) return out; }
}
async function loadCandles(key, tf, fromPeriod, toPeriod) {
  const q = 'pb_candles?select=period,data&instrument_key=eq.' + encodeURIComponent(key) + '&tf=eq.' + tf + '&order=period' + (fromPeriod ? '&period=gte.' + fromPeriod : '') + (toPeriod ? '&period=lte.' + toPeriod : '');
  const out = []; for (let off = 0; ; off += 24) { const r = await rest(q + '&limit=24&offset=' + off, null, 60000); (r || []).forEach(x => { for (const b of decode(x.data)) out.push(b); }); if (!r || r.length < 24 || off > 1200) return out; }
}
const dbBytes = async () => +(await rest('rpc/pb_db_bytes', { method: 'POST', body: '{}' }));
const status = () => ({ configured: configured(), ok: S.lastOkAt > 0 && Date.now() - S.lastOkAt < 15 * 60e3, calls: S.ok + S.errs, errs: S.errs, lastErr: S.lastErr });
module.exports = { configured, saveState, loadState, saveCandles, loadCandles, coverage, dbBytes, encode, decode, status };
