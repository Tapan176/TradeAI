'use strict';
/* Long price history, copied from Upstox into Postgres a little at a time: 1-minute candles from January 2022 (one row a month)
 * and daily candles from January 2000 (one row a decade). Newest months first for every instrument, so recent data arrives early.
 * It runs only while NSE is closed, one request every HISTORY_GAP_MS, and stops at HISTORY_MAX_MB. Restarts resume from what is stored. */
const DB = require('./pgstore.js'), UPX = require('./upstox.js');
const E = process.env, GAP = +E.HISTORY_GAP_MS || 4000, MAX_MB = +E.HISTORY_MAX_MB || 400, FIRST_YEAR = Math.max(2022, +E.HISTORY_FROM_YEAR || 2022);
const S = { running: false, done: 0, total: 0, bars: 0, stored: 0, dbMB: null, current: null, lastErr: null, full: false, failed: 0, lastRunAt: 0 };
const ist = ms => new Date(ms + 19800e3);
const isoDay = ms => ist(ms).toISOString().slice(0, 10);
const monthStart = (y, m) => Date.UTC(y, m, 1) - 19800e3;                       // IST midnight, as a real instant
const monthId = (y, m) => new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);

/* the work list, newest first: months interleaved across instruments, then the daily decades */
function plan(keys, now) {
  const d = ist(now), jobs = []; let y = d.getUTCFullYear(), m = d.getUTCMonth();
  for (; y >= FIRST_YEAR; ) {
    for (const key of keys) jobs.push({ key, tf: '1m', period: monthId(y, m), from: monthStart(y, m), to: Math.min(now, monthStart(y, m + 1) - 86400e3), open: monthStart(y, m + 1) > now });
    if (--m < 0) { m = 11; y--; }
  }
  const daily = []; for (let dec = Math.floor(d.getUTCFullYear() / 10) * 10; dec >= 2000; dec -= 10) for (const key of keys) daily.push({ key, tf: '1d', period: dec + '-01-01', from: monthStart(dec, 0), to: Math.min(now, monthStart(dec + 10, 0) - 86400e3), open: monthStart(dec + 10, 0) > now });
  return daily.concat(jobs);                                                    // daily is few requests and useful at once
}
/* a stored period is final once it ended before it was saved; the running period is refreshed at most once a day, after the close */
function needed(job, have, now) {
  if (!have) return true; if (have.complete) return false;
  if (!job.open) return true;
  const at = Date.parse(have.updated_at), t = ist(now), close = Date.parse(isoDay(now) + 'T15:45:00+05:30');
  return now - at > 20 * 3600e3 || (at < close && now > close && t.getUTCDay() > 0 && t.getUTCDay() < 6);
}
const quietTime = now => { const t = ist(now), mins = t.getUTCHours() * 60 + t.getUTCMinutes(); return t.getUTCDay() === 0 || t.getUTCDay() === 6 || mins < 9 * 60 || mins > 15 * 60 + 40; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* what is stored, read from the database twice a day and kept up to date in between (the free plan counts transfer) */
let KNOWN = null, knownAt = 0;
const idOf = (k, tf, period) => k + '|' + tf + '|' + period;
async function known() { if (!KNOWN || Date.now() - knownAt > 12 * 3600e3) { KNOWN = new Map((await DB.coverage()).map(r => [idOf(r.instrument_key, r.tf, r.period), r])); knownAt = Date.now(); } return KNOWN; }
async function pass(keys, opts) {
  if (S.running || !DB.configured() || !UPX.configured() || !keys.length) return;
  S.running = true; S.lastRunAt = Date.now(); const o = opts || {}; let streak = 0;
  try {
    const have = await known(), all = plan(keys, Date.now()), todo = all.filter(j => needed(j, have.get(idOf(j.key, j.tf, j.period)), Date.now()));
    S.total = all.length; S.done = all.length - todo.length; S.stored = have.size; S.full = false;
    for (let i = 0; i < todo.length; i++) {
      if (!o.anytime && !quietTime(Date.now())) break;
      if (i % 25 === 0) { S.dbMB = Math.round((await DB.dbBytes()) / 1e6); if (S.dbMB >= MAX_MB) { S.full = true; console.log('history: stopped at', S.dbMB, 'MB (HISTORY_MAX_MB ' + MAX_MB + ')'); break; } }
      const j = todo[i]; S.current = j.key + ' ' + j.tf + ' ' + j.period;
      try {
        const cs = await UPX.candlesRange(j.key, j.tf === '1m' ? 'minutes' : 'days', 1, j.from, j.to, 0);
        await DB.saveCandles(j.key, j.tf, j.period, cs, !j.open); have.set(idOf(j.key, j.tf, j.period), { complete: !j.open, updated_at: new Date().toISOString() }); S.stored = have.size; S.done++; S.bars += cs.length; streak = 0;
      } catch (e) { S.failed++; S.lastErr = e.message; if (++streak >= 5) { console.error('history: pausing after repeated errors:', e.message); break; } await sleep(GAP * 5); }
      await sleep(GAP);
    }
    if (S.done) console.log('history:', S.done + '/' + S.total, 'periods stored,', S.bars, 'candles added since start');
  } catch (e) { S.lastErr = e.message; console.error('history', e.message); }
  finally { S.running = false; S.current = null; }
}
/* 15-minute candles for the backtester from the stored minutes; null when the store does not yet cover the whole span */
async function stored15(key, days) {
  if (!DB.configured()) return null;
  const now = Date.now(), d = ist(Math.max(now - days * 86400e3, monthStart(FIRST_YEAR, 0))), first = monthId(d.getUTCFullYear(), d.getUTCMonth());
  const cur = ist(now), want = (cur.getUTCFullYear() - d.getUTCFullYear()) * 12 + cur.getUTCMonth() - d.getUTCMonth() + 1;
  const have = (await DB.coverage(key)).filter(r => r.tf === '1m' && r.period >= first);
  if (have.length < want || have.some(r => r.period < monthId(cur.getUTCFullYear(), cur.getUTCMonth()) && !r.complete)) return null;
  const out = []; let y = d.getUTCFullYear(), m = d.getUTCMonth();
  for (let i = 0; i < want; i++) {   // a month at a time keeps memory small
    for (const b of await DB.loadCandles(key, '1m', monthId(y, m), monthId(y, m))) { const t = Math.floor(b.t / 900) * 900, last = out[out.length - 1];
      if (last && last.t === t) { if (b.h > last.h) last.h = b.h; if (b.l < last.l) last.l = b.l; last.c = b.c; last.v += b.v; } else out.push({ t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }); }
    if (++m > 11) { m = 0; y++; }
  }
  return out.filter(b => b.t * 1000 >= now - days * 86400e3);
}
function start(symbols) {
  if (!DB.configured()) return false;
  const run = () => pass(symbols().filter((k, i, a) => k && a.indexOf(k) === i)).catch(e => console.error('history', e.message));
  setTimeout(run, +E.HISTORY_FIRST_MS || 90000); setInterval(run, +E.HISTORY_EVERY_MS || 15 * 60e3); return true;
}
const status = () => Object.assign({ enabled: DB.configured() && UPX.configured(), maxMB: MAX_MB, db: DB.status() }, S);
module.exports = { start, pass, plan, needed, stored15, status };
