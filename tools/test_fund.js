// Хуулсан бичвэр уншигч, ханшийн үзүүлэлтийн шалгалт: node tools/test_fund.js
const F = require('../js/fund.js'), A = require('assert');
const txt = `Хаан банк ХК\n\nKHAN\n2,428.00₮\n-21.00₮ (-0.86%)\nХаан банк ХК (KHAN)\nISIN: MN0\n2026 Он 2 Улирал\nСанхүүгийн үзүүлэлт\nНийт хөрөнгө:28,082Өр төлбөрийн нийт дүн:25,306Өөрийн хөрөнгийн дүн:2,776Зээлийн эрсдэлийн сан:-862Нийт гаргасан хувьцаа:1,000\nОрлого\nТатварын дараах ашиг, алдагдал:357\nНэгж хувьцааны өгөөж /EPS/:186.8045Үнэ ашгийн харьцаа (P/E Ratio):7.7621Чанаргүй зээлийн харьцаа:4.1%\nХолбоотой мэдээ, мэдээлэл\n1\tНОГООН БОНД\t2026-12-25 11:42\n`;
const r = F.mse(txt), q = r.q[0]; A.equal(r.s, 'KHAN'); A.equal(r.px, 2428); A.equal(r.chg, -.86); A.equal(q.assets, 28082); A.equal(q.net, 357); A.equal(q.eps, 186.8045); A.equal(q.rows.length, 9); A.equal(q.rows[8][2], '%'); A.equal(q.rows[3][1], -862); A.deepEqual(r.news, [{ t: '2026-12-25', h: 'НОГООН БОНД' }]);
A.equal(F.mse('зүгээр бичвэр'), null); A.equal(F.merge(r, r).q.length, 1); A.equal(F.merge(r, r).news.length, 1);
const x = F.ratio({ q: 2, eps: 100, equity: 2000, shares: 2, net: 200, assets: 4000 }, 2000); A.equal(x.pe, 10); A.equal(x.pb, 2); A.equal(x.roe, 20); A.equal(x.cap, 4000);
A.equal(new Date(F.known({ y: 2026, q: 2 })).toISOString().slice(0, 10), '2026-08-14');
// Өдөр бүр 1%-аар өсдөг ханш: 7 хоногийн өсөлт 1.01^7
const B = Array.from({ length: 800 }, (_, i) => { const c = 100 * 1.01 ** i; return { timestamp: Date.UTC(2024, 0, 1 + i), open: c, high: c, low: c, close: c, volume: 10 }; }), s = F.stats(B);
A.ok(Math.abs(s.w - (1.01 ** 7 - 1) * 100) < 1e-6); A.equal(s.rsi, 100); A.equal(s.fromHi, 0); A.equal(s.y3, null); A.equal(s.rv, 1); A.equal(F.stats(B.slice(0, 1)), null);
console.log('Мэдээллийн самбарын тест амжилттай');
