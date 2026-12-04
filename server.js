'use strict';
/* PaperBot server v3 — zero dependencies (Node >= 18). Runs independently of any browser:
 *   india     live NSE ETFs (Yahoo Finance, unofficial) — trades only 09:15–15:30 IST, daily bars, learning ON
 *   crypto    live Coinbase/Kraken prices (15m bars by default), 24/7, learning ON
 *   practice  endless replay of 24 real NSE indices (2016→now): learns continuously; its learned state warm-starts `india`
 * Each bot persists separately (file and/or Upstash Redis REST) and resumes after restarts.
 *
 * ENV: PORT · ADMIN_TOKEN · DATA_DIR · UPSTASH_REDIS_REST_URL/TOKEN · SELF_URL (self-ping) · SLOTS=india,crypto,practice
 *      CRYPTO_FEED=auto|coinbase|kraken|sim · GRANULARITY=900 · POLL_MS=10000 · PRACTICE_BARS_PER_POLL=5
 *      START_BALANCE_INDIA=10000 · START_BALANCE_CRYPTO=20 · LEARNING=on|off (default on)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const PB = require('./engine.js');
try { const L = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'replay', 'strategy_library.json'), 'utf8')); if (process.env.LIBRARY !== 'off') PB.setLibrary(L.specs); } catch (e) { console.log('strategy library not loaded:', e.message); }
const FNO = require('./fno.js');

const PORT = +process.env.PORT || 3000;
const TOKEN = process.env.ADMIN_TOKEN || '';
const POLL = +process.env.POLL_MS || 10000;
const GRAN = +process.env.GRANULARITY || 900;
// LIVE_WARM=on copies what the practice bot learned into the live bots. Default OFF: after a full 10-year replay the learner's last-regime
// stats had every trend arm in 'shadow', i.e. a live bot that sits in cash. Off = live bots start in 'explore' (small real trades) and learn live.
const LIVE_WARM = process.env.LIVE_WARM === 'on';
const LEARN = (process.env.LEARNING || 'on') !== 'off';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const UP_URL = process.env.UPSTASH_REDIS_REST_URL, UP_TOK = process.env.UPSTASH_REDIS_REST_TOKEN;
const WANT = (process.env.SLOTS || 'nse,fno,instocks,gstocks,macro,india,crypto').split(',').map(s => s.trim());
const CRYPTO_FEED = (process.env.CRYPTO_FEED || 'auto').toLowerCase();
const PBPP = +process.env.PRACTICE_BARS_PER_POLL || 5;
const UA = { 'User-Agent': 'Mozilla/5.0 paperbot/3.0', Accept: 'application/json' };

const IN_SYMS = { NIFTYBEES: 'NIFTYBEES.NS', JUNIORBEES: 'JUNIORBEES.NS', BANKBEES: 'BANKBEES.NS', ITBEES: 'ITBEES.NS', PSUBNKBEES: 'PSUBNKBEES.NS', GOLDBEES: 'GOLDBEES.NS' };
const CRYPTO = ['BTC-USD', 'ETH-USD', 'SOL-USD'];
/* Indian brokers pay no interest on idle cash or margin, so live accounts earn none: profit comes from trades only.
 * Interest already credited (it showed as profit on accounts with no trades) is taken back once. CASH_YIELD=on restores it. */
const CASH_YIELD = process.env.CASH_YIELD === 'on';
function noCashYield(sl) {
  const S = sl.bot.state; if (CASH_YIELD) return;
  S.cfg.cashYieldPa = 0;
  if (S.interest > 0) {
    if (sl.name === 'fno') S.realized -= S.interest; else S.cash -= S.interest;
    console.log('removed', S.interest.toFixed(2), 'of simulated cash interest from', sl.name);
    S.interestRemoved = (S.interestRemoved || 0) + S.interest; S.interest = 0;
  }
}
/* Capital changes the owner asked for, applied once to an account that is already running: money is added, trades and history stay.
 * An account whose start amount was edited since (not at `from`) is left alone. */
const CAPITAL = { fno: { id: '2026-11-30-fno-1lakh', from: 50000, to: 100000 } };
function topUp(sl) {
  const c = CAPITAL[sl.name], S = sl.bot && sl.bot.state; if (!c || !S || S.capitalId === c.id) return;
  if (S.cfg.startBalance === c.from) {
    const d = c.to - c.from; S.cfg.startBalance = c.to; if (S.cfg.defaults) S.cfg.defaults.startBalance = c.to; S.peak += d; (S.equity || []).forEach(q => { if (q && typeof q.eq === 'number') q.eq += d; });
    console.log('capital of', sl.name, 'raised from', c.from, 'to', c.to);
  }
  S.capitalId = c.id;
}
const NO_TARGET = process.env.EXIT_TARGETS === 'off';   // EXIT_TARGETS=off: paper books never take profit at a price target. Default keeps the strategies' own targets (placeholders are shown as "no target")
const CF = require('./lab/cryptofeeds.js');
const KRAKEN = { 'BTC-USD': 'XBTUSD', 'ETH-USD': 'ETHUSD', 'SOL-USD': 'SOLUSD' };
const NSE_HDR = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36', Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' };
let NSE_IDS = new Set();
const YH = 'https://query1.finance.yahoo.com/v8/finance/chart/';

