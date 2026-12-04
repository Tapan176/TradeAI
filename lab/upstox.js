'use strict';
/* Upstox market-data adapter (READ-ONLY, free). Uses an Upstox "Analytics Token": 1-year validity, read-only, no OAuth, no static IP needed.
 * Create it once: Upstox Developer Apps page -> Analytics tab -> Generate. Put it in the Render env var UPSTOX_TOKEN. It can never place orders.
 * Covers: LTP quotes (indices, equities, India VIX), option chain with greeks (real F&O premiums), 15m/1h/day candles back to 2022 (backtests), instrument master.
 * Everything fails soft: if UPSTOX_TOKEN is missing/expired the callers fall back to Yahoo / modeled prices and the dashboard says so. */
const zlib = require('zlib');
const E = process.env, TOKEN = (E.UPSTOX_TOKEN || '').trim(), API = E.UPSTOX_API || 'https://api.upstox.com';
const S = { calls: 0, errs: 0, lastErr: null, lastOkAt: 0, last401: 0, instAt: 0, instErr: null, instCount: 0, gap: +E.UPSTOX_GAP_MS || 250, last: 0, holdBulk: 0 };
const configured = () => !!TOKEN && Date.now() - S.last401 > 6 * 3600e3;
const enc = encodeURIComponent;

/* Paced, prioritised queue for every Upstox call (limits: 50/s, 500/min, 2000/30 min; we stay far below).
 * It used to run one request at a time, first come first served, so a chart or option chain someone had just opened waited behind
 * every background download. Now: 2 = a person is waiting, 1 = bots and accounts, 0 = bulk (history, backtest, price strip).
 * Higher goes first, a few run at once, bulk gets at most two of those slots and rests for a minute after a 429. */
const FAST_GAP = 60, SLOTS = 5, BULK_SLOTS = 2;
const Q = []; let flight = 0, bulk = 0, wake = null, seq = 0;
function schedule(pri, run) { return new Promise((res, rej) => { Q.push({ pri, run, res, rej, n: ++seq }); pump(); }); }
function pump() {
  clearTimeout(wake); wake = null;
  while (Q.length && flight < SLOTS) {
    Q.sort((a, b) => b.pri - a.pri || a.n - b.n);
    const j = Q[0], low = j.pri === 0;
    if (low && bulk >= BULK_SLOTS) return;   // the next finished request pumps again
    const w = Math.max(S.last + (j.pri === 2 ? Math.min(S.gap, FAST_GAP) : low ? S.gap * 2 : S.gap), low ? S.holdBulk : 0) - Date.now();
    if (w > 0) { wake = setTimeout(pump, w); return; }
    Q.shift(); S.last = Date.now(); S.calls++; flight++; if (low) bulk++;
    j.run().then(j.res, j.rej).finally(() => { flight--; if (low) bulk--; pump(); });
  }
}
function get(path, ms, pri) {
  return schedule(pri == null ? 1 : pri, async () => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 15000);
    try {
      const r = await fetch(API + path, { headers: { Accept: 'application/json', Authorization: 'Bearer ' + TOKEN }, signal: c.signal });
      if (r.status === 401) { S.last401 = Date.now(); throw new Error('Upstox 401: token invalid/expired — regenerate the Analytics Token and update UPSTOX_TOKEN'); }
      if (r.status === 429) { S.holdBulk = Date.now() + 60000; throw new Error('Upstox 429 rate limited'); }
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || j.status === 'error') throw new Error('Upstox HTTP ' + r.status + ' ' + (j && j.errors && j.errors[0] ? j.errors[0].message || j.errors[0].errorCode : ''));
      S.lastOkAt = Date.now(); return j;
    } catch (e) { S.errs++; S.lastErr = e.message; throw e; } finally { clearTimeout(t); }
  });
}

/* one read-only diagnostic GET through the same paced queue. Never throws and never returns headers: { status, ok, ms, j, error } */
function probe(path, ms) {
  return schedule(1, async () => {
    const t0 = Date.now(), c = new AbortController(), t = setTimeout(() => c.abort(), ms || 15000);
    const clean = s => (TOKEN ? String(s || '').split(TOKEN).join('***') : String(s || '')).replace(/Bearer\s+\S+/gi, 'Bearer ***').slice(0, 200);
    try {
      const r = await fetch(API + path, { headers: { Accept: 'application/json', Authorization: 'Bearer ' + TOKEN }, signal: c.signal });
      const j = await r.json().catch(() => null), e0 = j && j.errors && j.errors[0];
      const ok = r.ok && !!j && j.status !== 'error';
      if (ok) S.lastOkAt = Date.now(); else S.errs++;
      return { status: r.status, ok, ms: Date.now() - t0, j: ok ? j : null, error: ok ? null : clean('HTTP ' + r.status + (e0 ? ' ' + (e0.message || e0.errorCode || '') : '')) };
    } catch (e) { S.errs++; return { status: null, ok: false, ms: Date.now() - t0, j: null, error: clean(e.name === 'AbortError' ? 'timed out' : e.message) }; }
    finally { clearTimeout(t); }
  });
}

