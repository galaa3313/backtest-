// Магадлалын тооцооны шалгалт: node tools/test_odds.js
const O = require('../js/odds.js'), A = require('assert'), DAY = 864e5;
const make = (n, mu, s, seed = 1) => { let x = Math.log(100), r = seed; const u = () => (r = r * 16807 % 2147483647) / 2147483647; return Array.from({ length: n }, (_, i) => { x += mu + s * Math.sqrt(-2 * Math.log(u())) * Math.cos(6.28318 * u()); const c = Math.exp(x); return { timestamp: Date.UTC(2020, 0, 1) + i * DAY * 1.45, open: c, high: c, low: c, close: c }; }); };
const B = make(1300, 0, .02), r = O.run(B); A.deepEqual(O.run(B), r);                         // ижил оролт, ижил дүн
A.equal(O.run(B.slice(0, 100)), null); A.equal(r.rows.length, 4);
for (const x of r.rows) A.ok(x.lo < x.l && x.l < x.mid && x.mid < x.h && x.h < x.hi);
// Онолын зурвас: хэлбэлзэл * √хугацаа * 1.2816. 1 сар дээр 15%-иас ихгүй зөрнө
const M = r.M, h = Math.round(M.py / 12), band = Math.log(r.rows[0].hi / r.rows[0].lo) / 2 / 1.2816, th = M.s * M.k * Math.sqrt(h); A.ok(Math.abs(band / th - 1) < .15, band + ' ' + th);
A.ok(r.rows[3].hi / r.rows[3].lo > r.rows[0].hi / r.rows[0].lo);
// Хүчтэй өссөн түүх ч бүтнээрээ үргэлжилнэ гэж тооцохгүй
const U = O.run(make(700, .002, .02)); A.ok(U.M.drift > 0 && U.M.drift < U.M.hist * .5);
const p = O.race(B, M.px * 1.1, M.px * .9, 12); A.ok(Math.abs(p.hit + p.stop + p.none - 100) < 1e-9 && p.hit > 25 && p.stop > 25);
// Таарч байгаа эсэх: санамсаргүй хөдөлгөөн дээр зурваст ойролцоогоор 80% багтана
let n = 0, ok = 0; for (let s = 1; s <= 12; s++) for (const c of O.check(make(1300, 0, .02, s * 77))) { n += c.n; ok += c.ok; } A.ok(ok / n > .72 && ok / n < .9, ok / n);
console.log('Магадлалын тест амжилттай, зурваст багтсан', (ok / n * 100).toFixed(0) + '%');