/* ---------- helpers ---------- */
const LABD = require('./lab/data.js'), BT = require('./lab/backtest.js'), UPX = require('./lab/upstox.js'), UPXF = require('./lab/upstox-feed.js');
async function jget(url, ms) {
  if (url.indexOf('finance.yahoo.com') > 0) return LABD.ygate(url, { ttl: /range=(2y|1y|5y|max)/.test(url) ? 6 * 3600e3 : /range=1d&/.test(url) ? 45000 : 30000, pri: 1, ms: Math.max(ms || 0, 15000) });   // one paced, cached, 429-aware queue for the whole process
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms || 9000);
  try { const r = await fetch(url, { headers: UA, signal: c.signal }); if (!r.ok) throw new Error(url.split('/')[2] + ' HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
const FORCE_OPEN = process.env.FORCE_MARKET_OPEN === '1';   // testing only: pretend NSE is open
function marketOpen(t) { return FORCE_OPEN || (t.day >= 1 && t.day <= 5 && t.mins >= 555 && t.mins <= 930); }
function istNow() { const d = new Date(Date.now() + 5.5 * 3600e3); return { day: d.getUTCDay(), mins: d.getUTCHours() * 60 + d.getUTCMinutes(), date: d.toISOString().slice(0, 10) }; }
const fsKey = n => path.join(DATA_DIR, 'state-' + n + '.json');
const upKey = n => 'paperbot:v3:' + n;
async function upstash(cmd, body) {
  const r = await fetch(UP_URL + '/' + cmd, { method: 'POST', headers: { Authorization: 'Bearer ' + UP_TOK }, body });
  if (!r.ok) throw new Error('upstash ' + r.status);
  return r.json();
}
const LAB = require('./lab/index.js'), zlib = require('zlib'), VAULT = require('./lab/vault.js'), DB = require('./lab/pgstore.js'), HIST = require('./lab/history.js'), MANUAL = require('./lab/manual.js');
const enc = obj => 'gz:' + zlib.gzipSync(JSON.stringify(obj), { level: 6 }).toString('base64');
const dec = str => { if (!str) return null; const s = String(str); return JSON.parse(s.startsWith('gz:') ? zlib.gunzipSync(Buffer.from(s.slice(3), 'base64')).toString('utf8') : s); };
const lastSaved = {}, vaultQ = {};
// Save order of safety: local file (instant, but wiped on every Render restart) -> Upstash and Postgres (survive restarts) -> GitHub vault (batched, see vaultStates)
const stamps = {};
/* savedAt says when the content last changed, so a restore can tell which backup is newer */
function stamped(name, obj) { const o = Object.assign({}, obj); delete o.savedAt; const h = require('crypto').createHash('sha1').update(JSON.stringify(o)).digest('hex'), s = stamps[name]; if (!s || s.h !== h) stamps[name] = { h, at: Date.now() }; o.savedAt = stamps[name].at; return o; }
async function persist(name, obj) {
  const z = enc(stamped(name, obj));
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(fsKey(name), z); } catch (e) { /* ephemeral FS ok */ }
  vaultQ[name] = z;
  if (DB.configured() && lastSaved['db:' + name] !== z) { try { await DB.saveState(name, z); lastSaved['db:' + name] = z; } catch (e) { console.error('persist database', name, e.message); } }
  if (UP_URL && UP_TOK && lastSaved[name] !== z) {
    if (z.length >= 950000) { console.error('persist', name, 'too big for upstash even compressed:', z.length); return; }
    try { await upstash('set/' + upKey(name), z); lastSaved[name] = z; } catch (e) { console.error('persist', name, e.message); }
  }
}
const RESTORED = {};   // slot -> where its saved state came from at boot (absent = started fresh)
async function restore(name) {
  try { if (UP_URL && UP_TOK) { const r = await upstash('get/' + upKey(name)); if (r && r.result) { console.log('restored', name, 'from upstash'); RESTORED[name] = 'Upstash'; return dec(r.result); } } } catch (e) { console.error('restore', name, e.message); }
  try { const o = dec(fs.readFileSync(fsKey(name), 'utf8')); if (o) { console.log('restored', name, 'from file'); RESTORED[name] = 'local file'; return o; } } catch (e) { /* none */ }
  // Postgres and the vault are both off this machine: take whichever holds the newer state (a failing database must not roll accounts back)
  const found = [];
  if (DB.configured()) { try { const t = await DB.loadState(name); if (t) found.push({ from: 'database', o: dec(t) }); } catch (e) { console.error('database restore', name, e.message); } }
  try { if (VAULT.configured()) { const t = await VAULT.get('State/slot-' + name + '.json.gz64'); if (t) found.push({ from: 'vault', o: dec(t) }); } } catch (e) { console.error('vault restore', name, e.message); }
  const best = found.filter(x => x.o).sort((a, b) => (b.o.savedAt || 0) - (a.o.savedAt || 0))[0];
  if (best) { console.log('restored', name, 'from', best.from); RESTORED[name] = best.from; return best.o; }
  return null;
}
const persistMode = () => [UP_URL && UP_TOK ? 'upstash' : null, DB.configured() ? 'postgres' : null, VAULT.configured() ? 'vault' : null, 'file'].filter(Boolean).join('+');
async function vaultStates(why) {   // slot snapshots into the GitHub vault: infrequent on purpose (keeps the repo small)
  if (!VAULT.configured()) return; const ks = Object.keys(vaultQ); if (!ks.length) return;
  ks.forEach(n => VAULT.put('State/slot-' + n + '.json.gz64', vaultQ[n])); try { await VAULT.flush(why || 'Slot state snapshot'); } catch (e) { console.error('vault states', e.message); }
}

/* ---------- feeds (NOT testable from the build sandbox: market-data hosts were blocked there) ---------- */
const feeds = {
  /* NSE public index feed (free, no key): https://www.nseindia.in/api/allIndices — all NSE indices, live intraday `last` + previousClose.
     NSE wants a browser-like UA + session cookie from the home page; we bootstrap one and retry the other host on failure. */
  async nseIndices() {
    if (UPX.configured()) { try { const q = await UPX.indices(Array.from(NSE_IDS)); feeds._idxSrc = 'upstox'; feeds._idxMissing = q.missing || [];
        if (q.missing && q.missing.length) { const R = loadReplay(), n = R ? R.dates.length : 0; q.missing.forEach(id => { const v = R && R.C[id] ? R.C[id][n - 1] : 0; if (v > 0) { q.px[id] = v; q.prev[id] = v; } }); }   // no live quote for this index: hold its last replay close (flat) so the slot still runs
        return q; } catch (e) { feeds._idxSrc = 'nse (upstox failed: ' + e.message + ')'; } }   // NSE blocks Render's IPs (HTTP 403); Upstox is the reliable free source
    const hosts = ['https://www.nseindia.in', 'https://www.nseindia.com'];
    let lastErr;
    for (const h of hosts) {
      try {
        if (!feeds._nseCookie || Date.now() - feeds._nseCookieAt > 10 * 60e3 || feeds._nseHost !== h) {
          const r0 = await fetch(h + '/', { headers: NSE_HDR });
          const sc = (r0.headers.getSetCookie ? r0.headers.getSetCookie() : [r0.headers.get('set-cookie') || '']).map(x => x.split(';')[0]).filter(Boolean).join('; ');
          feeds._nseCookie = sc; feeds._nseCookieAt = Date.now(); feeds._nseHost = h;
        }
        const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
        let r; try { r = await fetch(h + '/api/allIndices', { headers: Object.assign({}, NSE_HDR, { Cookie: feeds._nseCookie || '', Referer: h + '/market-data/live-market-indices' }), signal: c.signal }); } finally { clearTimeout(t); }
        if (!r.ok) throw new Error(h.split('/')[2] + ' HTTP ' + r.status);
        const j = await r.json();
        if (!j || !Array.isArray(j.data)) throw new Error('unexpected NSE payload');
        const px = {}, prev = {}; let moved = 0, n = 0, prevDay = '', vix = 0;
        for (const e of j.data) {
          if (String(e.index || '').toUpperCase() === 'INDIA VIX' && e.last > 0) vix = +e.last;
          const id = String(e.index || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
          if (!NSE_IDS.has(id) || !(e.last > 0)) continue;
          px[id] = +e.last; prev[id] = +e.previousClose; n++; if (e.last !== e.previousClose) moved++; if (e.previousDay) prevDay = e.previousDay;
        }
        if (n < NSE_IDS.size) throw new Error('NSE feed missing indices (' + n + '/' + NSE_IDS.size + ')');
        const m = /^(\d{2})-([A-Za-z]{3})-(\d{4})$/.exec(prevDay), MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
        const prevDate = m ? m[3] + '-' + String(MON[m[2].toLowerCase()]).padStart(2, '0') + '-' + m[1] : null;
        return { px, prev, prevDate, vix, fresh: moved >= Math.ceil(n / 2) };
      } catch (e) { lastErr = e; feeds._nseCookie = null; }
    }
    throw lastErr;
  },

  /* NSE option chain (best effort, free): /api/option-chain-indices?symbol=NIFTY. Falls back to MODELED prices when blocked. */
  async nseChain(sym) {
    if (UPX.configured()) { try { return await UPX.chain(sym); } catch (e) { feeds._chainErr = e.message; } }
    const h = feeds._nseHost || 'https://www.nseindia.in';
    if (!feeds._nseCookie) await feeds.nseIndices();   // bootstraps cookie
    const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
    let r; try { r = await fetch(h + '/api/option-chain-indices?symbol=' + sym, { headers: Object.assign({}, NSE_HDR, { Cookie: feeds._nseCookie || '', Referer: h + '/option-chain' }), signal: c.signal }); } finally { clearTimeout(t); }
    if (!r.ok) throw new Error('option-chain HTTP ' + r.status);
    const j = await r.json(), rec = j && j.records; if (!rec || !Array.isArray(rec.data)) throw new Error('unexpected option-chain payload');
    const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    const toIso = d => { const m = /^(\d{2})-([A-Za-z]{3})-(\d{4})$/.exec(d || ''); return m ? m[3] + '-' + String(MON[m[2].toLowerCase()]).padStart(2, '0') + '-' + m[1] : null; };
    const spot = +rec.underlyingValue, rows = {}, exps = new Set();
    for (const e of rec.data) {
      const exp = toIso(e.expiryDate), K = +e.strikePrice; if (!exp || !K || Math.abs(K / spot - 1) > 0.15) continue;
      const side = o => o ? { ltp: +o.lastPrice || 0, bid: +o.bidprice || 0, ask: +o.askPrice || 0, iv: +o.impliedVolatility || 0, oi: +o.openInterest || 0 } : null;
      (rows[exp] || (rows[exp] = {}))[K] = { ce: side(e.CE), pe: side(e.PE) }; exps.add(exp);
    }
    if (!exps.size) throw new Error('empty option chain');
    return { spot, expiries: Array.from(exps).sort(), rows };
  },
  async yahooBars(sym, range) {
    const j = await jget(YH + encodeURIComponent(sym) + '?range=' + (range || '2y') + '&interval=1d', 15000);
    const r = j.chart.result[0], q = r.indicators.quote[0], bars = [], dates = [];
    r.timestamp.forEach((t, i) => { if (q.open[i] == null || q.close[i] == null) return; bars.push({ o: q.open[i], h: q.high[i], l: q.low[i], c: q.close[i] }); dates.push(t); });
    return { bars, dates, meta: r.meta };
  },
  async coinbaseHistory() {
    const out = {};
    for (const p of CRYPTO) { const rows = await jget(`https://api.exchange.coinbase.com/products/${p}/candles?granularity=${GRAN}`); out[p] = rows.slice().reverse().map(r => ({ o: r[3], h: r[2], l: r[1], c: r[4] })); }
    return out;
  },
  async _ex(src) { const out = {}; for (const p of CRYPTO) { const cs = await CF.fromSource(src, p, GRAN === 900 ? '15m' : GRAN === 300 ? '5m' : GRAN === 3600 ? '1h' : '15m'); out[p] = cs.map(r => ({ o: r.o, h: r.h, l: r.l, c: r.c })); } return out; },
  async _exPrices(src) { const o = {}; await Promise.all(CRYPTO.map(async p => { const cs = await CF.fromSource(src, p, '5m'); o[p] = cs[cs.length - 1].c; })); return o; },
  async okxHistory() { return this._ex('okx'); }, async okxPrices() { return this._exPrices('okx'); },
  async bybitHistory() { return this._ex('bybit'); }, async bybitPrices() { return this._exPrices('bybit'); },
  async binanceHistory() { return this._ex('binance'); }, async binancePrices() { return this._exPrices('binance'); },
  async kucoinHistory() { return this._ex('kucoin'); }, async kucoinPrices() { return this._exPrices('kucoin'); },
  async coinbasePrices() { const o = {}; await Promise.all(CRYPTO.map(async p => { o[p] = +(await jget(`https://api.exchange.coinbase.com/products/${p}/ticker`)).price; })); return o; },
  async krakenHistory() {
    const out = {}, iv = Math.max(1, Math.round(GRAN / 60));
    for (const p of CRYPTO) { const j = await jget(`https://api.kraken.com/0/public/OHLC?pair=${KRAKEN[p]}&interval=${iv}`); const k = Object.keys(j.result).find(x => x !== 'last'); out[p] = j.result[k].map(r => ({ o: +r[1], h: +r[2], l: +r[3], c: +r[4] })); }
    return out;
  },
  async krakenPrices() {
    const o = {}, j = await jget(`https://api.kraken.com/0/public/Ticker?pair=${CRYPTO.map(p => KRAKEN[p]).join(',')}`), keys = Object.keys(j.result);
    CRYPTO.forEach(p => { const k = keys.find(x => x.startsWith(KRAKEN[p].slice(0, 4)) || x.includes(KRAKEN[p].slice(0, 3))); if (k) o[p] = +j.result[k].c[0]; });
    return o;
  }
};

/* ---------- India stocks and ETFs: Upstox first, Yahoo only when Upstox cannot answer ---------- */
const istDay = ms => new Date(ms + 19800e3).toISOString().slice(0, 10);
const YAHOO_MAX_AGE = 20 * 60e3, YAHOO_BULK_GAP = 5 * 60e3, yahooBulkAt = {};
/* ids are NSE symbols. Only prices traded today are returned. One Upstox request covers the whole list; Yahoo is asked only for what
 * Upstox did not answer, and a Yahoo price older than 20 minutes is refused: after a rate limit it can serve a copy hours old, which
 * must never move a stop. `answered` counts symbols that got any reply, so a holiday is told apart from a broken feed. */
async function indiaQuotes(who, ids) {
  const today = istNow().date, px = {}, got = new Set(); let upstox = 0, yahoo = 0, waiting = false;
  if (UPX.configured()) {
    const keys = ids.map(id => UPX.SYM2KEY[String(id).toUpperCase()]);
    try {
      const q = await UPX.fullQuotes(keys.filter(Boolean), 1);
      ids.forEach((id, i) => { const x = keys[i] && q[keys[i]]; if (!x || !(x.ltp > 0) || !(x.ltt > 0)) return; got.add(id); if (istDay(x.ltt) === today) { px[id] = x.ltp; upstox++; } });
      feeds._stockErr = null;
    } catch (e) { feeds._stockErr = e.message; }
  }
  const rest = ids.filter(id => !got.has(id));
  waiting = rest.length > 8 && Date.now() - (yahooBulkAt[who] || 0) < YAHOO_BULK_GAP;
  // a few missing symbols are cheap to ask for; the whole list is not, so Yahoo gets that at most every five minutes
  if (rest.length && (rest.length <= 8 || Date.now() - (yahooBulkAt[who] || 0) >= YAHOO_BULK_GAP)) {
    if (rest.length > 8) yahooBulkAt[who] = Date.now();
    await pool(rest, 6, async id => {
      const m = (await feeds.yahooBars(id + '.NS', '1d')).meta, p = +m.regularMarketPrice, t = m.regularMarketTime * 1000; if (!(p > 0)) return;
      got.add(id); if (istDay(t) === today && Date.now() - t <= YAHOO_MAX_AGE) { px[id] = p; yahoo++; }
    });
  }
  const source = yahoo ? (upstox ? 'Upstox, ' + yahoo + ' from Yahoo' : 'Yahoo (Upstox unavailable)') : 'Upstox';
  return { px, waiting, answered: got.size, count: upstox + yahoo, source, name: upstox >= yahoo ? 'upstox' : 'yahoo' };
}
/* finished daily bars for a new or reset account. Upstox history is split-adjusted but a demerger still shows as a huge overnight
 * drop; such a symbol, or one Upstox cannot supply, is taken from Yahoo. */
async function indiaDaily(id) {
  const today = istNow().date, key = UPX.configured() && UPX.SYM2KEY[String(id).toUpperCase()];
  if (key) {
    try {
      const cs = await UPX.candlesRange(key, 'days', 1, Date.now() - 750 * 86400e3, Date.now() - 86400e3, 1);
      const done = cs.filter(b => istDay(b.t * 1000) < today), broken = done.some((b, i) => i && Math.abs(b.o / done[i - 1].c - 1) > 0.3);
      if (done.length >= 210 && !broken) return { bars: done.map(b => ({ o: b.o, h: b.h, l: b.l, c: b.c })), src: 'upstox' };
    } catch (e) { feeds._stockErr = e.message; }
  }
  const y = await feeds.yahooBars(id + '.NS', '2y'), bars = y.bars.filter((b, i) => istDay(y.dates[i] * 1000) < today);
  return { bars, src: 'yahoo' };
}
const istTime = () => new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';

/* ---------- practice data ---------- */
let REPLAY = null;
function loadReplay() {
  if (REPLAY) return REPLAY;
  try { REPLAY = JSON.parse(fs.readFileSync(path.join(__dirname, 'replay', 'indices_replay.json'), 'utf8')); } catch (e) { console.error('no replay data:', e.message); }
  return REPLAY;
}
function practiceBot(learn) {
  const D = loadReplay(), H = 260;
  const hist = {}; D.syms.forEach(id => { hist[id] = D.C[id].slice(0, H).map(c => ({ o: c, h: c, l: c, c })); });
  const cfg = Object.assign({}, PB.PRESETS.indices, { adaptive: LEARN, symbols: D.syms.map(id => ({ id, price: 1, vol: 0.01 })) });
  const b = PB.createBot({ seed: 7, cfg, history: hist, warm: learn || null });
  b.state.replayBar = H;
  b.state.feed = { mode: 'replay', name: 'NSE indices', note: 'practice: REAL NSE index closes replayed endlessly; learning carries across passes' };
  return b;
}
function practiceStep(b, n) {
  const D = loadReplay();
  for (let i = 0; i < n; i++) {
    const k = b.state.replayBar; if (k >= D.dates.length) return false;
    const cm = {}; D.syms.forEach(id => { const c = D.C[id][k]; cm[id] = { o: c, h: c, l: c, c }; });
    b.stepCandle(cm); b.state.replayBar = k + 1;
  }
  return true;
}
function holdNow(b) {   // value of just holding Nifty 50 from the start of the pass
  const D = loadReplay(), k = Math.min(b.state.replayBar, D.dates.length) - 1;
  return b.state.cfg.startBalance * D.C.NIFTY_50[k] / D.C.NIFTY_50[259];
}

/* ---------- slots ---------- */
const slots = {};
function mkSlot(name) { return slots[name] = { name, bot: null, paused: false, clients: new Set(), note: '', failStreak: 0, lastPollOk: 0, extra: {}, feed: '' }; }

/* ---------- one-time fresh start ----------
 * Restarts every paper account (and the AI Lab) once with small amounts, so they can be judged at that size. It runs for any saved
 * state that does not carry this id. The old state is archived first and is replaced only after a new account was built from live
 * data; if the data feed fails, the old account keeps running and it is tried again later. Change the id to repeat it; set the env
 * var FRESH_START=off to disable. */
const FRESH = process.env.FRESH_START === 'off' ? null : { id: '2026-11-29-small-capital', amounts: { nse: 100000, fno: 100000, instocks: 100000, gstocks: 1000, macro: 500, india: 100000, crypto: 500 }, lab: { IN: 50000, CRYPTO: 500 } };
async function freshStart(n) {
  const s = slots[n];
  if (!FRESH || n === 'practice' || n === 'manual' || !s || !s.bot || s.bot.state.epoch === FRESH.id || s.resetting || Date.now() - (s.resetTried || 0) < 10 * 60e3) return false;
  s.resetting = true; s.resetTried = Date.now();
  try {
    const next = { name: n, bot: null, paused: s.paused, clients: new Set(), note: '', failStreak: 0, lastPollOk: 0, extra: {}, feed: '', startAmount: FRESH.amounts[n] };
    await DEFS[n].init(next, true);
    const why = !next.bot ? (next.note || 'no data') : n === 'crypto' && next.bot.state.feed.mode !== 'live' ? 'no live crypto feed'
      : STOCK_DEFS[n] && Object.keys(next.bot.state.symbols).length < 0.8 * Object.keys(s.bot.state.symbols).length ? 'the feed returned too few symbols' : null;
    if (why) { console.log('fresh start postponed for', n, '-', why); s.freshNote = why; return false; }
    await persist('archive-' + n + '-' + FRESH.id, s.bot.state);                       // keep the old record before replacing it
    next.bot.state.epoch = FRESH.id; next.bot.state.freshAt = Date.now();
    Object.assign(s, { bot: next.bot, feed: next.feed, extra: next.extra, lastBucket: 0, lastPollOk: 0, note: '', freshNote: null, failStreak: 0 });
    await persist(n, s.bot.state); push(s);
    console.log('fresh start done for', n, 'with', FRESH.amounts[n]); return true;
  } catch (e) { console.error('fresh start', n, e.message); s.freshNote = e.message; return false; }
  finally { s.resetting = false; }
}

async function initIndia(sl, fresh) {
  const saved = fresh ? null : await restore('india');
  if (saved && saved.v === 2) { sl.bot = PB.restoreBot(saved); sl.bot.state.cfg.adaptive = LEARN; return; }
  const ids = Object.keys(IN_SYMS), got = await pool(ids, 3, indiaDaily), hist = {};
  ids.forEach((id, i) => { if (got[i]) hist[id] = got[i].bars; });
  if (!ids.every(k => hist[k] && hist[k].length >= 210)) { sl.note = 'too little price history from Upstox and Yahoo'; return; }
  const cfg = Object.assign({}, PB.PRESETS.india, { adaptive: LEARN, startBalance: sl.startAmount || +process.env.START_BALANCE_INDIA || 100000, warmupCandles: 260 });
  const warm = (LIVE_WARM && slots.practice && slots.practice.bot) ? slots.practice.bot.exportLearn() : null;
  sl.bot = PB.createBot({ cfg, history: hist, warm });
  sl.bot.state.feed = { mode: 'live', name: 'upstox', note: 'live NSE ETFs · daily bars' + (warm ? ' · warm-started from practice' : '') };
  sl.bot.state.candleIdx = cfg.warmupCandles;
}
async function tickIndia(sl) {
  const b = sl.bot, t = istNow(), open = marketOpen(t);
  if (!open) { b.state.feed.note = 'NSE closed (09:15–15:30 IST, Mon–Fri) — bot idle, state saved'; return; }
  const q = await indiaQuotes('india', Object.keys(IN_SYMS));
  if (!q.answered) throw new Error('no ETF prices from Upstox or Yahoo');
  if (q.count < Math.ceil(Object.keys(IN_SYMS).length / 2)) { b.state.feed.note = 'no fresh quote today (holiday or stale feed) — bot idle'; return; }
  const closing = t.mins >= 920 && b.state.lastClosed !== t.date;   // evaluate ~15:20 IST, fill near the close
  b.step(1, { prices: q.px, newCandle: closing });
  if (closing) b.state.lastClosed = t.date;
  b.state.feed.name = q.name; b.state.feed.note = 'LIVE ' + q.source + ' · NSE ETFs · daily bars · ' + istTime(); sl.lastPollOk = Date.now(); sl.failStreak = 0;
}


async function initNse(sl, fresh) {
  const D = loadReplay(); if (!D) { sl.note = 'replay data missing (needed as warm-up history)'; return; }
  NSE_IDS = new Set(D.syms);
  const saved = fresh ? null : await restore('nse');
  if (saved && saved.v === 2) { sl.bot = PB.restoreBot(saved); sl.bot.state.cfg.adaptive = LEARN; return; }
  let q; try { q = await feeds.nseIndices(); } catch (e) { sl.note = 'NSE feed unavailable: ' + e.message; return; }
  const H = 259, n = D.dates.length, last = D.dates[n - 1], hist = {};
  const bridge = q.prevDate && q.prevDate > last;     // add NSE's previous close as one bridging bar if replay data is older than that
  D.syms.forEach(id => { const a = D.C[id].slice(n - H, n).map(c => ({ o: c, h: c, l: c, c })); if (bridge) a.push({ o: q.prev[id], h: q.prev[id], l: q.prev[id], c: q.prev[id] }); else a.unshift({ o: D.C[id][n - H - 1], h: D.C[id][n - H - 1], l: D.C[id][n - H - 1], c: D.C[id][n - H - 1] }); hist[id] = a; });
  const cfg = Object.assign({}, PB.PRESETS.indices, { adaptive: LEARN, scanLib: true, symbols: D.syms.map(id => ({ id, price: 1, vol: 0.01 })) }, sl.startAmount ? { startBalance: sl.startAmount } : {});
  const warm = (LIVE_WARM && slots.practice && slots.practice.bot) ? slots.practice.bot.exportLearn() : null;
  sl.bot = PB.createBot({ seed: 11, cfg, history: hist, warm });
  sl.bot.state.feed = { mode: 'live', name: 'nse', note: 'live NSE index feed · 24 indices · daily bars · history to ' + last + (bridge ? ' + ' + q.prevDate + ' close' : '') + (warm ? ' · warm-started from practice' : '') };
}
async function tickNse(sl) {
  const b = sl.bot, t = istNow(), open = marketOpen(t);
  if (!open) { b.state.feed.note = 'NSE closed (09:15–15:30 IST, Mon–Fri) — bot idle, state saved'; return; }
  const q = await feeds.nseIndices();
  if (!q.fresh) { b.state.feed.note = 'no fresh quote today (holiday or stale feed) — bot idle'; return; }
  const closing = t.mins >= 920 && b.state.lastClosed !== t.date;   // evaluate ~15:20 IST, fill near the close
  b.step(1, { prices: q.px, newCandle: closing });
  if (closing) b.state.lastClosed = t.date;
  b.state.feed.note = 'LIVE NSE indices · last update ' + new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST' + (UPX.configured() && !UPXF.status().connected ? ' · live stream down, prices every 30 s only' : ''); sl.lastPollOk = Date.now(); sl.failStreak = 0;
}

/* ---------- F&O slot: index futures + options (paper) ---------- */
let FNO_HIST = null;
function loadFnoHist() { if (!FNO_HIST) { try { FNO_HIST = JSON.parse(fs.readFileSync(path.join(__dirname, 'replay', 'fno_hist.json'), 'utf8')); } catch (e) { console.error('no fno history:', e.message); } } return FNO_HIST; }
const FNO_UNDS = (process.env.FNO_UNDERLYINGS || 'NIFTY,BANKNIFTY').split(',').map(x => x.trim().toUpperCase()).filter(x => FNO.UND[x]);
async function initFno(sl, fresh) {
  const H = loadFnoHist(); if (!H) { sl.note = 'F&O history file missing'; return; }
  const saved = fresh ? null : await restore('fno');
  if (saved && saved.v === 3 && saved.kind === 'fno') { sl.bot = FNO.restore(saved); sl.bot.state.cfg.adaptive = LEARN; return; }
  if (!NSE_IDS.size && loadReplay()) NSE_IDS = new Set(loadReplay().syms);
  let q; try { q = await feeds.nseIndices(); } catch (e) { sl.note = 'NSE feed unavailable (needed for spot + India VIX): ' + e.message; return; }
  const hist = {}; FNO_UNDS.forEach(u => { hist[u] = H[u].map(b => ({ o: b.o, h: b.h, l: b.l, c: b.c })); const id = FNO.UND[u].idx; if (q.prevDate && q.prevDate > H[u][H[u].length - 1].d && q.prev[id]) hist[u].push({ o: q.prev[id], h: q.prev[id], l: q.prev[id], c: q.prev[id] }); });
  sl.bot = FNO.create({ cfg: { adaptive: LEARN, underlyings: FNO_UNDS, startBalance: sl.startAmount || +process.env.START_BALANCE_FNO || 100000 }, history: hist, vixHist: H.VIX.map(x => x.c), date: istNow().date });
  sl.bot.state.vix = q.vix || H.VIX[H.VIX.length - 1].c;
}
async function tickFno(sl) {
  const b = sl.bot, t = istNow(), open = marketOpen(t);
  if (!open) { b.state.feed.note = 'NSE closed (09:15–15:30 IST, Mon–Fri) — F&O bot idle, state saved'; return; }
  if (!NSE_IDS.size && loadReplay()) NSE_IDS = new Set(loadReplay().syms);
  const q = await feeds.nseIndices();
  if (!q.fresh) { b.state.feed.note = 'no fresh quote today (holiday or stale feed) — F&O bot idle'; return; }
  const spot = {}; FNO_UNDS.forEach(u => { spot[u] = q.px[FNO.UND[u].idx]; });
  // option chain refresh (best effort, at most once a minute per underlying); failures fall back to modeled prices
  sl.chain = sl.chain || {}; sl.chainErr = sl.chainErr || '';
  for (const u of FNO_UNDS) {
    const c = sl.chain[u];
    if (!c || Date.now() - c.at > 60000) { try { const ch = await feeds.nseChain(u); sl.chain[u] = { at: Date.now(), expiries: ch.expiries, rows: ch.rows }; sl.chainErr = ''; } catch (e) { sl.chainErr = e.message; if (c && Date.now() - c.at > 300000) delete sl.chain[u]; } }
  }
  const chain = {}; FNO_UNDS.forEach(u => { if (sl.chain[u]) chain[u] = sl.chain[u]; });
  const closing = t.mins >= 920 && b.state.lastClosed !== t.date;
  b.step({ date: t.date, spot, vix: q.vix || b.state.vix, chain, newDay: closing, note: sl.chainErr ? 'chain: ' + sl.chainErr : '' });
  if (closing) b.state.lastClosed = t.date;
  sl.lastPollOk = Date.now(); sl.failStreak = 0;
}

/* ---------- Stock slots (India NSE stocks, ₹  ·  global US-listed stocks incl. ADRs, $) ---------- */
const IN_STOCKS = (process.env.INSTOCKS || 'RELIANCE,TCS,HDFCBANK,ICICIBANK,INFY,BHARTIARTL,SBIN,ITC,LT,KOTAKBANK,HINDUNILVR,AXISBANK,BAJFINANCE,ASIANPAINT,MARUTI,SUNPHARMA,TITAN,NTPC,ULTRACEMCO,ONGC,TATASTEEL,POWERGRID,WIPRO,M&M,ADANIENT,ADANIPORTS,JSWSTEEL,COALINDIA,HCLTECH,NESTLEIND,BAJAJFINSV,TECHM,GRASIM,HINDALCO,DRREDDY,CIPLA,EICHERMOT,BRITANNIA,APOLLOHOSP,SBILIFE,HDFCLIFE,TRENT,BPCL,HEROMOTOCO,INDUSINDBK,SHRIRAMFIN,BEL,ETERNAL,HAL,DMART,PIDILITIND,SIEMENS,TATAPOWER,VEDL,GAIL,IOC,BANKBARODA,CANBK,PNB,DLF,LODHA,JIOFIN,INDIGO,ADANIPOWER,ZYDUSLIFE,AMBUJACEM,HAVELLS,ABB,CHOLAFIN,MUTHOOTFIN,TVSMOTOR,POLYCAB')
  .split(',').map(x => x.trim()).filter(Boolean);
const G_STOCKS = (process.env.GSTOCKS || 'AAPL,MSFT,NVDA,GOOGL,AMZN,META,TSLA,AVGO,BRK-B,JPM,V,MA,LLY,UNH,XOM,WMT,COST,HD,PG,JNJ,ORCL,NFLX,AMD,CRM,ADBE,KO,PEP,BAC,CVX,MRK,ABBV,TMO,CSCO,ACN,MCD,LIN,WFC,DIS,QCOM,INTC,IBM,CAT,GE,BA,NKE,UBER,PLTR,SHOP,TSM,ASML,SAP,TM,SONY,BABA,NVO,AZN,HSBC,SHEL,TTE,UL,SNY,INFY,HDB,IBN,MU,AMAT,PANW,NOW,INTU,GS,MS,SCHW,BLK,PFE,AMGN,GILD,LOW,SBUX,UPS,HON,RTX,LMT,DE,MMM,F,GM')
  .split(',').map(x => x.trim()).filter(Boolean);
const MACRO_SYMS = (process.env.MACRO || 'GC=F,SI=F,HG=F,PL=F,CL=F,BZ=F,NG=F,INR=X,EURUSD=X,GBPUSD=X,USDJPY=X,AUDUSD=X,DX-Y.NYB,^GSPC,^IXIC,^DJI,^RUT,^FTSE,^GDAXI,^N225,^HSI,^STOXX50E').split(',').map(x => x.trim()).filter(Boolean);
const MACRO_NAME = { 'GC=F': 'Gold', 'SI=F': 'Silver', 'HG=F': 'Copper', 'PL=F': 'Platinum', 'CL=F': 'WTI crude', 'BZ=F': 'Brent crude', 'NG=F': 'Natural gas', 'INR=X': 'USD/INR', 'EURUSD=X': 'EUR/USD', 'GBPUSD=X': 'GBP/USD', 'USDJPY=X': 'USD/JPY', 'AUDUSD=X': 'AUD/USD', 'DX-Y.NYB': 'US Dollar Index', '^GSPC': 'S&P 500', '^IXIC': 'Nasdaq Comp', '^DJI': 'Dow Jones', '^RUT': 'Russell 2000', '^FTSE': 'FTSE 100', '^GDAXI': 'DAX', '^N225': 'Nikkei 225', '^HSI': 'Hang Seng', '^STOXX50E': 'Euro Stoxx 50' };
const macroSeg = id => /=F$/.test(id) ? 'COMM' : (/=X$|^DX-/.test(id) ? 'FX' : 'WORLD');
const STOCK_DEFS = {
  macro:    { label: 'Commodities · FX · Global indices (live)', cur: '$', syms: MACRO_SYMS, yh: id => id, tz: 'UTC', open: 0, close: 24 * 60, evalAt: 21 * 60 + 30, start: +process.env.START_BALANCE_MACRO || 500, integer: false, fee: 0.0005, cfg: { maxPositions: 8, sizePct: 0.12 } },
  instocks: { label: 'India stocks · NSE (live)', cur: '₹', syms: IN_STOCKS, yh: id => id + '.NS', tz: 'Asia/Kolkata', open: 9 * 60 + 15, close: 15 * 60 + 30, evalAt: 15 * 60 + 20, start: +process.env.START_BALANCE_INSTOCKS || 100000, integer: true, fee: 0.0006, cfg: { maxPositions: 10, sizePct: 0.10 } },   // Rs 10,000 a position buys nearly every share in the list
  gstocks:  { label: 'Global stocks · US-listed (live)', cur: '$', syms: G_STOCKS, yh: id => id, tz: 'America/New_York', open: 9 * 60 + 30, close: 16 * 60, evalAt: 15 * 60 + 40, start: +process.env.START_BALANCE_GSTOCKS || 1000, integer: false, fee: 0.0005, cfg: { maxPositions: 10, sizePct: 0.10 } }
};
function localClock(tz) {
  const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date()).forEach(x => { p[x.type] = x.value; });
  return { day: { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[p.weekday], mins: (+p.hour % 24) * 60 + +p.minute, date: p.year + '-' + p.month + '-' + p.day };
}
async function pool(items, n, fn) { const out = new Array(items.length); let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k]); } catch (e) { out[k] = null; } } })); return out; }
async function initStocks(sl, fresh) {
  const D = STOCK_DEFS[sl.name], saved = fresh ? null : await restore(sl.name);
  if (saved && saved.v === 2) { sl.bot = PB.restoreBot(saved); sl.bot.state.cfg.adaptive = LEARN; return; }
  const india = sl.name === 'instocks', got = await pool(D.syms, 6, id => india ? indiaDaily(id) : feeds.yahooBars(D.yh(id), '2y'));
  const hist = {}; D.syms.forEach((id, i) => { if (got[i] && got[i].bars.length >= 210) hist[id] = got[i].bars.slice(-300); });
  const ids = Object.keys(hist);
  if (ids.length < 5) { sl.note = (india ? 'Upstox and Yahoo' : 'Yahoo') + ' returned history for only ' + ids.length + '/' + D.syms.length + ' symbols (blocked or rate-limited)'; return; }
  const cfg = Object.assign({}, PB.PRESETS.indices, { scanLib: true, currency: D.cur, integerQty: D.integer, startBalance: sl.startAmount || D.start, feeRate: D.fee, slippage: 0.0005, adaptive: LEARN, cashYieldPa: 0.04, maxConsecLosses: 999, cooldownCandles: 3 }, D.cfg,
    { symbols: ids.map(id => ({ id, price: 1, vol: 0.015 })), warmupCandles: 250 });
  sl.bot = PB.createBot({ seed: 21, cfg, history: hist });
  sl.bot.state.feed = { mode: 'live', name: india ? 'upstox' : 'yahoo', note: (india ? 'live NSE · ' : 'live Yahoo Finance · ') + ids.length + ' stocks (' + (D.syms.length - ids.length) + ' skipped: no data) · daily bars' };
  sl.bot.state.candleIdx = 250;
}
async function tickStocks(sl) {
  const D = STOCK_DEFS[sl.name], b = sl.bot, t = localClock(D.tz), open = FORCE_OPEN || (t.day >= 1 && t.day <= 5 && t.mins >= D.open && t.mins <= D.close);
  if (!open) { b.state.feed.note = 'market closed (' + D.tz + ' ' + Math.floor(D.open / 60) + ':' + String(D.open % 60).padStart(2, '0') + '–' + Math.floor(D.close / 60) + ':00, Mon–Fri) — bot idle, state saved'; return; }
  const ids = Object.keys(b.state.symbols), india = sl.name === 'instocks'; let px = {}, fresh = 0, answered = 0, q = null;
  if (india) { q = await indiaQuotes(sl.name, ids);
    if (q.waiting && q.answered < ids.length / 2) { b.state.feed.note = 'Upstox is not answering; Yahoo is asked at most every 5 minutes — bot waiting'; return; }
    px = q.px; fresh = q.count; answered = q.answered; }
  else {
    await pool(ids, 6, async id => { const m = (await feeds.yahooBars(D.yh(id), '1d')).meta; px[id] = +m.regularMarketPrice; const d = new Date(m.regularMarketTime * 1000).toLocaleDateString('en-CA', { timeZone: D.tz }); if (d === t.date) fresh++; });
    answered = Object.keys(px).length;
  }
  if (answered < ids.length / 2) throw new Error('only ' + answered + '/' + ids.length + ' quotes returned');
  if (fresh < ids.length / 3 && (india || !FORCE_OPEN)) { b.state.feed.note = 'no fresh quotes today (holiday or stale feed) — bot idle'; return; }
  const closing = (process.env.FORCE_EVAL === '1' || t.mins >= D.evalAt) && b.state.lastClosed !== t.date;
  b.step(1, { prices: px, newCandle: closing }); if (closing) b.state.lastClosed = t.date;
  if (q) { b.state.feed.name = q.name; b.state.feed.note = 'LIVE ' + q.source + ' · ' + fresh + ' of ' + ids.length + ' stocks · ' + istTime(); }
  else b.state.feed.note = 'LIVE Yahoo · ' + ids.length + ' stocks · last update ' + new Date().toLocaleTimeString('en-GB', { timeZone: D.tz }) + ' (' + D.tz.split('/').pop().replace('_', ' ') + ')'; sl.lastPollOk = Date.now(); sl.failStreak = 0;
}