/* ---------- instrument master (public file, no auth): maps names/symbols -> instrument_key ---------- */
const NAME2KEY = {}, SYM2KEY = {}, IDX = {};
const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
const FALLBACK_IDX = { NIFTY_50: 'NSE_INDEX|Nifty 50', NIFTY_BANK: 'NSE_INDEX|Nifty Bank', INDIA_VIX: 'NSE_INDEX|India VIX', NIFTY_100: 'NSE_INDEX|Nifty 100', NIFTY_200: 'NSE_INDEX|Nifty 200', NIFTY_500: 'NSE_INDEX|Nifty 500', NIFTY_AUTO: 'NSE_INDEX|Nifty Auto', NIFTY_IT: 'NSE_INDEX|Nifty IT', NIFTY_FMCG: 'NSE_INDEX|Nifty FMCG', NIFTY_PHARMA: 'NSE_INDEX|Nifty Pharma', NIFTY_METAL: 'NSE_INDEX|Nifty Metal', NIFTY_REALTY: 'NSE_INDEX|Nifty Realty', NIFTY_MEDIA: 'NSE_INDEX|Nifty Media', NIFTY_ENERGY: 'NSE_INDEX|Nifty Energy', NIFTY_PSU_BANK: 'NSE_INDEX|Nifty PSU Bank', NIFTY_NEXT_50: 'NSE_INDEX|Nifty Next 50', NIFTY_MIDCAP_50: 'NSE_INDEX|Nifty Midcap 50' };
const ALIAS = { NIFTY_FINANCIAL_SERVICES: ['NIFTY_FIN_SERVICE', 'NIFTY_FINANCIAL_SERVICES'], NIFTY_INDIA_CONSUMPTION: ['NIFTY_INDIA_CONSUMPTION', 'NIFTY_CONSUMPTION'], NIFTY_INFRASTRUCTURE: ['NIFTY_INFRA', 'NIFTY_INFRASTRUCTURE'], NIFTY_DIVIDEND_OPPORTUNITIES_50: ['NIFTY_DIV_OPPS_50', 'NIFTY_DIVIDEND_OPPORTUNITIES_50'], NIFTY_SERVICES_SECTOR: ['NIFTY_SERV_SECTOR', 'NIFTY_SERVICES_SECTOR'], NIFTY_COMMODITIES: ['NIFTY_COMMODITIES'], NIFTY_MNC: ['NIFTY_MNC'], NIFTY_PSE: ['NIFTY_PSE'] };
Object.keys(FALLBACK_IDX).forEach(k => { IDX[k] = FALLBACK_IDX[k]; });
async function loadInstruments() {
  if (!TOKEN && E.UPSTOX_INSTRUMENTS !== 'always') return false;
  try {
    const r = await fetch((E.UPSTOX_ASSETS || 'https://assets.upstox.com') + '/market-quote/instruments/exchange/NSE.json.gz', { headers: { 'User-Agent': 'paperbot/1.0' } });
    if (!r.ok) throw new Error('instrument master HTTP ' + r.status);
    const arr = JSON.parse(zlib.gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8')); let n = 0;
    const list = [];
    arr.forEach(x => {
      if (x.segment === 'NSE_INDEX') { NAME2KEY[norm(x.name)] = x.instrument_key; n++; list.push(entry(x, 'index')); }
      else if (x.segment === 'NSE_EQ' && (x.instrument_type === 'EQ' || !x.instrument_type)) { SYM2KEY[String(x.trading_symbol).toUpperCase()] = x.instrument_key; n++; list.push(entry(x, 'stock')); }
      else if (x.segment === 'NSE_FO' && x.instrument_type === 'FUT') list.push(entry(x, 'future'));
    });
    Object.keys(NAME2KEY).forEach(k => { IDX[k] = NAME2KEY[k]; });
    Object.keys(ALIAS).forEach(want => { if (IDX[want] && IDX[want] !== FALLBACK_IDX[want]) return; for (const a of ALIAS[want]) if (NAME2KEY[a]) { IDX[want] = NAME2KEY[a]; break; } });
    setList('nse', list.concat([{ key: 'BSE_INDEX|SENSEX', sym: 'SENSEX', name: 'SENSEX', seg: 'BSE_INDEX', kind: 'index', expiry: null }]));
    const core = new Set(list.map(i => i.key));
    setWide('nse', arr.filter(x => !core.has(x.instrument_key)));
    addUnderlyings(arr); addTradable(arr);
    try {   // BSE (stocks, indices, SENSEX/BANKEX options): optional
      const rb = await fetch((E.UPSTOX_ASSETS || 'https://assets.upstox.com') + '/market-quote/instruments/exchange/BSE.json.gz', { headers: { 'User-Agent': 'paperbot/1.0' } });
      if (!rb.ok) throw new Error('BSE instrument master HTTP ' + rb.status);
      const bse = JSON.parse(zlib.gunzipSync(Buffer.from(await rb.arrayBuffer())).toString('utf8'));
      setWide('bse', bse.filter(x => x.instrument_key !== 'BSE_INDEX|SENSEX')); addUnderlyings(bse); addTradable(bse);
      S.bseErr = null;
    } catch (e) { S.bseErr = e.message; }
    S.instAt = Date.now(); S.instCount = n; S.instErr = null;
    try {   // commodities (MCX futures): optional, never blocks the NSE list
      const rm = await fetch((E.UPSTOX_ASSETS || 'https://assets.upstox.com') + '/market-quote/instruments/exchange/MCX.json.gz', { headers: { 'User-Agent': 'paperbot/1.0' } });
      if (!rm.ok) throw new Error('MCX instrument master HTTP ' + rm.status);
      const all = JSON.parse(zlib.gunzipSync(Buffer.from(await rm.arrayBuffer())).toString('utf8')).filter(x => x.segment === 'MCX_FO');
      setList('mcx', all.filter(x => x.instrument_type === 'FUT').map(x => entry(x, 'commodity')));
      setWide('mcx', all.filter(x => x.instrument_type !== 'FUT')); addTradable(all);
      MCXOPT = {};   // option contracts by commodity: used by the option chain (not by search: there are thousands)
      all.forEach(x => { if (x.instrument_type !== 'CE' && x.instrument_type !== 'PE') return; const e = entry(x, 'option'); if (!e.expiry || !(+x.strike_price > 0) || !x.underlying_key) return; (MCXOPT[e.root] || (MCXOPT[e.root] = [])).push({ key: e.key, sym: e.sym, k: +x.strike_price, side: x.instrument_type === 'CE' ? 'ce' : 'pe', exp: e.expiry, under: x.underlying_key, lot: e.lot }); });
      S.mcxErr = null;
    } catch (e) { S.mcxErr = e.message; }
    return true;
  } catch (e) { S.instErr = e.message; return false; }
}
/* ---------- everything else in the exchange files (options, BSE, currency, other series): compact rows [SYMBOL, key, expiry, company, isOption] ---------- */
const WIDE = {}, WKEY = new Map();
function setWide(id, rows) { (WIDE[id] || []).forEach(r => WKEY.delete(r[1])); const today = isoDay(Date.now()), list = [];
  rows.forEach(x => { if (!x.instrument_key) return; const e = x.expiry ? isoDay(+x.expiry > 1e11 ? +x.expiry : new Date(x.expiry).getTime()) : null; if (e && e < today) return; const sym = String(x.trading_symbol || x.name || '').toUpperCase(); if (!sym) return;
    const r = [sym, x.instrument_key, e, x.instrument_type === 'CE' || x.instrument_type === 'PE' ? '' : String(x.name || ''), x.instrument_type === 'CE' || x.instrument_type === 'PE']; list.push(r); WKEY.set(r[1], r); });
  WIDE[id] = list; }
const SEG_LABEL = { NSE_EQ: 'NSE', NSE_FO: 'NSE F&O', NSE_COM: 'NSE commodity', NCD_FO: 'NSE currency', BSE_EQ: 'BSE', BSE_INDEX: 'BSE index', BSE_FO: 'BSE F&O', BCD_FO: 'BSE currency', MCX_FO: 'MCX', NSE_INDEX: 'NSE index' };
function wideMeta(r) { const seg = r[1].split('|')[0], kind = r[4] ? 'option' : /INDEX/.test(seg) ? 'index' : /_EQ$/.test(seg) ? 'stock' : 'future'; return { key: r[1], sym: r[0], name: r[3] || r[0], seg, kind, expiry: r[2], label: SEG_LABEL[seg] || seg }; }
/* every word typed must start a word of the symbol ("nifty 26000 ce"). Options need two words, otherwise one name would bring thousands of strikes. */
function wideSearch(s, max) {
  const toks = s.split(/\s+/).filter(Boolean), today = isoDay(Date.now()), hits = [];
  for (const id of Object.keys(WIDE)) for (const r of WIDE[id]) {
    if (r[4] && toks.length < 2) continue; if (r[2] && r[2] < today) continue;
    const w = ' ' + r[0]; let ok = true; for (const t of toks) if (w.indexOf(' ' + t) < 0) { ok = false; break; }
    if (!ok && !(toks.length >= 1 && r[3] && r[3].toUpperCase().indexOf(s) === 0)) continue;
    hits.push([r[0] === s ? 0 : r[0].indexOf(s) === 0 ? 1 : 2, r[4] || r[2] ? 1 : 0, r[2] || '', +(r[0].split(' ')[1]) || 0, r]);
  }
  return hits.sort((x, y) => x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0) || x[3] - y[3] || (x[4][0] < y[4][0] ? -1 : 1)).slice(0, max).map(h => wideMeta(h[4]));
}
/* ---------- what is needed to paper trade an instrument: [SYMBOL, segment, kind, expiry, money per 1.00 of price per lot, tick, strike, underlying key] ---------- */
const TRADE = new Map(), TRADE_SEGS = /^(NSE_EQ|BSE_EQ|NSE_FO|BSE_FO|MCX_FO|NCD_FO)$/;
function addTradable(rows) {
  for (const x of rows) { if (!TRADE_SEGS.test(x.segment) || !x.instrument_key) continue;
    const eq = /_EQ$/.test(x.segment), kind = eq ? 'EQ' : x.instrument_type === 'CE' || x.instrument_type === 'PE' ? x.instrument_type : x.instrument_type === 'FUT' ? 'FUT' : null; if (!kind) continue;
    const units = /^(MCX|NCD)_/.test(x.segment) ? +x.qty_multiplier : +(x.lot_size || (eq ? 1 : 0)); if (!(units > 0)) continue;   // MCX and currency size a lot by the multiplier, not lot_size
    TRADE.set(x.instrument_key, [String(x.trading_symbol || x.name), x.segment, kind, x.expiry ? isoDay(+x.expiry > 1e11 ? +x.expiry : new Date(x.expiry).getTime()) : null, units, (+x.tick_size || 5) / 100, +x.strike_price || 0, x.underlying_key || null]); }
}
function contract(key) { const r = TRADE.get(key); return r ? { key, sym: r[0], seg: r[1], kind: r[2], expiry: r[3], units: r[4], tick: r[5], strike: r[6], underKey: r[7] } : null; }
/* ---------- searchable instruments (indices, NSE stocks, NSE/MCX futures) ---------- */
const LISTS = {}, META = {};
function entry(x, kind) {
  const exp = x.expiry ? isoDay(+x.expiry > 1e11 ? +x.expiry : new Date(x.expiry).getTime()) : null, sym = String(x.trading_symbol || x.name || '');
  return { key: x.instrument_key, sym, name: String(x.name || sym), root: String(x.underlying_symbol || x.asset_symbol || x.name || sym).toUpperCase(), seg: x.segment, kind, expiry: exp, lot: x.lot_size || null };
}
function setList(id, list) { (LISTS[id] || []).forEach(i => delete META[i.key]); LISTS[id] = list; list.forEach(i => { META[i.key] = i; }); }
const meta = key => META[key] || (WKEY.has(key) ? wideMeta(WKEY.get(key)) : null);
const live = i => !i.expiry || i.expiry >= isoDay(Date.now());
function search(q, max) {   // best matches first: exact symbol, then prefix, then contains; nearer expiry first
  const s = String(q || '').trim().toUpperCase(); if (s.length < 2) return [];
  const out = [];
  Object.values(LISTS).forEach(list => list.forEach(i => {
    if (!live(i)) return; const a = i.sym.toUpperCase(), b = i.name.toUpperCase();
    const score = a === s || i.root === s ? 0 : a.startsWith(s) || b.startsWith(s) ? 1 : a.includes(s) || b.includes(s) ? 2 : -1;
    if (score >= 0) out.push([score, i.kind === 'index' ? 0 : i.kind === 'stock' ? 1 : 2, i.expiry || '', a.length, i]);
  }));
  const core = out.sort((x, y) => x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0) || x[3] - y[3]).slice(0, max || 12).map(r => r[4]);
  if (core.length >= (max || 12)) return core;
  const have = new Set(core.map(i => i.key));
  return core.concat(wideSearch(s.replace(/\s+/g, ' '), (max || 12) - core.length).filter(i => !have.has(i.key)));
}
/* commodities shown in the watchlist (full and mini contracts); every MCX future is also found by search */
const MCX_ROOTS = ['GOLD', 'GOLDM', 'SILVER', 'SILVERM', 'CRUDEOIL', 'CRUDEOILM', 'NATURALGAS', 'NATGASMINI', 'COPPER', 'ZINC'];
const MCX_LABEL = { GOLD: 'Gold', GOLDM: 'Gold mini', SILVER: 'Silver', SILVERM: 'Silver mini', CRUDEOIL: 'Crude oil', CRUDEOILM: 'Crude oil mini', NATURALGAS: 'Natural gas', NATGASMINI: 'Natural gas mini', COPPER: 'Copper', ZINC: 'Zinc', MCXBULLDEX: 'MCX Bulldex' };
let MCXOPT = {};
/* commodities that have unexpired options right now */
function mcxUnderlyings() {
  const today = isoDay(Date.now()), order = Object.keys(MCX_LABEL);
  return Object.keys(MCXOPT).filter(r => MCXOPT[r].some(o => o.exp >= today)).sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || (a < b ? -1 : 1)).map(r => ({ id: r, label: MCX_LABEL[r] || r }));
}
function mcxFront(roots) {   // nearest unexpired future of each main commodity
  const out = [];
  (roots || MCX_ROOTS).forEach(r => { const c = (LISTS.mcx || []).filter(i => i.root === r && live(i)).sort((a, b) => (a.expiry < b.expiry ? -1 : 1))[0]; if (c) out.push(c); });
  return out;
}
/* our symbol -> Upstox key. '^NSEI'/'^NSEBANK'/'^INDIAVIX'/'RELIANCE.NS' (Yahoo style) or an NSE index id like 'NIFTY_50' */
function keyFor(sym) {
  const s = String(sym);
  if (s.includes('|')) return s;   // already an Upstox instrument key
  const Y = { '^NSEI': 'NIFTY_50', '^NSEBANK': 'NIFTY_BANK', '^INDIAVIX': 'INDIA_VIX', '^CNXIT': 'NIFTY_IT', '^NSMIDCP': 'NIFTY_NEXT_50', '^CNXAUTO': 'NIFTY_AUTO', '^CNXPHARMA': 'NIFTY_PHARMA', '^CNXMETAL': 'NIFTY_METAL', '^CNXFMCG': 'NIFTY_FMCG' };
  if (Y[s]) return IDX[Y[s]] || null;
  if (/\.NS$/.test(s)) return SYM2KEY[s.replace(/\.NS$/, '').toUpperCase()] || null;
  return IDX[norm(s)] || null;
}

