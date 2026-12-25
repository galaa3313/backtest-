/* ИРЭЭДҮЙН ХАНШИЙН МАГАДЛАЛ (дэлгэцгүй тооцоо, tools/test_odds.js-ээр шалгана).
   Арга: хувьцааны өөрийнх нь өдөр тутмын өөрчлөлтийг 5 өдрийн багцаар санамсаргүй сугалж, 4000 өөр ирээдүй зохионо.
   Тэдгээрийн хэдэд нь ханш өссөн, зорилтод хүрсэн, хязгаарт цохисныг тоолвол магадлал гарна.
   1. Өсөлт = өнгөрсөн дундаж өсөлтийн нэг хэсэг. Богино түүхийн өсөлт үргэлжилнэ гэж бүтнээр нь итгэхгүй (Байесын агшаалт).
   2. Хэлбэлзэл = сүүлийн 60 өдрийнх, цаашлаад урт хугацааны дундаж руугаа буцна. */
const Odds = (() => {
  // Ижил оролтод үргэлж ижил дүн өгөх санамсаргүй тоо
  const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length, sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
  const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const MONTHS = [1, 3, 6, 12], DAY = 864e5;

  // Түүхээс загварын тоонуудыг гаргана. bars = өдрийн лаа, хамгийн сүүлийнх нь одоо
  function model(bars) {
    const B = bars.slice(-1251); if (B.length < 121) return null;        // хамгийн ихдээ сүүлийн 5 жил
    const R = B.slice(1).map((b, i) => Math.log(b.close / B[i].close)), years = (B.at(-1).timestamp - B[0].timestamp) / (365.25 * DAY), py = R.length / years;
    const m = mean(R), s = sd(R); if (!(s > 0)) return null;
    // Жилийн өсөлтийн өнгөрсөн дундаж, түүний алдаа. Урьдчилсан төсөөлөл: 0% ± 10%
    const mu = m * py, se = s * Math.sqrt(py) / Math.sqrt(years), w = .01 / (.01 + se * se);
    const k = Math.max(.6, Math.min(1.6, sd(R.slice(-60)) / s));
    return { px: B.at(-1).close, R: R.map(x => x - m), py, s, vol: s * Math.sqrt(py), hist: mu, drift: mu * w, err: Math.sqrt(1 / (100 + 1 / (se * se))), w, k, n: R.length, years };
  }
  // n зам, H алхам. visit(замын дугаар, алхам, ханш) алхам бүрд дуудагдана
  function walk(M, H, n, seed, visit) {
    const r = rng(seed), L = M.R.length, half = Math.log(2) / 40;
    for (let p = 0; p < n; p++) {
      // Өсөлт өөрөө тодорхойгүй тул зам бүрд өөр өсөлт сугална
      const d = (M.drift + M.err * gauss(r)) / M.py; let x = 0, j = 0;
      for (let t = 0; t < H; t++) { if (t % 5 === 0) j = Math.floor(r() * (L - 5)); x += d + M.R[j++] * (1 + (M.k - 1) * Math.exp(-half * t)); visit(p, t, M.px * Math.exp(x)); }
    }
  }
  const q = (a, f) => { const i = (a.length - 1) * f, l = Math.floor(i); return a[l] + (a[Math.min(l + 1, a.length - 1)] - a[l]) * (i - l); };
  const steps = (M, mo) => Math.max(5, Math.round(M.py * mo / 12));

  // Үндсэн тооцоо: 1, 3, 6, 12 сарын зурвас, магадлал ба сэнсэн графикийн цэгүүд
  // div = жилд авах ногдол ашиг (нэг хувьцаанд), cost = нэг талын арилжааны зардал
  function run(bars, cost = 0, div = 0, n = 4000) {
    const M = model(bars); if (!M) return null; const H = MONTHS.map(m => steps(M, m)), end = H.at(-1), marks = new Map(), F = 24;
    for (let i = 1; i <= F; i++) marks.set(Math.round(end * i / F) - 1, new Float64Array(n)); for (const h of H) marks.set(h - 1, new Float64Array(n));
    walk(M, end, n, bars.length * 7919 + Math.round(M.px * 100), (p, t, v) => { const a = marks.get(t); if (a) a[p] = v; });
    const at = (h, mo = 0) => { const a = marks.get(h - 1), up = f => a.reduce((c, v) => c + (v > M.px * f), 0) / n * 100, s = Float64Array.from(a).sort(); return { lo: q(s, .1), l: q(s, .25), mid: q(s, .5), h: q(s, .75), hi: q(s, .9), up: up(1), gain: up((1 + cost - div * mo / 12 / M.px) / (1 - cost)), p10: up(1.1), m10: 100 - up(.9) }; };
    return { M, rows: H.map((h, i) => ({ m: MONTHS[i], ...at(h, MONTHS[i]) })), fan: [...marks.keys()].sort((a, b) => a - b).map(t => ({ x: (t + 1) / end, ...at(t + 1) })), test: check(bars) };
  }
  // Зорилт, хязгаарын аль нь түрүүлж хүрэх вэ
  function race(bars, target, stop, mo, n = 4000) {
    const M = model(bars); if (!M) return null; const done = new Uint8Array(n); let a = 0, b = 0;
    walk(M, steps(M, mo), n, bars.length * 104729 + Math.round(M.px), (p, t, v) => { if (done[p]) return; if (target && (target > M.px ? v >= target : v <= target)) { done[p] = 1; a++; } else if (stop && v <= stop) { done[p] = 1; b++; } });
    return { hit: a / n * 100, stop: b / n * 100, none: (n - a - b) / n * 100 };
  }
  // Загварыг өнгөрсөн дээр шалгана: тухайн үед мэдэгдэж байсан ханшаар л бодоод, жинхэнэ ханш 80%-ийн зурваст орсон эсэхийг тоолно
  function check(bars) {
    return [1, 3].map(mo => {
      let n = 0, ok = 0, dir = 0; const N = bars.length, M0 = model(bars), H = steps(M0, mo);
      for (let i = N - 1 - H; i >= 250 && n < 40; i -= H) {
        const M = model(bars.slice(Math.max(0, i - 1250), i + 1)); if (!M) break; const a = new Float64Array(500); walk(M, H, 500, i, (p, t, v) => { if (t === H - 1) a[p] = v; }); a.sort();
        const v = bars[i + H].close; n++; ok += v >= q(a, .1) && v <= q(a, .9); dir += (q(a, .5) > M.px) === (v > M.px);
      }
      return { m: mo, n, ok, dir };
    });
  }
  return { model, run, race, check };
})();
if (typeof module !== 'undefined') module.exports = Odds;
