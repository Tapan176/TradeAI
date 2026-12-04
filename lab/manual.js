'use strict';
/* Your own paper trades: market and limit orders you place by hand on real prices, to see how your analysis performs over time.
 * The account has the same shape as the bot accounts (so funds, history, backups and the dashboard treat it alike) but no strategy:
 * it only fills what you ask for, enforces your stop and target, and settles contracts that expire.
 * Fills: buy at the ask, sell at the bid (last price plus slippage when there is no book).
 * Limit orders last for the day. One that is marketable when placed fills at once at the market price; one that waits fills AT its
 * limit when the other side of the book reaches it or a later trade goes beyond it (a touch alone does not fill: queue place unknown).
 * Prices are checked every few seconds, so a very brief spike can be missed. Charges and margins are ESTIMATES:
 * a broker's contract note and SPAN margin will differ.
 *
 * contract: { key, sym, seg, kind: 'EQ'|'FUT'|'CE'|'PE', units (money per 1.00 of price per lot), expiry 'YYYY-MM-DD'|null, strike, underKey }
 * quote:    { ltp, bid, ask, ltt (last trade, ms), at (when received, ms) } */
const DAY = ms => new Date(ms + 19800e3).toISOString().slice(0, 10);
const MINS = ms => { const d = new Date(ms + 19800e3); return { day: d.getUTCDay(), mins: d.getUTCHours() * 60 + d.getUTCMinutes() }; };
const SEGMENTS = ['NSE_EQ', 'BSE_EQ', 'NSE_FO', 'BSE_FO', 'MCX_FO', 'NCD_FO'];
const usSummer = ms => { const y = new Date(ms).getUTCFullYear(), sunday = (month, n) => Date.UTC(y, month, 1 + (7 - new Date(Date.UTC(y, month, 1)).getUTCDay()) % 7 + 7 * (n - 1)); return ms >= sunday(2, 2) && ms < sunday(10, 1); };
const closeMins = (seg, ms) => seg === 'MCX_FO' ? (usSummer(ms) ? 1410 : 1435) : seg === 'NCD_FO' ? 1020 : 930;
const openMins = seg => seg === 'MCX_FO' || seg === 'NCD_FO' ? 540 : 555;
function marketOpen(seg, now) { if (process.env.FORCE_MARKET_OPEN === '1') return true;   // testing only
  const t = MINS(now); return t.day >= 1 && t.day <= 5 && t.mins >= openMins(seg) && t.mins <= closeMins(seg, now); }
const isOption = c => c.kind === 'CE' || c.kind === 'PE';
const indexUnder = c => /_INDEX\|/.test(c.underKey || '');

/* ---------- charges (approximate, per order) ---------- */
function charges(c, side, price, lots) {
  const turnover = price * c.units * lots, mcx = c.seg === 'MCX_FO', fx = c.seg === 'NCD_FO';
  let txn, stt, stamp;
  if (c.kind === 'EQ') { txn = 0.0000297; stt = 0.001; stamp = 0.00015; }
  else if (c.kind === 'FUT') { txn = mcx ? 0.000021 : fx ? 0.0000035 : 0.0000173; stt = side < 0 ? (mcx ? 0.0001 : fx ? 0 : 0.0005) : 0; stamp = fx ? 0.000001 : 0.00002; }
  else { txn = mcx ? 0.000418 : fx ? 0.00035 : 0.0003503; stt = side < 0 ? (mcx ? 0.0005 : fx ? 0 : 0.0015) : 0; stamp = fx ? 0.000001 : 0.00003; }
  const br = 20, ex = turnover * txn, sebi = turnover * 0.000001;
  return br + ex + sebi + turnover * stt + (side > 0 ? turnover * stamp : 0) + 0.18 * (br + ex + sebi);
}
/* money set aside for an open position (approximate) */
function marginFor(c, side, price, lots, underPrice) {
  const value = price * c.units * lots;
  if (c.kind === 'EQ' || (isOption(c) && side > 0)) return value;                                     // paid in full
  const rate = c.seg === 'NCD_FO' ? 0.03 : c.seg === 'MCX_FO' ? 0.15 : indexUnder(c) ? 0.12 : 0.20;
  if (c.kind === 'FUT') return rate * value;
  return rate * (underPrice > 0 ? underPrice : c.strike) * c.units * lots + value;                     // short option: margin on the underlying, plus the premium
}
/* the price an order would fill at now, or null when there is no price good enough to trade on */
function fillPrice(c, side, q, now) {
  if (!q || !(q.ltp > 0)) return null;
  const traded = q.ltt > 0 && DAY(q.ltt) === DAY(now), book = side > 0 ? q.ask : q.bid;
  if (!traded && !(book > 0)) return null;
  if (!(now - (q.at || 0) <= 90e3)) return null;
  if (book > 0 && (side > 0 ? book >= q.ltp * 0.5 : book <= q.ltp * 1.5)) return book;
  if (!traded || now - q.ltt > 5 * 60e3) return null;                                                 // nothing on that side of the book and no recent trade
  const slip = Math.max(c.tick || 0.05, q.ltp * (isOption(c) ? 0.002 : 0.0005));
  return Math.max(c.tick || 0.05, q.ltp + side * slip);
}
const levelProblem = (side, price, stop, target) => {
  if (stop != null && !(stop > 0 && (side > 0 ? stop < price : stop > price))) return 'the stop-loss must be ' + (side > 0 ? 'below' : 'above') + ' the current price ' + price;
  if (target != null && !(target > 0 && (side > 0 ? target > price : target < price))) return 'the target must be ' + (side > 0 ? 'above' : 'below') + ' the current price ' + price;
  return null;
};
const num = x => (x === '' || x == null ? null : +x);
const text = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);