async function initCrypto(sl, fresh) {
  const saved = fresh ? null : await restore('crypto');
  if (saved && saved.v === 2) { sl.bot = PB.restoreBot(saved); sl.bot.state.cfg.adaptive = LEARN; sl.feed = saved.feed && saved.feed.name || 'sim'; return; }
  const order = CRYPTO_FEED === 'sim' ? [] : CRYPTO_FEED === 'auto' ? ['coinbase', 'kraken', 'okx', 'bybit', 'binance', 'kucoin'] : [CRYPTO_FEED];
  for (const f of order) {
    try {
      const hist = await feeds[f + 'History']();
      if (CRYPTO.every(p => hist[p] && hist[p].length >= 100)) {
        const cfg = { startBalance: sl.startAmount || +process.env.START_BALANCE_CRYPTO || 500, adaptive: LEARN, symbols: CRYPTO.map(id => ({ id, price: 1, vol: 0.002 })) };
        sl.bot = PB.createBot({ cfg, history: hist }); sl.feed = f; sl.kick = true;
        sl.bot.state.feed = { mode: 'live', name: f, note: 'live ' + f + ' · ' + GRAN / 60 + 'm candles' }; return;
      }
    } catch (e) { sl.note = f + ' unavailable: ' + e.message; }
  }
  sl.bot = PB.createBot({ cfg: { startBalance: sl.startAmount || +process.env.START_BALANCE_CRYPTO || 500, adaptive: LEARN } }); sl.feed = 'sim';
  sl.bot.state.feed = { mode: 'sim', name: 'sim', note: 'SIMULATED prices (live crypto feed unreachable: ' + (sl.note || 'not configured') + ')' };
}
async function tickCrypto(sl) {
  const b = sl.bot;
  if (b.state.feed.mode !== 'live') { b.step(Math.max(1, Math.round(POLL / 2000))); return; }
  let px; try { px = await feeds[sl.feed + 'Prices'](); } catch (e0) {
    for (const f of ['coinbase', 'kraken', 'okx', 'bybit', 'binance', 'kucoin'].filter(x => x !== sl.feed)) { try { px = await feeds[f + 'Prices'](); b.state.feed.note = 'live ' + f + ' (failover from ' + sl.feed + ': ' + e0.message.slice(0, 60) + ')'; sl.feed = f; b.state.feed.name = f; break; } catch (e) { /* next */ } }
    if (!px) throw e0;
  }
  const bucket = Math.floor(Date.now() / 1000 / GRAN), nc = (!!sl.lastBucket && bucket > sl.lastBucket) || !!sl.kick; sl.kick = false; sl.lastBucket = bucket;
  b.step(1, { prices: px, newCandle: nc }); sl.lastPollOk = Date.now(); sl.failStreak = 0;
}