/* ---------- quotes ---------- */
async function ltp(keys) {   // -> { key: { last, prev } }   (v3 LTP: last_price + cp = previous close)
  const out = {}; if (!keys.length) return out;
  for (let i = 0; i < keys.length; i += 100) {
    const chunk = keys.slice(i, i + 100), j = await get('/v3/market-quote/ltp?instrument_key=' + chunk.map(enc).join(','));
    Object.keys(j.data || {}).forEach(k => { const v = j.data[k], key = (v.instrument_token || k).replace(':', '|'); const last = +(v.last_price != null ? v.last_price : v.ltp); if (last > 0) out[key] = { last, prev: v.cp != null ? +v.cp : null, name: k }; });
  }
  return out;
}
async function ohlcPrev(keys) {   // fallback for previous close: v3 OHLC (1d) -> prev_ohlc.close
  const out = {}; if (!keys.length) return out;
  const j = await get('/v3/market-quote/ohlc?interval=1d&instrument_key=' + keys.map(enc).join(','));
  Object.keys(j.data || {}).forEach(k => { const v = j.data[k], key = (v.instrument_token || k).replace(':', '|'); out[key] = { last: +(v.last_price || 0), prev: v.prev_ohlc ? +v.prev_ohlc.close : null }; }); return out;
}

