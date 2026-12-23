/* Хөдөлгүүрийн тест. Ажиллуулах: node tools/test_engine.js */
const assert = require('assert'), fs = require('fs'), path = require('path');
const E = require('../js/engine.js'), I = require('../js/indicators.js'), S = require('../js/strategies.js');
const near = (a, b, m) => assert(Math.abs(a - b) < 1e-6, `${m}: ${a} != ${b}`);
const D = 864e5;
// Лаа үүсгэх товчлол: [нээлт, дээд, доод, хаалт, ширхэг]
const mk = a => a.map((x, i) => ({ timestamp: i * D, open: x[0], high: x[1], low: x[2], close: x[3], volume: x[4] ?? 1e9 }));
const gt = (v, c = 'gt') => ({ l: { t: 'close', p: [] }, c, r: { t: 'num', p: [v] } });
const st = (en, ex, k = {}) => ({ entry: { m: 'all', rules: [en] }, exit: { m: 'any', rules: [ex] }, sl: 0, tp: 0, tr: 0, ...k });
const cfg = { cap: 1000, pos: 100, fee: 0, slip: 0, volcap: 0, int: 0 };

// 1. Дохио 1-р лаан дээр гарвал 2-р лааны НЭЭЛТЭЭР (12) авна, 20-иор зарна
let b = mk([[10, 10, 10, 10], [10, 11, 10, 11], [12, 13, 12, 13], [14, 16, 14, 16], [20, 20, 20, 20], [20, 20, 20, 20]]);
let r = E.run(b, st(gt(10.5), gt(15)), cfg);
near(r.trades[0].px, 12, 'авсан ханш'); near(r.trades[0].xpx, 20, 'зарсан ханш'); near(r.stats.end, 1000 / 12 * 20, 'эцсийн мөнгө');
// 2. Шимтгэл 1%, зөрүү 1%-ийг гараар бодсонтой тулгана
r = E.run(b, st(gt(10.5), gt(15)), { ...cfg, fee: 1, slip: 1 });
{ const p = 12 * 1.01, q = 1000 / (p * 1.01), x = 20 * .99; near(r.trades[0].pnl, q * x * .99 - 1000, 'шимтгэлтэй ашиг'); near(r.stats.end, q * x * .99, 'шимтгэлтэй үлдэгдэл'); }
// 3. Алдагдлын хязгаар: 100-аар аваад 90 дээр гарна. Алгасаж нээгдвэл нээлтээр
b = mk([[100, 100, 100, 100], [100, 100, 100, 100], [100, 101, 85, 95], [95, 95, 95, 95]]);
near(E.run(b, st(gt(99), gt(1e9)), { ...cfg }) && E.run(b, st(gt(99), gt(1e9), { sl: 10 }), cfg).trades[0].xpx, 90, 'SL');
b = mk([[100, 100, 100, 100], [100, 100, 100, 100], [80, 85, 80, 85], [85, 85, 85, 85]]);
near(E.run(b, st(gt(99), gt(1e9), { sl: 10 }), cfg).trades[0].xpx, 80, 'SL алгасалт');
// 4. SL, TP хоёулаа нэг лаанд хүрвэл SL-ийг сонгоно
b = mk([[100, 100, 100, 100], [100, 120, 80, 100], [100, 100, 100, 100]]);
near(E.run(b, st(gt(99), gt(1e9), { sl: 10, tp: 10 }), cfg).trades[0].xpx, 90, 'SL давуу');
// 5. Ширхгийн хязгаар: өдөрт 100 ширхгийн 20% = 20-оос ихийг авахгүй, гарахдаа хэсэгчилнэ
b = mk([[10, 10, 10, 10, 100], [10, 10, 10, 10, 100], [10, 12, 10, 12, 50], [12, 12, 12, 12, 50], [12, 12, 12, 12, 50], [12, 12, 12, 12, 50]]);
r = E.run(b, st(gt(9), gt(11)), { ...cfg, volcap: 20, int: 1 });
near(r.trades[0].qty, 20, 'ширхгийн хязгаар'); near(r.trades[0].j, 4, 'хэсэгчилж гарсан өдөр');
// 6. Short: 20-оор зараад 10-аар буцааж авбал ашигтай
b = mk([[20, 20, 20, 20], [20, 20, 20, 20], [20, 20, 9, 9], [10, 10, 10, 10], [10, 10, 10, 10]]);
r = E.run(b, st(gt(10, 'lt'), gt(15)), { ...cfg, short: 1 });
near(r.trades[0].pnl, 500, 'short ашиг');
// 6а. fresh: урд нь огт өөр үнэтэй хуучин лаа байсан ч дүн өөрчлөгдөх ёсгүй
{ const neu = mk([...Array(240)].map((_, i) => { const p = 100 + 20 * Math.sin(i / 6); return [p, p + 1, p - 1, p]; })).map((x, i) => ({ ...x, timestamp: (2000 + i) * D }));
  const old = mk([...Array(50)].map(() => [9000, 9000, 9000, 9000]));
  const s1 = { ...S[0], entry: { m: 'all', rules: [{ l: { t: 'ema', p: [3] }, c: 'xu', r: { t: 'sma', p: [10] } }] }, exit: { m: 'any', rules: [{ l: { t: 'ema', p: [3] }, c: 'xd', r: { t: 'sma', p: [10] } }] } };
  const x = E.run(neu, s1, cfg), y = E.run([...old, ...neu], s1, { ...cfg, from: 2000 * D, fresh: 2000 * D });
  assert(x.stats.n > 2); near(x.stats.end, y.stats.end, 'хуучин түүх нөлөөлсөн'); assert.strictEqual(x.stats.n, y.stats.n); }