async function initPractice(sl, fresh) {
  if (!loadReplay()) { sl.note = 'replay data missing'; return; }
  const saved = fresh ? null : await restore('practice');
  sl.pass = saved ? saved.pass : 1; sl.passes = saved ? saved.passes : []; sl.learn = saved ? saved.learn : null;
  sl.bot = practiceBot(sl.learn);
  // quick first pass so `india` can be warm-started with something real on a cold boot
  if (!saved) { const t0 = Date.now(); practiceStep(sl.bot, 1e9); finishPass(sl); console.log('practice pass 1 done in', Date.now() - t0, 'ms'); }
  updExtra(sl);
}
function finishPass(sl) {
  const b = sl.bot, m = b.metrics(), D = loadReplay();
  const hold = holdNow(b) / b.state.cfg.startBalance - 1;
  sl.passes.push({ pass: sl.pass, ret: m.totalPnlPct, maxDD: m.maxDD, trades: m.trades, hold, observed: b.learning().observed, at: new Date().toISOString() });
  if (sl.passes.length > 30) sl.passes.shift();
  sl.learn = b.exportLearn(); sl.pass++;
  sl.bot = practiceBot(sl.learn);
  persist('practice', { pass: sl.pass, passes: sl.passes, learn: sl.learn });
}
async function tickPractice(sl) {
  if (!practiceStep(sl.bot, PBPP)) finishPass(sl);
  updExtra(sl);
}
function updExtra(sl) {
  sl.extra = { holdNow: holdNow(sl.bot), pass: sl.pass, passes: sl.passes, replayDate: loadReplay().dates[Math.min(sl.bot.state.replayBar, loadReplay().dates.length) - 1] };
}

const DEFS = {
  fno: { init: initFno, tick: tickFno, every: 1, label: 'F&O · index futures & options' },
  manual: { init: initManual, tick: tickManual, every: 1, label: 'Your trades · manual paper' },
  instocks: { init: initStocks, tick: tickStocks, every: 1, label: STOCK_DEFS.instocks.label },
  gstocks: { init: initStocks, tick: tickStocks, every: 1, label: STOCK_DEFS.gstocks.label },
  macro: { init: initStocks, tick: tickStocks, every: 1, label: STOCK_DEFS.macro.label },
  nse: { init: initNse, tick: tickNse, every: 1, label: 'India indices · LIVE (NSE)' },
  india: { init: initIndia, tick: tickIndia, every: 1, label: 'India · NSE ETFs (live)' },
  crypto: { init: initCrypto, tick: tickCrypto, every: 1, label: 'Crypto (live)' },
  practice: { init: initPractice, tick: tickPractice, every: 1, label: 'Practice · 24 indices (replay)' }
};

async function loop(sl) {
  const def = DEFS[sl.name];
  if (sl.busy) return;   // a slow fetch must not overlap the next poll
  sl.busy = true;
  try {
    if (!sl.bot) { await def.init(sl, false); if (!sl.bot) return; }
    if (await freshStart(sl.name)) vaultStates('Fresh start ' + sl.name).catch(() => {});
    if (sl.bot && sl.name !== 'fno') sl.bot.state.cfg.noTarget = NO_TARGET;   // applies to saved accounts and their open trades too
    if (sl.bot && sl.name !== 'practice') { noCashYield(sl); topUp(sl); }
    if (sl.bot && tradeSig[sl.name] === undefined && sl.name !== 'practice') tradeSig[sl.name] = bookSig(sl.bot.state);   // baseline as loaded, before it can trade
    if (!sl.paused) await def.tick(sl);
  } catch (e) {
    sl.failStreak++; console.error(sl.name, e.message);
    if (sl.bot) sl.bot.state.feed.note = 'feed error (' + sl.failStreak + '): ' + e.message; else sl.note = 'error: ' + e.message;
  } finally { sl.busy = false; }
  push(sl);
}


const SLOT_SEG = { nse: 'IDX', practice: 'IDX', india: 'EQ', instocks: 'EQ', gstocks: 'EQ', macro: 'COMM', crypto: 'CRYPTO' };
function tagSeg(snap, slot) { const sg = SLOT_SEG[slot]; if (!sg) return snap; const sf = slot === 'macro' ? (x => { x.segment = x.segment || macroSeg(x.symbol || x.sym || x.id || ''); x.name = x.name || MACRO_NAME[x.symbol || x.sym || x.id]; }) : (x => { x.segment = x.segment || sg; }); snap.positions.forEach(sf); snap.trades.forEach(sf); return snap; }
function segmentReport() {   // structured analysis: slot × segment × strategy (each slot keeps its own currency)
  const rows = [];
  Object.keys(slots).forEach(n => {
    const s = slots[n]; if (!s.bot || n === 'practice' || n === 'manual') return;
    const cur = s.bot.state.cfg.currency || '$', acc = {};
    s.bot.state.trades.forEach(t => {
      const seg = t.segment || SLOT_SEG[n] || 'EQ', k = seg + '|' + t.strategy, a = acc[k] || (acc[k] = { slot: n, label: DEFS[n].label, segment: seg, strategy: t.strategy, currency: cur, trades: 0, wins: 0, pnl: 0, gw: 0, gl: 0, r: 0, fees: 0 });
      a.trades++; a.pnl += t.pnl; a.r += t.r || 0; a.fees += t.fees || 0; if (t.pnl > 0) { a.wins++; a.gw += t.pnl; } else a.gl -= t.pnl;
    });
    Object.keys(acc).forEach(k => { const a = acc[k]; rows.push({ slot: a.slot, label: a.label, segment: a.segment, strategy: a.strategy, currency: a.currency, trades: a.trades, wins: a.wins, winRate: a.wins / a.trades, pnl: a.pnl, pf: a.gl > 0 ? a.gw / a.gl : (a.gw > 0 ? 99 : 0), avgR: a.r / a.trades, fees: a.fees }); });
  });
  return rows;
}

/* ---------- HTTP ---------- */
function body(sl) {
  if (!sl.bot) return JSON.stringify({ error: 'waiting for market-data feed', note: sl.note });
  return JSON.stringify(Object.assign(tagSeg(sl.bot.snapshot(), sl.name), {
    extra: sl.extra, server: { slot: sl.name, label: DEFS[sl.name].label, paused: sl.paused, pollMs: POLL, lastPollOk: sl.lastPollOk, failStreak: sl.failStreak, learning: LEARN, persist: persistMode()+(UP_URL||VAULT.configured()?'':' (EPHEMERAL on free Render: set UPSTASH_* or VAULT_*)'), admin: !!TOKEN, slots: summary() }
  }));
}

/* ---------- your own paper trades (lab/manual.js): placed by hand, filled on live Upstox prices ---------- */
async function initManual(sl, fresh) {
  const saved = fresh ? null : await restore('manual');
  sl.bot = saved && saved.kind === 'manual' ? MANUAL.create({ state: saved }) : MANUAL.create({ startBalance: sl.startAmount || +process.env.START_BALANCE_MANUAL || 100000 });
}
const quoteCache = new Map();   // key -> quote from the REST call, reused for a few seconds
/* newest bid/ask/last for some instruments: the live stream when it has them, else one REST call */
async function manualQuotes(keys) {
  const out = {}, need = [], now = Date.now();
  for (const k of keys) {
    const s = UPXF.status().connected ? UPXF.get(k) : null, c = quoteCache.get(k);
    if (s && s.ltp > 0 && now - s.at < 5000 && s.bid > 0 && s.ask > 0) out[k] = { ltp: s.ltp, bid: s.bid, ask: s.ask, ltt: +s.ltt || 0, at: s.at };
    else if (c && now - c.at < 4000) out[k] = c; else need.push(k);
  }
  if (need.length) { const q = await UPX.fullQuotes(need); need.forEach(k => { if (q[k]) { out[k] = Object.assign({ at: Date.now() }, q[k]); quoteCache.set(k, out[k]); if (quoteCache.size > 500) quoteCache.delete(quoteCache.keys().next().value); } }); }
  return out;
}
async function tickManual(sl) {
  const bot = sl.bot, S = bot.state, now = Date.now();
  const held = S.positions.concat(S.orders);
  if (!held.length) { sl.lastPollOk = now; S.feed.note = 'your own paper trades · no open position'; return; }
  const keys = bot.keys(); if (UPX.configured()) UPXF.subscribe(keys, { mode: 'full', ttl: 10 * 60e3 });
  const today = istNow().date, live = held.some(p => MANUAL.marketOpen(p.c.seg, now)), expiring = held.some(p => p.c.expiry && p.c.expiry <= today);
  let q = {};
  if (UPX.configured() && (live || expiring || now - (sl.lastPollOk || 0) > 10 * 60e3)) q = await manualQuotes(keys);
  const changed = bot.tick(q, now);
  if (live || expiring) sl.lastPollOk = now; sl.failStreak = 0;
  S.feed.note = !UPX.configured() ? 'needs UPSTOX_TOKEN on the server for live prices' : live ? 'live prices · limit orders, stops and targets are checked every few seconds' : 'markets for your open trades are closed';
  if (changed) { await persist('manual', S); }
}
const MQ = { at: 0, n: 0 };   // the quote endpoint is public: a ceiling on what viewers can spend of the Upstox quota
function manualKey(raw) { const s = String(raw || '').slice(0, 60); return s.includes('|') ? s : UPX.keyFor(s); }
async function manualLookup(key) {
  const c = key && UPX.contract(key); if (!c) return { error: 'this instrument cannot be paper traded. Indices and global or crypto symbols are not tradable here: pick a stock, a future or an option.', code: 404 };
  const keys = [c.key]; if (c.underKey && c.underKey.indexOf('MCX_COM') !== 0) keys.push(c.underKey);
  UPXF.subscribe(keys, { mode: 'full', ttl: 5 * 60e3 });
  const q = await manualQuotes(keys);
  return { c, q: q[c.key] || null, under: q[c.underKey] ? q[c.underKey].ltp : null };
}
async function manualQuote(url) {
  if (!slots.manual || !slots.manual.bot) return { code: 503, error: 'paper orders need UPSTOX_TOKEN on the server' };
  if (Date.now() - MQ.at > 60000) { MQ.at = Date.now(); MQ.n = 0; } if (++MQ.n > 150) return { code: 429, error: 'too many price requests, try again in a minute' };
  const x = await manualLookup(manualKey(url.searchParams.get('key'))); if (x.error) return x;
  const lots = Math.max(1, Math.min(100000, Math.floor(+url.searchParams.get('lots') || 1))), limit = +url.searchParams.get('limit') > 0 ? +url.searchParams.get('limit') : null, bot = slots.manual.bot, now = Date.now();
  return { contract: x.c, quote: x.q, underPrice: x.under, marketOpen: MANUAL.marketOpen(x.c.seg, now), lots, limit, buy: bot.preview(x.c, 1, lots, x.q, x.under, now, limit), sell: x.c.kind === 'EQ' ? null : bot.preview(x.c, -1, lots, x.q, x.under, now, limit), free: bot.metrics().cash };
}