/* ---------- candles ---------- */
const isoDay = ms => new Date(ms + 19800e3).toISOString().slice(0, 10);
function parseCandles(j) {   // Upstox: [ts(ISO+05:30), o, h, l, c, vol, oi] newest first
  const c = (j.data && j.data.candles) || []; return c.map(r => ({ t: Math.floor(new Date(r[0]).getTime() / 1000), o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +(r[5] || 0) })).filter(b => b.t > 0 && b.c > 0).sort((a, b) => a.t - b.t);
}
async function candlesRange(key, unit, interval, fromMs, toMs, pri) {   // inclusive IST dates; 15-min requests are chunked to <= 28 days
  const step = unit === 'minutes' ? 28 : unit === 'hours' ? 85 : 3000, spans = []; let end = toMs;
  while (end >= fromMs) { const start = Math.max(fromMs, end - step * 86400e3); spans.push([start, end]); end = start - 86400e3; }
  const one = async ([a, b]) => parseCandles(await get('/v3/historical-candle/' + enc(key) + '/' + unit + '/' + interval + '/' + isoDay(b) + '/' + isoDay(a), 30000, pri));
  let parts = []; if (pri === 2) parts = await Promise.all(spans.map(one)); else for (const s of spans) parts.push(await one(s));
  const seen = new Set(); return [].concat(...parts).sort((a, b) => a.t - b.t).filter(b => !seen.has(b.t) && seen.add(b.t));
}
async function intradayToday(key, unit, interval, pri) { return parseCandles(await get('/v3/historical-candle/intraday/' + enc(key) + '/' + unit + '/' + interval, 15000, pri)); }
/* recent candles for the live lab: history for N previous days + today's intraday, merged */
async function recent(key, tf) {
  const M = { '5m': ['minutes', 5, 6], '15m': ['minutes', 15, 12], '1h': ['hours', 1, 45], '1d': ['days', 1, 400] }[tf]; if (!M) throw new Error('tf ' + tf);
  const now = Date.now(), hist = await candlesRange(key, M[0], M[1], now - M[2] * 86400e3, now - 86400e3);
  let today = []; if (tf !== '1d') { try { today = await intradayToday(key, M[0], M[1]); } catch (e) { /* before the open there is nothing */ } } else { try { today = await intradayToday(key, 'days', 1); } catch (e) {} }
  const seen = new Set(); return hist.concat(today).sort((a, b) => a.t - b.t).filter(b => !seen.has(b.t) && seen.add(b.t));
}

