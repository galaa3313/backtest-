/* БОГИНО АРИЛЖААНЫ ТООЦОО (дэлгэцгүй, tools/test_daytrade.js-ээр шалгана).
   Асуулт: "Дараагийн өдрийн нээлтээр авбал хэдэн өдөрт, хэр өсдөг байсан бэ?" Өнгөрсөн бүх өдрөөр нь тоолно.
   Өнөөдрийн арилжааны идэвхтэй төстэй өдрүүдийг ялгаж, бүх өдрийнхтэй харьцуулна. */
const DayTrade = (() => {
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, med = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
  const DAYS = [1, 3, 5, 10, 20], share = (a, f) => a.length ? a.filter(f).length / a.length * 100 : null;
  // Тухайн өдрийн идэвх: өмнөх 20 өдрийн дундажтай харьцуулсан ширхэг. 0 = нам гүм, 1 = ердийн, 2 = идэвхтэй
  const level = r => r < .6 ? 0 : r < 1.5 ? 1 : 2;

  // Арилжааны хэмжээ: сүүлийн n өдрийн дундаж, голч (нэг том хэлцэл дунджийг гажуудуулдаг тул хоёуланг нь)
  function flow(B, n = 63) {
    const L = B.slice(-n).filter(b => b.volume != null); if (L.length < 20) return null; const t = L.map(b => b.volume * b.close);
    return { avg: mean(t), med: med(t), sh: mean(L.map(b => b.volume)), smed: med(L.map(b => b.volume)), range: med(L.map(b => (b.high / b.low - 1) * 100)), today: B.at(-1).volume * B.at(-1).close };
  }
  // cost = нэг талын зардал (0.008 = 0.8%). Орох үнэ = дараагийн өдрийн нээлт: өнөөдрийн хаалтаар авч амжихгүй
  function run(bars, cost = 0, goals = [3, 5, 10]) {
    const B = bars.slice(-1000).filter(b => b.volume != null && b.high >= b.low); if (B.length < 150) return null;
    const S = []; let now = null;
    for (let i = 20; i < B.length; i++) {
      const base = mean(B.slice(i - 20, i).map(b => b.volume)), rv = base ? B[i].volume / base : 1, up = B[i].close > B[i - 1].close, s = { i, rv, lv: level(rv), up }; if (i === B.length - 1) { now = s; break; } S.push(s);
    }
    const sum = L => {
      const R = { n: L.length };
      R.days = DAYS.map(d => {
        const X = L.filter(s => s.i + d < B.length).map(s => { const o = B[s.i + 1].open, w = B.slice(s.i + 1, s.i + 1 + d); return { ret: (w.at(-1).close / o - 1) * 100, top: (Math.max(...w.map(b => b.high)) / o - 1) * 100, low: (Math.min(...w.map(b => b.low)) / o - 1) * 100, net: w.at(-1).close * (1 - cost) / (o * (1 + cost)) > 1 }; });
        return { d, n: X.length, ret: med(X.map(x => x.ret)), avg: mean(X.map(x => x.ret)), top: med(X.map(x => x.top)), low: med(X.map(x => x.low)), up: share(X, x => x.ret > 0), net: share(X, x => x.net) };
      });
      // Зорилт бүрд 20 өдрийн дотор хүрсэн хувь, хүрсэн тохиолдлын голч өдөр
      R.goals = goals.map(g => { const X = L.filter(s => s.i + 20 < B.length).map(s => { const o = B[s.i + 1].open; for (let d = 1; d <= 20; d++) if (B[s.i + d].high >= o * (1 + g / 100)) return d; return 0; }), H = X.filter(Boolean); return { g, hit: share(X, Boolean), day: med(H), n: X.length }; });
      return R;
    };
    const same = S.filter(s => s.lv === now.lv && s.up === now.up), wide = same.length >= 40 ? same : S.filter(s => s.lv === now.lv);
    return { flow: flow(B), now, all: sum(S), like: sum(wide), byLevel: [0, 1, 2].map(l => sum(S.filter(s => s.lv === l))), strict: wide === same, from: B[0].timestamp, len: B.length };
  }
  return { run, flow, DAYS };
})();
if (typeof module !== 'undefined') module.exports = DayTrade;
