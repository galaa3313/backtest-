/* ЗАХ ЗЭЭЛИЙН ШИНЖИЛГЭЭ: бүх хувьцааны лаанаас нэгдсэн дүр зургийг гаргана.
   Оролт: [{s: код, n: нэр, bars: лаанууд}]   Гаралт: {asOf, rows, sum, index} */
const Market = (() => {
  const DAY = 864e5;
  // Голч утга: цөөн хувьцааны хэт хөдөлгөөнд хазайдаггүй
  const median = a => { const v = a.filter(x => x != null && !isNaN(x)).sort((x, y) => x - y), n = v.length; return n ? n % 2 ? v[n >> 1] : (v[n / 2 - 1] + v[n / 2]) / 2 : NaN; };
  // Тухайн өдөр эсвэл түүнээс өмнөх хамгийн сүүлийн лаа
  const at = (b, t) => { for (let i = b.length - 1; i >= 0; i--) if (b[i].timestamp <= t) return b[i]; return null; };
  // Сүүлийн n лааны хаалтын дундаж
  const sma = (b, n) => b.length < n ? NaN : b.slice(-n).reduce((a, k) => a + k.close, 0) / n;

  function run(stocks) {
    // Зах зээлийн сүүлийн өдөр. Ширхэгтэй (бүтэн) дата байвал зөвхөн түүнээр тогтооно
    const full = stocks.filter(x => x.bars.at(-1)?.volume != null), base = full.length ? full : stocks;
    const asOf = Math.max(...base.map(x => x.bars.at(-1).timestamp));
    // Биржийн ажилласан сүүлийн 60 өдөр = аль нэг хувьцаа арилжигдсан өдрүүд
    const days = [...new Set(base.flatMap(x => x.bars.slice(-90).map(b => b.timestamp)))].sort((a, b) => a - b).slice(-60);
    const jan1 = Date.UTC(new Date(asOf).getUTCFullYear(), 0, 1) - 1;
    const rows = [];
    for (const x of base) {
      const b = x.bars.filter(k => k.timestamp <= asOf), last = b.at(-1);
      // Сүүлийн 14 хоногт арилжигдаагүй хувьцааг идэвхгүй гэж үзэж хасна
      if (b.length < 60 || asOf - last.timestamp > 14 * DAY) continue;
      // Өгөөж = одоогийн ханш / тэр үеийн ханш - 1. Тэр үед арилжигдаж байгаагүй бол хоосон
      const ret = t => { const p = at(b, t); return p && t - p.timestamp < 45 * DAY ? (last.close / p.close - 1) * 100 : NaN; };
      const y = b.filter(k => k.timestamp > asOf - 365 * DAY);
      const hi = Math.max(...y.map(k => k.high)), lo = Math.min(...y.map(k => k.low));
      // Өдрийн мөнгөн дүн = хаалт * ширхэг. Арилжаагүй өдөр 0 гэж тооцно
      const val = new Map(b.slice(-90).map(k => [k.timestamp, k.volume == null ? NaN : k.close * k.volume]));
      const v60 = days.map(d => val.get(d) ?? 0), v5 = v60.slice(-5), prev = v60.slice(0, -5);
      const avg = a => a.reduce((p, q) => p + q, 0) / Math.max(1, a.length);
      // Жилийн хэлбэлзэл = өдрийн өөрчлөлтийн стандарт хазайлт * √250
      const r = y.slice(1).map((k, i) => Math.log(k.close / y[i].close)), m = avg(r), sd = Math.sqrt(avg(r.map(q => (q - m) ** 2)) * 250) * 100;
      // Нэг жилийн хамгийн их уналт
      let pk = 0, dd = 0; for (const k of y) { pk = Math.max(pk, k.close); dd = Math.max(dd, 1 - k.close / pk); }
      const s50 = sma(b, 50), s200 = sma(b, 200);
      rows.push({
        s: x.s, n: x.n, close: last.close, m1: ret(asOf - 30 * DAY), m3: ret(asOf - 91 * DAY), ytd: ret(jan1), y1: ret(asOf - 365 * DAY),
        value: median(v60), traded: v60.filter(v => v > 0).length / days.length * 100,
        surge: avg(prev) > 0 ? avg(v5) / avg(prev) : NaN, // сүүлийн 5 өдрийн дүн / өмнөх дундаж
        a50: last.close > s50, a200: isNaN(s200) ? null : last.close > s200, fromHi: (last.close / hi - 1) * 100, fromLo: (last.close / lo - 1) * 100, vol: sd, dd: dd * 100,
      });
    }
    // Хөрвөх чадвар: өдрийн голч дүнгээр 3 ангилна
    for (const r of rows) r.liq = r.value >= 1e7 ? 2 : r.value >= 1e6 ? 1 : 0;
    const L = rows.filter(r => r.liq === 2), share = (a, f) => a.length ? a.filter(f).length / a.length * 100 : NaN;
    // Жигд жинтэй индекс: хөрвөх чадвартай хувьцаануудын өдрийн дундаж өөрчлөлтийг хуримтлуулна
    const set = new Set(L.map(r => r.s)), chg = new Map();
    for (const x of base) if (set.has(x.s)) for (let i = Math.max(1, x.bars.length - 300); i < x.bars.length; i++) {
      const k = x.bars[i]; if (k.timestamp <= asOf - 365 * DAY) continue;
      if (!chg.has(k.timestamp)) chg.set(k.timestamp, []); chg.get(k.timestamp).push(k.close / x.bars[i - 1].close - 1);
    }
    let v = 100; const index = [...chg].sort((a, b) => a[0] - b[0]).map(([t, a]) => ({ t, v: v *= 1 + a.reduce((p, q) => p + q, 0) / set.size }));
    return {
      asOf, rows, index,
      sum: { active: rows.length, liquid: L.length, up50: share(L, r => r.a50), up200: share(L.filter(r => r.a200 != null), r => r.a200), m1: median(L.map(r => r.m1)), m3: median(L.map(r => r.m3)), ytd: median(L.map(r => r.ytd)), y1: median(L.map(r => r.y1)), nearHi: L.filter(r => r.fromHi > -5).length, nearLo: L.filter(r => r.fromLo < 5).length,
        // Нийт дүнгийн хэдэн хувийг эхний 5 хувьцаа эзэлдэг вэ
        top5: (() => { const a = rows.map(r => r.value).sort((p, q) => q - p), t = a.reduce((p, q) => p + q, 0); return a.slice(0, 5).reduce((p, q) => p + q, 0) / t * 100; })() },
    };
  }
  return { run };
})();
if (typeof module !== 'undefined') module.exports = Market;