/* ---------- option chain (real premiums + greeks) ---------- */
async function expiries(underKey, pri) {
  const j = await get('/v2/option/contract?instrument_key=' + enc(underKey), 15000, pri), set = new Set();
  (j.data || []).forEach(c => { if (c.expiry) set.add(String(c.expiry).slice(0, 10)); }); return Array.from(set).sort();
}
const expCache = {};
async function chain(sym) {   // sym: 'NIFTY' | 'BANKNIFTY' -> same shape as the NSE chain used by fno.js
  const key = sym === 'BANKNIFTY' ? IDX.NIFTY_BANK : sym === 'NIFTY' ? IDX.NIFTY_50 : IDX[norm(sym)]; if (!key) throw new Error('no Upstox key for ' + sym);
  const today = isoDay(Date.now()), c = expCache[key];
  if (!c || Date.now() - c.at > 3600e3 || c.list[0] < today) expCache[key] = { at: Date.now(), list: (await expiries(key)).filter(d => d >= today) };
  const list = expCache[key].list.slice(0, 3); if (!list.length) throw new Error('no upcoming expiries from Upstox');
  const rows = {}; let spot = 0;
  for (const exp of list) {
    const j = await get('/v2/option/chain?instrument_key=' + enc(key) + '&expiry_date=' + exp, 20000), data = j.data || [];
    data.forEach(e => {
      const K = +e.strike_price; if (e.underlying_spot_price > 0) spot = +e.underlying_spot_price; if (!K) return;
      const side = o => o && o.market_data ? { ltp: +o.market_data.ltp || 0, bid: +o.market_data.bid_price || 0, ask: +o.market_data.ask_price || 0, iv: o.option_greeks && o.option_greeks.iv ? +o.option_greeks.iv : 0, oi: +o.market_data.oi || 0, delta: o.option_greeks ? +o.option_greeks.delta || 0 : 0 } : null;
      if (spot && Math.abs(K / spot - 1) > 0.15) return;
      (rows[exp] || (rows[exp] = {}))[K] = { ce: side(e.call_options), pe: side(e.put_options) };
    });
  }
  const exps = Object.keys(rows).filter(e => Object.keys(rows[e]).length).sort(); if (!exps.length) throw new Error('empty Upstox option chain (market closed or token not yet allowed for options)');
  return { spot, expiries: exps, rows, src: 'upstox' };
}

