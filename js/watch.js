/* ЖАГСААЛТ: хэрэгслийн жагсаалтууд ба нээлттэй хэрэгслийн дэлгэрэнгүй.
   Дүрэм: ханш хэдний өдрийнх болохыг үргэлж хэлнэ, мэдэхгүй бол "–". Twelve Data руу эндээс хэзээ ч хүсэлт явуулахгүй */
(() => {
  'use strict';
  const { S, $, esc, store, num, pct, pct2, cls, route, pick, on, INDEX, LIVE, ask, isIntraday } = Laa;
  const DAY = 864e5, HOUR = 36e5, box = $('watch');
  const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const visible = () => !document.hidden && box.offsetParent !== null; // самбар одоо нүдэнд харагдаж байгаа эсэх

  // ---------- ХЭРЭГСЛИЙН ТУХАЙ ТУСЛАХУУД ----------
  // Нэг хэрэгсэл өөр эх сурвалжид өөр бичигддэг (EUR/USD, EURUSD). Эх сурвалжаас үл хамаарах нэг түлхүүр гаргана
  const code = (m, s) => m === 'mse' || m === 'csv' ? m + ':' + s : s.replace('/', '');
  const same = (a, b) => code(...a) === code(...b);
  const isOpen = f => code(...f) === code(S.m, S.sym);
  const short = f => f[0] === 'crypto' ? f[1].replace(/USDT$/, '') : f[1].replace('^', '');
  const entry = (m, s) => INDEX[m]?.list.find(x => x.s === s);
  // Төрөл: зах нээлттэй эсэх, өдрийн зааг, орны тоог үүгээр шийднэ. Мэдэхгүй бол хоосон
  const COIN = /^(BTC|ETH|BNB|SOL|XRP|ADA|DOGE|LTC)\//;
  function kind(m, s) {
    if (m === 'mse' || m === 'csv') return m;
    if (m === 'crypto' || (m === 'live' && COIN.test(s))) return 'crypto';
    if (m === 'live') return /^XA[UG]\//.test(s) ? 'metal' : s.includes('/') ? 'fx' : /^[A-Z.]{1,5}$/.test(s) ? 'us' : '';
    const k = entry(m, s)?.k;
    return k === 'stock' || (m === 'world' && (k === 'etf' || k === 'index')) ? 'us' : k === 'fx' || k === 'metal' || k === 'crypto' ? k : '';
  }
  // Ханшийг тухайн хэрэгсэлд тохирох орноор бичнэ
  function fmt(m, s, v) {
    if (v == null || isNaN(v)) return '–';
    const d = entry(m, s)?.d, k = kind(m, s);
    return num(v, m === 'mt5' && d != null ? d : k === 'fx' || k === 'metal' || s === 'EURUSDT' ? (v >= 500 ? 2 : v >= 20 ? 3 : 5) : v >= 1000 ? 0 : v >= 10 ? 2 : v >= 1 ? 3 : 5);
  }
  // Бүх мэдэгдэж байгаа хэрэгслийн нэр: түлхүүр -> нэр. MT5-ын жагсаалт хожуу ирдэг тул шаардахад дахин угсарна
  let names = null;
  function catalog() {
    if (names?.mt === INDEX.mt5) return names;
    const map = new Map(), all = [], put = (f, n, k) => { const c = code(...f); if (map.has(c)) return; map.set(c, n); all.push({ f, n, k }); };
    for (const x of INDEX.mse.list) put(['mse', x.s], x.n, 'МХБ');
    for (const [k, L] of LIVE) for (const x of L) put(['live', x[0]], x[1], k);
    for (const x of Data.CRYPTO) put(['crypto', x[0]], x[1], 'Крипто');
    for (const x of INDEX.mt5.list) put(['mt5', x.s], x.n, 'MT5');
    for (const x of INDEX.world.list) put(['world', x.s], x.n, 'Гадаад');
    return names = { mt: INDEX.mt5, map, all };
  }
  const nameOf = f => catalog().map.get(code(...f)) || (f[0] === 'csv' ? 'Миний файл' : f[0] === 'crypto' ? 'Binance' : '');

  // ---------- ЖАГСААЛТУУД ----------
  // Эхний жагсаалт нь S.favs өөрөө (QR код утас руу үүнийг дамжуулна). Бусад нь lists дотор
  const saved = store.get('lists', {});
  const W = { own: saved.own || 'Миний жагсаалт', more: Array.isArray(saved.more) ? saved.more.filter(l => l?.id && Array.isArray(l.items)) : [], cur: saved.cur || 'own', sort: '', edit: false, add: false, open: store.get('wopen', 1), split: store.get('wsplit', 46) };
  const save = () => { store.set('lists', { own: W.own, more: W.more, cur: W.cur }); store.set('favs', S.favs); };
  // Бэлэн жагсаалтууд: сонгож үзнэ, засах бол хуулбар үүсгэнэ
  const live = i => LIVE[i][1].map(x => ['live', x[0]]);
  const READY = [
    // Идэвхтэй = бүтэн дататай, хамгийн сүүлийн өдрөөс 14 хоногийн дотор арилжаалагдсан
    ['r-mse', 'МХБ идэвхтэй', () => { const L = INDEX.mse.list.filter(x => x.full), end = Data.day(Math.max(0, ...L.map(x => x.last))); return L.filter(x => end - Data.day(x.last) <= 14 * DAY).map(x => ['mse', x.s]); }],
    ['r-fx', 'Валют ба алт', () => [...live(0), ...live(1).slice(0, 8)]],
    ['r-crypto', 'Крипто', () => Data.CRYPTO.filter(x => x[0] !== 'EURUSDT').map(x => ['crypto', x[0]])],
    ['r-us', 'АНУ', () => [...live(2).slice(0, 4), ...live(3)]],
  ];
  const mine = () => W.cur === 'own' || W.more.some(l => l.id === W.cur);
  const items = () => W.cur === 'own' ? S.favs : (W.more.find(l => l.id === W.cur)?.items || READY.find(r => r[0] === W.cur)?.[2]() || []);
  const title = () => W.cur === 'own' ? W.own : W.more.find(l => l.id === W.cur)?.name || READY.find(r => r[0] === W.cur)?.[1] || W.own;
  // Өөрийн жагсаалтын агуулгыг солиод хадгална
  function setItems(L) { if (W.cur === 'own') S.favs = L; else { const l = W.more.find(x => x.id === W.cur); if (!l) return; l.items = L; } save(); }
  // Шинэ жагсаалт нээж, түүн рүү шилжинэ
  function newList(name, L) { const id = 'l' + Date.now().toString(36); W.more.push({ id, name: name.slice(0, 40), items: L }); W.cur = id; W.sort = ''; save(); }
  // Хуучирсан id сонгогдсон байвал эхний жагсаалт руу буцна
  if (!mine() && !READY.some(r => r[0] === W.cur)) W.cur = 'own';

  // ---------- ХАНШ ----------
  // wq = хэрэгсэл нээх үед харсан сүүлийн ханшийн тэмдэглэл: {p ханш, c өдрийн өөрчлөлт, t огноо, s сүүлийн хаалтууд}
  const cache = store.get('wq', {}), coins = new Map(); let coinErr = false;
  const ymd = t => new Date(t).toISOString().slice(0, 10);
  const age = t => Math.floor((Date.now() + 8 * HOUR) / DAY) - Math.floor(t / DAY);
  const SRC = { mse: 'МХБ-ийн хаалт', world: 'Өдрийн хаалт', mt5: 'MT5 түүхийн сүүлийн ханш' };
  // Мөрд харуулах ханш. Буцаах: p, c, t (огноо), why (тайлбар)
  function quoteOf(f) {
    const [m, s] = route(...f), c = cache[code(m, s)];
    if (S.rp && isOpen([m, s])) return { why: 'Replay явж байгаа тул одоогийн ханшийг нуулаа' }; // ирээдүйг харуулахгүй
    const from = (mm, ss) => { const x = entry(mm, ss); return x && { p: x.c, c: x.chg, t: Data.day(x.last), why: SRC[mm] }; };
    if (INDEX[m]) return from(m, s) || {};
    const old = c && { p: c.p, c: c.c, t: c.t, why: 'Энэ хэрэгслийг сүүлд нээх үеийн ханш' };
    if (m === 'crypto') {
      const q = coins.get(s);
      return q ? { p: q.p, c: (q.p / q.o - 1) * 100, t: Date.now(), why: 'Binance-ийн ханш, өөрчлөлт нь сүүлийн 24 цагийнх' }
        : [old, from('world', s)].filter(Boolean).sort((a, b) => b.t - a.t)[0] || { why: coinErr ? 'Binance-тэй холбогдсонгүй эсвэл ийм хослол алга' : 'Ханшийг хүлээж байна' };
    }
    if (m !== 'live') return old || { why: 'Нээж үзсэний дараа ханш нь гарна' };
    // Twelve Data: өмнө харсан ханш ба сайттай хамт ирсэн түүхийн аль шинийг нь авна
    const n = s.replace('/', ''), L = [old, from('mt5', n), from('world', n)].filter(Boolean).sort((a, b) => b.t - a.t);
    return L[0] || { why: 'Үнэгүй хүсэлтийн эрх хэмнэхийн тулд ханшийг зөвхөн нээх үед татна. Дарж нээнэ үү' };
  }
  // Крипто ханш: эхлээд нийт жагсаалт, дараа нь зөвхөн хэрэгтэй хослолуудыг 30 секунд тутам асууна
  const WS = 'wss://ws-api.binance.com:443/ws-api/v3';
  const ask24 = symbols => new Promise((ok, no) => {
    const ws = new WebSocket(WS), t = setTimeout(() => ws.close(), 12000);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'ticker.24hr', params: { symbols, type: 'MINI' } }));
    ws.onmessage = e => { const m = JSON.parse(e.data); m.status === 200 ? ok(m.result) : no(new Error('Binance')); ws.close(); };
    ws.onclose = ws.onerror = () => { clearTimeout(t); no(new Error('Binance')); };
  });
  let coinAt = 0, busy = false;
  async function poll() {
    if (window.claude || busy || !visible() || W.add) return;
    const need = items().map(f => route(...f)).filter(t => t?.[0] === 'crypto').map(t => t[1]);
    // Бүгд шинэ бол асуухгүй. Шинээр нэмэгдсэн хослол байвал 30 секунд хүлээхгүй, гэхдээ 5 секундээс ойр давтахгүй
    const wait = need.some(s => !coins.has(s)) && !coinErr ? 5000 : 30000;
    if (!need.length || Date.now() - coinAt < wait) return;
    busy = true; coinAt = Date.now();
    try {
      const all = await Data.pairs(), ok = new Set(all.map(x => x[0])); if (!all.length) throw new Error('Binance');
      // Жагсаалтыг анх авахад ханш нь хамт ирнэ
      if (!coins.size) for (const x of all) coins.set(x[0], { p: x[2], o: x[2] / (1 + x[3] / 100) });
      else { const L = need.filter(s => ok.has(s)); if (L.length) for (const x of await ask24(L)) coins.set(x.symbol, { p: +x.lastPrice, o: +x.openPrice }); }
      coinErr = need.some(s => !ok.has(s));
    } catch { coinErr = true; coins.clear(); }                // холбоо тасарвал хуучин ханшийг шинэ мэт үлдээхгүй
    busy = false; paintRows();
  }

  // ---------- ЖИЖИГ ГРАФИК (sparkline) ----------
  const sparks = new Map();
  // Зөвхөн санах ойд бэлэн байгаа датаг ашиглана
  function closes(f) {
    const [m, s] = route(...f), k = code(m, s);
    if (S.rp && isOpen([m, s])) return null;
    if (sparks.has(k)) return sparks.get(k);
    const rows = m === 'mse' ? window.MSE_DATA?.[s]?.rows : m === 'world' ? window.WORLD_DATA?.[s] : null;
    if (!rows) return cache[k]?.s || null;
    const L = rows.slice(-30).map(r => r.length === 2 ? r[1] : r[4]); sparks.set(k, L); return L;
  }
  function spark(L) {
    if (!L || L.length < 3) return '';
    const lo = Math.min(...L), d = Math.max(...L) - lo || 1;
    return `<svg viewBox="0 0 48 20" class="${cls(L.at(-1) - L[0])}"><polyline points="${L.map((v, i) => (1 + i / (L.length - 1) * 46).toFixed(1) + ',' + (18 - (v - lo) / d * 16).toFixed(1)).join(' ')}"/></svg>`;
  }
  // Нүдэнд харагдсан МХБ-ийн мөрийн датаг л нэг нэгээр нь ачаална
  const queue = new Set(); let pump = false;
  const eye = new IntersectionObserver(L => {
    for (const e of L) e.isIntersecting ? queue.add(e.target) : queue.delete(e.target);
    drain();
  }, { root: null });
  async function drain() {
    if (pump) return; pump = true;
    for (const el of queue) {
      queue.delete(el); const f = shown[el.dataset.i], t = f && el.isConnected && route(...f);
      if (!t || t[0] !== 'mse' || INDEX.mse.all || window.MSE_DATA?.[t[1]]) continue;
      try { await Data.mse(t[1]); if (el.isConnected) paintRow(el); } catch { /* файл байхгүй бол зураггүй үлдэнэ */ }
    }
    pump = false;
  }

  // ---------- ЖАГСААЛТ ЗУРАХ ----------
  let shown = [];                                             // дэлгэц дээрх дарааллаараа
  box.innerHTML = `<div class="phead whead"><select id="wSel" aria-label="Жагсаалт сонгох"></select>
      <button id="wAdd" aria-label="Хэрэгсэл нэмэх" title="Хэрэгсэл нэмэх">${icon('M12 5v14M5 12h14')}</button>
      <button id="wMenuBtn" aria-label="Жагсаалтын үйлдэл" title="Жагсаалтын үйлдэл" aria-expanded="false">${icon('M5 12h.01M12 12h.01M19 12h.01')}</button>
      <button class="x wclose" data-panel="" aria-label="Хаах">×</button>
      <div id="wMenu" hidden></div></div>
    <div id="wTop"></div><div id="wList"></div>
    <div id="wSplit" role="separator" tabindex="0" aria-orientation="horizontal" aria-label="Жагсаалт ба дэлгэрэнгүйн хуваарь" aria-valuemin="15" aria-valuemax="80" title="Чирж хэмжээг нь өөрчилнө"></div>
    <section id="wInfo" aria-label="Нээлттэй хэрэгслийн дэлгэрэнгүй"><div class="wih"><div><b id="wCode"></b><span id="wName" class="mute"></span></div><button id="wGo" class="ghost">График</button><button id="wFold" aria-label="Дэлгэрэнгүйг нээх, хаах">${icon('M6 9l6 6 6-6')}</button></div>
      <div id="wBody"><div id="wData"></div><p id="wState"></p>
      <label class="wnote">Миний тэмдэглэл<textarea id="wNote" rows="3" placeholder="Яагаад ажиглаж байгаа, ямар үнэ хүлээж байгаагаа бичнэ"></textarea><small class="mute">Зөвхөн энэ төхөөрөмжид хадгалагдана</small></label></div></section>`;

  // Нэг мөрийн ханш, өөрчлөлт, жижиг графикийг шинэчилнэ
  function paintRow(el) {
    const f = shown[el.dataset.i]; if (!f) return;
    const t = route(...f); if (!t) return;
    const q = quoteOf(f), old = q.t != null ? age(q.t) : 0, go = el.querySelector('.wgo');
    el.querySelector('.wp').innerHTML = `${fmt(...t, q.p)}<small class="${cls(q.c)}">${pct2(q.c ?? NaN)}</small>`;
    el.querySelector('.wa').textContent = q.p != null && old > 3 ? `${num(old, 0)} өдөр өмнө` : '';
    el.querySelector('.ws').innerHTML = spark(closes(f));
    go.title = [short(f) + (nameOf(f) ? ', ' + nameOf(f) : ''), q.why, q.p != null && !coins.has(t[1]) ? ymd(q.t) : ''].filter(Boolean).join('. ');
    go.setAttribute('aria-current', isOpen(t));
  }
  const paintRows = () => { if (!W.add) $('wList').querySelectorAll('.wrow').forEach(paintRow); };

  function render() {
    const own = mine(), opt = (id, n) => `<option value="${id}"${id === W.cur ? ' selected' : ''}>${esc(n)}</option>`;
    $('wSel').innerHTML = `<optgroup label="Өөрийн">${opt('own', W.own)}${W.more.map(l => opt(l.id, l.name)).join('')}</optgroup><optgroup label="Бэлэн">${READY.filter(r => r[0] !== 'r-mse' || INDEX.mse.list.length).map(r => opt(r[0], r[1])).join('')}</optgroup>`;
    $('wAdd').hidden = !own; $('wAdd').setAttribute('aria-pressed', W.add);
    if (W.add) return renderAdd();
    // Нээх боломжгүй хэрэгслийг (жишээ нь дата нь энэ хувилбарт байхгүй) нууна
    shown = items().filter(f => route(...f));
    const v = f => quoteOf(f).c, dir = W.sort.endsWith('-') ? -1 : 1;
    if (W.sort[0] === 'n') shown = [...shown].sort((a, b) => dir * short(a).localeCompare(short(b)));
    // Өөрчлөлт нь мэдэгдэхгүй мөр үргэлж доор байна
    if (W.sort[0] === 'c') shown = [...shown].sort((a, b) => { const x = v(a), y = v(b); return x == null ? (y == null ? 0 : 1) : y == null ? -1 : dir * (x - y); });
    const arrow = k => W.sort[0] === k ? (dir > 0 ? ' ↑' : ' ↓') : '';
    $('wTop').innerHTML = `<div class="wcols"><button data-sort="n" aria-pressed="${W.sort[0] === 'n'}">Нэр${arrow('n')}</button>${W.sort ? '<button data-sort="" class="wown">Анхны дараалал</button>' : ''}<button data-sort="c" aria-pressed="${W.sort[0] === 'c'}">Өөрчлөлт${arrow('c')}</button></div>${W.edit && own ? '<div class="wed"><span class="mute">Сумаар зөөж, × дарж хасна</span><button class="main" data-do="edit">Болсон</button></div>' : ''}`;
    eye.disconnect(); queue.clear();
    const move = own && !W.sort, n = shown.length, here = [S.m, S.sym];
    $('wList').innerHTML = shown.map((f, i) => `<div class="wrow${W.edit && own ? ' ed' : ''}" data-i="${i}"${move ? ' draggable="true"' : ''}><button class="wgo"><span class="wn"><b>${esc(short(f))}</b><i class="wa"></i><small>${esc(nameOf(f))}</small></span><span class="ws" aria-hidden="true"></span><span class="wp"></span></button>${W.edit && move ? `<button data-mv="-1" aria-label="${esc(short(f))} дээш"${i ? '' : ' disabled'}>${icon('M6 14l6-6 6 6')}</button><button data-mv="1" aria-label="${esc(short(f))} доош"${i < n - 1 ? '' : ' disabled'}>${icon('M6 10l6 6 6-6')}</button>` : ''}${own ? `<button class="wrm" data-rm aria-label="${esc(short(f))} хасах" title="Жагсаалтаас хасах">×</button>` : ''}</div>`).join('')
      + (n ? '' : `<p class="pad mute">${own ? 'Жагсаалт хоосон байна. Дээрх + товчоор хэрэгсэл нэмнэ үү.' : 'Энэ жагсаалтад одоогоор нээгдэх хэрэгсэл алга.'}</p>`)
      + (own && !items().some(f => same(f, here)) ? `<p class="pad"><button class="ghost" data-do="here">${esc(short(here))} нэмэх</button></p>` : '');
    paintRows(); $('wList').querySelectorAll('.wrow').forEach(el => eye.observe(el));
    poll();
  }

  // ---------- ХАЙЖ НЭМЭХ ----------
  function renderAdd() {
    if (!$('wQ')) $('wTop').innerHTML = `<div class="wed"><input id="wQ" type="search" placeholder="Код эсвэл нэрээр хайх" aria-label="Нэмэх хэрэгсэл хайх" autocomplete="off"><button class="main" data-do="done">Болсон</button></div>`;
    const q = $('wQ').value.trim().toUpperCase(), hit = x => !q || [x.f[1], x.f[1].replace('/', ''), x.n, x.k].some(t => t.toUpperCase().includes(q));
    // Кодоор яг таарсныг хамгийн дээр гаргана
    const rank = x => { const c = short(x.f).toUpperCase(); return c === q ? 0 : c.startsWith(q) ? 1 : 2; };
    let L = catalog().all.filter(x => hit(x) && route(...x.f)); if (q) L = L.map((x, i) => [rank(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
    const here = { f: [S.m, S.sym], n: nameOf([S.m, S.sym]), k: 'Одоо нээлттэй' };
    if (!q) L = [here, ...L.filter(x => !same(x.f, here.f))];
    const cut = L.slice(0, 60), cur = items(), top = $('wList').scrollTop;
    $('wList').innerHTML = cut.map(x => { const has = cur.some(f => same(f, x.f)); return `<button class="wfind" data-add="${esc(JSON.stringify(x.f))}" aria-pressed="${has}"><b>${esc(short(x.f))}</b><span>${esc(x.n)}<small class="mute">${esc(x.k)}</small></span>${icon(has ? 'M5 12.5l4.5 4.5L19 7.5' : 'M12 5v14M5 12h14')}</button>`; }).join('')
      + `<p class="pad mute">${L.length > 60 ? `Нийт ${L.length} илэрцийн эхний 60. ` : cut.length ? '' : 'Олдсонгүй. '}Энд байхгүй хэрэгслийг дээд мөрийн хайлтаар нээгээд, дараа нь энд нэмнэ.</p>`;
    $('wList').scrollTop = top;
  }
  const addMode = v => { W.add = v; W.edit = false; $('wTop').innerHTML = ''; $('wList').scrollTop = 0; render(); if (v) $('wQ').focus(); };

  // ---------- ЦЭС ----------
  function menu(show) {
    const el = $('wMenu'), own = mine(); el.hidden = !show; $('wMenuBtn').setAttribute('aria-expanded', show); if (!show) return;
    el.innerHTML = [['new', 'Шинэ жагсаалт'], ...(own ? [['edit', 'Дараалал засах, хасах'], ['name', 'Нэрийг өөрчлөх']] : []), ['copy', own ? 'Хуулбар үүсгэх' : 'Хуулж аваад засах'], ...(own && W.cur !== 'own' ? [['del', 'Жагсаалтыг устгах']] : [])].map(x => `<button data-do="${x[0]}">${x[1]}</button>`).join('');
    el.querySelector('button').focus();
  }
  const ACT = {
    async new() { const n = await ask('Шинэ жагсаалтын нэр', 'Үүсгэх', 'Шинэ жагсаалт'); if (n) { newList(n, []); addMode(true); } },
    async name() { const n = await ask('Жагсаалтын нэр', 'Хадгалах', title()); if (!n) return; if (W.cur === 'own') W.own = n.slice(0, 40); else W.more.find(l => l.id === W.cur).name = n.slice(0, 40); save(); render(); },
    async copy() { const n = await ask('Хуулбарын нэр', 'Үүсгэх', title() + ' 2'); if (n) { newList(n, items().map(f => [...f])); render(); } },
    async del() { const id = W.cur; if (!await ask(`"${title()}" жагсаалтыг устгах уу?`, 'Устгах')) return; W.more = W.more.filter(l => l.id !== id); W.cur = 'own'; W.edit = false; save(); render(); },
    edit() { W.edit = !W.edit; W.sort = ''; W.add = false; render(); },
    here() { setItems([...items(), [S.m, S.sym]]); render(); },
    done() { addMode(false); },
  };
  // Мөрийг a байрнаас b байр руу зөөнө. Дэлгэцэд нуугдсан хэрэгслийн байр алдагдахгүй
  function move(a, b) {
    if (a === b || !shown[a] || !shown[b]) return;
    const L = [...items()], x = shown[a], to = L.indexOf(shown[b]); L.splice(L.indexOf(x), 1); L.splice(to, 0, x); setItems(L); render();
  }

  // ---------- ТОВШИЛТ, ЧИРЭЛТ ----------
  $('wSel').onchange = e => { W.cur = e.target.value; W.sort = ''; W.edit = W.add = false; save(); $('wTop').innerHTML = ''; $('wList').scrollTop = 0; render(); };
  box.addEventListener('input', e => { if (e.target.id === 'wQ') { $('wList').scrollTop = 0; renderAdd(); } });
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const row = b.closest('.wrow'), i = row ? +row.dataset.i : -1, d = b.dataset;
    if (b.id === 'wMenuBtn') return menu($('wMenu').hidden);
    if (d.do) { menu(false); return ACT[d.do](); }
    if (b.id === 'wAdd') return addMode(!W.add);
    if (b.id === 'wFold') { W.open = W.open ? 0 : 1; store.set('wopen', W.open); return fold(); }
    if (b.id === 'wGo') return Laa.tab('chart');              // утсан дээр график руу очно
    // Багана: өсөхөөр, буурахаар, дараа нь анхны дараалал руугаа буцна
    if (d.sort != null) { const k = d.sort, up = k === 'c' ? [k + '-', k + '+'] : [k + '+', k + '-']; W.sort = !k ? '' : W.sort === up[0] ? up[1] : W.sort === up[1] ? '' : up[0]; return render(); }
    if (d.add) { const f = JSON.parse(d.add), L = items(); setItems(L.some(x => same(x, f)) ? L.filter(x => !same(x, f)) : [...L, f]); return renderAdd(); }
    if (d.mv) { const to = i + +d.mv; move(i, to); const r = $('wList').children[to]; (r?.querySelector(`[data-mv="${d.mv}"]:not(:disabled)`) || r?.querySelector('[data-mv]:not(:disabled)'))?.focus(); return; }
    if (d.rm != null && row) { const f = shown[i]; setItems(items().filter(x => x !== f)); return render(); }
    if (row) pick(...route(...shown[i]));
  });
  // Цэсийг гадуур дарах эсвэл Escape-ээр хаана
  document.addEventListener('pointerdown', e => { if (!$('wMenu').hidden && !e.target.closest('#wMenu,#wMenuBtn')) menu(false); });
  box.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('wMenu').hidden) { menu(false); $('wMenuBtn').focus(); } else if (W.add) addMode(false); });
  // Хулганаар чирж дарааллыг солино
  let drag = -1;
  const mark = el => { $('wList').querySelectorAll('.over').forEach(x => x.classList.remove('over', 'low')); if (el) { el.classList.add('over'); el.classList.toggle('low', +el.dataset.i > drag); } };
  $('wList').addEventListener('dragstart', e => { const r = e.target.closest?.('.wrow'); if (!r) return; drag = +r.dataset.i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', short(shown[drag])); });
  $('wList').addEventListener('dragover', e => { const r = e.target.closest('.wrow'); if (drag < 0 || !r) return; e.preventDefault(); mark(r); });
  $('wList').addEventListener('drop', e => { const r = e.target.closest('.wrow'); if (drag < 0 || !r) return; e.preventDefault(); move(drag, +r.dataset.i); });
  $('wList').addEventListener('dragend', () => { drag = -1; mark(); });

  // Жагсаалт ба дэлгэрэнгүйн хоорондын зааг: чирэх эсвэл дээш доош сумаар
  function fold() { box.classList.toggle('folded', !W.open); $('wFold').setAttribute('aria-expanded', !!W.open); box.style.setProperty('--ws', W.split + '%'); $('wSplit').setAttribute('aria-valuenow', Math.round(W.split)); if (W.open) info(); }
  const setSplit = v => { W.split = Math.max(15, Math.min(80, v)); fold(); };
  $('wSplit').onpointerdown = e => { e.preventDefault(); $('wSplit').setPointerCapture(e.pointerId); $('wSplit').onpointermove = m => { const r = box.getBoundingClientRect(); setSplit((m.clientY - r.top) / r.height * 100); }; };
  $('wSplit').onpointerup = $('wSplit').onpointercancel = () => { $('wSplit').onpointermove = null; store.set('wsplit', W.split); };
  $('wSplit').onkeydown = e => { const d = { ArrowUp: -4, ArrowDown: 4 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); setSplit(W.split + d); store.set('wsplit', W.split); };

  // ---------- ДЭЛГЭРЭНГҮЙН ТООЦОО ----------
  // Нью-Йоркийн цаг: зун UTC-4, өвөл UTC-5 (3-р сарын 2 дахь Ням 02:00-аас 11-р сарын эхний Ням 02:00 хүртэл зун)
  const sunday = (y, m, n) => { const d = new Date(Date.UTC(y, m, 1)).getUTCDay(); return Date.UTC(y, m, 1 + (7 - d) % 7 + (n - 1) * 7); };
  const ny = t => { const y = new Date(t).getUTCFullYear(); return t - (t >= sunday(y, 2, 2) + 7 * HOUR && t < sunday(y, 10, 1) + 6 * HOUR ? 4 : 5) * HOUR; };
  const per = () => { const t = Laa.canon(S.tf); return t === 'W' || t === 'M' ? t : 'D'; };
  // Лаа аль өдөр (7 хоног, сар)-д хамаарах дугаар. Валютын өдөр Нью-Йоркийн 17:00-д солигдоно
  function unit(t, p, fx) {
    if (p === 'W') return Math.floor((t / DAY + 3) / 7);
    if (p === 'M') { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); }
    return Math.floor((fx ? ny(t) + 7 * HOUR : t) / DAY);
  }
  // Огноог n сараар ухраана: 3-р сарын 31-ээс нэг сар ухарвал 2-р сарын сүүлийн өдөр
  function back(t, n) { const d = new Date(t), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return +d; }

  // Зөвхөн харагдаж байгаа лаанууд: replay-д S.rp.k-аас цаашхыг огт уншихгүй
  function stats() {
    const now = !S.rp && S.now, B = S.bars; let n = S.rp ? S.rp.k : B.length; if (!n) return null;
    // Хаагдаагүй live лааг хамгийн сүүлд нь тооцно
    const extra = now && now.timestamp >= B[n - 1].timestamp ? now : null; if (extra && extra.timestamp === B[n - 1].timestamp) n--;
    const at = i => i < n ? B[i] : extra, N = n + (extra ? 1 : 0), last = at(N - 1), p = per(), k = kind(S.m, S.sym), fx = isIntraday() && (k === 'fx' || k === 'metal'), U = t => unit(t, p, fx);
    // Дугаар нь x-ээс хэтрээгүй сүүлийн лааны байр (хоёрчлон хайна). Байхгүй бол -1
    const find = x => { let a = 0, b = N; while (a < b) { const m = a + b >> 1; U(at(m).timestamp) <= x ? a = m + 1 : b = m; } return a - 1; };
    const end = U(last.timestamp), day0 = p === 'D' ? end * DAY : last.timestamp; // сүүлийн өдрийн огноо
    const chg = i => i < 0 ? null : (last.close / at(i).close - 1) * 100, since = (t, d = 0) => chg(find(U0(t) - d));
    const U0 = t => p === 'D' ? Math.floor(t / DAY) : U(t);  // хуанлийн огноог дугаар болгоно
    const prev = find(end - 1), y = new Date(day0).getUTCFullYear();
    const r = {
      p: last.close, chg: chg(prev), t: last.timestamp, day0, start: at(0).timestamp, per: p, n: N,
      perf: [['7 хоног', p === 'M' ? null : since(day0 - 7 * DAY)], ['1 сар', since(back(day0, 1))], ['3 сар', since(back(day0, 3))], ['6 сар', since(back(day0, 6))], ['Оны эхнээс', since(Date.UTC(y, 0, 1), 1)], ['1 жил', since(back(day0, 12))]],
    };
    // Сүүлийн өдрийн дээд, доод
    let lo = Infinity, hi = -Infinity; for (let i = prev + 1; i < N; i++) { lo = Math.min(lo, at(i).low); hi = Math.max(hi, at(i).high); } r.lo = lo; r.hi = hi;
    // Сүүлийн 1 жилийн дээд, доод. Мөн өдөр бүрийн хаалт, ширхэг
    const yr = find(U0(back(day0, 12))); r.short = yr < 0; let l = Infinity, h = -Infinity; const C = []; let u = null;
    for (let i = Math.max(0, yr + (r.short ? 0 : 1)); i < N; i++) {
      const b = at(i), x = U(b.timestamp); l = Math.min(l, b.low); h = Math.max(h, b.high);
      if (x !== u) { C.push({ c: b.close, v: b.volume, t: b.timestamp }); u = x; } else { const z = C.at(-1); z.c = b.close; z.v = z.v == null || b.volume == null ? null : z.v + b.volume; }
    }
    r.l52 = l; r.h52 = h; r.days = C;
    // Дундаж ширхэг: сүүлийн 20 дууссан өдөр. Live-ийн дуусаагүй өдрийг тооцохгүй
    const V = (extra || (S.m === 'crypto' && !S.rp && isIntraday()) ? C.slice(0, -1) : C).slice(-20); r.vn = V.length;
    r.vol = V.length && !(S.m === 'live' && S.sym.includes('/')) && V.every(x => x.v != null) && V.some(x => x.v > 0) ? V.reduce((a, x) => a + x.v, 0) / V.length : null;
    // Хэлбэлзэл: сүүлийн 60 өөрчлөлтийн стандарт хазайлт
    const R = C.slice(-61).map((x, i, a) => i ? Math.log(x.c / a[i - 1].c) : 0).slice(1), avg = R.reduce((a, x) => a + x, 0) / R.length;
    r.sd = R.length < 10 ? null : Math.sqrt(R.reduce((a, x) => a + (x - avg) ** 2, 0) / (R.length - 1)) * 100; r.rn = R.length;
    return r;
  }

  // ---------- ЗАХ НЭЭЛТТЭЙ ЭСЭХ ----------
  const OPEN = {
    crypto: () => true,
    // Валют: Ням 17:00-аас Баасан 17:00 хүртэл (Нью-Йорк)
    fx: t => { const d = new Date(ny(t)), w = d.getUTCDay(), h = d.getUTCHours(); return w > 0 && w < 5 || w === 0 && h >= 17 || w === 5 && h < 17; },
    // Хувьцаа: ажлын өдөр 9:30-аас 16:00 (Нью-Йорк)
    us: t => { const d = new Date(ny(t)), w = d.getUTCDay(), m = d.getUTCHours() * 60 + d.getUTCMinutes(); return w > 0 && w < 6 && m >= 570 && m < 960; },
  };
  OPEN.metal = OPEN.fx;
  const WD = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];
  function state() {
    const k = kind(S.m, S.sym), f = OPEN[k], t = Date.now(); if (S.rp) return 'Replay: энд байгаа бүх тоо зөвхөн нээгдсэн лаагаар бодогдоно.';
    if (k === 'crypto') return '<b class="up">Нээлттэй.</b> Крипто зах амардаггүй, өдөр шөнөгүй арилжаална.';
    if (k === 'mse') return 'МХБ-ийн арилжааны цагийг энэ сайт шалгадаггүй. Биржийн mse.mn сайтаас харна уу.';
    if (!f) return S.m === 'csv' ? '' : 'Энэ хэрэгслийн арилжааны цаг тодорхойгүй.';
    // Дараагийн өөрчлөлтийг 30 минутаар урагшлан хайна
    const o = f(t); let x = Math.ceil((t + 1) / 18e5) * 18e5; for (let i = 0; i < 400 && f(x) === o; i++) x += 18e5;
    const d = new Date(x + 8 * HOUR), when = `${WD[d.getUTCDay()]} гарагийн ${d.toISOString().slice(11, 16)}`;
    return `<b class="${o ? 'up' : 'dn'}">${k === 'us' ? 'АНУ-ын бирж' : k === 'metal' ? 'Алт, мөнгөний зах' : 'Валютын зах'} ${o ? 'нээлттэй' : 'хаалттай'}.</b> Улаанбаатарын цагаар ${when}-д ${o ? 'хаагдана' : 'нээгдэнэ'}. <span class="mute">Баярын өдрийг тооцоогүй${k === 'metal' ? ', ихэнх брокер өдөр бүр 1 цаг завсарладаг' : ''}.</span>`;
  }

  // ---------- ДЭЛГЭРЭНГҮЙГ ЗУРАХ ----------
  let loaded = null;                                          // аль хэрэгслийн лаа S.bars-д байгааг тэмдэглэнэ
  const fresh = () => loaded && loaded.b === S.bars && loaded.k === S.m + S.sym + S.tf;
  // Доод дээд хоёрын хооронд ханш хаана байгааг заасан зураас
  const range = (t, lo, hi, p, note = '') => { const f = v => fmt(S.m, S.sym, v), x = hi > lo ? Math.max(0, Math.min(100, (p - lo) / (hi - lo) * 100)) : 50; return `<div class="wrange"><div class="wrt"><span>${t}</span><span class="mute">${note}</span></div><div class="wbar" role="img" aria-label="Доод ${f(lo)}, дээд ${f(hi)}, одоо ${f(p)}"><i style="left:${x}%"></i></div><div class="wrt"><b>${f(lo)}</b><b>${f(hi)}</b></div></div>`; };
  const SOURCE = () => ({ mse: 'Монголын хөрөнгийн бирж (open.mse.mn), өдрийн ханш', world: 'Сайттай хамт ирсэн гадаад зах зээлийн өдрийн ханш', mt5: 'MT5 брокерын түүх', live: S.base ? 'MT5 брокерын түүх, цааш нь Twelve Data' : 'Twelve Data', crypto: 'Binance бирж', csv: 'Таны оруулсан файл' })[S.m];
  const big = v => v >= 1e9 ? num(v / 1e9, 2) + ' тэрбум' : v >= 1e6 ? num(v / 1e6, 2) + ' сая' : num(v, v >= 100 ? 0 : 2);
  let noteKey = '';
  function info() {
    const f = [S.m, S.sym], k = code(...f);
    $('wCode').textContent = short(f); $('wName').textContent = nameOf(f);
    // Тэмдэглэлийг зөвхөн хэрэгсэл солигдоход дахин уншина, бичиж байхад хөндөхгүй
    if (k !== noteKey) { noteKey = k; $('wNote').value = store.get('notes', {})[k] || ''; }
    if (!W.open || box.offsetParent === null) return;
    const r = fresh() ? stats() : null;
    if (!r) { $('wData').innerHTML = `<p class="mute">${S.bars.length ? 'Ачаалж байна' : 'Энэ хэрэгслийн лаа алга байна.'}</p>`; $('wState').innerHTML = ''; return; }
    const u = { D: 'өдөр', W: 'долоо хоног', M: 'сар' }[r.per], line = !!INDEX[S.m] && !Laa.meta()?.full, tick = S.m === 'mt5';
    const prev = { D: 'өмнөх арилжааны өдрөөс', W: 'өмнөх 7 хоногоос', M: 'өмнөх сараас' }[r.per], off = r.h52 > 0 ? (r.p / r.h52 - 1) * 100 : 0;
    $('wData').innerHTML = `<div class="wbig"><b>${fmt(...f, r.p)}</b> <span class="${cls(r.chg)}">${pct2(r.chg ?? NaN)}</span><small class="mute">${prev}, ${ymd(r.day0)}${{ D: '', W: '-нд эхэлсэн 7 хоног', M: '-нд эхэлсэн сар' }[r.per]}</small></div>`
      + (line ? '<p class="mute">Энэ хэрэгслийн зөвхөн хаалтын ханш байгаа тул өдрийн дээд, доод гарахгүй.</p>' : range({ D: 'Өдрийн хэлбэлзэл', W: '7 хоногийн хэлбэлзэл', M: 'Сарын хэлбэлзэл' }[r.per], r.lo, r.hi, r.p))
      + range(r.short ? `${ymd(r.start)}-аас хойш` : `52 долоо хоног${line ? ' (хаалтаар)' : ''}`, r.l52, r.h52, r.p, off < -.05 ? `дээдээс ${num(-off, 1)}% доогуур` : 'хамгийн дээддээ')
      + `<div class="wperf">${r.perf.map(([n, v]) => `<div><small>${n}</small><b class="${cls(v)}">${pct(v ?? NaN)}</b></div>`).join('')}</div>`
      + `<dl>${r.vol != null ? `<dt title="${tick ? 'Валют, алтны зах төвлөрсөн биржгүй тул MT5 үнэ хэдэн удаа өөрчлөгдсөнийг тоолдог' : ''}">${tick ? 'Үнийн өөрчлөлтийн тоо' : 'Дундаж арилжаа, ширхэг'}<small>сүүлийн ${r.vn} ${u}</small></dt><dd>${big(r.vol)}</dd>` : ''}
        <dt title="Сүүлийн ${r.rn} өөрчлөлтийн стандарт хазайлт">Ердийн хэлбэлзэл<small>нэг ${r.per === 'D' ? 'өдөрт' : r.per === 'W' ? '7 хоногт' : 'сард'} ихэвчлэн</small></dt><dd>${r.sd == null ? '–' : '±' + num(r.sd, 1) + '%'}</dd>
        <dt>Датаны хугацаа</dt><dd>${ymd(r.start)}<small>${ymd(r.t)}${r.per === 'D' ? ' хүртэл' : '-ны лаа хүртэл'}</small></dd></dl><p class="mute wsrc">Эх сурвалж: ${SOURCE()}.${r.per === 'D' ? '' : ` Тоонуудыг ${r.per === 'W' ? '7 хоногийн' : 'сарын'} лаагаар бодсон тул ойролцоо.`}</p>`;
    $('wState').innerHTML = state();
  }
  $('wNote').oninput = e => { const n = store.get('notes', {}); if (e.target.value.trim()) n[noteKey] = e.target.value; else delete n[noteKey]; store.set('notes', n); };

  // Нээсэн хэрэгслийн сүүлийн ханшийг санана: дараа нь жагсаалтад хүсэлтгүйгээр харуулна
  function remember() {
    if (S.rp || INDEX[S.m] && S.m !== 'mt5' || !fresh()) return;
    const r = stats(); if (!r) return;
    const L = r.per === 'D' ? r.days.slice(-30).map(x => +x.c.toPrecision(8)) : null, k = code(S.m, S.sym);
    cache[k] = { p: r.p, c: r.per === 'D' ? r.chg : null, t: r.t, ...(L && { s: L }) };
    store.set('wq', cache);
  }

  // ---------- ҮЙЛ ЯВДАЛ ----------
  let timer = 0;
  // Live ханш секундэд олон удаа ирдэг тул 0.4 секундэд нэг л удаа зурна
  const soon = () => { timer ||= setTimeout(() => { timer = 0; if (box.offsetParent) { info(); paintRows(); } }, 400); };
  on('ready', () => { fold(); render(); });
  on('bars', () => { loaded = { b: S.bars, k: S.m + S.sym + S.tf }; remember(); if (W.add) info(); else { const t = $('wList').scrollTop; render(); $('wList').scrollTop = t; info(); } });
  on('quote', q => {
    if (q?.live && fresh() && S.m === 'crypto') { const c = coins.get(S.sym); if (c) c.p = q.price; }
    if (fresh()) { if (!q?.live) remember(); soon(); } else { info(); paintRows(); } // шинэ хэрэгсэл ачаалж эхлэхэд хуучин тоог шууд арилгана
  });
  on('replay', () => { info(); render(); });
  on('panel', p => { if (p === 'watch') requestAnimationFrame(() => { render(); info(); }); });
  // Replay-д лаа урагшлахад тусдаа үйл явдал гардаггүй тул доод мөрийн огноо солигдохыг ажиглана
  new MutationObserver(() => { if (S.rp && box.offsetParent) info(); }).observe($('rpInfo'), { childList: true });
  // Утсан дээр жагсаалтын таб нээгдэхэд
  $('mnav').addEventListener('click', e => { if (e.target.dataset.t === 'watch') { render(); info(); } });
  // Самбар харагдаж байхад л: крипто ханш, зах нээлттэй эсэх
  setInterval(() => { if (!visible()) return; poll(); if (W.open && fresh()) { const h = state(); if ($('wState').innerHTML !== h) $('wState').innerHTML = h; } }, 5000);
  document.addEventListener('visibilitychange', poll);
})();