// 7. Бодит дата дээр: ирээдүйг хардаггүй эсэх. Датаг тайрахад өмнөх арилжаанууд өөрчлөгдөх ёсгүй
global.window = global;
for (const f of fs.readdirSync(path.join(__dirname, '../data/mse'))) if (f !== 'index.js') eval(fs.readFileSync(path.join(__dirname, '../data/mse', f), 'utf8'));
let checked = 0;
for (const sym of ['APU', 'GOV', 'SUU', 'KHAN', 'TTL']) {
  const bars = MSE_DATA[sym].rows.map(x => ({ timestamp: Date.UTC(x[0] / 1e4 | 0, (x[0] / 100 | 0) % 100 - 1, x[0] % 100), open: x[1], high: x[2], low: x[3], close: x[4], volume: x[5] }));
  for (const s of S) {
    const c = { cap: 1e7, pos: 100, fee: .5, slip: .3, volcap: 20, int: 1 };
    const full = E.run(bars, s, c), cut = E.run(bars.slice(0, -300), s, c);
    const n = bars.length - 300;
    const a = full.trades.filter(t => t.j < n), z = cut.trades;
    assert.deepStrictEqual(a, z, sym + ' ' + s.name + ': ирээдүй харсан!');
    // Мөнгөний тэнцэл: бүх арилжааны ашгийн нийлбэр = эцсийн мөнгө - эхний мөнгө
    const sum = full.trades.reduce((q, t) => q + t.pnl, 0) + (full.open?.pnl || 0);
    assert(Math.abs(sum - (full.stats.end - 1e7)) < 1, sym + ' ' + s.name + ' тэнцэл зөрсөн ' + sum + ' ' + (full.stats.end - 1e7));
    checked++;
    if (process.argv[2]) console.log(sym, s.name.padEnd(26), full.stats.net.toFixed(1).padStart(8), 'хадгалсан', full.stats.hold.toFixed(1).padStart(8), 'n', full.stats.n, 'dd', full.stats.dd.toFixed(0));
  }
}
console.log(`Бүх тест амжилттай (бодит датаны ${checked} шалгалт).`);