/* ---------- full option chain for the Option chain screen: prices, OI, IV and greeks per strike ---------- */
const CHAIN_UNDS = { NIFTY: 'NSE_INDEX|Nifty 50', BANKNIFTY: 'NSE_INDEX|Nifty Bank', FINNIFTY: 'NSE_INDEX|Nifty Fin Service', MIDCPNIFTY: 'NSE_INDEX|NIFTY MID SELECT', SENSEX: 'BSE_INDEX|SENSEX' };
/* every index and stock that has options, read from the exchange files: { SYMBOL: { key, index } } */
const FO_UNDS = {};
function addUnderlyings(rows) { const today = isoDay(Date.now()); rows.forEach(x => { if (x.instrument_type !== 'CE' || !/^(NSE|BSE)_FO$/.test(x.segment) || !x.underlying_key || !x.underlying_symbol) return; if (x.expiry && isoDay(+x.expiry) < today) return; const s = String(x.underlying_symbol).toUpperCase(); if (!/TEST/.test(s) && !FO_UNDS[s]) FO_UNDS[s] = { key: x.underlying_key, index: /_INDEX\|/.test(x.underlying_key) }; }); }
const underKey = u => { const s = String(u || '').toUpperCase(); return CHAIN_UNDS[s] || (FO_UNDS[s] && FO_UNDS[s].key) || SYM2KEY[s] || null; };
function chainUnderlyings() {
  const all = Object.keys(FO_UNDS).sort();
  return { indices: Object.keys(CHAIN_UNDS).concat(all.filter(s => FO_UNDS[s].index && !CHAIN_UNDS[s])), stocks: all.filter(s => !FO_UNDS[s].index) };
}
const viewCache = new Map();
async function cachedFor(k, ms, fn) { const c = viewCache.get(k); if (c && Date.now() - c.at < ms) { viewCache.delete(k); viewCache.set(k, c); return c.p; } const p = fn(); viewCache.delete(k); viewCache.set(k, { at: Date.now(), p }); p.catch(() => viewCache.delete(k)); if (viewCache.size > 150) viewCache.delete(viewCache.keys().next().value); return p; }
/* ---------- MCX option chain: Upstox has no chain endpoint for MCX, so it is built from the contract list and live quotes ---------- */
async function fullQuotes(keys, pri) {   // v2 full market quote -> { key: {ltp, prevClose, bid, ask, volume, oi} }
  const out = {};
  for (let i = 0; i < keys.length; i += 200) {
    const j = await get('/v2/market-quote/quotes?instrument_key=' + keys.slice(i, i + 200).map(enc).join(','), 20000, pri == null ? 2 : pri);
    Object.keys(j.data || {}).forEach(n => { const v = j.data[n], key = v.instrument_token || n.replace(':', '|'), d = v.depth || {}, ltp = +v.last_price || 0;
      out[key] = { ltp, prevClose: v.net_change != null && ltp ? ltp - v.net_change : 0, bid: +(d.buy && d.buy[0] && d.buy[0].price) || 0, ask: +(d.sell && d.sell[0] && d.sell[0].price) || 0, volume: +v.volume || 0, oi: +v.oi || 0, ltt: +v.last_trade_time || 0 }; });
  }
  return out;
}
async function optionGreeks(keys) {   // v3 option greeks, at most 50 keys per request
  const out = {};
  for (let i = 0; i < keys.length; i += 50) {
    const j = await get('/v3/market-quote/option-greek?instrument_key=' + keys.slice(i, i + 50).map(enc).join(','), 20000, 2);
    Object.keys(j.data || {}).forEach(n => { const v = j.data[n], key = v.instrument_token || n.replace(':', '|'), iv = +v.iv || 0;
      out[key] = { iv: iv > 0 && iv < 3 ? iv * 100 : iv, delta: +v.delta || 0, theta: +v.theta || 0, gamma: +v.gamma || 0, vega: +v.vega || 0, cp: +v.cp || 0 }; });   // shown in percent, like the NSE chain
  }
  return out;
}
const GREEK_STRIKES = 25;   // greeks are fetched this many strikes either side of the money (request budget)
async function mcxChain(root, expiry) {
  const today = isoDay(Date.now()), opts = (MCXOPT[root] || []).filter(o => o.exp >= today);
  if (!opts.length) throw new Error('no option contracts for ' + root);
  const list = Array.from(new Set(opts.map(o => o.exp))).sort(), exp = list.includes(expiry) ? expiry : list[0], set = opts.filter(o => o.exp === exp), under = set[0].under;
  return cachedFor('mcxchain|' + root + '|' + exp, 10000, async () => {
    chainBudget(2);
    const q = await fullQuotes([under].concat(set.map(o => o.key))), spot = q[under] ? q[under].ltp : 0, byK = new Map();
    if (!(spot > 0)) throw new Error('no price for the ' + root + ' future yet');
    set.forEach(o => { const r = byK.get(o.k) || { k: o.k, ce: null, pe: null }; byK.set(o.k, r); const x = q[o.key];
      r[o.side] = Object.assign({ key: o.key, ltp: 0, prevClose: 0, bid: 0, ask: 0, volume: 0, oi: 0 }, x, { prevOi: 0, iv: 0, delta: 0, theta: 0, gamma: 0, vega: 0 });
      META[o.key] = { key: o.key, sym: o.sym, name: root, seg: 'MCX_FO', kind: 'option', expiry: exp, lot: o.lot }; });
    const rows = Array.from(byK.values()).sort((a, b) => a.k - b.k);
    let at = 0; rows.forEach((r, i) => { if (Math.abs(r.k - spot) < Math.abs(rows[at].k - spot)) at = i; });
    const near = []; rows.slice(Math.max(0, at - GREEK_STRIKES), at + GREEK_STRIKES + 1).forEach(r => ['ce', 'pe'].forEach(t => { if (r[t]) near.push(r[t].key); }));
    let note = 'Greeks and IV are shown for ' + GREEK_STRIKES + ' strikes either side of the money.';
    try { const g = await cachedFor('mcxgreek|' + root + '|' + exp, 30000, () => optionGreeks(near));
      rows.forEach(r => ['ce', 'pe'].forEach(t => { const x = r[t] && g[r[t].key]; if (!x) return; Object.assign(r[t], { iv: x.iv, delta: x.delta, theta: x.theta, gamma: x.gamma, vega: x.vega }); if (x.cp > 0) r[t].prevClose = x.cp; })); }
    catch (e) { note = 'Upstox did not return greeks for this commodity: ' + String(e.message).slice(0, 80); }
    const ceOi = rows.reduce((a, r) => a + (r.ce ? r.ce.oi : 0), 0), peOi = rows.reduce((a, r) => a + (r.pe ? r.pe.oi : 0), 0);
    return { underlying: root, underlyingKey: under, spot, spotName: meta(under) ? meta(under).sym : 'future', lot: set[0].lot, commodity: true, note, expiries: list.slice(0, 12), expiry: exp, pcr: ceOi ? peOi / ceOi : null, rows, at: Date.now() };
  });
}
const CHAIN_BUDGET = { at: 0, n: 0 };   // the chain endpoint is public too: a ceiling on what viewers can spend of the Upstox quota
function chainBudget(cost) { if (Date.now() - CHAIN_BUDGET.at > 60000) { CHAIN_BUDGET.at = Date.now(); CHAIN_BUDGET.n = 0; } CHAIN_BUDGET.n += cost; if (CHAIN_BUDGET.n > (+E.CHAIN_REQ_PER_MIN || 60)) throw new Error('too many option chain requests, try again in a minute'); }
async function chainView(und, expiry) {
  const U = String(und || '').toUpperCase(); if (MCXOPT[U]) return mcxChain(U, expiry);
  const key = underKey(und); if (!key) throw new Error('no option chain for ' + und);
  const today = isoDay(Date.now()), list = await cachedFor('exp|' + key, 3600e3, async () => (await expiries(key, 2)).filter(d => d >= today));
  if (!list.length) throw new Error('no upcoming expiries for ' + und);
  const exp = list.includes(expiry) ? expiry : list[0];
  return cachedFor('chain|' + key + '|' + exp, 2500, async () => {
    chainBudget(1);
    const j = await get('/v2/option/chain?instrument_key=' + enc(key) + '&expiry_date=' + exp, 20000, 2);
    let spot = 0; const rows = [];
    const side = o => { if (!o || !o.market_data) return null; const m = o.market_data, g = o.option_greeks || {}; return { key: o.instrument_key || null, ltp: +m.ltp || 0, prevClose: +m.close_price || 0, bid: +m.bid_price || 0, ask: +m.ask_price || 0, volume: +m.volume || 0, oi: +m.oi || 0, prevOi: +m.prev_oi || 0, iv: +g.iv || 0, delta: +g.delta || 0, theta: +g.theta || 0, gamma: +g.gamma || 0, vega: +g.vega || 0 }; };
    (j.data || []).forEach(e => { if (+e.underlying_spot_price > 0) spot = +e.underlying_spot_price; const k = +e.strike_price; if (k) rows.push({ k, ce: side(e.call_options), pe: side(e.put_options) }); });
    rows.sort((a, b) => a.k - b.k);
    rows.forEach(r => ['ce', 'pe'].forEach(t => { if (r[t] && r[t].key) META[r[t].key] = { key: r[t].key, sym: String(und).toUpperCase() + ' ' + r.k + ' ' + t.toUpperCase() + ' ' + exp.slice(5), name: String(und).toUpperCase(), seg: r[t].key.split('|')[0], kind: 'option', expiry: exp }; }));   // readable names on charts
    if (!rows.length) throw new Error('Upstox returned an empty chain for ' + und + ' ' + exp);
    const ceOi = rows.reduce((a, r) => a + (r.ce ? r.ce.oi : 0), 0), peOi = rows.reduce((a, r) => a + (r.pe ? r.pe.oi : 0), 0);
    return { underlying: String(und).toUpperCase(), underlyingKey: key, spot, expiries: list.slice(0, 12), expiry: exp, pcr: ceOi ? peOi / ceOi : null, rows, at: Date.now() };
  });
}
/* the chart endpoints are public, so their upstream calls have their own ceiling: viewers can never use up the quota the bots need */
const CHART_BUDGET = { at: 0, n: 0 };
function chartBudget() { if (Date.now() - CHART_BUDGET.at > 60000) { CHART_BUDGET.at = Date.now(); CHART_BUDGET.n = 0; } if (++CHART_BUDGET.n > (+E.CHART_REQ_PER_MIN || 90)) throw new Error('too many chart requests, try again in a minute'); }
/* one page of candles older than `before` (unix seconds). Upstox keeps minute and hour candles from January 2022, daily from January 2000. */
async function chartOlder(key, tf, before) {
  const M = { '1m': ['minutes', 1, 10, '2022-01-01'], '5m': ['minutes', 5, 28, '2022-01-01'], '15m': ['minutes', 15, 28, '2022-01-01'], '1h': ['hours', 1, 85, '2022-01-01'], '1d': ['days', 1, 1825, '2000-01-01'] }[tf]; if (!M) throw new Error('tf ' + tf);
  const floor = Date.parse(M[3] + 'T00:00:00+05:30'); let to = before * 1000;
  for (let page = 0; page < 3 && to > floor; page++) {   // a quiet contract or a long holiday can leave a page empty
    const from = Math.max(floor, to - M[2] * 86400e3), end = to;
    const cs = (await cachedFor('older|' + key + '|' + tf + '|' + isoDay(end), 600e3, async () => { chartBudget(); return candlesRange(key, M[0], M[1], from, end, 2); })).filter(b => b.t < before);
    if (cs.length) return { candles: cs, done: from <= floor };
    to = from - 86400e3;
  }
  return { candles: [], done: true };
}
/* candles for the chart screen: longer history than the bots need */
async function chartCandles(key, tf) {
  const M = { '1m': ['minutes', 1, 6], '5m': ['minutes', 5, 25], '15m': ['minutes', 15, 55], '1h': ['hours', 1, 170], '1d': ['days', 1, 1825] }[tf]; if (!M) throw new Error('tf ' + tf);
  const now = Date.now();
  const [hist, today] = await Promise.all([   // finished days change only with the date, so they are kept for an hour; today is refreshed
    cachedFor('hist|' + key + '|' + tf + '|' + isoDay(now), 3600e3, async () => { chartBudget(); return candlesRange(key, M[0], M[1], now - M[2] * 86400e3, now - 86400e3, 2); }),
    cachedFor('today|' + key + '|' + tf, 20000, async () => { chartBudget(); return intradayToday(key, tf === '1d' ? 'days' : M[0], M[1], 2).catch(() => []); })]);
  const seen = new Set(); return hist.concat(today).sort((a, b) => a.t - b.t).filter(b => !seen.has(b.t) && seen.add(b.t));
}

