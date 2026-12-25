/* ЗУРАХ ХЭРЭГСЭЛ: шугам, Фибоначчи, дүрс, тэмдэглэл, хэмжилт, позиц.
   Графикийн сан зөвхөн зурна. Дарах, чирэх, сонгох үйлдлийг энэ файл өөрөө хариуцдаг тул хулгана, хуруу хоёрт ижил ажиллана */
(() => {
  'use strict';
  const { S, chart, $, css, esc, store, price, pct, pct2, num, ask, on } = Laa;
  const PANE = { paneId: 'candle_pane' }, host = $('chart'), wrap = $('chartWrap'), bar = $('draw');

  // ---------- ХЭРЭГСЛИЙН ЖАГСААЛТ ----------
  // n = хэдэн цэгээр тавих, paint = өнгө, зузааныг нь өөрчилж болох эсэх (1 = бүгд, 2 = зөвхөн өнгө), i = дүрс
  const T = {
    segment: { t: 'Хэрчим', n: 2, paint: 1, i: 'M6 18 18 6M4 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0zM16 6a2 2 0 1 0 4 0 2 2 0 0 0-4 0z' },
    rayLine: { t: 'Цацраг', n: 2, paint: 1, i: 'M7 17 21 3M3 19a2 2 0 1 0 4 0 2 2 0 0 0-4 0zM12 12h.01' },
    straightLine: { t: 'Хоёр тийш үргэлжлэх шугам', n: 2, paint: 1, i: 'M2 22 22 2M7 15l2 2M15 7l2 2' },
    arrow: { t: 'Сум', n: 2, paint: 1, i: 'M4 20 19 5M10 5h9v9' },
    horizontalStraightLine: { t: 'Хэвтээ шугам', n: 1, paint: 1, i: 'M2 12h7M15 12h7M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
    horizontalRayLine: { t: 'Хэвтээ цацраг', n: 1, paint: 1, i: 'M8 12h14M5 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
    verticalStraightLine: { t: 'Босоо шугам', n: 1, paint: 1, i: 'M12 2v7M12 15v7M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
    parallelStraightLine: { t: 'Параллель суваг', n: 3, paint: 1, i: 'M3 14 17 4M7 20 21 10M5 17l3-2.1M11 12.9l3-2.1M17 8.6l2-1.4' },
    fibonacciLine: { t: 'Фибоначчи түвшин', n: 2, paint: 1, i: 'M4 4h16M4 9.5h16M4 14h10M4 20h16M18 13v3' },
    rect: { t: 'Тэгш өнцөгт', n: 2, paint: 1, i: 'M4 6h16v12H4z' },
    ellipse: { t: 'Тойрог, эллипс', n: 2, paint: 1, i: 'M12 5c5 0 9 3.1 9 7s-4 7-9 7-9-3.1-9-7 4-7 9-7z' },
    triangle: { t: 'Гурвалжин', n: 3, paint: 1, i: 'M12 5 21 19H3z' },
    brush: { t: 'Чөлөөт зураас', n: 0, paint: 1, i: 'M3 17c4-10 6 4 9-3s5-9 9-6' },
    simpleAnnotation: { t: 'Тэмдэглэл бичих', n: 1, paint: 2, i: 'M5 7V4h14v3M12 4v16M9 20h6' },
    measure: { t: 'Хэмжих: хувь, лааны тоо', n: 2, i: 'M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2' },
    longPosition: { t: 'Өсөлтийн позиц (long)', n: 1, i: 'M4 14h16M4 14V5h16v9M4 14v5h16v-5M12 11.5V8M10.3 9.5 12 7.8l1.7 1.7' },
    shortPosition: { t: 'Бууралтын позиц (short)', n: 1, i: 'M4 10h16M4 10V5h16v5M4 10v9h16v-9M12 12.5V16M10.3 14.5 12 16.2l1.7-1.7' },
  };
  // Зүүн багана дахь бүлгүүд
  const GROUPS = [
    ['line', 'Шугамууд', ['segment', 'rayLine', 'straightLine', 'arrow', 'horizontalStraightLine', 'horizontalRayLine', 'verticalStraightLine', 'parallelStraightLine']],
    ['fib', 'Фибоначчи', ['fibonacciLine']], ['shape', 'Дүрсүүд', ['rect', 'ellipse', 'triangle', 'brush']],
    ['text', 'Тэмдэглэл', ['simpleAnnotation']], ['measure', 'Хэмжих', ['measure']], ['pos', 'Позиц төлөвлөх', ['longPosition', 'shortPosition']],
  ];
  // Зүүн гарын товчлол. Товчны БАЙРЛАЛААР таних тул кирилл гар дээр ч ижил товч ажиллана
  const KEYS = { KeyF: 'brush', KeyD: 'segment', KeyS: 'horizontalStraightLine', KeyA: 'fibonacciLine', KeyW: 'rect', KeyE: 'measure', KeyT: 'simpleAnnotation', KeyR: 'longPosition', KeyG: 'shortPosition' };
  const ACTS = { KeyQ: ['cursor', 'Курсор руу буцах'], KeyC: ['magnet', 'Соронз асаах, унтраах'], KeyV: ['hide', 'Зураасыг нуух, харуулах'], KeyZ: ['undo', 'Буцаах'], KeyX: ['del', 'Сонгосон зураасыг устгах'] };
  const keyOf = n => Object.keys(KEYS).find(k => KEYS[k] === n)?.slice(3) || '';
  const isPos = n => n === 'longPosition' || n === 'shortPosition';
  const ICON = {
    cursor: 'M12 3v6M12 15v6M3 12h6M15 12h6', undo: 'M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3', redo: 'm16 5 4 4-4 4M20 9H10a6 6 0 0 0 0 12h3',
    magnet: 'M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4zM5 8h4M15 8h4', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', unlock: 'M6 11h12v9H6zM9 11V7a3 3 0 0 1 5.8-1',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', eyeoff: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM4 20 20 4',
    keys: 'M3 7h18v11H3zM7 11h.01M11 11h.01M15 11h.01M18 11h.01M8 15h8', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', dash: 'M2 12h4M10 12h4M18 12h4',
  };
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

  // ---------- ТӨЛӨВ ----------
  let items = [];                                            // одоогийн хэрэгслийн бүх зураас: {id, name, extendData, points, style, lock}
  let key = null;                                            // зураас хадгалах түлхүүр. Хэрэгсэл солигдож байх зуур хуучин нь хэвээр
  let tool = null, cur = null;                               // сонгосон хэрэгсэл ба зурж дуусаагүй байгаа зураас
  let drag = null, press = null, hover = null, eat = false;  // чирэлт, дарсан цэг, хулганын доорх зураас, графикаас нуух үйлдэл
  let hidden = false, touch = false, magnet = store.get('draw.magnet', 0), lockAll = store.get('draw.lock', 0);
  const last = { ...store.get('draw.last', {}) };            // бүлэг бүрд хамгийн сүүлд хэрэглэсэн хэрэгсэл
  const fresh = new Map();                                   // энэ replay дотор зурсан буюу зассан зураасууд
  const hist = new Map();                                    // хэрэгсэл тус бүрийн буцаах, дахин хийх түүх
  const find = id => items.find(o => o.id === id), sel = () => find(S.sel);
  const locked = o => !!(o.lock || lockAll);

  // Өнгө: '--blue' мэт нэр нь горимоо дагаж солигдоно. Кадр бүрд CSS уншихгүйн тулд санаж байна
  let pal = {}, palT = null;
  const C = c => { const t = document.documentElement.dataset.theme; if (t !== palT) { pal = {}; palT = t; } return c[0] !== '-' ? c : pal[c] ||= css(c); };
  const COLS = [['--blue', 'Цэнхэр'], ['--up', 'Ногоон'], ['--dn', 'Улаан'], ['--gold', 'Алтлаг'], ['#a05bd6', 'Ягаан'], ['#1aa6b8', 'Оюу'], ['#d9628f', 'Сарнайн'], ['#7a8b3c', 'Чидун'], ['--mute', 'Саарал'], ['--ink', 'Үндсэн']];

  // ---------- ДҮРС БОДОХ ----------
  // Зураас бүр эндээс энгийн дүрсүүдийн жагсаалт болно. Зурах, дарсныг таних хоёр ижил жагсаалтыг ашиглана
  const L = (a, b, st) => ({ type: 'line', attrs: { coordinates: [a, b] }, styles: st });
  const poly = (co, fill, st) => ({ type: 'polygon', attrs: { coordinates: co }, styles: st ? { style: 'stroke_fill', color: fill, borderColor: st.color, borderSize: st.size, borderStyle: st.style, borderDashedValue: st.dashedValue } : { style: 'fill', color: fill } });
  const box = (a, b) => [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
  const label = (x, y, text, bg, align = 'center', baseline = 'bottom') => ({ type: 'text', attrs: { x, y, text, align, baseline }, styles: { color: C('--pane'), backgroundColor: bg, borderColor: bg } });
  // a цэгээс b цэгийг дайруулж дэлгэцийн зах хүртэл сунгана
  const far = (a, b, w, h) => {
    if (a.x === b.x) return { x: a.x, y: b.y >= a.y ? Math.max(h, b.y) : Math.min(0, b.y) };
    const x = b.x > a.x ? Math.max(w, b.x) : Math.min(0, b.x); return { x, y: a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x) };
  };
  const FIB = [[0, '--mute'], [.236, '--dn'], [.382, '--gold'], [.5, '--up'], [.618, '--blue'], [.786, '#a05bd6'], [1, '--mute']];
  // c = цэгүүдийн дэлгэц дээрх байрлал, p = үнэ ба огноо, w/h = хэмжээ, Y = үнийг байрлал болгох
  const FIG = {
    segment: ({ c, st }) => [L(c[0], c[1], st)],
    rayLine: ({ c, st, w, h }) => [L(c[0], far(c[0], c[1], w, h), st)],
    straightLine: ({ c, st, w, h }) => [L(far(c[1], c[0], w, h), far(c[0], c[1], w, h), st)],
    arrow: ({ c: [a, b], st }) => {
      const t = Math.atan2(b.y - a.y, b.x - a.x), r = 9 + st.size * 2, tip = d => ({ x: b.x - r * Math.cos(t + d), y: b.y - r * Math.sin(t + d) });
      return [L(a, b, st), ...[.45, -.45].map(d => L(b, tip(d), { ...st, style: 'solid' }))];
    },
    horizontalStraightLine: ({ c, st, w }) => [L({ x: 0, y: c[0].y }, { x: w, y: c[0].y }, st)],
    horizontalRayLine: ({ c, st, w }) => [L(c[0], { x: Math.max(w, c[0].x), y: c[0].y }, st)],
    verticalStraightLine: ({ c, st, h }) => [L({ x: c[0].x, y: 0 }, { x: c[0].x, y: h }, st)],
    // Суваг: хоёр зэрэгцээ шугам баруун тийш үргэлжилнэ, дундуур нь тасархай шугам
    parallelStraightLine: ({ c, st, w, h }) => {
      const [a, b] = c[0].x <= c[1].x ? [c[0], c[1]] : [c[1], c[0]], q = c[2] || b;
      const d = a.x === b.x ? 0 : q.y - (a.y + (b.y - a.y) * (q.x - a.x) / (b.x - a.x)), e = far(a, b, w, h), dn = (p, k) => ({ x: p.x, y: p.y + d * k });
      return [poly([a, e, dn(e, 1), dn(a, 1)], st.color + '14'), L(a, e, st), L(dn(a, 1), dn(e, 1), st), L(dn(a, .5), dn(e, .5), { ...st, size: 1, style: 'dashed' })];
    },
    // Фибоначчи: хоёр үнийн хоорондох хувиудыг үнэтэй нь харуулна
    fibonacciLine: ({ c, p, st, w, Y, o }) => {
      const x = Math.min(c[0].x, c[1].x), r = Math.max(w, c[0].x, c[1].x), out = []; let prev = null, seen = null;
      for (const [k, col] of FIB) {
        const v = p[1].value + (p[0].value - p[1].value) * k, y = Y(v), color = o.style?.color ? st.color : C(col);
        if (prev != null) out.push(poly(box({ x, y: prev }, { x: r, y }), color + '12'));
        out.push(L({ x, y }, { x: r, y }, { ...st, color })); prev = y;
        // Түвшнүүд хэт ойрхон бол бичвэрийг давхардуулахгүй
        if (seen == null || Math.abs(seen - y) >= 15) { seen = y; out.push({ type: 'text', attrs: { x: Math.max(x, 0) + 6, y: y - 2, text: `${num(k * 100, 1)}%  ${price(v)}`, align: 'left', baseline: 'bottom' }, styles: { color, backgroundColor: 'transparent', borderColor: 'transparent', paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0 } }); }
      }
      return [...out, L(c[0], c[1], { style: 'dashed', dashedValue: [4, 4], size: 1, color: C('--mute') })];
    },
    rect: ({ c, st }) => [poly(box(c[0], c[1]), st.color + '1c', st)],
    ellipse: ({ c: [a, b], st }) => [poly(Array.from({ length: 60 }, (_, i) => { const t = i * Math.PI / 30; return { x: (a.x + b.x) / 2 + (b.x - a.x) / 2 * Math.cos(t), y: (a.y + b.y) / 2 + (b.y - a.y) / 2 * Math.sin(t) }; }), st.color + '1c', st)],
    triangle: ({ c, st }) => [poly([c[0], c[1], c[2] || c[1]], st.color + '1c', st)],
    brush: ({ c, st }) => [{ type: 'line', attrs: { coordinates: c }, styles: { ...st, lineCap: 'round', lineJoin: 'round' } }],
    // Тэмдэглэл: цэгээс дээш жижиг шугам, дээр нь бичвэр
    simpleAnnotation: ({ c: [a], st, o }) => [L({ x: a.x, y: a.y }, { x: a.x, y: a.y - 26 }, { ...st, size: 1, style: 'solid' }), label(a.x, a.y - 26, o.extendData || '…', st.color)],
    // Хэмжих: хоёр цэгийн хоорондох хувь, лааны тоо
    measure: ({ c, p }) => {
      const v = (p[1].value / p[0].value - 1) * 100, col = C(v >= 0 ? '--up' : '--dn'), n = Math.round(Math.abs(c[1].x - c[0].x) / chart.getBarSpace().bar);
      return [poly(box(c[0], c[1]), col + '22', { color: col, size: 1, style: 'solid', dashedValue: [2, 2] }), label((c[0].x + c[1].x) / 2, Math.min(c[0].y, c[1].y) - 6, `${pct(v)}, ${n} лаа`, col)];
    },
    longPosition: x => posFig(x, 1), shortPosition: x => posFig(x, -1),
  };
  // Позиц: цэгүүд нь [орох үнэ, зорилт, алдагдлын хязгаар]. Ногоон хайрцаг ашиг, улаан хайрцаг эрсдэл
  function posFig({ c, p, w }, dir) {
    const [e, t, s] = c, [E, G, X] = p.map(q => q.value), up = C('--up'), dn = C('--dn'), ink = C('--ink'), y = s.y;
    const m = Math.max(Math.min(80, w / 2), Math.min(w - 80, (e.x + t.x) / 2)), wide = Math.abs(t.x - e.x) > 150; // бичвэр графикийн захаас гарахгүй
    const risk = Math.abs(E - X), chg = v => pct2((v / E - 1) * 100 * dir), below = t.y > e.y;
    return [poly(box(e, t), up + '26'), poly(box(e, { x: t.x, y }), dn + '26'),
      L({ x: e.x, y: t.y }, t, { color: up, size: 1, style: 'solid' }), L({ x: e.x, y }, { x: t.x, y }, { color: dn, size: 1, style: 'solid' }), L(e, { x: t.x, y: e.y }, { color: ink, size: 1, style: 'solid' }),
      label(m, t.y + (below ? 4 : -4), `Зорилт ${price(G)} (${chg(G)})`, up, 'center', below ? 'top' : 'bottom'),
      label(m, y + (below ? -4 : 4), `Хязгаар ${price(X)} (${chg(X)})`, dn, 'center', below ? 'bottom' : 'top'),
      label(m, e.y, `${wide ? 'Ашиг/эрсдэл' : '1 :'} ${risk ? num(Math.abs(G - E) / risk, 2) : '–'}`, ink, 'center', 'middle')];
  }
  // Нэг зураасыг дүрсүүд болгоно
  function figures(o, c, w, h, Y) {
    if (!chart.getDataList().length || !c.length || (T[o.name].n > 1 && c.length < 2)) return [];
    const s = o.style || {}, st = { color: C(s.color || '--blue'), size: s.size || 2, style: s.dash ? 'dashed' : 'solid', dashedValue: [7, 5] };
    return FIG[o.name]({ c, p: o.points, st, w, h, Y, o });
  }

  // ---------- БАРИУЛ ----------
  // Чирж болох цэгүүд. f нь анхны цэгүүд ба шинэ байрлалаас шинэ цэгүүдийг гаргана
  function handles(o, c) {
    const set = i => (p, q) => p.map((a, k) => k === i ? { ...q } : a);
    if (o.name === 'brush' || !c.length) return [];
    if (isPos(o.name)) {
      // Зорилт, хязгаар нь орох үнийн буруу тал руу гарахгүй
      const d = o.name === 'longPosition' ? 1 : -1, cl = (v, e, k) => (v - e) * k < 0 ? e : v, V = (p, i, v) => p.map((a, k) => k === i ? { ...a, value: v } : a);
      return [
        { ...c[0], f: (p, q) => { const lo = Math.min(p[1].value, p[2].value), hi = Math.max(p[1].value, p[2].value); return [{ timestamp: Math.min(q.timestamp, p[1].timestamp), value: Math.max(lo, Math.min(hi, q.value)) }, p[1], p[2]]; } },
        { x: c[0].x, y: c[1].y, f: (p, q) => V(p, 1, cl(q.value, p[0].value, d)) }, { x: c[0].x, y: c[2].y, f: (p, q) => V(p, 2, cl(q.value, p[0].value, -d)) },
        { x: c[1].x, y: c[0].y, f: (p, q) => { const t = Math.max(q.timestamp, p[0].timestamp); return [p[0], { ...p[1], timestamp: t }, { ...p[2], timestamp: t }]; } },
      ];
    }
    const out = c.map((a, i) => ({ ...a, f: set(i) }));
    // Хайрцаг хэлбэртэй дүрсийг дөрвөн булангаас нь чирнэ
    if (/^(rect|ellipse|measure)$/.test(o.name)) for (const [i, j] of [[0, 1], [1, 0]]) out.push({ x: c[i].x, y: c[j].y, f: (p, q) => { const r = p.map(a => ({ ...a })); r[i].timestamp = q.timestamp; r[j].value = q.value; return r; } });
    return out;
  }
  const shown = o => !tool && !cur && (o.id === S.sel || o.id === hover?.id) && !locked(o);

  // ---------- ГРАФИКИЙН САНД БҮРТГЭХ ----------
  // simpleAnnotation-ийг replay-ийн тэмдэг бас ашигладаг тул өөрийнхөө тэмдэглэлийг өөр нэрээр бүртгэнэ
  const reg = n => n === 'simpleAnnotation' ? 'laaNote' : n;
  for (const n of Object.keys(T)) klinecharts.registerOverlay({
    name: reg(n), totalStep: 2, drawingMode: n === 'brush' ? 'continuous' : 'step', fixedZLevel: true,
    createPointFigures: ({ coordinates: c, overlay, bounding: b, yAxis }) => {
      const o = overlay.id === cur?.id ? cur : find(overlay.id); if (!o) return [];
      const f = figures(o, c, b.width, b.height, v => yAxis.convertToPixel(v));
      // Сонгосон зураасны бариулууд: дотроо дэвсгэрийн өнгөтэй дугуй
      if (shown(o)) for (const a of handles(o, c)) f.push({ type: 'circle', attrs: { x: a.x, y: a.y, r: touch ? 7 : 5 }, styles: { style: 'stroke_fill', color: C('--pane'), borderColor: C('--blue'), borderSize: 2 } });
      return f.map(x => ({ ...x, ignoreEvent: true }));
    },
    // Хэвтээ шугам, позицын орох үнийг баруун тэнхлэг дээр бичнэ
    createYAxisFigures: !/^horizontal|Position$/.test(n) ? null : ({ coordinates: c, overlay }) => {
      const o = overlay.id === cur?.id ? cur : find(overlay.id); if (!o || !c.length || !chart.getDataList().length) return [];
      return { ...label(0, c[0].y, price(o.points[0].value), C(isPos(n) ? '--ink' : o.style?.color || '--blue'), 'left', 'middle'), ignoreEvent: true };
    },
  });

  // ---------- ГРАФИК РУУ ГАРГАХ ----------
  let ver = 0;                                               // дугаар өөрчлөгдөхөд сан дахин зурна
  const redraw = o => o && chart.overrideOverlay({ id: o.id, extendData: { v: ++ver } });
  // Replay-д хараахан болоогүй өдөр дээр зурсан зүйл ирээдүйг сануулах тул тэр өдөр хүртэл нууна
  const visible = o => { if (hidden) return false; if (!S.rp || S.rp.k >= (fresh.get(o.id) ?? Infinity)) return true; const t = S.bars[S.rp.k - 1]?.timestamp; return o.points.every(p => p.timestamp <= t); };
  const add = o => chart.createOverlay({ id: o.id, name: reg(o.name), groupId: 'user', lock: true, visible: visible(o), points: o.points.map(p => ({ ...p })), extendData: { v: ++ver } });
  const move = (o, pts) => { o.points = pts; chart.overrideOverlay({ id: o.id, points: pts.map(p => ({ ...p })), extendData: { v: ++ver } }); };
  function apply() {
    for (const o of items) chart.overrideOverlay({ id: o.id, visible: visible(o), extendData: { v: ++ver } });
    if (sel() && !visible(sel())) select(null);
    Laa.emit('draw');
  }
  function rebuild(list) {
    chart.removeOverlay({ groupId: 'user' }); hover = null;
    const ids = new Set();
    // Танихгүй нэртэй, цэг нь дутуу мөрийг алгасана. Дугааргүй хуучин зураасанд дугаар өгнө
    items = (Array.isArray(list) ? list : []).filter(o => T[o?.name] && o.points?.length >= (T[o.name].n > 1 ? 2 : 1) && o.points.every(p => p && Number.isFinite(p.timestamp) && Number.isFinite(p.value))).map(o => ({ ...o, id: o.id && !ids.has(o.id) ? (ids.add(o.id), o.id) : uid() }));
    items.forEach(add); if (!sel()) S.sel = null; renderBar(); renderTools(); Laa.emit('draw');
  }
  const uid = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- ХАДГАЛАХ, БУЦААХ ----------
  const dump = () => JSON.stringify(items.map(o => ({ id: o.id, name: o.name, extendData: o.extendData, points: o.points.map(p => ({ timestamp: p.timestamp, value: p.value })), style: o.style, lock: o.lock || undefined })));
  // Өөрчлөлт бүрийн дараа дуудна: хадгалаад, өмнөх байдлыг буцаах жагсаалтад нэмнэ
  function commit(o) {
    Laa.emit('draw');
    if (S.rp && o) fresh.set(o.id, S.rp.k);
    const h = hist.get(key), now = dump(); if (!h || now === h.cur) return;
    h.u.push(h.cur); if (h.u.length > 100) h.u.shift(); h.r = []; h.cur = now; store.set(key, JSON.parse(now)); renderTools();
  }
  // from-оос нэгийг авч, одоогийн байдлыг to-д хийнэ. Буцаах, дахин хийх хоёр ижил
  function travel(from, to) {
    const h = hist.get(key); cancel(); if (!h?.[from].length) return;
    h[to].push(h.cur); h.cur = h[from].pop(); const list = JSON.parse(h.cur); store.set(key, list); rebuild(list);
  }
  const undo = () => travel('u', 'r'), redo = () => travel('r', 'u');
  // Шинэ хэрэгсэл, хугацаа ачаалагдах бүрд зураасыг нь сэргээнэ
  function restore() {
    arm(null); key = `draw.${S.m}.${S.sym}`; fresh.clear(); S.sel = null;
    const h = hist.get(key), list = store.get(key, null) ?? (h ? JSON.parse(h.cur) : []);
    rebuild(list); const now = dump(); if (!h || h.cur !== now) hist.set(key, { u: [], r: [], cur: now }); renderTools();
  }

  // ---------- БАЙРЛАЛ БА ҮНЭ ----------
  const area = () => chart.getDom('candle_pane', 'main').getBoundingClientRect();
  // Дэлгэцийн байрлалыг огноо, үнэ болгоно. Соронз асаалттай бол ойрын нээлт, дээд, доод, хаалтад наана
  function at(x, y, snap = magnet) {
    const q = chart.convertFromPixel([{ x, y }], PANE)[0]; let v = q.value;
    const b = snap && chart.getDataList()[q.dataIndex];
    if (b) { let d = 36; for (const k of [b.open, b.high, b.low, b.close]) { const e = Math.abs(chart.convertToPixel([{ timestamp: b.timestamp, value: k }], PANE)[0].y - y); if (e < d) { d = e; v = k; } } }
    return { timestamp: q.timestamp, value: +v.toPrecision(9) };
  }
  // Чөлөөт зураасанд лаан хоорондын нарийн байрлал хэрэгтэй: бутархай дугаарыг огноо болгож, буцаана
  const tsAt = f => { const D = chart.getDataList(), n = D.length - 1; if (n < 1) return D[0].timestamp; const i = Math.max(0, Math.min(n - 1, Math.floor(f))); return Math.round(D[i].timestamp + (f - i) * (D[i + 1].timestamp - D[i].timestamp)); };
  const idAt = t => { const D = chart.getDataList(), n = D.length - 1; if (n < 1) return 0; let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (D[m].timestamp <= t) a = m; else b = m; } return a + (t - D[a].timestamp) / (D[a + 1].timestamp - D[a].timestamp); };
  const atFree = (x, y) => { const q = chart.convertFromPixel([{ x, y }], PANE)[0], x0 = chart.convertToPixel([{ dataIndex: q.dataIndex, value: q.value }], PANE)[0].x; return { timestamp: tsAt(q.dataIndex + (x - x0) / chart.getBarSpace().bar), value: +q.value.toPrecision(7) }; };
  // Зураасны цэгүүдийн дэлгэц дээрх байрлал
  const coords = (o, pts = o.points) => {
    const c = chart.convertToPixel(pts, PANE).map(a => ({ ...a })); if (o.name !== 'brush') return c;
    const x0 = chart.convertToPixel([{ dataIndex: 0, value: 1 }], PANE)[0].x, w = chart.getBarSpace().bar; return c.map((a, i) => ({ x: x0 + idAt(pts[i].timestamp) * w, y: a.y }));
  };

  // ---------- ДАРСАН ЗУРААСЫГ ТАНИХ ----------
  const dist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); };
  const inside = (p, co) => { let r = false; for (let i = 0, j = co.length - 1; i < co.length; j = i++) if (co[i].y > p.y !== co[j].y > p.y && p.x < (co[j].x - co[i].x) * (p.y - co[i].y) / (co[j].y - co[i].y) + co[i].x) r = !r; return r; };
  const pen = document.createElement('canvas').getContext('2d');
  // Буцаах утга: { o: зураас, edge: шугам эсвэл бичвэр дээр нь дарсан эсэх }. Дотор талыг нь дарсныг хамгийн сүүлд тооцно
  function hit(p) {
    const r = area(), tol = touch ? 14 : 6; let fill = null;
    for (const o of [...items].reverse()) {
      if (!visible(o)) continue;
      for (const f of figures(o, coords(o), r.width, r.height, v => chart.convertToPixel([{ value: v }], PANE)[0].y)) {
        const co = f.attrs.coordinates;
        if (f.type === 'text') { pen.font = '12px Onest,sans-serif'; const w = pen.measureText(f.attrs.text).width / 2 + 6, x = f.attrs.x + (f.attrs.align === 'left' ? w : 0), y = f.attrs.y + ({ bottom: -10, top: 10 }[f.attrs.baseline] || 0); if (Math.abs(p.x - x) <= w && Math.abs(p.y - y) <= 12) return { o, edge: true }; continue; }
        const closed = f.type === 'polygon', E = closed ? [...co, co[0]] : co;
        if (!closed || f.styles.style === 'stroke_fill') for (let i = 1; i < E.length; i++) if (dist(p, E[i - 1], E[i]) <= tol) return { o, edge: true };
        // Фибоначчи, сувгийн дэвсгэр нь зөвхөн чимэг. Дотор нь дарахад сонгогдохгүй
        if (closed && !fill && !/Line$/.test(o.name) && inside(p, co)) fill = { o, edge: false };
      }
    }
    return fill;
  }
  // Сонгосон эсвэл хулганын доорх зураасны бариул дээр байна уу
  function grip(p) {
    for (const o of [sel(), hover]) if (o && !locked(o) && visible(o)) { const h = handles(o, coords(o)).map(a => [Math.hypot(a.x - p.x, a.y - p.y), a]).sort((a, b) => a[0] - b[0])[0]; if (h && h[0] <= (touch ? 20 : 9)) return { o, f: h[1].f }; }
  }

  // ---------- СОНГОХ ----------
  function select(id) {
    const a = sel(); S.sel = id || null; if (a) redraw(a); redraw(sel()); renderBar();
  }
  const setHover = o => { if (o?.id === hover?.id) return; const a = hover; hover = o || null; if (a) redraw(find(a.id)); redraw(hover); };

  // ---------- ХЭРЭГСЭЛ БАРИХ, ТАВИХ ----------
  // Хэрэгсэл сонгоно. null = курсор руу буцна
  function arm(n) {
    cancel(); tool = n; closeFly();
    if (n) { if (S.pick) $('rpCancel').click(); if (hidden) { hidden = false; apply(); } setHover(null); select(null); const g = GROUPS.find(g => g[2].includes(n)); last[g[0]] = n; store.set('draw.last', last); }
    wrap.classList.toggle('drawing', !!n); wrap.classList.remove('over'); renderBar(); renderTools();
  }
  // Дуусаагүй зураасыг хаяна
  function cancel() { if (cur) { chart.removeOverlay({ id: cur.id }); cur = null; } if (drag) { move(drag.o, drag.p0); drag = null; } }
  function begin(p, q) {
    cur = { id: uid(), name: tool, points: tool === 'brush' ? [atFree(p.x, p.y)] : T[tool].n > 1 ? [q, q] : [q], i: 1, down: p, one: true };
    if (isPos(tool)) cur.points = plan(p, p);
    if (S.rp) fresh.set(cur.id, S.rp.k);                             // replay дотор зурж байгаа нь ирээдүй рүү сунасан ч харагдана
    add(cur);
  }
  // Позицын анхны хэмжээ: дарахад бэлэн хэмжээ, чирэхэд чирсэн цэг нь зорилт болно. Эрсдэл нь ашгийн тал
  function plan(a, b) {
    const d = tool === 'longPosition' ? 1 : -1, r = area(), e = at(a.x, a.y), drawn = Math.abs(b.y - a.y) > 8;
    const g = drawn ? at(a.x, b.y) : at(a.x, a.y - d * r.height * .2, 0), s = Math.abs(g.value - e.value), x = b.x - a.x > 20 ? b.x : a.x + Math.min(180, r.width * .35), t = at(x, a.y, 0).timestamp;
    return [e, { timestamp: t, value: e.value + d * s }, { timestamp: t, value: e.value - d * s / 2 }];
  }
  // Хулгана, хуруу хөдлөхөд тавьж байгаа цэг дагана
  function follow(p) {
    if (cur.name === 'brush') { const a = cur.lastXY || cur.down; if (Math.hypot(p.x - a.x, p.y - a.y) < 3) return; cur.lastXY = p; return move(cur, [...cur.points, atFree(p.x, p.y)]); }
    if (isPos(cur.name)) return move(cur, plan(cur.down, p));
    const q = at(p.x, p.y), i = T[cur.name].n === 1 ? 0 : cur.i; move(cur, [...cur.points.slice(0, i), q]);
  }
  // Цэг тавигдлаа: үлдсэн бол дараагийнхыг хүлээнэ, эс бөгөөс дуусгана
  async function place(p) {
    const n = T[cur.name].n, far = Math.hypot(p.x - cur.down.x, p.y - cur.down.y) > 6;
    if (n > 1) {
      if (cur.one && !far) { cur.one = false; return; }       // зөвхөн дарсан: дараагийн даралтыг хүлээнэ
      cur.one = false; if (++cur.i < n) { move(cur, [...cur.points, at(p.x, p.y)]); renderBar(); return; }
    }
    if (n === 0 && cur.points.length < 2) return cancel();
    const o = { id: cur.id, name: cur.name, points: cur.points }; cur = null; items.push(o);
    // Чөлөөт зураасаар дараалан олон зураас татна. Дуусгахдаа F эсвэл Esc дарна
    if (o.name === 'brush') { commit(o); arm('brush'); return; }
    arm(null);
    if (o.name === 'simpleAnnotation') { const k = key, t = await ask('Тэмдэглэл', 'График дээр тавих', ''); if (k !== key || !find(o.id)) return; if (!t) { drop(o); return; } o.extendData = t; }
    select(o.id); commit(o);
  }
  const drop = o => { items = items.filter(x => x !== o); chart.removeOverlay({ id: o.id }); if (hover === o) hover = null; if (S.sel === o.id) S.sel = null; renderBar(); };
  const del = o => { if (o && !locked(o)) { drop(o); commit(); } };
  async function editText(o) { const t = await ask('Тэмдэглэл засах', 'Хадгалах', o.extendData || ''); if (t && find(o.id)) { o.extendData = t; redraw(o); commit(o); } }
  // Хуулбарыг жаахан доор, баруун талд нь тавина
  function duplicate(o) {
    const c = coords(o), w = Math.max(1, Math.round(16 / chart.getBarSpace().bar)) * chart.getBarSpace().bar, n = { ...Laa.clone(o), id: uid(), lock: undefined };
    n.points = shift(o, c, w, 18); if (S.rp) fresh.set(n.id, S.rp.k); items.push(n); add(n); select(n.id); commit(n);
  }
  // Бүх цэгийг dx, dy цэгээр зөөнө
  const shift = (o, c, dx, dy) => c.map(a => o.name === 'brush' ? atFree(a.x + dx, a.y + dy) : at(a.x + dx, a.y + dy, 0));

  // ---------- ХУЛГАНА, ХУРУУ ----------
  const pos = e => { const r = area(); return { x: e.clientX - r.left, y: e.clientY - r.top, in: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom }; };
  host.addEventListener('pointerdown', e => {
    if (!e.isPrimary) { eat = !!(tool || drag); return; }
    eat = false; press = null; closeFly(); touch = e.pointerType === 'touch';
    if (e.button || S.pick || !chart.getDataList().length) return;
    const p = pos(e); if (!p.in) return;
    if (tool) { eat = true; if (!cur) begin(p, at(p.x, p.y)); else follow(p); return; }
    const g = grip(p);                                       // эхлээд бариул, дараа нь зураас өөрөө
    if (g) { eat = true; drag = { o: g.o, f: g.f, p0: g.o.points, from: p }; if (S.sel !== g.o.id) select(g.o.id); return; }
    const h = hit(p); press = p;
    // Утсан дээр зөвхөн сонгосон зураас хөдөлнө. Ингэснээр график гүйлгэхэд санаандгүй зөөгдөхгүй
    if (h && !locked(h.o) && (h.o.id === S.sel || (!touch && h.edge))) { eat = true; drag = { o: h.o, c: coords(h.o), p0: h.o.points, from: p }; if (S.sel !== h.o.id) select(h.o.id); }
  }, true);
  addEventListener('pointermove', e => {
    if (!e.isPrimary) return;
    const p = pos(e);
    if (cur) return follow(p);
    if (drag) {
      const dx = p.x - drag.from.x, dy = p.y - drag.from.y; if (!drag.on && Math.hypot(dx, dy) < 4) return; drag.on = true;
      const w = chart.getBarSpace().bar; return move(drag.o, drag.f ? drag.f(drag.p0, at(p.x, p.y)) : shift(drag.o, drag.c, Math.round(dx / w) * w, dy));
    }
    // Хулгана зураас дээр очиход бариулыг нь харуулна
    if (e.pointerType === 'mouse' && !e.buttons && !tool) { touch = false; const h = p.in && host.contains(e.target) && items.length ? grip(p) || hit(p) : null; setHover(h?.o); wrap.classList.toggle('over', !!h); }
  }, true);
  addEventListener('pointerup', e => {
    if (!e.isPrimary) return;
    const p = pos(e);
    if (cur) return place(p);
    if (drag) { const d = drag; drag = null; if (d.on) commit(d.o); return; }
    if (press && Math.hypot(p.x - press.x, p.y - press.y) < 5) select(hit(p)?.o.id);
    press = null;
  }, true);
  addEventListener('pointercancel', () => { press = null; cancel(); }, true);
  // Зурж, чирж байх үед график өөрөө гүйхгүй байх ёстой тул даралтыг нь нууна
  for (const t of ['mousedown', 'click', 'touchstart']) host.addEventListener(t, e => { if (eat) { e.stopPropagation(); if (t === 'touchstart') e.preventDefault(); } }, { capture: true, passive: false });
  // Тэмдэглэл дээр хоёр дарвал бичвэрийг засна
  host.addEventListener('dblclick', e => { const h = !tool && hit(pos(e)); if (h && h.o.name === 'simpleAnnotation' && !locked(h.o)) { e.stopPropagation(); editText(h.o); } }, true);

  // ---------- ЦЭС (дэлгэцээс гарахгүй) ----------
  const fly = document.createElement('div'); fly.id = 'drawFly'; fly.hidden = true; document.body.append(fly);
  let flyAt = null;
  function closeFly() { if (!fly.hidden) { fly.hidden = true; flyAt?.setAttribute('aria-expanded', 'false'); flyAt = null; } }
  // a товчны хажууд цэс нээнэ. Компьютер дээр баруун талд, утас болон дээд мөрөнд доор нь
  function openFly(a, html, cls, side, pick) {
    if (flyAt === a) return closeFly();
    closeFly(); flyAt = a; a.setAttribute('aria-expanded', 'true'); fly.className = cls; fly.innerHTML = html; fly.hidden = false; fly.onclick = e => { const b = e.target.closest('button'); if (b) { const v = b.dataset.v; closeFly(); pick(v); } };
    const r = a.getBoundingClientRect(), b = fly.getBoundingClientRect(); let x = side ? r.right + 6 : r.left, y = side ? r.top : r.bottom + 6;
    fly.style.left = Math.max(8, Math.min(innerWidth - b.width - 8, x)) + 'px'; fly.style.top = Math.max(8, Math.min(innerHeight - b.height - 8, y)) + 'px';
  }
  addEventListener('pointerdown', e => { if (!fly.hidden && !fly.contains(e.target) && !flyAt?.parentElement.contains(e.target)) closeFly(); }, true);
  addEventListener('resize', closeFly); bar.addEventListener('scroll', closeFly);

  // ---------- ЗҮҮН БАГАНА ----------
  const now = g => g[2].includes(last[g[0]]) ? last[g[0]] : g[2][0];
  const btn = (d, t, i) => `<button data-d="${d}" title="${t}" aria-label="${t}">${svg(i)}</button>`;
  bar.innerHTML = btn('cursor', 'Курсор (Esc)', ICON.cursor)
    + GROUPS.map(g => `<div class="dg" data-g="${g[0]}">${btn(g[0], g[1], T[now(g)].i)}${g[2].length > 1 ? `<button class="dc" data-more="${g[0]}" aria-haspopup="menu" aria-expanded="false" title="${g[1]}: бусад" aria-label="${g[1]}: бусад"><svg viewBox="0 0 8 8" aria-hidden="true"><path d="M7 2v5H2z"/></svg></button>` : ''}</div>`).join('')
    + '<i class="dsep"></i>' + btn('undo', 'Буцаах (Ctrl+Z)', ICON.undo) + btn('redo', 'Дахин хийх (Ctrl+Y)', ICON.redo)
    + '<i class="dsep push"></i>' + btn('magnet', 'Соронз: лааны нээлт, дээд, доод, хаалтад наах (C)', ICON.magnet) + btn('lock', 'Бүх зураасыг түгжих', ICON.unlock) + btn('hide', 'Бүх зураасыг нуух', ICON.eye) + btn('clear', 'Бүх зураасыг устгах', ICON.trash) + btn('keys', 'Гарын товчлол (?)', ICON.keys);
  const B = d => bar.querySelector(`[data-d="${d}"]`);
  const face = (d, t, i, on) => { const b = B(d); b.title = t; b.setAttribute('aria-label', t); if (i) b.innerHTML = svg(i); if (on != null) b.setAttribute('aria-pressed', !!on); };
  // Товчнуудыг одоогийн төлөвт тааруулна
  function renderTools() {
    face('cursor', 'Курсор (Q эсвэл Esc)', null, !tool);
    for (const g of GROUPS) { const n = now(g); face(g[0], T[n].t + (keyOf(n) ? ` (${keyOf(n)})` : ''), T[n].i, tool === n); B(g[0]).dataset.k = keyOf(n); }
    const h = hist.get(key); B('undo').disabled = !h?.u.length; B('redo').disabled = !h?.r.length;
    face('magnet', 'Соронз: лааны нээлт, дээд, доод, хаалтад наах (C)', null, magnet);
    face('lock', lockAll ? 'Бүх түгжээг тайлах' : 'Бүх зураасыг түгжих', lockAll ? ICON.lock : ICON.unlock, lockAll);
    face('hide', hidden ? 'Зураасуудыг буцааж харуулах' : 'Бүх зураасыг нуух (V)', hidden ? ICON.eyeoff : ICON.eye, hidden);
    B('hide').disabled = B('clear').disabled = !items.length;
  }
  const menu = (a, g) => openFly(a, `<b>${g[1]}</b>` + g[2].map(n => `<button data-v="${n}" aria-pressed="${n === now(g)}">${svg(T[n].i)}<span>${T[n].t}</span>${keyOf(n) ? `<kbd>${keyOf(n)}</kbd>` : ''}</button>`).join(''), 'menu', innerWidth > 900, arm);
  bar.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset.d, g = GROUPS.find(g => g[0] === (b.dataset.more || d));
    // Идэвхтэй хэрэгслийг дахин дарах, эсвэл булангийн сумыг дарахад цэс нээгдэнэ
    if (g) { const a = b.parentElement.querySelector('.dc') || b; if (b.dataset.more || (tool === now(g) && g[2].length > 1)) return menu(a, g); return arm(tool === now(g) ? null : now(g)); }
    closeFly();
    if (d === 'cursor') arm(null);
    else if (d === 'keys') help();
    else if (d === 'undo') undo();
    else if (d === 'redo') redo();
    else if (d === 'magnet') { magnet = magnet ? 0 : 1; store.set('draw.magnet', magnet); renderTools(); }
    else if (d === 'lock') { lockAll = lockAll ? 0 : 1; store.set('draw.lock', lockAll); apply(); renderTools(); renderBar(); }
    else if (d === 'hide') { hidden = !hidden; if (hidden) arm(null); apply(); renderTools(); }
    else if (d === 'clear') { arm(null); const k = key; if (await ask(`${S.rp ? 'Replay-д одоо харагдахгүй байгааг оролцуулаад энэ' : 'Энэ'} график дээрх ${items.length} зураасыг бүгдийг нь устгах уу?`, 'Устгах') && k === key) { rebuild([]); commit(); } }
  };

  // ---------- СОНГОСОН ЗУРААСНЫ МӨР ----------
  const tb = document.createElement('div'); tb.id = 'drawBar'; tb.hidden = true; tb.setAttribute('role', 'toolbar'); tb.setAttribute('aria-label', 'Сонгосон зураас'); wrap.append(tb);
  function renderBar() {
    const o = sel(); if (tb.contains(flyAt)) closeFly(); tb.hidden = !o && !tool;
    // Хэрэгсэл барьсан үед яаж зурахыг нэг мөрөөр хэлнэ
    if (tool) { const n = T[tool].n; tb.innerHTML = `<span>${cur?.i === 2 ? 'Гурав дахь цэгээ дарна уу' : n === 1 && !isPos(tool) ? 'Тавих газраа дарна уу' : n === 3 ? 'Чирж эхний талаа зураад, дараа нь гурав дахь цэгээ дарна уу' : 'График дээр дараад чирнэ үү'}</span><button data-b="stop">Болих</button>`; return; }
    if (!o) return;
    const s = o.style || {}, lk = locked(o), p = T[o.name].paint, b = (d, t, i, x = '') => `<button data-b="${d}" title="${t}" aria-label="${t}" ${x}>${svg(i)}</button>`, off = lk ? 'disabled' : '';
    tb.innerHTML = (p ? `<button data-b="color" title="Өнгө" aria-label="Өнгө" aria-haspopup="menu" ${off}><i class="sw" style="background:${s.color?.startsWith('#') ? esc(s.color) : `var(${/^--[a-z]+$/.test(s.color) ? s.color : '--blue'})`}"></i></button>` : '')
      + (p === 1 ? `<button data-b="size" title="Зузаан" aria-label="Зузаан" aria-haspopup="menu" ${off}><i class="th" style="height:${+s.size || 2}px"></i></button>` + b('dash', 'Тасархай шугам', ICON.dash, `aria-pressed="${!!s.dash}" ${off}`) : '')
      + (o.name === 'simpleAnnotation' ? b('text', 'Бичвэр засах', ICON.edit, off) : '')
      + b('lock', lockAll ? 'Бүх зураас түгжээтэй. Зүүн баганаас тайлна' : o.lock ? 'Түгжээг тайлах' : 'Түгжих', lk ? ICON.lock : ICON.unlock, `aria-pressed="${lk}" ${lockAll ? 'disabled' : ''}`)
      + b('copy', 'Хуулбарлах', ICON.copy) + b('del', 'Устгах (Delete)', ICON.trash, off);
  }
  // Загварын өөрчлөлтийг зураас тус бүрд нь хадгална
  const restyle = (o, x) => { if (!find(o.id)) return; o.style = { ...o.style, ...x }; redraw(o); renderBar(); commit(o); };
  tb.onclick = e => {
    const b = e.target.closest('button'), o = sel(), d = b?.dataset.b; if (!d) return;
    if (d === 'stop') return arm(null);
    if (!o) return;
    if (d === 'color') openFly(b, COLS.map(c => `<button data-v="${c[0]}" title="${c[1]}" aria-label="${c[1]}" aria-pressed="${(o.style?.color || '') === c[0]}"><i class="sw" style="background:${c[0][0] === '-' ? `var(${c[0]})` : c[0]}"></i></button>`).join(''), 'pal', false, v => restyle(o, { color: v }));
    else if (d === 'size') openFly(b, [1, 2, 3, 4, 6].map(n => `<button data-v="${n}" aria-label="Зузаан ${n}" aria-pressed="${(o.style?.size || 2) === n}"><i class="th" style="height:${n}px"></i></button>`).join(''), 'thick', false, v => restyle(o, { size: +v }));
    else if (d === 'dash') restyle(o, { dash: o.style?.dash ? 0 : 1 });
    else if (d === 'text') editText(o);
    else if (d === 'lock') { o.lock = !o.lock; redraw(o); renderBar(); commit(o); }
    else if (d === 'copy') duplicate(o);
    else if (d === 'del') del(o);
  };

  // ---------- ТОВЧЛУУР ----------
  // Бүх товчлолын жагсаалт
  const dlg = document.createElement('dialog'); dlg.id = 'keyDlg'; document.body.append(dlg);
  function help() {
    const row = (k, t) => `<li><kbd>${k}</kbd><span>${t}</span></li>`;
    dlg.innerHTML = `<div class="dhead"><b>Гарын товчлол</b><button class="x" aria-label="Хаах">×</button></div><div class="keys"><h3>Зурах</h3><ul>${Object.entries(KEYS).map(([k, n]) => row(k.slice(3), T[n].t)).join('')}</ul>
      <h3>Үйлдэл</h3><ul>${Object.entries(ACTS).map(([k, a]) => row(k.slice(3), a[1])).join('')}${row('Enter', 'Хэрэгсэл хайх')}${row('← →', 'Replay: нэг лаа ухраах, урагшлуулах')}${row('Space', 'Replay: тоглуулах, зогсоох')}</ul>
      <p class="about">Ижил товчийг дахин дарвал курсор руу буцна. Чөлөөт зураас (F) дараалан олон зурна. Кирилл гар дээр ч яг ижил байрлалын товч ажиллана.</p></div>`;
    dlg.querySelector('.x').onclick = () => dlg.close(); dlg.showModal();
  }
  addEventListener('keydown', e => {
    // Бичиж байх үед болон цонх нээлттэй үед оролцохгүй
    const t = e.target; if (t.isContentEditable || /SELECT|TEXTAREA/.test(t.tagName) || (t.tagName === 'INPUT' && !/range|checkbox|radio/.test(t.type)) || document.querySelector('dialog[open]')) return;
    // Кирилл гар дээр ч ажиллахын тулд үсгийг биш товчны байрлалыг шалгана
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY')) { e.preventDefault(); return e.code === 'KeyY' || e.shiftKey ? redo() : undo(); }
    // Нэг үсгийн товчлол: хэрэгслийг барина, дахин дарвал тавина
    if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !S.pick && S.bars.length) {
      if (KEYS[e.code]) { e.preventDefault(); return arm(tool === KEYS[e.code] ? null : KEYS[e.code]); }
      const a = ACTS[e.code]?.[0];
      if (a) { e.preventDefault(); return a === 'del' ? sel() && !locked(sel()) && del(sel()) : B(a).disabled ? undefined : B(a).click(); }
      if (e.key === '?') { e.preventDefault(); return help(); }
    }
    if (e.key === 'Escape') { if (!fly.hidden) return closeFly(); if (tool || drag) return arm(null); if (S.sel) select(null); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && sel()) { e.preventDefault(); del(sel()); }
  });

  // ---------- БУСАД ХЭСЭГТЭЙ ХОЛБОХ ----------
  // Хуваасан дэлгэцийн бусад графикт ижил зураасыг харуулна. Хэмжүүр нь тухайн графикийн лаагаар тоологддог тул орохгүй
  Laa.drawings = () => items.filter(o => visible(o) && o.name !== 'measure').map(o => ({ id: o.id, name: reg(o.name), points: o.points.map(p => ({ ...p })), style: o.style, text: o.extendData }));
  on('bars', restore);
  on('sync', got => { if (got.includes(key) && !cur && !drag) { hist.delete(key); restore(); } });   // өөр төхөөрөмжөөс ирсэн зураас
  on('replay', () => { arm(null); fresh.clear(); apply(); });
  on('theme', () => { apply(); renderBar(); });
  // Эхлэх лаа сонгох үед зурах хэрэгслийг тавина
  $('repBtn').addEventListener('click', () => arm(null));
  // Replay-ийн лаа урагшлах, ухрах бүрд #rpInfo шинэчлэгддэг. Тэр үед аль зураас харагдахыг дахин шалгана
  new MutationObserver(() => { if (S.rp && items.length) apply(); }).observe($('rpInfo'), { childList: true, subtree: true });
  renderTools();
})();
