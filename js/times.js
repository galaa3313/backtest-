/* ОЛОН ХУГАЦААГ НЭГ ЦАГТ ТААРУУЛАХ ТООЦОО (дэлгэцгүй, tools/test_times.js-ээр шалгана).
   Өдрийн лааны "огноо" нь шошго төдий: валютын өдөр жинхэнэдээ өмнөх оройн 21-22 цагт (UTC) эхэлдэг.
   Тиймээс өдөр ба цагийн графикийг зэрэгцүүлэхэд өдрийн лааны жинхэнэ эхлэлийг off() зөрүүгээр олно. */
const Times = (() => {
  const H = 36e5, DAY = 864e5;
  const LEN = { m: 6e4, min: 6e4, h: H, d: DAY, day: DAY, D: DAY, w: 7 * DAY, week: 7 * DAY, W: 7 * DAY, M: 31 * DAY };
  // Лааны урт: "15m", "1h", "1day", "W" ...
  const len = tf => { const m = /^(\d*)([a-zA-Z]+)$/.exec(tf); return (+m[1] || 1) * LEN[m[2]]; };
  const isDay = tf => len(tf) >= DAY;
  // f үнэн байх сүүлийн дугаарын дараах дугаар (хоёрчлон хайна)
  const count = (n, f) => { let a = 0, z = n; while (a < z) { const m = (a + z) >> 1; if (f(m)) a = m + 1; else z = m; } return a; };
  const mix = (L, ts) => ({ timestamp: ts, open: L[0].open, high: Math.max(...L.map(x => x.high)), low: Math.min(...L.map(x => x.low)), close: L.at(-1).close, volume: L.reduce((a, x) => a + (x.volume || 0), 0) });

  // now мөчид bars-аас юу харагдах ёстойг бодно. Буцаах: k = бүтэн хаагдсан лааны тоо, part = яг одоо үүсэж буй дутуу лаа
  // real/srcReal = шошгыг жинхэнэ цаг болгох функц, src = одоо харагдаж буй нарийн (эсвэл бүдүүн) лаанууд
  function cut(bars, tf, real, now, src, srcTf, srcReal) {
    const n = bars.length; let k = Math.max(0, count(n, i => real(bars[i].timestamp) < now) - 1);
    if (k === n - 1 && n && real(bars[k].timestamp) + len(tf) <= now) k = n;   // датаны хамгийн сүүлийн лаа бүтэн хаагдсан
    const b = bars[k]; if (!b || real(b.timestamp) >= now) return { k, part: null };
    if (k + 1 < n && real(bars[k + 1].timestamp) <= now) return { k: k + 1, part: null };
    const s = real(b.timestamp), i = count(src.length, j => srcReal(src[j].timestamp) < s), F = src.slice(i);
    if (len(tf) > len(srcTf)) return { k, part: F.length ? mix(F, b.timestamp) : null };   // нарийн лаанаас угсарна. Мэдээлэл дутвал юу ч харуулахгүй
    return { k: k + 1, part: null };                         // илүү нарийн лаа: завсарлагаас болж дараагийнх нь хожуу эхэлсэн, өөрөө хаагдсан
  }

  // Өдрийн шошго ба жинхэнэ эхлэлийн зөрүүг датанаас нь олно: өдрийн нээлт аль цагийн лааны нээлттэй таарч байна вэ
  function calib(day, intra) {
    const a = intra[0].timestamp, z = intra.at(-1).timestamp, L = day.filter(b => b.timestamp - DAY > a && b.timestamp < z), best = new Map(), total = new Map();
    for (const b of L) {
      const c = Math.floor(b.timestamp / (45 * DAY)); let m = best.get(c); if (!m) best.set(c, m = { n: 0, e: new Map() }); m.n++;
      for (let h = -15; h <= 3; h++) {
        const i = count(intra.length, j => intra[j].timestamp < b.timestamp + h * H), x = intra[i]; if (!x) continue;
        const e = Math.min(.02, Math.abs(x.open / b.open - 1)); m.e.set(h, (m.e.get(h) || 0) + e); total.set(h, (total.get(h) || 0) + e);
      }
    }
    // Ижил сайн таарвал хамгийн бага зөрүүг сонгоно
    const pick = e => [...e].sort((p, q) => Math.abs(p[1] - q[1]) < 1e-6 ? Math.abs(p[0]) - Math.abs(q[0]) : p[1] - q[1])[0]?.[0] ?? 0, all = pick(total), by = new Map();
    for (const [c, m] of best) if (m.n >= 8) { const h = pick(m.e); if (Math.abs(h - all) <= 1) by.set(c, h); }  // зун, өвлийн цагаар 1 цаг л зөрнө
    return t => (by.get(Math.floor(t / (45 * DAY))) ?? all) * H;
  }
  return { len, isDay, cut, calib, count, mix };
})();
if (typeof module !== 'undefined') module.exports = Times;