function create(opts) {
  const o = opts || {}; let S = o.state;
  if (!S) {
    const start = o.startBalance > 0 ? o.startBalance : 100000;
    S = { v: 1, kind: 'manual', cfg: { currency: '₹', startBalance: start }, startedAt: Date.now(), positions: [], trades: [], log: [], equity: [{ t: 0, eq: start }], nextId: 1, peak: start, maxDD: 0, halted: null, candleIdx: 0, eqAt: 0,
      feed: { mode: 'live', name: 'upstox', note: 'your own paper trades on live prices' } };
  }
  if (!S.orders) S.orders = [];   // waiting limit orders (accounts saved before limit orders have none)
  const log = (agent, level, msg) => { S.log.push({ ts: Date.now(), agent, level, msg }); if (S.log.length > 500) S.log.shift(); };
  const gross = p => p.side * ((p.price != null ? p.price : p.entry) - p.entry) * p.c.units * p.lots;
  const pnlOf = p => gross(p) - p.entryFee;
  const realized = () => S.trades.reduce((a, t) => a + t.pnl, 0);
  const unrealized = () => S.positions.reduce((a, p) => a + pnlOf(p), 0);
  const equity = () => S.cfg.startBalance + realized() + unrealized();
  const used = () => S.positions.reduce((a, p) => a + p.margin, 0);
  const reserved = () => S.orders.reduce((a, o) => a + o.reserve, 0);   // money held back for waiting limit orders
  const free = () => equity() - used() - reserved();
  const words = (c, side, lots) => (side > 0 ? 'BUY ' : 'SELL ') + c.sym + ' × ' + lots + (c.units > 1 ? ' lot' + (lots > 1 ? 's' : '') + ' of ' + c.units : '');
  const money = v => (v < 0 ? '−₹' : '₹') + Math.abs(Math.round(v * 100) / 100).toLocaleString('en-IN');

  /* what an order would cost right now (used by the order sheet). With a limit: at the market when marketable, else at the limit. */
  function preview(c, side, lots, q, underPrice, now, limit) {
    const market = fillPrice(c, side, q, now || Date.now()), resting = limit > 0 && !(market != null && side * (limit - market) >= 0);
    const price = resting ? limit : market;
    if (price == null) return { price: null, free: free() };
    return { price, resting, fee: charges(c, side, price, lots), margin: marginFor(c, side, price, lots, underPrice), value: price * c.units * lots, free: free() };
  }
  function addPosition(o, price, q, underPrice, now) {
    const fee = charges(o.c, o.side, price, o.lots), margin = marginFor(o.c, o.side, price, o.lots, underPrice);
    const p = { id: o.id, c: o.c, side: o.side, lots: o.lots, entry: price, entryFee: fee, margin, stop: o.stop, target: o.target, why: o.why, tag: o.tag, openTs: now, price: q.ltp, under: underPrice || null, priceAt: now };
    S.positions.push(p);
    log('Executor', 'trade', words(o.c, o.side, o.lots) + ' @ ' + price + (o.limit ? ' (limit ' + o.limit + ')' : '') + ' · set aside ' + money(margin) + ' · charges ' + money(fee));
    return p;
  }
  function open(order, c, q, underPrice, now) {
    now = now || Date.now();
    if (!c || SEGMENTS.indexOf(c.seg) < 0 || !(c.units > 0)) return { ok: false, error: 'this instrument cannot be paper traded' };
    const side = order.side === 'BUY' ? 1 : order.side === 'SELL' ? -1 : 0, lots = +order.lots, stop = num(order.stop), target = num(order.target);
    const type = order.type == null ? 'MARKET' : order.type, limit = type === 'LIMIT' ? num(order.limit) : null;
    if (!side) return { ok: false, error: 'side must be BUY or SELL' };
    if (type !== 'MARKET' && type !== 'LIMIT') return { ok: false, error: 'order type must be MARKET or LIMIT' };
    if (type === 'LIMIT' && !(limit > 0 && isFinite(limit))) return { ok: false, error: 'a limit order needs a limit price above zero' };   // never fall back to a market order
    if (!Number.isInteger(lots) || lots < 1 || lots > 100000) return { ok: false, error: 'quantity must be a whole number of at least 1' };
    if (c.kind === 'EQ' && side < 0) return { ok: false, error: 'cash shares can only be bought here (selling short needs a future or an option)' };
    if (c.expiry && c.expiry < DAY(now)) return { ok: false, error: 'this contract has expired' };
    if (!marketOpen(c.seg, now)) return { ok: false, error: 'the market for this instrument is closed. Orders fill only on live prices.' };
    const market = fillPrice(c, side, q, now), resting = type === 'LIMIT' && !(market != null && side * (limit - market) >= 0);
    if (!resting && market == null) return { ok: false, error: 'no live price for this instrument right now (not traded today, or the feed is behind)' };
    if ((stop != null && !isFinite(stop)) || (target != null && !isFinite(target))) return { ok: false, error: 'stop and target must be numbers' };
    const price = resting ? limit : market;
    const bad = levelProblem(side, price, stop, target); if (bad) return { ok: false, error: resting ? bad.replace('the current price', 'the limit price') : bad };
    const fee = charges(c, side, price, lots), margin = marginFor(c, side, price, lots, underPrice);
    if (margin + fee > free()) return { ok: false, error: 'not enough free money: needs about ' + money(margin + fee) + ', free ' + money(free()) };
    const o = { id: S.nextId, c, side, lots, limit, stop, target, why: text(order.why, 400) || null, tag: text(order.tag, 40) || null };
    if (resting) {
      if (S.orders.length >= 50) return { ok: false, error: 'too many waiting orders: cancel some first' };
      S.nextId++; Object.assign(o, { ts: now, day: DAY(now), reserve: margin + fee, under: underPrice || null }); S.orders.push(o);
      log('Executor', 'info', 'LIMIT ' + words(c, side, lots) + ' @ ' + limit + ' waiting · held ' + money(o.reserve));
      return { ok: true, order: o };
    }
    S.nextId++;
    return { ok: true, p: addPosition(o, price, q, underPrice, now) };
  }
  function drop(o, why) { S.orders = S.orders.filter(x => x !== o); log('Executor', 'info', 'LIMIT ' + words(o.c, o.side, o.lots) + ' @ ' + o.limit + ' ' + why); }
  function cancel(id, why) {
    const o = S.orders.find(x => x.id === id); if (!o) return { ok: false, code: 404, error: 'this order is no longer waiting (filled, cancelled or expired)' };
    drop(o, why || 'cancelled by you'); return { ok: true, order: o };
  }
  /* waiting orders: fill, or remove at the end of their day */
  function checkOrders(quotes, now) {
    let changed = false;
    for (const o of S.orders.slice()) {
      if (o.day !== DAY(now) || !marketOpen(o.c.seg, now) || (o.c.expiry && o.c.expiry < DAY(now))) { drop(o, 'expired unfilled (day order)'); changed = true; continue; }
      const q = quotes[o.c.key], u = o.c.underKey && quotes[o.c.underKey]; if (u && u.ltp > 0) o.under = u.ltp;
      // only prices seen after the order was placed count: an older trade or quote could not have filled it
      if (!q || !(q.ltp > 0) || !(q.at >= o.ts) || !(now - q.at <= 90e3)) continue;
      const book = o.side > 0 ? q.ask : q.bid;
      const reached = book > 0 && o.side * (o.limit - book) >= 0;
      const traded = q.ltt > o.ts && DAY(q.ltt) === DAY(now) && o.side * (o.limit - q.ltp) > 0;
      if (!reached && !traded) continue;
      const need = charges(o.c, o.side, o.limit, o.lots) + marginFor(o.c, o.side, o.limit, o.lots, o.under);
      if (need > free() + o.reserve + 0.01) { drop(o, 'cancelled: not enough free money at fill time'); changed = true; continue; }
      S.orders = S.orders.filter(x => x !== o); addPosition(o, o.limit, q, o.under, now); changed = true;
    }
    return changed;
  }
  function settle(p, exit, fee, reason, now) {
    const pnl = p.side * (exit - p.entry) * p.c.units * p.lots - p.entryFee - fee, risk = p.stop0 != null ? p.stop0 : p.stop, riskAmt = risk != null && p.side * (p.entry - risk) > 0 ? p.side * (p.entry - risk) * p.c.units * p.lots : null;
    const t = { id: p.id, symbol: p.c.sym, key: p.c.key, segment: p.c.seg, strategy: p.tag || 'manual', dir: p.side > 0 ? 'LONG' : 'SHORT', qty: p.lots, lotSize: p.c.units > 1 ? p.c.units : null, entry: p.entry, exit, stop: p.stop, tp: p.target,
      pnl, pnlPct: p.margin > 0 ? pnl / p.margin : 0, r: riskAmt ? pnl / riskAmt : null, riskAmt, fees: p.entryFee + fee, reason, why: p.why, openTs: p.openTs, closeTs: now, held: null };
    S.positions = S.positions.filter(x => x !== p); S.trades.push(t);
    log('Executor', 'trade', 'CLOSE ' + p.c.sym + ' @ ' + exit + ' · ' + reason + ' · net ' + money(pnl));
    mark(now, true); return t;
  }
  /* close by hand (or by stop/target) at the live book */
  function exitAt(id, q, reason, now) {
    now = now || Date.now(); const p = S.positions.find(x => x.id === id); if (!p) return { ok: false, code: 404, error: 'this trade is already closed' };
    if (!marketOpen(p.c.seg, now)) return { ok: false, error: 'the market is closed. Exit works while it is open, so the fill uses a real price.' };
    const px = fillPrice(p.c, -p.side, q, now); if (px == null) return { ok: false, error: 'no live price for this instrument right now. Try again in a moment.' };
    return { ok: true, trade: settle(p, px, charges(p.c, -p.side, px, p.lots), reason || 'Closed by you', now) };
  }
  function update(id, patch) {
    const p = S.positions.find(x => x.id === id); if (!p) return { ok: false, code: 404, error: 'this trade is already closed' };
    const stop = 'stop' in patch ? num(patch.stop) : p.stop, target = 'target' in patch ? num(patch.target) : p.target;
    if ((stop != null && !isFinite(stop)) || (target != null && !isFinite(target))) return { ok: false, error: 'stop and target must be numbers' };
    const bad = levelProblem(p.side, p.price != null ? p.price : p.entry, stop !== p.stop ? stop : null, target !== p.target ? target : null); if (bad) return { ok: false, error: bad };
    if (p.stop0 === undefined && p.stop != null) p.stop0 = p.stop;                 // R keeps being measured against the risk first taken
    if (stop !== p.stop || target !== p.target) log('Supervisor', 'info', p.c.sym + ': stop ' + (stop == null ? 'none' : stop) + ', target ' + (target == null ? 'none' : target));
    p.stop = stop; p.target = target; if ('why' in patch) p.why = text(patch.why, 400) || null;
    return { ok: true, p };
  }
  /* new prices (key -> quote): mark positions, apply stops and targets, settle what has expired */
  function tick(quotes, now) {
    now = now || Date.now(); let changed = checkOrders(quotes, now);   // first, so a new fill meets its stop on the same prices
    for (const p of S.positions.slice()) {
      const q = quotes[p.c.key], u = p.c.underKey && quotes[p.c.underKey];
      if (u && u.ltp > 0) p.under = u.ltp;
      const open = marketOpen(p.c.seg, now), fresh = q && q.ltp > 0 && now - (q.at || 0) <= 90e3;
      if (fresh && (!open || (q.ltt > 0 && DAY(q.ltt) === DAY(now)))) { p.price = q.ltp; p.priceAt = now; }
      if (p.c.expiry && (DAY(now) > p.c.expiry || (DAY(now) === p.c.expiry && MINS(now).mins > closeMins(p.c.seg, now) + 5))) {
        let px = p.price, how = 'last traded price';
        if (isOption(p.c) && p.under > 0) { px = Math.max(p.c.kind === 'CE' ? p.under - p.c.strike : p.c.strike - p.under, 0); how = 'value against the underlying at ' + p.under; }
        const fee = isOption(p.c) && p.side > 0 && px > 0 && p.c.seg !== 'NCD_FO' ? 0.00125 * px * p.c.units * p.lots : 0;
        settle(p, px, fee, 'Expired: settled at ' + how, now); changed = true; continue;
      }
      if (!open || !fresh || !(q.ltt > 0) || DAY(q.ltt) !== DAY(now) || now - q.ltt > 5 * 60e3) continue;      // stops act only on a real, recent trade
      const hitStop = p.stop != null && (p.side > 0 ? q.ltp <= p.stop : q.ltp >= p.stop), hitTarget = p.target != null && (p.side > 0 ? q.ltp >= p.target : q.ltp <= p.target);
      if (hitStop || hitTarget) { if (exitAt(p.id, q, hitStop ? 'Stop-loss' : 'Target', now).ok) changed = true; }
    }
    mark(now, changed); return changed;
  }
  function mark(now, force) {
    const eq = equity(); S.peak = Math.max(S.peak, eq); if (S.peak > 0) S.maxDD = Math.max(S.maxDD, (S.peak - eq) / S.peak);
    const last = S.equity[S.equity.length - 1];
    if (force || (now - S.eqAt >= 15 * 60e3 && last && Math.abs(last.eq - eq) >= 0.01)) { S.eqAt = now; S.equity.push({ t: now, eq }); if (S.equity.length > 3000) S.equity.splice(1, 1); }
  }
  function metrics() {
    const t = S.trades, wins = t.filter(x => x.pnl > 0), losses = t.filter(x => x.pnl <= 0), gw = wins.reduce((a, x) => a + x.pnl, 0), gl = -losses.reduce((a, x) => a + x.pnl, 0), eq = equity();
    return { equity: eq, cash: free(), reserved: reserved(), positionsValue: used(), realized: realized(), unrealized: unrealized(), totalPnl: eq - S.cfg.startBalance, totalPnlPct: (eq - S.cfg.startBalance) / S.cfg.startBalance,
      trades: t.length, wins: wins.length, losses: losses.length, winRate: t.length ? wins.length / t.length : 0, profitFactor: gl > 0 ? gw / gl : (gw > 0 ? 99 : 0), avgWin: wins.length ? gw / wins.length : 0, avgLoss: losses.length ? -gl / losses.length : 0,
      expectancy: t.length ? realized() / t.length : 0, fees: t.reduce((a, x) => a + x.fees, 0) + S.positions.reduce((a, p) => a + p.entryFee, 0), maxDD: S.maxDD, best: t.length ? Math.max(...t.map(x => x.pnl)) : 0, worst: t.length ? Math.min(...t.map(x => x.pnl)) : 0, interest: 0 };
  }
  /* results grouped by the tag you gave each trade */
  function byTag() {
    const g = {}; S.trades.forEach(t => { const x = g[t.strategy] || (g[t.strategy] = { tag: t.strategy, trades: 0, wins: 0, pnl: 0, rSum: 0, rN: 0 }); x.trades++; x.pnl += t.pnl; if (t.pnl > 0) x.wins++; if (t.r != null) { x.rSum += t.r; x.rN++; } });
    return Object.values(g).map(x => ({ tag: x.tag, trades: x.trades, wins: x.wins, pnl: x.pnl, avgR: x.rN ? x.rSum / x.rN : null })).sort((a, b) => b.trades - a.trades);
  }
  return {
    state: S, preview, open, cancel, exitAt, update, tick, metrics, byTag, log,
    keys: () => { const k = new Set(); S.positions.concat(S.orders).forEach(p => { k.add(p.c.key); if (p.c.underKey && p.c.underKey.indexOf('MCX_COM') !== 0) k.add(p.c.underKey); }); return Array.from(k); },
    snapshot: () => ({ currency: '₹', startBalance: S.cfg.startBalance, positions: [], trades: S.trades.slice(-80).reverse(), log: S.log.slice(-150).reverse(), equity: S.equity, metrics: metrics(), feed: S.feed, symbols: {}, analysis: {}, candleIdx: 0, warmup: 0, halted: null, cfg: S.cfg }),
    exportLearn: () => null
  };
}
module.exports = { create, charges, marginFor, fillPrice, marketOpen, SEGMENTS };
