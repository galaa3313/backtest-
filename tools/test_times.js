// Олон хугацааг тааруулах тооцооны шалгалт: node tools/test_times.js
const T = require('../js/times.js'), assert = require('assert'), H = 36e5, D = 864e5, t0 = Date.UTC(2026, 2, 2);  // Даваа гараг
const seed = i => 100 + Math.sin(i / 7) * 5 + Math.sin(i / 3), h1 = []; // 6 долоо хоногийн цагийн лаа. Валютын өдөр 22:00-д эхэлнэ, амралтын өдөр завсартай
for (let i = -2; i < 24 * 42; i++) { const ts = t0 + i * H, d = new Date(ts + 2 * H).getUTCDay(); if (d === 0 || d === 6) continue; h1.push({ timestamp: ts, open: seed(i), high: seed(i) + 1, low: seed(i) - 1, close: seed(i + 1), volume: 1 }); }
const day = []; for (const b of h1) { const l = Math.floor((b.timestamp + 2 * H) / D) * D; if (day.at(-1)?.timestamp !== l) day.push({ ...b, timestamp: l }); else { const x = day.at(-1); x.high = Math.max(x.high, b.high); x.low = Math.min(x.low, b.low); x.close = b.close; } }
const m4 = []; for (const b of h1) { const l = Math.floor((b.timestamp + 2 * H) / (4 * H)) * 4 * H - 2 * H; if (m4.at(-1)?.timestamp !== l) m4.push({ ...b, timestamp: l }); else { const x = m4.at(-1); x.high = Math.max(x.high, b.high); x.low = Math.min(x.low, b.low); x.close = b.close; } }
const off = T.calib(day, h1); assert.equal(off(day[10].timestamp), -2 * H, 'зөрүү'); const id = t => t, rd = t => t + off(t);
// Цаг бүр дээр зогсож, өдрийн ба 4 цагийн дутуу лаа нь зөвхөн өнгөрсөн цагуудаас бүрдсэн эсэхийг шалгана
for (let i = 100; i < h1.length - 1; i++) {
  const now = h1[i + 1].timestamp, seen = h1.slice(0, i + 1);
  for (const [B, tf, R] of [[day, '1day', rd], [m4, '4h', id]]) {
    const r = T.cut(B, tf, R, now, seen, '1h', id), all = [...B.slice(0, r.k), ...(r.part ? [r.part] : [])], last = all.at(-1);
    assert.equal(last.close, seen.at(-1).close, `${tf} хаалт ${i}`); const s = R(last.timestamp), F = seen.filter(b => b.timestamp >= s);
    assert.equal(last.high, Math.max(...F.map(b => b.high)), 'дээд'); assert.equal(last.low, Math.min(...F.map(b => b.low)), 'доод');
  }
}
// Өдрийн графикаар алхахад цагийн график яг тэр өдрийн төгсгөл хүртэл харагдана
for (let i = 5; i < day.length - 1; i++) { const now = rd(day[i + 1].timestamp), r = T.cut(h1, '1h', id, now, day.slice(0, i + 1), '1day', rd); assert.equal(h1[r.k - 1].close, day[i].close, 'цагийн төгсгөл ' + i); assert(!r.part); }
// Бүдүүн лаа руу шилжихэд мэдээлэл дутвал ирээдүйг харуулахгүй
let r = T.cut(day, '1day', rd, rd(day[5].timestamp) + 2 * H, m4.filter(b => b.timestamp < rd(day[5].timestamp)), '4h', id); assert.equal(r.k, 5); assert.equal(r.part, null);
assert.equal(T.len('15min'), 9e5); assert.equal(T.len('1week'), 7 * D); assert.equal(T.len('M'), 31 * D); assert(T.isDay('D') && !T.isDay('4h'));
// Хувьцаа: өдрийн шошго 00:00, арилжаа 14:30-д эхэлдэг. Зөрүү 0 байх ёстой
const st = [], sd = []; for (let d = 0; d < 40; d++) for (let k = 0; k < 7; k++) { const b = { timestamp: t0 + d * D + 14.5 * H + k * H, open: seed(d * 7 + k), high: 0, low: 0, close: 0 }; st.push(b); if (!k) sd.push({ ...b, timestamp: t0 + d * D }); }
assert.equal(T.calib(sd, st)(t0 + 9 * D), 0, 'хувьцаа');
console.log('Хугацаа тааруулах бүх шалгалт амжилттай');