/* ---------- strategy registry: what exists, what trades, what is under test, what was rejected ---------- */
let REPORT = null; function report() { if (REPORT) return REPORT; try { REPORT = JSON.parse(fs.readFileSync(path.join(__dirname, 'replay', 'strategy_report.json'), 'utf8')); } catch (e) { REPORT = {}; } return REPORT; }
const SLOT_LBL = { nse: 'India indices', india: 'India ETFs', instocks: 'India stocks', gstocks: 'Global stocks', macro: 'Commodities & FX', crypto: 'Crypto', practice: 'Practice', fno: 'F&O' };
const ENG_LBL = { trend: 'Trend (EMA cross)', breakout: 'Breakout (Donchian)', meanrev: 'Mean reversion (Bollinger + RSI)', trendhold: 'Trend hold (200-bar)', trendvote: 'Trend vote (14 signals)', libvote: 'Strategy-library vote', donchian55: 'Donchian 55/20 breakout', core: 'Core index trend (200-bar)' };
function strategyRegistry() {
  const R = report(), f = x => Math.round(x * 100) / 100, rows = segmentReport(), groups = [];
  const stat = (slot, id) => { const a = rows.filter(r => r.slot === slot && r.strategy === id); const t = a.reduce((s, r) => s + r.trades, 0), w = a.reduce((s, r) => s + r.wins, 0), p = a.reduce((s, r) => s + r.pnl, 0); return t ? { trades: t, winRate: w / t, pnl: p, cur: a[0].currency } : null; };
  const armsOf = (bot, id) => { const L = bot.learning(), a = L.arms.filter(x => x.key.split('|')[0] === id), c = { active: 0, explore: 0, shadow: 0 }; a.forEach(x => { c[x.mode] = (c[x.mode] || 0) + 1; }); return a.length ? c : null; };
  /* 1. trading now */
  const live = []; const enabledEng = {};
  Object.keys(slots).forEach(n => { const s2 = slots[n]; if (!s2.bot || n === 'fno') return; (s2.bot.state.cfg.enabled || []).forEach(id => { (enabledEng[id] = enabledEng[id] || []).push(n); }); });
  Object.keys(enabledEng).forEach(id => live.push({ id, name: ENG_LBL[id] || id, status: 'use', note: 'Trading live on paper money.', by: enabledEng[id].map(n => ({ slot: n, label: SLOT_LBL[n] || n, stats: stat(n, id), arms: armsOf(slots[n].bot, id) })) }));
  if (slots.fno && slots.fno.bot) { const en = slots.fno.bot.state.cfg.enabled || [], FL = require('./fno.js').STRAT_LABEL;
    const syn = { fut_trend: 'Synthetic backtest 2015-26: 5.8% a year, 25% worst drop (cash gives 5%).', bull_call_spread: 'Synthetic backtest: 4.9% a year, 8% worst drop.', bear_put_spread: 'Synthetic backtest: 4.4% a year.', iron_condor: 'Synthetic backtest: 4.7% a year, 2.6% worst drop, profit factor 0.85.', long_call: 'Synthetic backtest: 3.7% a year — off by default.', long_put: 'Synthetic backtest: 3.7% a year — off by default.' };
    Object.keys(FL).forEach(id => { const on = en.includes(id), item = { id, name: FL[id], status: on ? 'use' : 'avail', note: (on ? 'Trading live on paper money. ' : 'Available, not enabled. ') + (syn[id] || ''), by: [{ slot: 'fno', label: 'F&O', stats: stat('fno', id), arms: armsOf(slots.fno.bot, id) }] }; (on ? live : []).push(item); if (!on) item._avail = true; });
  }
  groups.push({ title: 'Trading now', note: 'Strategies currently placing paper trades. The learner can still keep any of them in "explore" (half size), "active" (full size) or "shadow" (virtual only) per market regime.', rows: live });
  /* 2. available but not enabled */
  const avail = Object.keys(PB.STRATEGIES).filter(id => !enabledEng[id]).map(id => ({ id, name: ENG_LBL[id] || id, status: id === 'libvote' ? 'test' : 'avail',
    note: id === 'libvote' ? 'Vetted-library vote. Engine backtest 2019-26 on 24 Indian indices: 7.5% a year, 7.8% worst drop vs 9.4% / 13.3% for trend vote. Lower risk, not higher return. Stays off until it earns a place.' : 'Built into the engine, not enabled in any market right now.', by: [] }));
  if (slots.fno && slots.fno.bot) { const en = slots.fno.bot.state.cfg.enabled || [], FL = require('./fno.js').STRAT_LABEL; Object.keys(FL).filter(id => !en.includes(id)).forEach(id => avail.push({ id, name: FL[id], status: 'avail', note: 'F&O strategy, not enabled. Synthetic backtest 3.7% a year.', by: [] })); }
  groups.push({ title: 'Available, not trading', note: '', rows: avail });
  /* 3. factory */
  if (R.families) {
    const inLib = new Set(R.robust ? R.robust.families : []), hold = R.hold && R.hold.t ? R.hold.t.sharpe : 0.52;
    const fam = R.families.filter(x => !String(x.family).startsWith('pine_') && x.family !== 'combo').map(x => ({ id: x.family, name: x.family.replace(/_/g, ' '), status: inLib.has(x.family) ? 'test' : (x.testSharpe < 0.3 ? 'rej' : 'avail'),
      note: 'Average over ' + x.n + ' variants: Sharpe ' + f(x.designSharpe) + ' (2013-18) → ' + f(x.testSharpe) + ' (2019-26 test). ' + (inLib.has(x.family) ? 'In the vetted library (feeds the library vote).' : x.testSharpe < 0.3 ? 'Rejected: does not hold up.' : 'Tested, not selected.'), by: [] }));
    groups.push({ title: 'Strategy factory — ' + (R.specs || '') + ' variants tested', note: 'All variants run on 24 NSE indices with 0.10% costs per side and 5% cash yield. Buy & hold test Sharpe ' + f(hold) + '. Top-ranked individual variants were overfit (Sharpe ' + f(R.top20ByDesign ? R.top20ByDesign.designSharpe : 0) + ' → ' + f(R.top20ByDesign ? R.top20ByDesign.testSharpe : 0) + '), so whole families were selected, not winners.', rows: fam });
  }
  /* 4. pine */
  if (R.pine) groups.push({ title: 'Pine-style (TradingView community) strategies — ported by hand', note: 'Same test as the factory. "Testing" = looks promising on the test years but did not pass the design-period check, so it is not trusted yet.', rows: R.pine.map(p => ({ id: p.family, name: p.name || p.family, status: p.status === 'passed' ? 'use' : p.status === 'testing' ? 'test' : 'rej',
    note: p.variants + ' variants. Sharpe ' + f(p.meanDesignSharpe) + ' (2013-18) → ' + f(p.meanTestSharpe) + ' (2019-26). Test CAGR ' + Math.round(p.meanTestCagr * 1000) / 10 + '%, drawdown ' + Math.round(p.meanTestDD * 1000) / 10 + '%. ' + Math.round(p.shareBeatHold * 100) + '% of variants beat buy & hold.', by: [] })) });
  /* 5. external */
  groups.push({ title: 'External tools reviewed', note: 'Free resources only. Checked against their licences and terms.', rows: [
    { id: 'lwc', name: 'TradingView Lightweight Charts', status: 'use', note: 'Apache-2.0, free. Draws the candle and equity charts with trade markers.', by: [] },
    { id: 'pine', name: 'Pine strategy ports (awesome-pinescript ideas)', status: 'test', note: 'Ported by hand, tested above. None validated yet.', by: [] },
    { id: 'obk', name: 'order-block.com scanner', status: 'rej', note: 'Paid, no API. Independent tests show order blocks rarely beat buy & hold; our own order-block variant also failed (rejected above).', by: [] },
    { id: 'tvs', name: 'TradingView-Screener (Python)', status: 'rej', note: 'Uses an undocumented TradingView endpoint (against their terms), 15-minute-delayed NSE data on free access, blocked from cloud IPs.', by: [] },
    { id: 'tvm', name: 'tradingview-mcp', status: 'rej', note: 'Needs TradingView Desktop on your own computer; its own disclaimer forbids automated trading use.', by: [] },
    { id: 'twh', name: 'TradingView webhook receiver', status: 'avail', note: 'Needs a paid TradingView plan with 2FA; terms limit alerts to display use. Could be added later as manual-confirm notifications.', by: [] }] });
  groups.forEach(g => { g.rows = g.rows.filter(r => !r._avail); });
  const sum = { use: 0, test: 0, rej: 0, avail: 0 }; groups.forEach(g => g.rows.forEach(r => { sum[r.status]++; }));
  return { ts: Date.now(), summary: sum, groups };
}
function summary() {
  return Object.keys(slots).map(n => { const s = slots[n], m = s.bot && s.bot.metrics(); return { slot: n, label: DEFS[n].label, ready: !!s.bot, paused: s.paused, equity: m ? m.equity : null, pnlPct: m ? m.totalPnlPct : null, currency: s.bot ? s.bot.state.cfg.currency : '$', feed: s.bot ? s.bot.state.feed.mode : null, note: s.bot ? s.bot.state.feed.note : s.note, open: s.bot && Array.isArray(s.bot.state.positions) ? s.bot.state.positions.length : 0 }; });
}

/* single source of truth for money: every paper-book account (own engine, own cash) + every AI Lab bot account */
const FUND_ENV = { india: 'START_BALANCE_INDIA', fno: 'START_BALANCE_FNO', crypto: 'START_BALANCE_CRYPTO', macro: 'START_BALANCE_MACRO', instocks: 'START_BALANCE_INSTOCKS', gstocks: 'START_BALANCE_GSTOCKS', nse: null, practice: null };
/* ---------- editable paper-book amounts ----------
 * Start balance: a deposit/withdrawal — cash, peak and the stored equity curve move by the same delta, so closed P&L is untouched. Open positions keep their size; new sizing applies to the next entry.
 * First edit stores the original values in cfg.defaults (saved with the account) so "reset" works after restarts. */
const BOOK_LIM = { startBalance: [1, 1e9], maxPositions: [1, 60], sizePct: [0.5, 50], maxInvestedPct: [10, 100] };   // maxInvestedPct: cap on the share of equity held in open positions (100 = no cap); stock/index/crypto books only
function bookEdit(n, s) {
  if (n === 'practice' || !s.bot) return { editable: false };
  const c = s.bot.state.cfg, d = c.defaults || {};
  const cur = { startBalance: c.startBalance, maxPositions: c.maxPositions || null, sizePct: c.sizePct ? Math.round(c.sizePct * 1e4) / 100 : null };
  if (s.bot.state.kind !== 'fno' && s.bot.state.kind !== 'manual') cur.maxInvestedPct = c.maxInvestedPct ? Math.round(c.maxInvestedPct * 1e4) / 100 : 100;
  return { editable: true, values: cur, defaults: Object.assign({ startBalance: d.startBalance != null ? d.startBalance : cur.startBalance, maxPositions: d.maxPositions != null ? d.maxPositions : cur.maxPositions, sizePct: d.sizePct ? Math.round(d.sizePct * 1e4) / 100 : cur.sizePct }, cur.maxInvestedPct != null ? { maxInvestedPct: d.maxInvestedPct ? Math.round(d.maxInvestedPct * 1e4) / 100 : 100 } : {}),
    capPct: c.maxPositionPct ? Math.round(c.maxPositionPct * 1e4) / 100 : null, limits: BOOK_LIM, edited: !!c.defaults && (c.defaults.startBalance !== c.startBalance || (c.maxPositions || null) !== (c.defaults.maxPositions == null ? null : c.defaults.maxPositions) || (c.sizePct || 0) !== (c.defaults.sizePct || 0) || (cur.maxInvestedPct != null && (c.maxInvestedPct || 0) !== (c.defaults.maxInvestedPct || 0))) };
}
async function setBook(n, patch) {
  const s = slots[n]; if (!s || !s.bot) return { ok: false, error: 'unknown or not-running account' };
  if (n === 'practice') return { ok: false, error: 'the practice replay is not live money' };
  const S = s.bot.state, c = S.cfg, info = bookEdit(n, s);
  const want = patch && patch.reset ? Object.assign({}, info.defaults) : (patch || {}), out = {};
  for (const k of Object.keys(want)) {
    if (k === 'reset') continue; if (!BOOK_LIM[k]) return { ok: false, error: 'unknown setting ' + k };
    if (want[k] == null || want[k] === '') continue; const v = +want[k]; if (!isFinite(v)) return { ok: false, error: k + ' must be a number' };
    if (k === 'sizePct' && !c.sizePct) return { ok: false, error: 'this account sizes trades by strategy, not by a fixed percentage' };
    if (k === 'maxPositions' && !c.maxPositions) return { ok: false, error: 'this account has no position-count setting' };
    if (k === 'maxInvestedPct' && S.kind === 'fno') return { ok: false, error: 'the F&O account sizes by margin, so it has no invested-share cap' };
    if (v < BOOK_LIM[k][0] || v > BOOK_LIM[k][1]) return { ok: false, error: k + ' must be between ' + BOOK_LIM[k][0] + ' and ' + BOOK_LIM[k][1] };
    if (k === 'maxPositions' && Math.round(v) !== v) return { ok: false, error: 'maxPositions must be a whole number' };
    out[k] = v;
  }
  if (out.sizePct != null && c.maxPositionPct && out.sizePct / 100 > c.maxPositionPct + 1e-9) return { ok: false, error: 'size per trade cannot exceed this account\'s per-position cap of ' + info.capPct + '%' };
  const m = s.bot.metrics(), isFno = S.kind === 'fno' || S.kind === 'manual', free = isFno ? m.cash : S.cash;
  if (out.startBalance != null && out.startBalance !== c.startBalance) { const dl = out.startBalance - c.startBalance; if (free + dl < 0) return { ok: false, error: 'only ' + Math.round(free) + ' is free (not in open positions) — close positions first or choose a start of at least ' + Math.ceil(c.startBalance - free) }; }
  if (!c.defaults) c.defaults = { startBalance: c.startBalance, maxPositions: c.maxPositions || null, sizePct: c.sizePct || 0, maxInvestedPct: c.maxInvestedPct || 0 };
  const ch = [];
  if (out.startBalance != null && out.startBalance !== c.startBalance) { const dl = out.startBalance - c.startBalance; ch.push('start ' + c.startBalance + ' → ' + out.startBalance); if (!isFno) S.cash += dl; S.peak += dl; if (Array.isArray(S.equity)) S.equity.forEach(q => { if (q && typeof q.eq === 'number') q.eq += dl; }); c.startBalance = out.startBalance; }
  if (out.maxPositions != null && out.maxPositions !== c.maxPositions) { ch.push('max positions ' + c.maxPositions + ' → ' + out.maxPositions); c.maxPositions = out.maxPositions; }
  if (out.sizePct != null && Math.abs(out.sizePct / 100 - c.sizePct) > 1e-9) { ch.push('size per trade ' + Math.round(c.sizePct * 1e4) / 100 + '% → ' + out.sizePct + '%'); c.sizePct = out.sizePct / 100; }
  if (out.maxInvestedPct != null) { const f = out.maxInvestedPct >= 100 ? 0 : out.maxInvestedPct / 100; if (Math.abs(f - (c.maxInvestedPct || 0)) > 1e-9) { ch.push('max invested ' + (c.maxInvestedPct ? Math.round(c.maxInvestedPct * 1e4) / 100 + '%' : 'no cap') + ' → ' + (f ? out.maxInvestedPct + '%' : 'no cap')); c.maxInvestedPct = f; } }
  if (ch.length) { try { if (s.bot.log) s.bot.log('Supervisor', 'info', 'Amounts changed (admin): ' + ch.join(', ')); } catch (e) { /* log is cosmetic */ } await saveAll(); }
  return { ok: true, changed: ch, edit: bookEdit(n, s) };
}
function funds() {
  const books = Object.keys(slots).map(n => {
    const s = slots[n], S = s.bot && s.bot.state, out = { slot: n, label: DEFS[n].label, ready: false, restored: RESTORED[n] || null, env: FUND_ENV[n] === undefined ? null : FUND_ENV[n], practice: n === 'practice' };
    if (!S) return out;
    try {
      const m = s.bot.metrics(), c = S.cfg || {};
      Object.assign(out, { ready: true, currency: c.currency || '$', start: c.startBalance, equity: m.equity, cash: m.cash, inPositions: m.positionsValue, realized: m.realized, unrealized: m.unrealized, fees: m.fees == null ? null : m.fees,
        pnl: m.totalPnl, pnlPct: m.totalPnlPct, trades: m.trades, open: Array.isArray(S.positions) ? S.positions.length : 0, maxPositions: c.maxPositions || null, sizePct: c.sizePct || null, strategies: c.enabled || null, halted: !!S.halted, edit: bookEdit(n, s) });
    } catch (e) { out.err = String(e.message || e); }
    return out;
  });
  let lab = []; try { lab = LAB.funds(); } catch (e) { /* lab not ready */ }
  return { ts: Date.now(), books, lab, labCfg: { riskPct: lab[0] ? lab[0].riskPct : null, maxPos: lab[0] ? lab[0].maxPos : null, maxNotional: lab[0] ? lab[0].maxNotional : null, edit: LAB.cfgInfo() } };
}
/* open positions of every paper-book slot (compact; used by the dashboard's per-market open-positions view) */
function slotPositions() {
  return Object.keys(slots).map(n => {
    const s = slots[n], S = s.bot && s.bot.state, out = { slot: n, label: DEFS[n].label, ready: !!S, currency: S && S.cfg ? S.cfg.currency : '$', positions: [] };
    if (!S || !Array.isArray(S.positions)) return out;
    try {
      if (n === 'manual') {
        const now = Date.now();
        out.orders = S.orders.map(o => ({ id: o.id, symbol: o.c.sym, chart: o.c.key, side: o.side > 0 ? 'BUY' : 'SELL', qty: o.lots, lotSize: o.c.units > 1 ? o.c.units : null, limit: o.limit, stop: o.stop, target: o.target, held: o.reserve, ts: o.ts }));
        out.positions = S.positions.map(p => { const risk = p.stop != null && p.side * (p.entry - p.stop) > 0 ? p.side * (p.entry - p.stop) * p.c.units * p.lots : null, pnl = p.side * ((p.price != null ? p.price : p.entry) - p.entry) * p.c.units * p.lots - p.entryFee;
          return { id: p.id, symbol: p.c.sym, name: p.c.sym, chart: p.c.key, manual: true, side: p.side > 0 ? 'LONG' : 'SHORT', strategy: p.tag || 'manual', qty: p.lots, lotSize: p.c.units > 1 ? p.c.units : null, entry: p.entry, price: p.price, stop: p.stop, tp: p.target, noTarget: p.target == null, pnl, pnlPct: p.margin > 0 ? pnl / p.margin : null, margin: p.margin, risk, why: p.why, openTs: p.openTs,
            cantExit: MANUAL.marketOpen(p.c.seg, now) ? null : 'the market for this instrument is closed. Exit works while it is open, so the fill uses a real price.' }; });
        return out;
      }
      if (n === 'fno') {
        out.positions = s.bot.snapshot({ candles: 1, trades: 1, logs: 1 }).positions.map(p => ({ id: p.id, symbol: p.symbol, name: p.symbol, und: p.und, side: p.dir > 0 ? 'LONG' : p.dir < 0 ? 'SHORT' : 'NEUTRAL', strategy: p.strategy || null, qty: p.lots, lotSize: p.lotSize,
          entry: p.entry, price: p.price, noTarget: p.tp == null, stop: p.stop != null ? p.stop : null, tp: p.tp != null ? p.tp : null, pnl: p.pnl, pnlPct: p.pnlPct, openTs: p.openTs || null, margin: p.margin, structure: p.structure, legsText: p.legs }));
        S.positions.forEach(q => { const o = out.positions.find(x => x.id === q.id); if (o) { o.why = q.why || null; o.risk = q.riskUnit > 0 ? q.riskUnit * q.lot * q.lots : null; } });
        return out;
      }
      out.positions = S.positions.map(p => {
        const y = S.symbols && S.symbols[p.symbol], pr = y ? y.price : (p.last != null ? p.last : null), cost = p.cost != null ? p.cost : (p.qty && p.entry ? p.qty * p.entry : null);
        const pnl = pr != null && p.qty && cost != null ? p.qty * pr - cost : null;
        const a = S.analysis && S.analysis[p.symbol], vote = a ? (p.strategy === 'libvote' ? a.lib : p.strategy === 'trendvote' ? a.vote : null) : null;
        return { id: p.id, noTarget: p.stop0 != null && p.tp != null && p.tp - p.entry >= 10 * (p.entry - p.stop0), stop0: p.stop0 != null ? p.stop0 : null, vote: vote == null ? null : vote, symbol: p.symbol, name: (y && y.name) || p.name || p.symbol, side: p.side || 'LONG', strategy: p.strategy || null, qty: p.qty, entry: p.entry, price: pr, stop: p.stop != null ? p.stop : null, tp: p.tp != null ? p.tp : null, pnl: pnl, pnlPct: pnl != null && cost ? pnl / cost : null, openTs: p.openTs || null };
      });
    } catch (e) { out.err = String(e.message || e); }
    return out;
  });
}

