'use strict';
// Checks the chart indicator maths in dashboard/labui.js against separate, straightforward implementations.  node test/chart_ind_test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../dashboard/labui.js'), 'utf8');
const block = src.slice(src.indexOf('/*IND-START'), src.indexOf('/*IND-END*/'));
const I = new Function(block + ';return {indSma,indEma,indBoll,indRsi,indMacd,indVwap,indHeikin}')();

let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const cs = []; let p = 100;
for (let i = 0; i < 600; i++) { const o = p; p *= 1 + (rnd() - 0.5) * 0.03; cs.push({ t: 1700000000 + i * 3600, o, h: Math.max(o, p) * (1 + rnd() * 0.005), l: Math.min(o, p) * (1 - rnd() * 0.005), c: p, v: i % 97 === 0 ? 0 : rnd() * 1000 }); }
const cl = cs.map(c => c.c), mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const same = (a, b, what) => { assert.strictEqual(a.length, b.length, what + ' length'); a.forEach((v, i) => { if (b[i] === null) assert.strictEqual(v, null, what + ' should be blank at ' + i); else assert.ok(v !== null && Math.abs(v - b[i]) < 1e-7, what + ' at ' + i + ': ' + v + ' vs ' + b[i]); }); };
const seeded = (a, n, alpha) => { const first = a.findIndex(v => v !== null); return a.map((_, i) => { if (first < 0 || i < first + n - 1) return null; let e = mean(a.slice(first, first + n)); for (let j = first + n; j <= i; j++) e += alpha * (a[j] - e); return e; }); };

const sma = n => cl.map((_, i) => i < n - 1 ? null : mean(cl.slice(i - n + 1, i + 1)));
same(I.indSma(cl, 20), sma(20), 'SMA20'); same(I.indSma(cl, 200), sma(200), 'SMA200');
same(I.indEma(cl, 20), seeded(cl, 20, 2 / 21), 'EMA20'); same(I.indEma(cl, 50), seeded(cl, 50, 2 / 51), 'EMA50');
const b = I.indBoll(cl, 20, 2), sd = cl.map((_, i) => { if (i < 19) return null; const w = cl.slice(i - 19, i + 1), m = mean(w); return Math.sqrt(mean(w.map(x => (x - m) ** 2))); });
same(b.up, sma(20).map((m, i) => m === null ? null : m + 2 * sd[i]), 'Bollinger upper'); same(b.dn, sma(20).map((m, i) => m === null ? null : m - 2 * sd[i]), 'Bollinger lower');
// Wilder RSI: first average is a plain mean of 14 changes, then smoothed with alpha 1/14
const d = cl.map((v, i) => i ? v - cl[i - 1] : null), gain = seeded(d.map(x => x === null ? null : Math.max(x, 0)), 14, 1 / 14), loss = seeded(d.map(x => x === null ? null : Math.max(-x, 0)), 14, 1 / 14);
same(I.indRsi(cl, 14), gain.map((g, i) => g === null ? null : 100 - 100 / (1 + g / loss[i])), 'RSI14');
assert.strictEqual(I.indRsi(cl.map(() => 5), 14)[30], 50, 'RSI of a flat series');
assert.strictEqual(I.indRsi(cl.map((_, i) => i), 14)[30], 100, 'RSI of a rising series');
const m = I.indMacd(cl, 12, 26, 9), line = seeded(cl, 12, 2 / 13).map((f, i) => { const s = seeded(cl, 26, 2 / 27)[i]; return s === null ? null : f - s; });
same(m.line, line, 'MACD line'); same(m.signal, seeded(line, 9, 0.2), 'MACD signal');
assert.strictEqual(m.signal.findIndex(v => v !== null), 33, 'MACD signal starts after 26+9-1 candles');
same(I.indVwap(cs), cs.map((c, i) => { const day = Math.floor(c.t / 86400), w = cs.slice(0, i + 1).filter(x => Math.floor(x.t / 86400) === day), v = w.reduce((a, x) => a + x.v, 0); return v > 0 ? w.reduce((a, x) => a + (x.h + x.l + x.c) / 3 * x.v, 0) / v : null; }), 'VWAP');
assert.ok(I.indVwap(cs.map(c => ({ ...c, v: 0 }))).every(v => v === null), 'VWAP is blank without volume (indices)');
const h = I.indHeikin(cs);
h.forEach((x, i) => { const c = cs[i]; assert.ok(Math.abs(x.c - (c.o + c.h + c.l + c.c) / 4) < 1e-9); assert.ok(Math.abs(x.o - (i ? (h[i - 1].o + h[i - 1].c) / 2 : (c.o + c.c) / 2)) < 1e-9); assert.ok(x.h >= Math.max(x.o, x.c) && x.l <= Math.min(x.o, x.c)); });
same(I.indEma(cl.slice(0, 10), 20), cl.slice(0, 10).map(() => null), 'short series'); assert.deepStrictEqual(I.indSma([], 20), []);
console.log('chart indicators: all checks passed on ' + cs.length + ' candles');
