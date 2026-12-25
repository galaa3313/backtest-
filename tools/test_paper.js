// Дасгалын дансны тооцоог гараар бодсон хариутай тулгана: node tools/test_paper.js
const P = require('../js/paper.js'), assert = require('assert');
const B = (...r) => r.map(([o, h, l, c], i) => ({ timestamp: i * 864e5, open: o, high: h, low: l, close: c, volume: 1 }));
const near = (a, b, m) => assert(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} != ${b}`);
const one = () => 1, mse = { cap: 1e6, lev: 1, fee: 0.5, slip: 0, size: 1, rate: one }, fx = { cap: 1000, lev: 100, fee: 0, slip: 0, size: 100000, rate: one };
const buy = (k, lots, x = {}) => ({ k, type: 'open', id: k, dir: 1, lots, ...x });
let r;
// МХБ: 500 ширхэг 1000₮-өөр, 1100-д хаана. Ашиг 50,000 - 2,500 - 2,750
r = P.run(B([1000, 1000, 1000, 1000], [1000, 1100, 1000, 1100]), 2, mse, [buy(1, 500), { k: 2, type: 'close', id: 1 }]);
near(r.closed[0].pnl, 44750, 'ашиг'); near(r.bal, 1044750, 'үлдэгдэл'); assert(!r.open.length);
// Мөнгө хүрэхгүй бол биелэхгүй. Бэлэн мөнгөний ашгийг дахин зарцуулж болохгүй
r = P.run(B([1000, 1000, 1000, 1000]), 1, mse, [buy(1, 1000)]); assert.equal(r.errs[0][1], 'free');
r = P.run(B([1000, 1000, 1000, 1000], [1000, 2000, 1000, 2000]), 2, mse, [buy(1, 900)]); near(r.free, 1e6 - 4500 - 9e5, 'чөлөөт'); assert.equal(r.stop, null);
// Нэг лаанд SL, TP хоёулаа байвал SL түрүүлнэ
r = P.run(B([100, 100, 100, 100], [100, 120, 80, 100]), 2, { ...mse, fee: 0 }, [buy(1, 10, { sl: 90, tp: 110 })]); assert.equal(r.closed[0].why, 'SL'); near(r.closed[0].pnl, -100, 'SL');
// Доогуур үсэрч нээгдвэл SL нээлтийн ханшаар биелнэ
r = P.run(B([100, 100, 100, 100], [70, 75, 60, 72]), 2, { ...mse, fee: 0 }, [buy(1, 10, { sl: 90 })]); near(r.closed[0].xpx, 70, 'үсрэлт');
// Нээсэн лааныхаа өмнөх хөдөлгөөнд SL ажиллахгүй
r = P.run(B([100, 120, 50, 100]), 1, { ...mse, fee: 0 }, [buy(1, 10, { sl: 90, tp: 110 })]); assert.equal(r.open.length, 1);
// EUR/USD 0.1 лот, 1:100: барьцаа 110$, 10 пипс = 10$
r = P.run(B([1.1, 1.1, 1.1, 1.1], [1.1, 1.101, 1.1, 1.101]), 2, fx, [buy(1, .1)]); near(r.margin, 110, 'барьцаа'); near(r.un, 10, 'пипс'); near(r.free, 900, 'чөлөөт');
// Хүчээр хаагдах: 0.5 лот, барьцаа 550. Үнэлгээ 275 болох ханш = 1.1 - 725/50000 = 1.0855
r = P.run(B([1.1, 1.1, 1.1, 1.1], [1.1, 1.1, 1.05, 1.09]), 2, fx, [buy(1, .5)]); assert.equal(r.closed[0].why, 'Барьцаа'); near(r.closed[0].xpx, 1.0855, 'stop out'); near(r.bal, 275, 'үлдэгдэл');
// SL нь түүнээс ойр бол SL түрүүлнэ
r = P.run(B([1.1, 1.1, 1.1, 1.1], [1.1, 1.1, 1.05, 1.09]), 2, fx, [buy(1, .5, { sl: 1.095 })]); assert.equal(r.closed[0].why, 'SL'); near(r.bal, 750, 'SL fx');
// Short: үнэ өсвөл алдана, TP доор
r = P.run(B([1.1, 1.1, 1.1, 1.1], [1.1, 1.101, 1.09, 1.095]), 2, fx, [{ ...buy(1, .1), dir: -1, tp: 1.095 }]); near(r.closed[0].pnl, 50, 'short');
// USD/JPY: ашиг иенээр гарч, доллар руу 1/ханшаар хөрвөнө. Хүчээр хаагдах ханш дээр үнэлгээ яг барьцааны 50%
const jp = { ...fx, inv: true, rate: (t, p) => 1 / p };
r = P.run(B([150, 150, 150, 150], [150, 151, 150, 151]), 2, jp, [buy(1, .1)]); near(r.un, 10000 / 151, 'иен'); near(r.margin, 100, 'барьцаа иен');
r = P.run(B([150, 150, 150, 150], [150, 150, 100, 101]), 2, jp, [buy(1, .5)]); near(r.bal, 250, 'иен stop out');
r = P.run(B([150, 150, 150, 150], [150, 190, 150, 180]), 2, jp, [{ ...buy(1, .5), dir: -1 }]); near(r.bal, 250, 'иен short stop out');
// Хэсэгчлэн хаах, SL/TP өөрчлөх, эсрэг чиглэл
r = P.run(B([100, 100, 100, 100], [100, 110, 100, 110], [110, 112, 104, 105]), 3, { ...mse, fee: 0 }, [buy(1, 10), { k: 2, type: 'close', id: 1, lots: 4 }, { k: 2, type: 'mod', id: 1, sl: 106 }]);
near(r.closed[0].pnl, 40, 'хэсэг'); near(r.closed[1].pnl, 36, 'үлдсэн'); near(r.bal, 1e6 + 76, 'нийт');
r = P.run(B([100, 100, 100, 100]), 1, fx, [buy(1, .001), { ...buy(1, .001), id: 2, dir: -1 }]); assert.equal(r.errs[0][1], 'dir');
// Лааны хугацаа солих: өдрөөр явуулсан данс ба дундуур нь бичлэг болгож авчирсан данс ижил гарах ёстой
const D = B([100, 101, 99, 100], [100, 104, 98, 103], [103, 106, 101, 105], [105, 107, 95, 96], [96, 99, 90, 98]), evs = [buy(1, 10, { sl: 97 }), { k: 2, type: 'close', id: 1, lots: 4 }, buy(3, 5)];
const c5 = { ...mse, slip: 0.1 }, full = P.run(D, 5, c5, evs), half = P.run(D, 3, c5, evs), cont = P.run(D, 5, c5, [], { k: 3, recs: P.recs(half) });
near(cont.bal, full.bal, 'үргэлжлэл'); near(cont.eq, full.eq, 'үргэлжлэл үнэлгээ'); assert.deepEqual(cont.closed.map(p => [p.i, p.j, p.why]), full.closed.map(p => [p.i, p.j, p.why]));
near(P.run(D, 3, c5, [], { k: 3, recs: P.recs(half) }).eq, half.eq, 'авчирсан үнэлгээ');
// Ухраахад: 2 дахь лаа руу буцахад хагас хаалт хэвээр, дараагийн худалдан авалт үгүй болно
const b2 = P.run(D, 2, c5, [], { k: 2, recs: P.recs(full, D[2].timestamp) }), w2 = P.run(D, 2, c5, evs.slice(0, 2)); near(b2.eq, w2.eq, 'ухраалт'); assert.equal(b2.open.length, 1);
const b1 = P.run(D, 1, c5, [], { k: 1, recs: P.recs(full, D[1].timestamp) }); near(b1.eq, P.run(D, 1, c5, evs.slice(0, 1)).eq, 'ухраалт 1');
// Дутуу лааны үлдсэн хэсэгт SL хүрвэл хаагдана
r = P.run(D.slice(0, 3), 3, c5, evs, null, { ...D[3], at: 9e9 }); assert.equal(r.closed.at(-1).why, 'SL'); assert.equal(r.closed.at(-1).at1, 9e9);
// Барьсан хугацаа: баасан гарагт аваад даваад хаавал 3 өдөр (амралтын өдөр орно, илүү сунгахгүй)
const G = B([100, 100, 100, 100], [100, 100, 100, 100], [100, 101, 99, 100]); G[1].timestamp = 3 * 864e5; G[2].timestamp = 4 * 864e5;
r = P.run(G, 2, { ...mse, len: 864e5 }, [buy(1, 1), { k: 2, type: 'close', id: 1 }]); near(r.closed[0].t1 - r.closed[0].t0, 3 * 864e5, 'хугацаа');
r = P.run(G, 3, { ...mse, len: 864e5 }, [buy(2, 1)]); near(r.open[0].held, 864e5, 'нээлттэй хугацаа');
console.log('Дансны бүх шалгалт амжилттай');