/* Why a book cannot be traded by hand right now (null = it can). A manual exit fills at the bot's latest price, so that price
 * must come from an open market and a working feed: otherwise paper results would include fills nobody could have had. */
function priceProblem(n) {
  const s = slots[n]; if (!s || !s.bot) return 'this account is not running';
  if (s.paused) return 'this account is paused, so its prices are not updating. Resume it first.';
  let open = true, maxAge = 2 * 60e3; const D = STOCK_DEFS[n];
  if (n === 'nse' || n === 'fno' || n === 'india') { open = marketOpen(istNow()); maxAge = 3 * 60e3; }
  else if (D) { const t = localClock(D.tz); open = FORCE_OPEN || (t.day >= 1 && t.day <= 5 && t.mins >= D.open && t.mins <= D.close); maxAge = 12 * 60e3; }
  if (!open) return 'the market is closed. Manual exit works while it is open, so the fill uses a real price.';
  if (!s.lastPollOk || Date.now() - s.lastPollOk > maxAge) return 'no fresh price yet (the feed is behind, or today is a market holiday). Try again in a few minutes.';
  return null;
}

/* ---------- one ledger of every paper trade (all books and AI Lab bots) with the reason and levels, for the Trades screen ---------- */
/* Closed-trade totals of one account from its whole history (the list sent to the page is shortened, so the page cannot add these up itself). Days are IST. */
function tally(list, when) {
  const day = t => new Date(t + 19800000).toISOString().slice(0, 10), today = day(Date.now()), o = { n: 0, wins: 0, pnl: 0, today: 0, fees: 0 };
  for (const t of list) { if (!isFinite(t.pnl)) continue; o.n++; o.pnl += t.pnl; o.fees += t.fees || 0; if (t.pnl > 0) o.wins++; const at = when(t); if (at && day(at) === today) o.today += t.pnl; }
  return o;
}
/* every account that can hold trades, listed even before its first one */
function ledgerAccounts() {
  const out = [];
  Object.keys(slots).forEach(n => { const s = slots[n], S = s.bot && s.bot.state; if (n === 'practice' || !S) return;
    out.push({ id: n, kind: n === 'manual' ? 'mine' : 'book', name: DEFS[n].label.split(' · ')[0], by: [Object.assign({ cur: S.cfg && S.cfg.currency || '$' }, tally(S.trades || [], t => t.closeTs))] }); });
  try { const B = LAB.state.bots; Object.keys(B).forEach(id => { const b = B[id];
    out.push({ id, kind: 'lab', name: 'AI Lab ' + id + ' · ' + b.name, by: [['IN', '₹'], ['CRYPTO', '$']].map(m => Object.assign({ cur: m[1] }, tally(b.trades.filter(t => t.book === m[0]), t => t.closeT * 1000))) }); }); } catch (e) { /* lab not ready */ }
  return out;
}
/* full: every stored closed trade (for the CSV download). Otherwise the newest LEDGER_NEWEST overall plus each account's newest LEDGER_EACH, so a quiet account is never crowded out. */
const LEDGER_NEWEST = 400, LEDGER_EACH = 40;
function ledger(full) {
  const open = [], closed = []; let orders = [];
  slotPositions().forEach(x => {
    if (x.orders) orders = x.orders;
    if (x.slot === 'practice' || !x.ready) return; const S = slots[x.slot].bot.state, raw = {}; (S.positions || []).forEach(p => { raw[p.id] = p; });
    const blocked = priceProblem(x.slot), age = slots[x.slot].lastPollOk ? Math.round((Date.now() - slots[x.slot].lastPollOk) / 1000) : null;
    const base = p => ({ key: 'book:' + x.slot + ':' + p.id, kind: 'book', acct: x.slot, acctName: x.label.split(' · ')[0], cur: x.currency, symbol: p.symbol || p.und, strategy: p.strategy || null });
    x.positions.forEach(p => { const q = raw[p.id] || {}, cost = q.cost != null ? q.cost : null, risk = p.risk != null ? p.risk : (q.qty && q.stopDist0 ? q.qty * q.stopDist0 : null);
      open.push(Object.assign(base(p), { chart: p.chart, manual: p.manual, noTarget: !!p.noTarget, stop0: p.stop0 != null ? p.stop0 : null, vote: p.vote != null ? p.vote : null, cantExit: p.cantExit !== undefined ? p.cantExit : blocked, priceAge: age, name: p.name, side: p.side, qty: p.qty, lotSize: p.lotSize || null, entry: p.entry, price: p.price, notional: cost != null ? cost : (p.margin != null ? p.margin : null), margin: p.margin != null ? p.margin : null,
        stop: p.stop, target: p.tp, pnl: p.pnl, pnlPct: p.pnlPct, risk, r: risk && p.pnl != null ? p.pnl / risk : null, fees: q.entryFee != null ? q.entryFee : null, openTs: p.openTs, why: q.why || null, conf: q.conf != null ? q.conf : null, regime: q.ctx && q.ctx.trend ? q.ctx.trend : null, legsText: p.legsText || null })); });
    (S.trades || []).slice(full ? 0 : -100).forEach(t => {
      closed.push(Object.assign(base(t), { chart: x.slot === 'manual' ? t.key : undefined, manual: x.slot === 'manual' || undefined, noTarget: t.tp === null || (t.stop != null && t.tp != null && t.tp - t.entry >= 10 * (t.entry - t.stop)), name: t.symbol, side: t.dir || 'LONG', qty: t.qty, lotSize: t.lotSize || null, entry: t.entry, exit: t.exit, notional: t.qty && t.entry && !t.lotSize ? t.qty * t.entry : null, stop: t.stop != null ? t.stop : null, target: t.tp != null ? t.tp : null,
        pnl: t.pnl, pnlPct: t.pnlPct, r: t.r, fees: t.fees, risk: t.riskAmt != null ? t.riskAmt : t.r ? Math.abs(t.pnl / t.r) : null, openTs: t.openTs || null, closeTs: t.closeTs || null, why: t.why || null, conf: t.conf != null ? t.conf : null, exitReason: t.reason, held: t.held, regime: t.arm ? String(t.arm).split('|')[1] || null : null,
        legs: t.legs && (t.legs.length > 1 || t.lotSize) ? t.legs : null }));
    });
  });
  try { const L = LAB.ledger(full ? Infinity : 100); open.push(...L.open); closed.push(...L.closed); } catch (e) { /* lab not ready */ }
  closed.sort((a, b) => (b.closeTs || 0) - (a.closeTs || 0));
  const seen = {}, shown = full ? closed : closed.filter((t, i) => { seen[t.acct] = (seen[t.acct] || 0) + 1; return i < LEDGER_NEWEST || seen[t.acct] <= LEDGER_EACH; });
  const accounts = ledgerAccounts();
  return { ts: Date.now(), open, closed: shown, orders, accounts, totalClosed: accounts.reduce((a, x) => a + x.by.reduce((b, c) => b + c.n, 0), 0) };
}

