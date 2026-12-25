/* ДАСГАЛЫН ДАНСНЫ ТООЦОО (дэлгэцгүй, цэвэр тооцоо тул тусад нь шалгаж болно).
   Paper.run нь хийсэн үйлдлүүдийг эхнээс нь дахин бодно. Тиймээс replay-д ухраахад ч данс үргэлж зөв байна.
   acc: cap = эхний мөнгө, lev = хөшүүрэг, fee/slip = хувиар, size = 1 лот хэдэн нэгж, rate(ts, ханш) = ханшийн валютыг дансны валют руу
   base: өөр лааны хугацаанаас авчирсан байдал {k, recs}. recs нь арилжаа бүрийн нээсэн, хаасан ЦАГТАЙ бичлэг
   seg: одоогийн дутуу лааны үлдсэн хэсэг {open, high, low, timestamp, at}
   ev:  {k, type:'open', id, dir, lots, sl, tp} | {k, type:'mod', id, sl, tp} | {k, type:'close', id, lots}   k = тухайн үед нээгдсэн лааны тоо */
const Paper = (() => {
  const STOP = .5;                                           // үнэлгээ барьцааны 50%-д хүрвэл брокер хүчээр хаана
  // at цагаас өмнөх хамгийн сүүлийн лааны дугаар
  const index = (bars, at, real = t => t) => { let a = 0, z = bars.length - 1; while (a < z) { const m = (a + z + 1) >> 1; if (real(bars[m].timestamp) < at) a = m; else z = m - 1; } return a; };
  // Дансны байдлыг бичлэг болгоно. now өгвөл тэр цагаас хойш болсныг буцаана (ухраах үед)
  function recs(A, now = Infinity) {
    return [...A.closed, ...A.open].filter(p => p.at <= now).map(p => p.at1 > now ? { ...p, at1: 0, t1: 0, xpx: 0, why: '' } : { ...p });
  }
  function run(bars, k, acc, ev, base, seg) {
    const when = acc.when || (i => bars[i + 1]?.timestamp ?? bars[i].timestamp + 1);   // тухайн лаа хаагдсан цаг
    const fee = acc.fee / 100, slip = acc.slip / 100;
    const A = { bal: acc.cap, open: [], closed: [], errs: [] };
    // t0, t1 = нээсэн, хаасан жинхэнэ мөч: амралтын өдрийг дараагийн лаа хүртэл сунгаж тооцохгүй
    const real = acc.real || (t => t), end = i => { const t = real(bars[i].timestamp), w = when(i); return acc.len && (w === t + 1 || w > t + acc.len) ? t + acc.len : w; };   // w = t + 1: датаны хамгийн сүүлийн лаа
    for (const r of base?.recs || []) {
      const p = { ...r, i: index(bars, r.at, real) };
      if (p.at1) { p.j = index(bars, p.at1, real); A.closed.push(p); A.bal += p.pnl; } else { A.open.push(p); A.bal -= p.fee; }
    }
    const sum = f => A.open.reduce((a, p) => a + f(p), 0);
    // Бэлэн мөнгөөр авсан (хөшүүрэггүй, long) позиц барьцаагүй тул хүчээр хаагдахгүй
    let cut = A.closed.length, now = null;
    const cash = p => acc.lev === 1 && p.dir > 0;
    const profit = (p, px, ts) => p.dir * (px - p.px) * p.q * acc.rate(ts, px);
    // Позицыг (эсвэл хэсгийг) хаана. TP яг ханшаараа, бусад нь зөрүүтэй биелнэ
    function shut(p, raw, i, why, lots = p.lots) {
      const part = Math.min(1, lots / p.lots), px = why === 'TP' ? raw : raw * (1 - p.dir * slip), ts = bars[i].timestamp;
      const q = p.q * part, out = q * px * acc.rate(ts, px) * fee, gross = profit(p, px, ts) * part, pnl = gross - out - p.fee * part;
      A.bal += gross - out;
      A.closed.push({ ...p, id: p.id + '-' + ++cut, at1: now ?? when(i), t1: now ? Math.min(now, real(bars[i].timestamp) + (acc.len || Infinity)) : end(i), q, fee: p.fee * part, lots: p.lots * part, margin: p.margin * part, j: i, xpx: px, why, pnl, pct: pnl / (p.margin * part * acc.lev) * 100 });
      if (part > 1 - 1e-9) A.open.splice(A.open.indexOf(p), 1);
      else { p.q -= q; p.lots -= lots; p.margin *= 1 - part; p.fee *= 1 - part; }
    }
    // Дансны үнэлгээ барьцааны 50% болох ханш. Байхгүй бол null
    function stopPx(ts, ref) {
      const L = A.open.filter(p => !cash(p)); if (!L.length) return null;
      const d = L[0].dir, Q = L.reduce((a, p) => a + p.q, 0), C = L.reduce((a, p) => a + p.q * p.px, 0), X = STOP * L.reduce((a, p) => a + p.margin, 0) - A.bal;
      const px = acc.inv ? C / (Q - X * d) : (X * d / acc.rate(ts, ref) + C) / Q;   // inv: USD/JPY мэт, ашиг нь 1/ханшаар хөрвөнө
      return px > 0 && isFinite(px) ? px : null;
    }
    // Нэг лааны дотор юу болсныг шалгана: нээлтийн үсрэлт, дараа нь муу тал, эцэст нь сайн тал (болгоомжтой таамаг)
    function walk(i, b = bars[i]) {
      const ts = b.timestamp, d = A.open[0].dir, bad = d > 0 ? b.low : b.high, good = d > 0 ? b.high : b.low;
      const s0 = stopPx(ts, b.open);
      if (s0 && d * (b.open - s0) <= 0) { for (const p of [...A.open]) shut(p, b.open, i, 'Барьцаа'); return; }
      for (const p of [...A.open]) {
        if (p.sl && d * (b.open - p.sl) <= 0) shut(p, b.open, i, 'SL');          // үсэрч нээгдвэл SL тэр ханшаар биелнэ
        else if (p.tp && d * (b.open - p.tp) >= 0) shut(p, b.open, i, 'TP');
      }
      for (;;) {                                             // хамгийн ойр хүрэх ханшаас нь эхэлж хаана
        const sl = A.open.filter(p => p.sl && d * (bad - p.sl) <= 0).sort((x, y) => d * (y.sl - x.sl))[0], s = A.open.length ? stopPx(ts, b.open) : null, hit = s && d * (bad - s) <= 0;
        if (hit && (!sl || d * (s - sl.sl) > 0)) { for (const p of [...A.open]) shut(p, s, i, 'Барьцаа'); return; }
        if (!sl) break; shut(sl, sl.sl, i, 'SL');
      }
      for (const p of [...A.open]) if (p.tp && d * (good - p.tp) >= 0) shut(p, p.tp, i, 'TP');
    }
    function state(i) {                                      // тухайн лааны хаалтаарх дансны байдал
      const b = bars[i], un = sum(p => profit(p, b.close, b.timestamp)), margin = sum(p => p.margin);
      const spot = A.open.length && A.open.every(cash);
      return { un, margin, eq: A.bal + un, free: (spot ? A.bal : A.bal + un) - margin };
    }
    function act(e, i) {
      const b = bars[i], p = A.open.find(x => x.id === e.id);
      if (e.type === 'mod' && p) { p.sl = e.sl || 0; p.tp = e.tp || 0; }
      if (e.type === 'close' && p) shut(p, b.close, i, 'Гараар', Math.min(e.lots || p.lots, p.lots));
      if (e.type === 'open') {
        const px = b.close * (1 + e.dir * slip), q = e.lots * acc.size, val = q * px * acc.rate(b.timestamp, px), margin = val / acc.lev, f = val * fee;
        if (A.open.some(x => x.dir !== e.dir)) return A.errs.push([e.id, 'dir']);
        if (margin + f > state(i).free * (1 + 1e-9)) return A.errs.push([e.id, 'free']);
        A.bal -= f; A.open.push({ id: e.id, dir: e.dir, lots: e.lots, q, px, margin, fee: f, sl: e.sl || 0, tp: e.tp || 0, i, at: when(i), t0: end(i), seen: e.seen });
      }
    }
    let n = 0;
    for (let i = base ? base.k - 1 : ev.length ? ev[0].k - 1 : k; i < k; i++) {
      if (A.open.length && !(base && i < base.k)) walk(i);
      for (; n < ev.length && ev[n].k - 1 === i; n++) act(ev[n], i);
    }
    if (seg && A.open.length) { now = seg.at; walk(k - 1, seg); }
    Object.assign(A, state(k - 1));
    // Позиц бүрийн одоогийн ашиг (pct нь позицын үнийн дүнд харьцуулсан, шимтгэл орсон). Орох шимтгэлийг хассан, гарах шимтгэл хараахан ороогүй
    for (const p of A.open) { const c = bars[k - 1].close; p.t1 = 0; p.held = end(k - 1) - p.t0; p.pnl = profit(p, c, bars[k - 1].timestamp) - p.fee; p.pct = p.pnl / (p.margin * acc.lev) * 100; }
    A.stop = A.open.length ? stopPx(bars[k - 1].timestamp, bars[k - 1].close) : null;
    return A;
  }
  return { run, recs, index, STOP };
})();
if (typeof module !== 'undefined') module.exports = Paper;
