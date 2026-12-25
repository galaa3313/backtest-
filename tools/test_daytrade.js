// Богино арилжааны тооцооны шалгалт: node tools/test_daytrade.js
const T = require('../js/daytrade.js'), A = require('assert');
// Өдөр бүр нээлтээс хаалт хүртэл 1% өсдөг, дараагийн нээлт нь өмнөх хаалттай тэнцүү
const mk = (n, g, vol = () => 100) => { let p = 100; return Array.from({ length: n }, (_, i) => { const o = p, c = p * (1 + g); p = c; return { timestamp: i * 864e5, open: o, high: Math.max(o, c), low: Math.min(o, c), close: c, volume: vol(i) }; }); };
const r = T.run(mk(300, .01), .008), d = r.all.days;
A.ok(Math.abs(d[0].ret - 1) < 1e-9 && Math.abs(d[2].ret - (1.01 ** 5 - 1) * 100) < 1e-9);       // дараагийн нээлтээс тоолно
A.equal(d[0].up, 100); A.equal(d[0].net, 0); A.equal(d[1].net, 100);                             // 1.6% зардлыг 1 өдөрт давахгүй, 3 өдөрт давна
A.equal(r.all.goals[0].day, 3); A.equal(r.all.goals[0].hit, 100); A.equal(r.all.goals[1].day, 5);
A.equal(T.run(mk(300, -.01), 0).all.goals[0].hit, 0); A.equal(T.run(mk(100, .01)), null);
// Сүүлийн өдөр 5 дахин их арилжаатай бол "идэвхтэй" гэж танина, түүний ирээдүй тооцоонд орохгүй
const v = T.run(mk(300, .01, i => i === 299 ? 500 : 100)); A.equal(v.now.lv, 2); A.equal(v.all.n, 279);
console.log('Богино арилжааны тест амжилттай');