/* ---------- live stream: one SSE channel that pushes money + positions + prices the moment they change ---------- */
const liveClients = new Set(); let liveLast = '', liveBusy = false, liveBeat = 0;
function livePayload() { let lab = null; try { lab = LAB.liveLite(); } catch (e) { /* lab not ready */ } return { ts: Date.now(), funds: funds(), pos: slotPositions(), lab }; }
async function liveLoop() {
  if (!liveClients.size || liveBusy) return; liveBusy = true;
  try {
    try { await LAB.liveTick(); } catch (e) { /* prices are best effort */ }
    const p = livePayload(), sig = JSON.stringify(Object.assign({}, p, { ts: 0, funds: Object.assign({}, p.funds, { ts: 0 }) }));
    if (sig !== liveLast) { liveLast = sig; liveBeat = Date.now(); const d = 'data: ' + JSON.stringify(p) + '\n\n'; liveClients.forEach(c => { try { c.write(d); } catch (e) { liveClients.delete(c); } }); }
    else if (Date.now() - liveBeat > 8000) { liveBeat = Date.now(); const d = 'data: {"hb":1,"ts":' + Date.now() + '}\n\n'; liveClients.forEach(c => { try { c.write(d); } catch (e) { liveClients.delete(c); } }); }
  } catch (e) { console.error('live', e.message); } finally { liveBusy = false; }
}
setInterval(liveLoop, +process.env.LIVE_MS || 1000);
function push(sl) { if (!sl.clients.size) return; const d = 'data: ' + body(sl) + '\n\n'; sl.clients.forEach(c => { try { c.write(d); } catch (e) { sl.clients.delete(c); } }); }
const authed = (req, url) => TOKEN && (req.headers['x-admin-token'] === TOKEN || url.searchParams.get('token') === TOKEN);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const sl = slots[url.searchParams.get('bot') || (slots.nse ? 'nse' : slots.india ? 'india' : Object.keys(slots)[0])];
  if (url.pathname === '/healthz') { const st = UPXF.status(); return send(200, { ok: true, up: process.uptime() | 0, stream: { connected: st.connected, silentSec: st.lastMsgAt ? Math.round((Date.now() - st.lastMsgAt) / 1000) : null }, slots: summary().map(s => ({ slot: s.slot, ready: s.ready, feed: s.feed })) }); }
  if (url.pathname === '/api/slots') return send(200, summary());
  if (url.pathname === '/api/positions') return send(200, slotPositions());
  if (url.pathname === '/api/manual/quote') { try { const r = await manualQuote(url); return send(r.error ? r.code || 400 : 200, r); } catch (e) { return send(502, { error: String(e.message || e).slice(0, 200) }); } }
  if (req.method === 'POST' && (url.pathname === '/api/manual/order' || url.pathname === '/api/manual/update' || url.pathname === '/api/manual/cancel')) {   // your own paper orders. Admin token in the header only.
    if (!TOKEN || req.headers['x-admin-token'] !== TOKEN) return send(401, { error: TOKEN ? 'missing/invalid ADMIN_TOKEN' : 'ADMIN_TOKEN is not set on the server' });
    const sl2 = slots.manual; if (!sl2 || !sl2.bot) return send(503, { error: 'paper orders need UPSTOX_TOKEN on the server' });
    let b = ''; for await (const ch of req) { b += ch; if (b.length > 3000) break; }
    let j; try { j = JSON.parse(b || '{}'); } catch (e) { return send(400, { error: 'send JSON' }); }
    try {
      if (url.pathname === '/api/manual/update') { const r = sl2.bot.update(+j.id, j); if (!r.ok) return send(r.code || 400, r); await persist('manual', sl2.bot.state); push(sl2); return send(200, { ok: true }); }
      if (url.pathname === '/api/manual/cancel') { const r = sl2.bot.cancel(+j.id); if (!r.ok) return send(r.code || 400, r); await persist('manual', sl2.bot.state); push(sl2); return send(200, { ok: true }); }
      const x = await manualLookup(manualKey(j.key)); if (x.error) return send(x.code, { error: x.error });
      const r = sl2.bot.open(j, x.c, x.q, x.under); if (!r.ok) return send(409, r);
      await persist('manual', sl2.bot.state); push(sl2);
      if (r.order) return send(200, { ok: true, order: { id: r.order.id, symbol: r.order.c.sym, side: j.side, lots: r.order.lots, limit: r.order.limit, held: r.order.reserve } });
      return send(200, { ok: true, trade: { id: r.p.id, symbol: r.p.c.sym, side: j.side, lots: r.p.lots, entry: r.p.entry, margin: r.p.margin, fee: r.p.entryFee } });
    } catch (e) { console.error('manual order', e.message); return send(502, { error: String(e.message || e).slice(0, 200) }); }
  }
  if (url.pathname === '/api/history/status') return send(200, HIST.status());
  if (url.pathname === '/api/ledger') return send(200, ledger(url.searchParams.get('full') === '1'));
  if (url.pathname === '/api/funds') return send(200, funds());
  if (url.pathname === '/api/acct') {   // light per-account payload for the account page (no candles): money, open positions, recent trades, log, equity path, editable amounts
    const n = url.searchParams.get('slot') || '', s = slots[n]; if (!s) return send(404, { error: 'unknown account' });
    const out = { slot: n, label: DEFS[n].label, ready: !!s.bot, note: s.note || null, paused: !!s.paused, practice: n === 'practice', restored: RESTORED[n] || null, env: FUND_ENV[n] === undefined ? null : FUND_ENV[n] };
    if (!s.bot) return send(200, out);
    try {
      const S = s.bot.state, c = S.cfg || {}, m = s.bot.metrics(), pos = (slotPositions().filter(x => x.slot === n)[0] || {}).positions || [];
      const eq = Array.isArray(S.equity) ? S.equity : [], st = Math.max(1, Math.ceil(eq.length / 240));
      Object.assign(out, { currency: c.currency || '$', start: c.startBalance, halted: S.halted || null, feed: S.feed || null, strategies: c.enabled || null,
        metrics: { equity: m.equity, cash: m.cash, inPositions: m.positionsValue, realized: m.realized, unrealized: m.unrealized, pnl: m.totalPnl, pnlPct: m.totalPnlPct, trades: m.trades, wins: m.wins, winRate: m.winRate, pf: m.profitFactor, fees: m.fees, maxDD: m.maxDD, best: m.best, worst: m.worst, interest: m.interest || 0 },
        risk: { maxPositions: c.maxPositions || null, sizePct: c.sizePct || null, maxPositionPct: c.maxPositionPct || null, haltDrawdown: c.haltDrawdown || null, feeRate: c.feeRate || null },
        positions: pos, equity: eq.filter((q, i) => i % st === 0 || i === eq.length - 1).map(q => q.eq),
        trades: (S.trades || []).slice(-120).reverse().map(t => ({ id: t.id, symbol: t.symbol, strategy: t.strategy, dir: t.dir || 'LONG', segment: t.segment || null, entry: t.entry, exit: t.exit, pnl: t.pnl, pnlPct: t.pnlPct, r: t.r, fees: t.fees, reason: t.reason, held: t.held, openTs: t.openTs || null, closeTs: t.closeTs || null, legs: t.legs && t.legs.length > 1 ? t.legs.length : null })),
        log: (S.log || []).slice(-80).reverse().map(l => ({ ts: l.ts, agent: l.agent, level: l.level, msg: String(l.msg || '').slice(0, 300) })),
        edit: bookEdit(n, s) });
      if (n === 'manual') { out.byTag = s.bot.byTag(); out.orders = (slotPositions().filter(x => x.slot === n)[0] || {}).orders || []; }
    } catch (e) { out.err = String(e.message || e); }
    return send(200, out);
  }

  if (url.pathname === '/api/live') {
    if (liveClients.size >= 25) return send(503, { error: 'too many live viewers' });
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 3000\n\ndata: ' + JSON.stringify(livePayload()) + '\n\n'); liveClients.add(res); req.on('close', () => liveClients.delete(res)); return;
  }
  if (url.pathname === '/api/segments') return send(200, segmentReport());
  if (url.pathname === '/api/setups') {
    const LBL = { nse: 'India live', india: 'India ETFs', instocks: 'India stocks', gstocks: 'Global stocks', macro: 'Commodities & FX', crypto: 'Crypto', practice: 'Practice' };
    const CUR = { nse: '₹', india: '₹', instocks: '₹', gstocks: '$', macro: '$', crypto: '$', practice: '₹' };
    const rows = [], slotsSeen = [], types = new Set(); let scanned = 0;
    for (const name of Object.keys(slots)) {
      const s2 = slots[name]; if (!s2.bot || !LBL[name] || name === 'practice') continue;
      const an = s2.bot.state.analysis || {}; slotsSeen.push({ slot: name, label: LBL[name] });
      for (const id of Object.keys(an)) {
        const a = an[id]; if (!a || !a.price || a.vote == null) continue; scanned++;
        const base = a.lib != null ? 0.5 * a.vote + 0.5 * a.lib : a.vote, up = a.smaL && a.price > a.smaL && a.trend === 'UP';
        const cands = [];
        if (up && base >= 0.55) cands.push(['Trend continuation', base, 'vote ' + Math.round(base * 100) + '% long, price above rising 200-bar average']);
        if (up && a.hh55 && a.price > a.hh55 && base >= 0.5) cands.push(['Breakout', Math.min(1, base * 0.75 + 0.3), 'closed above the 55-bar high']);
        if (up && a.rsi < 45 && base >= 0.55) cands.push(['Pullback in uptrend', Math.min(1, base * 0.8 + (45 - a.rsi) / 100), 'RSI ' + a.rsi.toFixed(0) + ' dip inside an uptrend']);
        if (!cands.length) continue;
        cands.sort((x, y) => y[1] - x[1]); const c = cands[0]; types.add(c[0]);
        const base0 = id.split('-')[0], expr = (base0 === 'NIFTY_50' ? 'Idea: NIFTY futures long or bull call spread' : base0 === 'NIFTY_BANK' ? 'Idea: BANKNIFTY futures long or bull call spread' : '');
        rows.push({ slot: name, label: LBL[name], symbol: id.replace(/_/g, ' '), cur: CUR[name], price: a.price, setup: c[0], score: +c[1].toFixed(3), vote: a.vote, lib: a.lib == null ? null : a.lib, trend: a.trend, rsi: a.rsi, atrPct: a.atrPct,
          stop: a.atr ? a.price - 3 * a.atr : null, target: null, why: c[2] + ' (display stop 3×ATR)', expr });
      }
    }
    rows.sort((x, y) => y.score - x.score);
    return send(200, { ts: Date.now(), scanned, slots: slotsSeen, types: [...types].sort(), rows: rows.slice(0, 500) });
  }
  if (url.pathname === '/api/strategies') return send(200, strategyRegistry());
  if (url.pathname === '/api/trades') {
    if (!sl || !sl.bot) return send(200, { total: 0, rows: [], pages: 0 });
    const g = k => url.searchParams.get(k) || '', sg = SLOT_SEG[sl.name];
    let rows = sl.bot.state.trades.map(t => Object.assign({}, t, { segment: t.segment || sg || 'EQ' }));
    const strategies = [...new Set(rows.map(t => t.strategy))].sort(), symbols = [...new Set(rows.map(t => t.symbol))].sort(), segments = [...new Set(rows.map(t => t.segment))].sort();
    const q = g('q').toLowerCase(), seg = g('seg'), st = g('strategy'), out = g('out'), from = g('from'), to = g('to'), kind = g('kind'), side = g('side');
    const kindOf = t => (t.legs && t.legs[0] && t.legs[0].kind) ? [...new Set(t.legs.map(l => l.kind))] : [t.segment || 'EQ'];
    const dayOf = t => new Date((t.closeTs || t.ts || 0) + 5.5 * 3600e3).toISOString().slice(0, 10);
    rows = rows.filter(t => (!seg || seg === 'all' || t.segment === seg) && (!st || st === 'all' || t.strategy === st) &&
      (!out || out === 'all' || (out === 'win' ? t.pnl > 0 : t.pnl <= 0)) && (!kind || kind === 'all' || kindOf(t).includes(kind)) && (!side || side === 'all' || (t.dir || 'LONG') === side) && (!from || dayOf(t) >= from) && (!to || dayOf(t) <= to) &&
      (!q || (t.symbol + ' ' + t.strategy + ' ' + (t.reason || '')).toLowerCase().includes(q)));
    const key = { time: t => t.closeTs || 0, pnl: t => t.pnl, r: t => t.r || 0, pct: t => t.pnlPct || 0, held: t => t.held || 0, fees: t => t.fees || 0, symbol: t => t.symbol }[g('sort')] || (t => t.closeTs || 0);
    const dir = g('dir') === 'asc' ? 1 : -1;
    rows.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; });
    const sum = rows.reduce((a, t) => { a.pnl += t.pnl; a.fees += t.fees || 0; a.r += t.r || 0; if (t.pnl > 0) { a.w++; a.gw += t.pnl; } else a.gl -= t.pnl; return a; }, { pnl: 0, fees: 0, r: 0, w: 0, gw: 0, gl: 0 });
    if (g('format') === 'csv') {
      const cols = ['id', 'symbol', 'segment', 'strategy', 'dir', 'legsText', 'structure', 'lots', 'entry', 'exit', 'pnl', 'pnlPct', 'r', 'fees', 'held', 'reason', 'closeTs'];
      const esc = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      res.writeHead(200, { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="trades-' + sl.name + '.csv"' });
      rows.forEach(t => { t.legsText = (t.legs || []).map(l => l.act + ' ' + (l.what || (t.und || '') + (l.kind === 'FUT' ? ' FUT ' : ' ' + l.K + ' ' + l.kind + ' ') + (l.exp || '')) + ' @' + l.inPx + ' -> ' + l.exitAct + ' @' + l.outPx).join(' | '); });
      return res.end([cols.join(',')].concat(rows.map(t => cols.map(c => esc(c === 'closeTs' ? (t.closeTs ? new Date(t.closeTs).toISOString() : '') : t[c])).join(','))).join('\n'));
    }
    const per = Math.min(200, Math.max(10, +g('per') || 50)), pages = Math.max(1, Math.ceil(rows.length / per)), page = Math.min(pages - 1, Math.max(0, +g('page') || 0));
    return send(200, { total: rows.length, page, pages, per, rows: rows.slice(page * per, page * per + per), strategies, symbols, segments,
      summary: { n: rows.length, wins: sum.w, winRate: rows.length ? sum.w / rows.length : 0, pnl: sum.pnl, fees: sum.fees, avgR: rows.length ? sum.r / rows.length : 0, pf: sum.gl > 0 ? sum.gw / sum.gl : (sum.gw > 0 ? 99 : 0), currency: sl.bot.state.cfg ? sl.bot.state.cfg.currency : undefined } });
  }
  if (url.pathname === '/api/feedtest') {
    const T = async (name, fn) => { const t0 = Date.now(); try { const v = await fn(); return { feed: name, ok: true, ms: Date.now() - t0, sample: v }; } catch (e) { return { feed: name, ok: false, ms: Date.now() - t0, error: e.message }; } };
    if (!NSE_IDS.size && loadReplay()) NSE_IDS = new Set(loadReplay().syms);
    const r = await Promise.all([
      T('nse_indices (India indices, live)', async () => { const q = await feeds.nseIndices(); return { NIFTY_50: q.px.NIFTY_50, NIFTY_BANK: q.px.NIFTY_BANK, prevClose: q.prev.NIFTY_50, prevDate: q.prevDate, tradedToday: q.fresh }; }),
      T('nse option chain (F&O live prices)', async () => { const c = await feeds.nseChain('NIFTY'); const e = c.expiries[0], ks = Object.keys(c.rows[e]).map(Number).sort((a, b) => a - b), k = ks.reduce((a, b) => Math.abs(b - c.spot) < Math.abs(a - c.spot) ? b : a); return { spot: c.spot, expiries: c.expiries.slice(0, 3), atmStrike: k, ce: c.rows[e][k].ce, pe: c.rows[e][k].pe }; }),
      T('yahoo (stocks: India + global)', async () => { const a = await feeds.yahooBars('RELIANCE.NS', '5d'), b = await feeds.yahooBars('AAPL', '5d'); return { 'RELIANCE.NS': a.meta.regularMarketPrice, AAPL: b.meta.regularMarketPrice }; }),
      T('India stocks and ETFs (Upstox, Yahoo fallback)', async () => { const q = await indiaQuotes('feedtest', Object.keys(IN_SYMS)); return { px: q.px, tradedToday: q.count, source: q.source, upstoxError: feeds._stockErr || null }; }),
      T('coinbase (crypto)', async () => feeds.coinbasePrices()),
      T('kraken (crypto fallback)', async () => feeds.krakenPrices()),
      UPX.feedTest().catch(e => ({ feed: 'upstox', ok: false, error: 'probe failed' }))   // never throws by design; no message here in case it ever carried request details
    ]);
    return send(200, { istNow: istNow(), feeds: r });
  }

  if (url.pathname === '/api/backtest') return send(200, { status: BT.status(), result: BT.result(url.searchParams.get('full') === '1') });
  if (req.method === 'POST' && url.pathname === '/api/backtest/run') { if (TOKEN && !authed(req, url)) return send(401, { error: 'missing/invalid ADMIN_TOKEN' }); if (!BT.status().running) BT.run({ days: +url.searchParams.get('days') || 58 }); return send(202, BT.status()); }
  if (url.pathname === '/api/feeds') return send(200, { yahoo: LABD.ygStatus(), upstox: UPX.status(), stream: UPXF.status(), indexSource: feeds._idxSrc || null, crypto: CF.status(), indexMissing: feeds._idxMissing || [], chainError: feeds._chainErr || null, slots: summary() });
  if (url.pathname === '/api/crypto-probe') return send(200, { probe: await CF.probe(url.searchParams.get('sym') || 'BTC-USD'), status: CF.status() });
  if (url.pathname === '/api/lab') return send(200, LAB.snapshot());
  if (url.pathname === '/api/universe') return send(200, LAB.universe());
  if (url.pathname === '/api/universe/search') { try { return send(200, await LAB.universeSearch(url.searchParams.get('q') || '')); } catch (e) { return send(502, { error: e.message }); } }
  if (url.pathname === '/api/fno/eod') { try { if (url.searchParams.get('debug')) return send(200, LAB.fnoDebug()); if (url.searchParams.get('refresh') && authed(req, url)) await LAB.fnoRefresh(); return send(200, await LAB.fnoEod()); } catch (e) { return send(502, { error: e.message }); } }
  if (url.pathname === '/api/lab/symbols') return send(200, LAB.chartSymbols());
  if (url.pathname === '/api/lab/prices') { try { return send(200, await LAB.prices()); } catch (e) { return send(502, { error: e.message }); } }
  if (url.pathname === '/api/optionchain') {   // live option chain with greeks (Upstox). Strikes around the money unless all=1.
    if (!UPX.configured()) return send(503, { error: 'the option chain needs UPSTOX_TOKEN on the server' });
    const u = String(url.searchParams.get('u') || 'NIFTY').toUpperCase().slice(0, 30);
    try {
      const c = await UPX.chainView(u, url.searchParams.get('e') || ''); let rows = c.rows;
      if (url.searchParams.get('all') !== '1' && c.spot > 0) { let at = 0; rows.forEach((r, i) => { if (Math.abs(r.k - c.spot) < Math.abs(rows[at].k - c.spot)) at = i; }); const n = Math.min(60, Math.max(5, +url.searchParams.get('n') || 15)); rows = rows.slice(Math.max(0, at - n), at + n + 1); }
      return send(200, Object.assign({}, c, { rows, totalStrikes: c.rows.length, underlyings: UPX.chainUnderlyings().indices, stocks: UPX.chainUnderlyings().stocks, commodities: UPX.mcxUnderlyings(), marketOpen: c.commodity ? LABD.sessionOpen({ sess: 'MCX' }) : marketOpen(istNow()) }));
    } catch (e) { return send(502, { error: String(e.message || e).slice(0, 200) }); }
  }
  if (url.pathname === '/api/candles' && url.searchParams.has('before')) {   // older page for a scrolled chart
    const before = Math.floor(+url.searchParams.get('before')); if (!(before > 0 && before < Date.now() / 1000 + 86400)) return send(400, { error: 'before must be a past time in seconds' });
    try { return send(200, await LABD.chartOlder(String(url.searchParams.get('sym') || '^NSEI').slice(0, 60), url.searchParams.get('tf') || '15m', before)); } catch (e) { return send(502, { error: String(e.message || e).slice(0, 200) }); }
  }
  if (url.pathname === '/api/candles') { try { return send(200, await LAB.chart(url.searchParams.get('sym') || '^NSEI', url.searchParams.get('tf') || '15m')); } catch (e) { return send(502, { error: String(e.message || e) }); } }
  if (req.method === 'POST' && url.pathname === '/api/lab/tg/ingest') {
    if (!authed(req, url)) return send(401, { error: 'missing/invalid ADMIN_TOKEN' });
    let b = ''; for await (const ch of req) { b += ch; if (b.length > 20000) break; }
    let text = b; try { const j = JSON.parse(b); text = j.text || j.message || b; } catch (e) { /* raw text */ }
    const sg = LAB.addSignal(text, Date.now() / 1000, 'manual'); return send(200, { accepted: !!sg, state: sg && sg.state, note: sg && sg.note });
  }
  if (req.method === 'POST' && url.pathname === '/api/lab/llm') {   // pause / resume every LLM-backed bot (B, C, C0, reflection, Telegram parsing). Admin-gated.
    if (!authed(req, url)) return send(401, { error: TOKEN ? 'missing/invalid ADMIN_TOKEN' : 'ADMIN_TOKEN is not set on the server (set LLM_PAUSED=1 instead to pause)' });
    let b = ''; for await (const ch of req) { b += ch; if (b.length > 2000) break; }
    let on = url.searchParams.get('paused'); try { const j = JSON.parse(b || '{}'); if (j.paused != null) on = j.paused; } catch (e) { /* query param */ }
    if (on == null) return send(400, { error: 'send {"paused":true|false}' });
    const r = LAB.setLLMPaused(on === true || on === 'true' || on === '1' || on === 1, 'admin'); return send(200, { ok: true, paused: r.paused, forced: r.forced });
  }
  if (req.method === 'POST' && (url.pathname === '/api/lab/cfg' || url.pathname === '/api/funds/set')) {   // edit allocation amounts. Admin-gated; validated; nothing is applied unless every field is valid.
    if (!authed(req, url)) return send(401, { error: TOKEN ? 'missing/invalid ADMIN_TOKEN' : 'ADMIN_TOKEN is not set on the server' });
    let b = ''; for await (const ch of req) { b += ch; if (b.length > 4000) break; }
    let j; try { j = JSON.parse(b || '{}'); } catch (e) { return send(400, { error: 'send JSON' }); }
    if (url.pathname === '/api/lab/cfg') { const r = LAB.setCfg(j, 'admin'); return send(r.ok ? 200 : 400, r); }
    const slot = String(j.slot || ''); delete j.slot; const r = await setBook(slot, j); return send(r.ok ? 200 : 400, r);
  }
  if (req.method === 'POST' && url.pathname === '/api/trade/close') {   // close ONE open paper trade by hand. Admin token in the header only (never in the URL).
    if (!TOKEN || req.headers['x-admin-token'] !== TOKEN) return send(401, { error: TOKEN ? 'missing/invalid ADMIN_TOKEN' : 'ADMIN_TOKEN is not set on the server' });
    let b = ''; for await (const ch of req) { b += ch; if (b.length > 500) break; }
    let key = ''; try { key = String(JSON.parse(b).key || ''); } catch (e) { return send(400, { error: 'send JSON {"key": ...}' }); }
    const book = /^book:([a-z]+):(\d+)$/.exec(key), lab = /^lab:([A-Za-z0-9]{1,4}-\d+)$/.exec(key);
    try {
      if (lab) { const r = await LAB.closeOne(lab[1]); return send(r.ok ? 200 : r.code || 409, r); }
      if (!book || book[1] === 'practice' || !slots[book[1]]) return send(404, { error: 'unknown trade' });
      if (book[1] === 'manual') {
        const bot = slots.manual.bot, p = bot.state.positions.find(x => x.id === +book[2]); if (!p) return send(404, { error: 'this trade is already closed' });
        const q = await manualQuotes([p.c.key]), r = bot.exitAt(p.id, q[p.c.key]); if (!r.ok) return send(r.code || 409, { error: r.error });
        await persist('manual', bot.state); push(slots.manual);
        return send(200, { ok: true, trade: { symbol: r.trade.symbol, name: r.trade.symbol, cur: '₹', exit: r.trade.exit, pnl: r.trade.pnl } });
      }
      const n = book[1], why = priceProblem(n); if (why) return send(409, { error: why });
      const t = slots[n].bot.closeOne(+book[2]); if (!t) return send(404, { error: 'this trade is already closed' });
      await persist(n, slots[n].bot.state); push(slots[n]);
      return send(200, { ok: true, trade: { symbol: t.symbol, name: t.symbol, cur: slots[n].bot.state.cfg.currency, exit: t.exit, pnl: t.pnl } });
    } catch (e) { console.error('manual exit', e.message); return send(500, { error: 'could not close the trade: ' + e.message }); }
  }
  if (req.method === 'POST' && url.pathname === '/api/lab/sync') { if (!authed(req, url)) return send(401, { error: 'missing/invalid ADMIN_TOKEN' }); try { const r = await LAB.flushNow(); await vaultStates('Manual state sync'); return send(200, { ok: true, r }); } catch (e) { return send(500, { error: e.message }); } }

  if (url.pathname.startsWith('/api/') && !sl) return send(404, { error: 'unknown bot' });
  if (url.pathname === '/api/state') { res.writeHead(sl.bot ? 200 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(body(sl)); }
  if (url.pathname === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 5000\n\ndata: ' + body(sl) + '\n\n'); sl.clients.add(res); req.on('close', () => sl.clients.delete(res)); return;
  }
  if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
    if (!authed(req, url)) return send(401, { error: 'missing/invalid ADMIN_TOKEN' });
    if (url.pathname === '/api/pause') { sl.paused = true; return send(200, { paused: true }); }
    if (url.pathname === '/api/resume') { sl.paused = false; return send(200, { paused: false }); }
    if (url.pathname === '/api/closeall' && sl.name === 'manual' && sl.bot) {   // each at its own live price; closed markets stay open
      let n = 0; sl.bot.state.orders.slice().forEach(o => sl.bot.cancel(o.id, 'cancelled (close all)'));   // or they would open new positions later
      try { const q = await manualQuotes(sl.bot.keys()); for (const p of sl.bot.state.positions.slice()) if (sl.bot.exitAt(p.id, q[p.c.key], 'Closed by you (close all)').ok) n++; } catch (e) { return send(502, { error: e.message }); }
      await saveAll(); return send(200, { closed: n, stillOpen: sl.bot.state.positions.length });
    }
    if (url.pathname === '/api/closeall') { const n = sl.bot ? sl.bot.closeAll('Closed manually (admin)') : 0; await saveAll(); return send(200, { closed: n }); }
    if (url.pathname === '/api/reset') { const keep = sl.bot && sl.bot.exportLearn(); sl.bot = null; sl.lastBucket = 0; await DEFS[sl.name].init(sl, true); if (sl.bot && FRESH) sl.bot.state.epoch = FRESH.id; if (sl.bot && keep && url.searchParams.get('keepLearning') === '1') { /* learning kept only on request */ } await saveAll(); return send(200, { reset: true }); }
  }
  let f = url.pathname === '/' ? '/index.html' : url.pathname;
  f = path.normalize(f).replace(/^(\.\.[\/\\])+/, '');
  const root = path.join(__dirname, 'public'), fp = path.join(root, f);
  if (!fp.startsWith(root)) return send(403, { error: 'forbidden' });
  fs.readFile(fp, (e, d) => {
    if (e) return send(404, { error: 'not found' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream', 'Cache-Control': f === '/sw.js' ? 'no-cache' : 'public, max-age=300' }); res.end(d);
  });
});

/* ---------- real-time prices (Upstox stream) ----------
 * The polls above still run the books (candle closes, F&O chain). While the market is open, the stream also marks the Indian
 * books to market every couple of seconds, so stops are checked and P&L moves on real ticks instead of every 30 s to 5 min. */
const STREAMED = ['nse', 'instocks', 'india'];
const streamKey = (n, id) => n === 'nse' ? UPX.IDX[id] : UPX.SYM2KEY[String(id).toUpperCase()];
function streamSubscribe() {
  if (!UPX.configured()) return;
  const keys = [UPX.IDX.INDIA_VIX];
  STREAMED.forEach(n => { const s = slots[n]; if (s && s.bot) Object.keys(s.bot.state.symbols).forEach(id => keys.push(streamKey(n, id))); });
  try { keys.push(...LAB.streamKeys()); } catch (e) { /* lab not ready */ }
  UPXF.subscribe(keys.filter(Boolean)); UPXF.start();
}
function liveStops() {
  if (!marketOpen(istNow()) || !UPXF.status().connected) return;
  STREAMED.forEach(n => {
    const s = slots[n]; if (!s || !s.bot || s.paused || s.resetting || !s.bot.state.symbols) return;
    const px = {}; let count = 0;
    Object.keys(s.bot.state.symbols).forEach(id => { const k = streamKey(n, id), q = k && UPXF.fresh(k, 90000); if (q) { px[id] = q.ltp; count++; } });
    if (!count) return;
    s.bot.step(1, { prices: px, newCandle: false }); s.lastPollOk = Date.now(); s.failStreak = 0;
    s.bot.state.feed.note = 'LIVE Upstox stream · ' + count + ' prices · ' + new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
    push(s);
  });
}

/* instruments whose long history is copied into the database: what the accounts and the AI Lab trade, plus the front MCX futures. HISTORY_SYMS replaces the list. */
function historyKeys() {
  const own = (process.env.HISTORY_SYMS || '').split(',').map(s => s.trim()).filter(Boolean);
  const syms = own.length ? own : ['^NSEI', '^NSEBANK', '^INDIAVIX', '^CNXIT'].concat(Object.values(IN_SYMS), STOCK_DEFS.instocks.syms.map(s => s + '.NS'));
  return syms.map(s => UPX.keyFor(s)).concat(own.length ? [] : LAB.streamKeys()).filter(Boolean);
}
async function saveAll() { for (const n of Object.keys(slots)) { const s = slots[n]; if (s.bot && n !== 'practice') await persist(n, s.bot.state); } }
/* Push account state to the vault soon after any trade opens or closes. A restart or deploy restores from the vault, and the
 * 150-minute snapshot alone could bring back hours-old accounts (trades lost, or closed trades reappearing as open). */
const tradeSig = {}; let tradeSave = null;
function bookSig(S) { if (!S) return ''; const T = S.trades || [], O = S.positions || []; return T.length + ':' + (T.length ? T[T.length - 1].id : '') + ':' + O.map(p => p.id).join(',') + (S.orders ? ':' + S.orders.map(o => o.id).join(',') : ''); }
function labSig() { const B = LAB.state && LAB.state.bots; return B ? Object.keys(B).map(k => B[k].trades.length + '/' + B[k].seq).join('|') : ''; }
function watchTrades() {
  const now = {}; if (tradeSig.lab !== undefined) now.lab = labSig(); Object.keys(slots).forEach(n => { if (n !== 'practice' && slots[n].bot) now[n] = bookSig(slots[n].bot.state); });
  const changed = Object.keys(now).filter(k => tradeSig[k] !== undefined && tradeSig[k] !== now[k]);
  Object.assign(tradeSig, now);
  if (!changed.length || tradeSave) return;
  tradeSave = setTimeout(async () => {
    try { await saveAll(); await LAB.saveNow(); await vaultStates('Trade update: ' + changed.join(', ')); console.log('vault: state pushed after trades in', changed.join(', ')); }
    catch (e) { console.error('trade save', e.message); } finally { tradeSave = null; }
  }, (+process.env.VAULT_TRADE_SEC || 60) * 1000);
}

(async () => {
  server.listen(PORT, () => console.log('listening on', PORT, '· slots:', WANT.join(',')));
  // practice first so india can be warm-started from it
  if (process.env.UPSTOX_TOKEN) { try { await Promise.race([UPX.loadInstruments(), new Promise(r => setTimeout(r, 20000))]); } catch (e) { /* retried in background */ } }
  if (process.env.UPSTOX_TOKEN && process.env.MANUAL_ACCOUNT !== 'off' && !WANT.includes('manual')) WANT.push('manual');
  const order = ['practice', 'nse', 'fno', 'instocks', 'gstocks', 'macro', 'india', 'crypto', 'manual'].filter(n => WANT.includes(n));
  order.forEach(n => mkSlot(n));
  for (const n of order.filter(x => x === 'practice')) { try { await DEFS[n].init(slots[n], false); } catch (e) { console.error('init', n, e.message); slots[n].note = e.message; } }
  await Promise.all(order.filter(x => x !== 'practice').map(async n => { try { await DEFS[n].init(slots[n], false); } catch (e) { console.error('init', n, e.message); slots[n].note = e.message; } }));
  order.forEach(n => { if (n !== 'practice' && slots[n].bot) { noCashYield(slots[n]); topUp(slots[n]); } });   // before anything reads the balances
  (async () => {   // not awaited: fetching new history can take minutes and must not delay price polling, the AI Lab or the shutdown handler
    let restarted = 0; for (const n of order) if (await freshStart(n)) restarted++;
    if (restarted) await vaultStates('Fresh start: ' + restarted + ' accounts');   // push at once: a restart must not bring the old state back
  })().catch(e => console.error('fresh start', e.message));
  for (const n of order) setInterval(() => loop(slots[n]), n === 'manual' ? +process.env.MANUAL_POLL_MS || 3000 : n === 'practice' ? Math.max(2000, POLL / 2) : (n === 'nse' || n === 'fno') ? (+process.env.NSE_POLL_MS || 30000) : (n === 'instocks' && UPX.configured()) ? (+process.env.INDIA_POLL_MS || 30000) : (n === 'instocks' || n === 'gstocks' || n === 'macro') ? (+process.env.STOCKS_POLL_MS || 300000) : POLL);
  setInterval(saveAll, +process.env.SAVE_MS || 120000);
  HIST.start(historyKeys);
  setInterval(watchTrades, 5000);
  if (UPX.configured()) { setTimeout(streamSubscribe, +process.env.STREAM_FIRST_MS || 15000); setInterval(streamSubscribe, 5 * 60000); setInterval(liveStops, +process.env.STREAM_STOP_MS || 2000); }
  setInterval(() => vaultStates(), (+process.env.VAULT_STATE_MIN || 150) * 60000);
  setTimeout(() => vaultStates('First slot snapshot after boot'), (+process.env.VAULT_FIRST_MIN || 20) * 60000);
  if (process.env.UPSTOX_TOKEN) { const ld = () => UPX.loadInstruments().then(ok => { if (!ok) setTimeout(ld, 120000); }); ld(); setInterval(ld, 12 * 3600e3); }
  LAB.start({ store: { save: persist, load: restore }, fresh: FRESH ? { id: FRESH.id, start: FRESH.lab } : null }).then(did => { tradeSig.lab = labSig(); return did && vaultStates('Fresh start: AI Lab'); }).catch(e => console.error('lab start', e.message));
  if ((process.env.BACKTEST || 'on') !== 'off') { setTimeout(() => BT.run(), +process.env.BT_FIRST_MS || 150000); setInterval(() => BT.run(), (+process.env.BT_EVERY_H || 12) * 3600e3); }
  if (process.env.SELF_URL) setInterval(() => fetch(process.env.SELF_URL + '/healthz').catch(() => {}), 10 * 60 * 1000);
  const bye = async () => { try { UPXF.stop(); await saveAll(); await LAB.shutdown(); await vaultStates('Shutdown snapshot'); } catch (e) { /* best effort */ } process.exit(0); };
  process.on('SIGTERM', bye); process.on('SIGINT', bye);
})();