/* ---------- indices in the shape the NSE slots expect ---------- */
let prevDateCache = { at: 0, v: null };
async function indices(ids) {   // ids: NSE index ids like NIFTY_50 -> { px, prev, prevDate, vix, fresh }
  const keys = ids.map(id => IDX[id]).filter(Boolean), want = keys.concat(IDX.INDIA_VIX ? [IDX.INDIA_VIX] : []);
  let q = await ltp(want); const missPrev = want.filter(k => q[k] && q[k].prev == null);
  if (missPrev.length) { try { const o = await ohlcPrev(missPrev); missPrev.forEach(k => { if (o[k] && o[k].prev != null) q[k].prev = o[k].prev; }); } catch (e) { /* keep going */ } }
  const px = {}, prev = {}; let moved = 0, n = 0;
  ids.forEach(id => { const k = IDX[id], v = k && q[k]; if (!v || !(v.prev > 0)) return; px[id] = v.last; prev[id] = v.prev; n++; if (v.last !== v.prev) moved++; });
  if (n < Math.min(ids.length, 6)) throw new Error('Upstox returned only ' + n + '/' + ids.length + ' index quotes');
  if (Date.now() - prevDateCache.at > 6 * 3600e3 || !prevDateCache.v) {   // last completed trading day = newest daily candle strictly before today (IST)
    try { const d = await candlesRange(IDX.NIFTY_50, 'days', 1, Date.now() - 12 * 86400e3, Date.now()), today = isoDay(Date.now()), past = d.map(b => isoDay(b.t * 1000)).filter(x => x < today); prevDateCache = { at: Date.now(), v: past.length ? past[past.length - 1] : null }; } catch (e) { prevDateCache.at = Date.now() - 5 * 3600e3; }
  }
  const vk = IDX.INDIA_VIX, vix = vk && q[vk] ? q[vk].last : 0;
  return { px, prev, prevDate: prevDateCache.v, vix, fresh: moved >= Math.ceil(n / 2), src: 'upstox', missing: ids.filter(id => !(id in px)) };
}
const status = () => ({ configured: !!TOKEN, ok: configured() && S.lastOkAt > 0 && Date.now() - S.lastOkAt < 30 * 60e3, tokenRejected: !!S.last401 && Date.now() - S.last401 < 6 * 3600e3, calls: S.calls, errs: S.errs, lastErr: S.lastErr, lastOkAt: S.lastOkAt || null, instruments: S.instCount, instErr: S.instErr });
/* feed test: two read-only calls (live Nifty 50 quote, newest daily candle). Reports status, timing and a small sample; never the token. */
async function feedTest() {
  if (!TOKEN) return { feed: 'upstox', ok: false, note: 'no token' };
  const key = 'NSE_INDEX|Nifty 50', t0 = Date.now(), now = Date.now();
  const q = await probe('/v3/market-quote/ltp?instrument_key=' + enc(key));
  const c = await probe('/v3/historical-candle/' + enc(key) + '/days/1/' + isoDay(now) + '/' + isoDay(now - 10 * 86400e3), 20000);   // a 10-day window always holds at least one trading day
  let price = null, candleDate = null, close = null, why = [];
  if (q.ok) { const v = Object.values(q.j.data || {})[0]; price = v ? +(v.last_price != null ? v.last_price : v.ltp) : null; if (!(price > 0)) { price = null; why.push('quote: no price in reply'); } } else why.push('quote: ' + q.error);
  if (c.ok) { const b = parseCandles(c.j); const last = b[b.length - 1]; if (last) { candleDate = isoDay(last.t * 1000); close = last.c; } else why.push('candle: no candle in reply'); } else why.push('candle: ' + c.error);
  return { feed: 'upstox', ok: price != null && candleDate != null, ms: Date.now() - t0, status: { quote: q.status, candle: c.status },
    sample: { nifty50: price, candleDate, candleClose: close }, error: why.length ? why.join(' · ') : null };
}
module.exports = { contract, fullQuotes, chainUnderlyings, chartOlder, search, meta, mcxFront, mcxUnderlyings, underKey, chainView, chartCandles, CHAIN_UNDS, feedTest, configured, loadInstruments, keyFor, ltp, recent, candlesRange, intradayToday, chain, expiries, indices, status, IDX, SYM2KEY, _get: get };
