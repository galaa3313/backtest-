/* ДЭЛГЭЦ ХУВААХ: нэг хэрэгслийг хэд хэдэн хугацаагаар зэрэг харна (Өдөр, 4ц, 1ц, 15м, 5м).
   Цэнхэр хүрээтэй нь ҮНДСЭН график: зураас, replay, арилжаа бүгд түүн дээр. Бусад цонхон дээр дарвал тэр нь үндсэн болно.
   Replay-д бүх цонх нэг мөчийг харуулна. Ирээдүйн лаа хаана ч гарахгүй (тооцоо нь times.js). */
(() => {
  const { S, $, store, on, emit, css, price, pct2, cls, digits, TFS, canon, real, fetchBars, learn } = Laa, cells = $('cells'), main = $('chartWrap');
  const phone = matchMedia('(max-width:900px)'), rank = ['M', 'W', 'D', '4h', '1h', '15m', '5m'];
  // Цонхны тоо бүрийн байрлал: a, b, c ... нь үүрнүүд
  const LAY = { 1: '"a"', 2: '"a b"', 3: '"a b" "a c"', 4: '"a b" "c d"', 5: '"a a b b c c" "d d d e e e"', 6: '"a b c" "d e f"' }, PH = { 1: '"a"', 2: '"a" "b"' };
  const WANT = { 2: ['D', '1h'], 3: ['D', '4h', '1h'], 4: ['D', '4h', '1h', '15m'], 5: ['D', '4h', '1h', '15m', '5m'], 6: ['W', 'D', '4h', '1h', '15m', '5m'] };
  let n = store.get('panes', 1), tfs = [], act = 0, P = [];    // tfs: үүр бүрийн хугацаа (canon нэрээр), act: үндсэн графикийн үүр
  const avail = () => TFS[S.m].map(t => canon(t[0])), own = c => TFS[S.m].find(t => canon(t[0]) === c)?.[0];
  const cap = () => Math.min(phone.matches ? 2 : 6, avail().length), many = () => Math.max(1, Math.min(n, cap()));

  // Бэлэн каскад: боломжтой хугацаануудаас том нь эхэнд. Одоо үзэж байгаа хугацаа заавал орно
  function preset(k) {
    const A = avail().sort((a, b) => rank.indexOf(a) - rank.indexOf(b)), me = canon(S.tf);
    let L = (WANT[k] || []).filter(t => A.includes(t)); for (const t of [...A].reverse()) if (L.length < k && !L.includes(t)) L.push(t);
    if (k === 1) L = [me]; else if (!L.includes(me)) { const i = L.reduce((b, t, j) => Math.abs(rank.indexOf(t) - rank.indexOf(me)) < Math.abs(rank.indexOf(L[b]) - rank.indexOf(me)) ? j : b, 0); L[i] = me; }
    return L.sort((a, b) => rank.indexOf(a) - rank.indexOf(b));
  }

  // ---------- НЭГ ЦОНХ ----------
  function make(slot) {
    const el = document.createElement('section'); el.className = 'cell'; el.innerHTML = '<header><select aria-label="Энэ цонхны хугацаа"></select><span></span></header><div class="cv"></div><p hidden></p>'; cells.append(el);
    const p = { slot, el, sel: el.querySelector('select'), q: el.querySelector('header span'), msg: el.querySelector('p'), tf: '', bars: [], view: [], push: null, seq: 0, off: null, want: 0, tail: null };
    p.chart = klinecharts.init(el.querySelector('.cv'), { locale: 'mn', timezone: 'Asia/Ulaanbaatar' });
    p.chart.setDataLoader({ getBars: ({ callback }) => callback(p.view, false), subscribeBar: ({ callback }) => { p.push = callback; }, unsubscribeBar: () => { p.push = null; } });
    p.sel.onchange = () => { tfs[p.slot] = p.sel.value; keep(); load(p); };
    // Дарвал үндсэн график болно. Чирж гүйлгэсэн бол тооцохгүй
    let d = null; el.addEventListener('pointerdown', e => { d = [e.clientX, e.clientY]; }, true);
    el.addEventListener('pointerup', e => { if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 5 && !e.target.closest('select,button')) activate(p); d = null; }, true);
    return p;
  }
  const kill = p => { p.seq++; p.off?.(); klinecharts.dispose(p.el.querySelector('.cv')); p.el.remove(); };
  function say(p, t, retry) { p.msg.hidden = !t; p.msg.textContent = t || ''; if (retry) { const b = document.createElement('button'); b.className = 'ghost'; b.textContent = 'Дахин оролдох'; b.onclick = () => load(p); p.msg.append(b); } }

  async function load(p) {
    const seq = ++p.seq, m = S.m, sym = S.sym; p.off?.(); p.off = null; p.tail = null; p.win = false;
    p.sel.innerHTML = TFS[m].map(t => `<option value="${canon(t[0])}"${canon(t[0]) === tfs[p.slot] ? ' selected' : ''}>${t[1]}</option>`).join('');
    p.tf = own(tfs[p.slot]); if (!p.bars.length) say(p, 'Ачаалж байна');
    try {
      const r = await fetchBars(m, sym, p.tf, S.rp ? 18e5 : 55e3); if (seq !== p.seq || m !== S.m || sym !== S.sym) return;
      if (S.bars.length && S.loaded === m + sym) learn(r, p.tf, S.bars, S.barsTf);
      p.bars = r.bars; p.push = null; say(p, ''); reset(p); live(p);
    } catch (e) { if (seq === p.seq) { p.bars = []; p.view = []; p.chart.resetData(); p.q.textContent = ''; say(p, e.message, true); } }
  }
  // Replay-гүй үед крипто цонх бүр өөрийн бодит цагийн урсгалтай
  function live(p) {
    p.off?.(); p.off = null; p.tail = null; if (S.m !== 'crypto' || S.rp || window.claude) return;
    p.off = Data.stream(S.sym, p.tf, (b, closed) => {
      const last = p.bars.at(-1); if (S.rp || !last || b.timestamp < last.timestamp) return;
      if (closed && b.timestamp > last.timestamp) { p.bars.push(b); p.tail = null; } else if (b.timestamp > last.timestamp) p.tail = b;
      p.push?.(b); quote(p, b);
    }, () => {});
  }
  // Шууд ханштай бусад хэрэгсэл: лаа хаагдах хугацаа өнгөрмөгц дахин авна
  setInterval(() => { if (S.m !== 'live' || S.rp || document.hidden) return; for (const p of P) { const L = p.bars.at(-1), s = Times.len(p.tf); if (L && Date.now() > L.timestamp + 2 * s + 8000 && Date.now() > p.want) { p.want = Date.now() + Math.min(s, 36e5); load(p); } } }, 20000);

  // ---------- ХАРАГДАХ ЛАА ----------
  function calc(p) {
    if (!S.rp) return p.tail ? [...p.bars, p.tail] : p.bars.slice();
    const now = Laa.now(), R = t => real(t, p.tf), src = S.bars.length > S.rp.k ? S.bars.slice(0, S.rp.k) : S.bars, c = Times.cut(p.bars, p.tf, R, now, src, S.barsTf, t => real(t));
    // Нарийн лааны түүх энэ үед хүрэхгүй, эсвэл дуусах дөхсөн бол тухайн үеийн хэсгийг татна
    if (!Times.isDay(p.tf) && (c.k < 60 || (p.win && p.bars.length - c.k < 300))) around(p, now);
    return [...p.bars.slice(0, c.k), ...(c.part ? [c.part] : [])];
  }
  async function around(p, now) {
    if (p.busy || p.asked === now || Date.now() - now < 60 * Times.len(p.tf) && p.win) return; p.busy = true; p.asked = now; const seq = p.seq;
    if (!p.view.length) say(p, 'Тухайн үеийн түүхийг татаж байна');
    const w = await Data.around(S.m, S.sym, p.tf, now, store.get('tdkey', '')).catch(e => { if (seq === p.seq) say(p, e.message, true); return null; }); p.busy = false;
    if (seq !== p.seq || !S.rp || !w) return;
    if (w.length && real(w[0].timestamp, p.tf) < now) { p.bars = w; p.win = true; say(p, ''); reset(p); } else if (!p.view.length) say(p, 'Энэ хугацааны түүх тэр үед хүрэхгүй байна.');
  }
  function quote(p, b, prev = p.view.at(-2)) {
    if (!b) return p.q.textContent = ''; const c = prev ? (b.close / prev.close - 1) * 100 : 0;
    p.q.innerHTML = `${price(b.close)} <small class="${cls(c)}">${pct2(c)}</small>`;
  }
  function reset(p) {
    const t = TFS[S.m].find(x => x[0] === p.tf), V = p.view = calc(p); Laa.paint(p.chart);
    p.chart.setStyles({ candle: { tooltip: { showRule: 'none' }, priceMark: { high: { show: false }, low: { show: false } } } });
    p.chart.setSymbol({ ticker: S.sym, pricePrecision: digits(V.at(-1)?.close || S.bars.at(-1)?.close || 1), volumePrecision: 0 }); p.chart.setPeriod({ type: t[2], span: t[3] }); p.chart.resetData();
    Laa.copyInds(p.chart); p.ov = ''; overlays(p); quote(p, V.at(-1)); if (V.length) say(p, ''); p.chart.resize();
  }
  // Replay-ийн алхам бүрд: шинэ лаануудыг араас нь залгана, ухарсан эсвэл хол үсэрсэн бол дахин зурна
  function step(p) {
    if (!p.bars.length) return; const a = p.view, V = calc(p), k = a.length;
    const same = k && V.length >= k && V[0].timestamp === a[0].timestamp && V[k - 1].timestamp === a[k - 1].timestamp && (V.length > k || V[k - 1].volume >= a[k - 1].volume); p.view = V;
    if (same && V.length - k < 200 && p.push) { for (let i = k - 1; i < V.length; i++) if (V[i] !== a[i]) p.push(V[i]); } else p.chart.resetData();
    overlays(p); quote(p, V.at(-1)); if (V.length) say(p, '');
  }

  // ---------- ЗУРААС, ПОЗИЦ ----------
  function overlays(p) {
    if (!p.view.length) return; const M = Laa.trade.marks(), D = Laa.drawings(), key = JSON.stringify([D, M.lines.map(l => [l.id, l.v, l.text(l.v)]), M.trades.map(t => [t.id, t.at, t.at1, t.pnl]), p.view.length]); if (key === p.ov) return; p.ov = key;
    p.chart.removeOverlay({ groupId: 'copy' }); const put = o => p.chart.createOverlay({ groupId: 'copy', lock: true, needDefaultPointFigure: false, ...o }), R = t => real(t, p.tf), V = p.view;
    for (const o of D) put({ id: o.id, name: o.name, points: o.points, extendData: { v: 1 } });
    for (const t of M.trades) { const i = Paper.index(V, t.at, R), j = t.at1 ? Paper.index(V, t.at1, R) : V.length - 1; put({ name: 'laaTrade', extendData: Laa.trade.tag(t), points: [{ timestamp: V[i].timestamp, value: t.px }, { timestamp: V[j].timestamp, value: t.at1 ? t.xpx : V.at(-1).close }] }); }
    for (const l of M.lines) put({ name: 'laaOrder', extendData: { ...l, dx: 0 }, points: [{ value: l.v }] });
  }

  // ---------- БАЙРЛАЛ ----------
  const keep = () => store.set('panes.tf', { ...store.get('panes.tf', {}), [S.m + many()]: tfs });
  function place() {
    const k = many(), ph = phone.matches; cells.style.gridTemplateAreas = (ph ? PH : LAY)[k]; cells.dataset.n = k;
    main.style.gridArea = 'abcdef'[act]; for (const p of P) p.el.style.gridArea = 'abcdef'[p.slot];
    $('panesBtn').hidden = cap() < 2; requestAnimationFrame(() => { Laa.chart.resize(); for (const p of P) p.chart.resize(); });
  }
  // Цонхны тоо, хугацааг хэрэглэнэ
  function build() {
    const k = many(), saved = store.get('panes.tf', {})[S.m + k], me = canon(S.tf);
    tfs = Array.isArray(saved) && saved.length === k && saved.every(own) && saved.includes(me) ? saved.slice() : preset(k); act = Math.max(0, tfs.indexOf(me));
    while (P.length > k - 1) kill(P.pop()); while (P.length < k - 1) P.push(make(0));
    let s = 0; for (const p of P) { if (s === act) s++; p.slot = s++; p.bars = []; } place(); for (const p of P) load(p);
  }
  // Дарсан цонхыг үндсэн болгоно: хоёр график байраа солих тул дэлгэц дээр юу ч үсрэхгүй
  function activate(p) {
    const s = p.slot, t = tfs[s]; p.slot = act; act = s; place(); p.bars = S.bars.slice(); p.view = []; S.want = t; store.set('want', t); S.tf = own(t); skip = true; keep(); load(p); Laa.load();
  }
  let skip = false, last = '';
  on('bars', () => {
    const id = S.m + '|' + S.sym, me = canon(S.tf); if (many() < 2) { last = id; return build(); }
    if (id !== last || P.length !== many() - 1) { last = id; skip = false; return build(); }
    if (!skip && tfs[act] !== me) {                          // дээд мөрнөөс хугацаа сольсон: ижил хугацаатай цонх байвал хуучныг нь авна
      const j = tfs.indexOf(me), was = tfs[act]; tfs[act] = me; if (j >= 0) { tfs[j] = was; const p = P.find(x => x.slot === j); if (p) load(p); } keep(); place();
    }
    skip = false; for (const p of P) if (p.bars.length) (S.rp ? step : reset)(p);
  });
  on('rp', () => { if (S.rp) for (const p of P) step(p); });
  on('replay', () => { if (S.swap) return; for (const p of P) { p.off?.(); p.off = null; p.tail = null; if (!S.rp && p.win) { load(p); continue; } if (p.bars.length && !S.rp) { reset(p); live(p); } } });
  on('marks', () => { for (const p of P) overlays(p); }); on('draw', () => { clearTimeout(on.t); on.t = setTimeout(() => { for (const p of P) overlays(p); }, 60); });
  on('inds', () => { for (const p of P) Laa.copyInds(p.chart); }); on('theme', () => { for (const p of P) if (p.bars.length) reset(p); });
  $('ctype').addEventListener('change', () => { for (const p of P) if (p.bars.length) reset(p); });
  new ResizeObserver(() => { for (const p of P) p.chart.resize(); }).observe(cells); phone.addEventListener('change', () => S.bars.length && build());

  // ---------- СОНГОХ ЦЭС ----------
  const menu = $('panesMenu'), btn = $('panesBtn');
  const icon = k => `<span class="lay" style="grid-template-areas:${LAY[k].replace(/"/g, "'")}">${[...'abcdef'].slice(0, k).map(c => `<i style="grid-area:${c}"></i>`).join('')}</span>`;
  btn.onclick = e => {
    e.stopPropagation(); if (!menu.hidden) return void (menu.hidden = true); const c = cap();
    menu.innerHTML = `<b>Дэлгэц хуваах</b>${[1, 2, 3, 4, 5, 6].filter(k => k <= c).map(k => `<button data-k="${k}" aria-pressed="${k === many()}">${icon(k)}<span>${k === 1 ? 'Нэг график' : preset(k).map(t => TFS[S.m].find(x => canon(x[0]) === t)[1]).join(', ')}</span></button>`).join('')}<p class="about">Цонхон дээр дарвал тэр нь үндсэн болно. Replay түүний лаагаар алхаж, бусад нь дагана.</p>`;
    menu.hidden = false; const r = btn.getBoundingClientRect(); menu.style.top = r.bottom + 4 + 'px'; menu.style.left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, r.left)) + 'px';
  };
  menu.onclick = e => { const b = e.target.closest('button'); if (!b) return; n = +b.dataset.k; store.set('panes', n); const s = { ...store.get('panes.tf', {}) }; delete s[S.m + n]; store.set('panes.tf', s); menu.hidden = true; if (S.bars.length) build(); };
  document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.hidden = true; });
  Laa.panes = () => P;                                       // шалгалтад хэрэгтэй
})();
