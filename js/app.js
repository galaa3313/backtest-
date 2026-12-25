/* ДЭЛГЭЦИЙН ЛОГИК: график, стратеги бүтээгч, дүн, дасгалын горим */
(() => {
  'use strict';
  // МХБ-ийн дата байхгүй хувилбарт (нээлттэй репо) хоосон жагсаалт ашиглана
  window.MSE_INDEX ||= { updated: 0, list: [] };
  // ---------- ТУСЛАХ ФУНЦУУД ----------
  const $ = id => document.getElementById(id);
  // Гаднаас орж ирсэн нэрийг HTML болгохоос өмнө аюулгүй болгоно
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  // Хөтчийн санах ой (хориглосон горимд алдаа өгдөг тул хамгаална)
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('laa.' + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('laa.' + k, JSON.stringify(v)); } catch { /* хадгалах боломжгүй */ } },
  };
  // Тоог мянгатын таслалтай, тохирох нарийвчлалтай бичнэ
  const num = (v, d) => v == null || isNaN(v) ? '–' : v === Infinity ? '∞' : v.toLocaleString('en-US', { minimumFractionDigits: d ?? 0, maximumFractionDigits: d ?? 2 });
  const price = v => num(v, digits(v));
  // MT5 хэрэгсэлд брокерын орон (EURUSD = 5), API-ийн валютад 5 эсвэл 3 орон (иен), бусдад үнийн хэмжээгээр
  const digits = v => S.m === 'mt5' && meta()?.d != null ? meta().d : (S.m === 'live' && S.sym.includes('/')) || (S.m === 'world' && meta()?.k === 'fx') || S.sym === 'EURUSDT' ? (v >= 500 ? 2 : v >= 20 ? 3 : 5) : v >= 1000 ? 0 : v >= 10 ? 2 : v >= 1 ? 3 : 5;
  // Хувийг тэмдэгтэй нь бичнэ: +12.3%
  const pct = v => isNaN(v) || v == null ? '–' : (v > 0 ? '+' : '') + num(v, Math.abs(v) >= 1000 ? 0 : 1) + '%';
  const pct2 = v => isNaN(v) || v == null ? '–' : (v > 0 ? '+' : '') + num(v, 2) + '%';   // ханшийн өөрчлөлтийг 2 орноор
  const cls = v => v > 0 ? 'up' : v < 0 ? 'dn' : '';
  // Өдөр доторх лаанд огноо, цаг хоёул Улаанбаатарынх (+8 цаг) байна
  const date = ts => { const i = isIntraday(), s = new Date(ts + (i ? 288e5 : 0)).toISOString(); return s.slice(0, 10) + (i ? ' ' + s.slice(11, 16) : ''); };
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const clone = o => JSON.parse(JSON.stringify(o));

  // Асуух цонх: хөтчийн prompt/confirm зарим орчинд хаалттай тул өөрийн цонхоор орлуулна.
  // value өгвөл бичвэр асууж түүнийг буцаана, өгөхгүй бол зөвшөөрсөн эсэхийг (true/false) буцаана
  function ask(title, ok, value) {
    return new Promise(done => {
      const d = $('askDlg'), i = $('askIn'), text = value !== undefined; let res = text ? '' : false;
      $('askT').textContent = title; $('askOk').textContent = ok; i.hidden = !text; i.value = value || '';
      const yes = () => { res = text ? i.value.trim() : true; d.close(); };
      $('askOk').onclick = yes; $('askNo').onclick = () => d.close();
      i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); yes(); } }; // Enter = зөвшөөрөх
      d.onclose = () => done(res); d.showModal(); if (text) i.select();
    });
  }

  // Хэсгүүд хоорондоо мэдээлэл дамжуулах энгийн суваг: bars, quote, theme, replay, panel
  const subs = {};
  const on = (ev, f) => (subs[ev] ||= []).push(f);
  const emit = (ev, x) => { for (const f of subs[ev] || []) try { f(x); } catch (e) { console.error(e); } };   // нэг хэсгийн алдаа бусдыг зогсоохгүй

  // ---------- ТӨЛӨВ (програмын одоогийн байдал) ----------
  const TFS = {
    mse: [['D', 'Өдөр', 'day', 1], ['W', '7 хоног', 'week', 1], ['M', 'Сар', 'month', 1]],
    world: [['D', 'Өдөр', 'day', 1], ['W', '7 хоног', 'week', 1], ['M', 'Сар', 'month', 1]],
    mt5: [['15m', '15м', 'minute', 15], ['1h', '1ц', 'hour', 1], ['4h', '4ц', 'hour', 4], ['D', 'Өдөр', 'day', 1], ['W', '7 хоног', 'week', 1], ['M', 'Сар', 'month', 1]],
    live: [['5min', '5м', 'minute', 5], ['15min', '15м', 'minute', 15], ['1h', '1ц', 'hour', 1], ['4h', '4ц', 'hour', 4], ['1day', 'Өдөр', 'day', 1], ['1week', '7 хон', 'week', 1]],
    csv: [['D', 'Файлаар', 'day', 1], ['W', '7 хоног', 'week', 1], ['M', 'Сар', 'month', 1]],
    crypto: [['5m', '5м', 'minute', 5], ['15m', '15м', 'minute', 15], ['1h', '1ц', 'hour', 1], ['4h', '4ц', 'hour', 4], ['1d', 'Өдөр', 'day', 1], ['1w', '7 хон', 'week', 1]],
  };
  // Ижил хугацааг эх сурвалж бүр өөрөөр нэрлэдэг ("D", "1d", "1day"). Нэг нэршилд буулгаж, зах зээл солиход хугацаа хэвээр үлдэнэ
  const canon = t => ({ '5min': '5m', '15min': '15m', '1d': 'D', '1day': 'D', '1w': 'W', '1week': 'W' })[t] || t;
  const matchTf = m => (TFS[m].find(t => canon(t[0]) === S.want) || TFS[m].find(t => canon(t[0]) === 'D'))[0];
  // Зах зээл бүрийн анхны тохиргоо. Шимтгэл, зөрүү нь ТААМАГ тул хэрэглэгч өөрийнхөөрөө солино
  const CFG = {
    mse: { cap: 10000000, pos: 100, fee: 0.5, slip: 0.3, volcap: 20, int: 1, short: 0, cur: '₮' },
    crypto: { cap: 10000, pos: 100, fee: 0.1, slip: 0.05, volcap: 0, int: 0, short: 0, cur: '$' },
    world: { cap: 10000, pos: 100, fee: 0.1, slip: 0.05, volcap: 0, int: 0, short: 0, cur: '$' },
    mt5: { cap: 10000, pos: 100, fee: 0.005, slip: 0.005, volcap: 0, int: 0, short: 0, cur: '$' },
    live: { cap: 10000, pos: 100, fee: 0.1, slip: 0.05, volcap: 0, int: 0, short: 0, cur: '$' },
    livefx: { cap: 10000, pos: 100, fee: 0.005, slip: 0.005, volcap: 0, int: 0, short: 0, cur: '$' },
    csv: { cap: 10000, pos: 100, fee: 0.05, slip: 0.02, volcap: 0, int: 0, short: 0, cur: '' },
  };
  // Хадгалсан утга эвдэрсэн байж болно: зөвхөн зөв бүтэцтэйг нь авна
  const goodFavs = L => Array.isArray(L) && (!L.length || L.some(f => Array.isArray(f))) ? L.filter(f => Array.isArray(f) && TFS[f[0]] && typeof f[1] === 'string') : null;
  const goodStrat = t => t && [t.entry, t.exit].every(g => Array.isArray(g?.rules) && g.rules.every(o => o && [o.l, o.r].every(x => !x || x.t === 'num' || Ind.OPS[x.t]) && o.l));
  const mineList = () => { const L = store.get('mine', []); return Array.isArray(L) ? L.filter(goodStrat) : []; };
  const S = {
    m: 'mse', sym: 'APU', tf: 'D', ...store.get('last', {}),  // сүүлд үзсэн хувьцаа
    bars: [], res: null, rtab: 'sum', rp: null,
    test: false, panel: '',                                   // test = стратегийн туршилт нээлттэй эсэх. Анхнаасаа хаалттай, график цэвэр
    strat: goodStrat(store.get('strat', null)) ? store.get('strat', null) : clone(STRATS[0]),
    cfg: {}, from: '', to: '', seq: 0, sel: null,
    mt: store.get('mt', []),                                  // энэ төхөөрөмжид MT5-ын урт түүх нь байгаа хэрэгслүүд
    want: store.get('want', 'D'),                             // хэрэглэгчийн хамгийн сүүлд сонгосон хугацаа
    favs: goodFavs(store.get('favs', null)) || [['mse', 'APU'], ['crypto', 'BTCUSDT'], ['live', 'XAU/USD'], ['live', 'EUR/USD'], ['live', 'GBP/USD']],
  };
  // Шууд API дээр валют, хувьцааны зардал өөр тул тохиргоог нь тусад нь хадгална
  const cfgKey = () => S.m === 'live' && S.sym.includes('/') && !/^(BTC|ETH|SOL|XRP|BNB)/.test(S.sym) ? 'livefx' : S.m;
  const cfg = () => S.cfg[cfgKey()] ||= { ...CFG[cfgKey()], ...store.get('cfg.' + cfgKey(), {}) };
  const isIntraday = () => S.m === 'crypto' || S.m === 'mt5' ? /[mh]$/.test(S.tf) : S.m === 'live' ? /min|h$/.test(S.tf) : S.m === 'csv' && S.tf === 'D' && S.bars.length > 1 && S.bars[1].timestamp - S.bars[0].timestamp < 72e6;
  // Багцалсан жагсаалттай зах зээл: МХБ ба гадаад
  const INDEX = { mse: MSE_INDEX, world: WORLD_INDEX, mt5: window.MT5_INDEX || { updated: 0, list: [] } };
  const meta = () => INDEX[S.m]?.list.find(x => x.s === S.sym);
  const symName = () => INDEX[S.m] ? meta()?.n || '' : S.m === 'live' ? LIVE.flatMap(g => g[1]).find(x => x[0] === S.sym)?.[1] || '' : S.m === 'crypto' ? Data.CRYPTO.find(x => x[0] === S.sym)?.[1] || 'Binance' : 'Миний файл';

  // ---------- ГРАФИК ----------
  // Графикийн сангийн үгсийг монголоор бүртгэнэ
  klinecharts.registerLocale('mn', { time: 'Огноо: ', open: 'Нээлт: ', high: 'Дээд: ', low: 'Доод: ', close: 'Хаалт: ', volume: 'Ширхэг: ', change: 'Өөрчлөлт: ', turnover: 'Дүн: ', second: 'сек', minute: 'мин', hour: 'цаг', day: 'өдөр', week: '7 хоног', month: 'сар', year: 'жил' });

  // Стратегийн шугамуудыг зурах ерөнхий индикатор (хэсэг бүрд нэг)
  for (const p of ['main', 'rsi', 'macd', 'stoch', 'chg', 'vol']) klinecharts.registerIndicator({
    name: 'STR_' + p, shortName: 'Стратеги', figures: [],
    // Бэлэн тооцсон цувааг графикийн лаатай тааруулж өгнө
    calc: (list, ind) => list.map((_, i) => { const o = {}; for (const f of ind.figures) { const v = ind.extendData?.[f.key]?.[i]; if (v != null && !isNaN(v)) o[f.key] = v; } return o; }),
  });

  // Арилжааны тэмдэг: авсан цэгт дээш, зарсан цэгт доош гурвалжин
  klinecharts.registerIndicator({
    name: 'TRADES', shortName: '', styles: { tooltip: { showRule: 'none' } }, figures: [], zLevel: 10, calc: l => l.map(() => ({})),
    draw: ({ ctx, chart, indicator, xAxis, yAxis }) => {
      const { from, to } = chart.getVisibleRange(), up = css('--up'), dn = css('--dn');
      ctx.save(); ctx.lineWidth = 1; ctx.font = '600 11px Onest,sans-serif'; ctx.textAlign = 'center';
      // Нэг гурвалжин зурна: dir=1 дээш (авах), -1 доош (зарах)
      const tri = (i, dir, txt) => {
        const b = S.bars[i]; if (!b || i < from - 1 || i > to + 1) return;
        const x = xAxis.convertToPixel(i), y = yAxis.convertToPixel(dir > 0 ? b.low : b.high) + dir * 7;
        ctx.fillStyle = dir > 0 ? up : dn; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 6, y + dir * 10); ctx.lineTo(x + 6, y + dir * 10); ctx.fill();
        if (txt) ctx.fillText(txt, x, y + (dir > 0 ? 22 : -14));
      };
      const zoomed = to - from < 260;                        // хэт олон лаа харагдаж байвал бичвэрийг нууна
      for (const t of indicator.extendData || []) {
        const j = t.j ?? S.res?.e; if (j < from || t.i > to) continue;
        // Авсан ба зарсан цэгийг холбосон тасархай шугам
        ctx.strokeStyle = t.pnl > 0 ? up : dn; ctx.setLineDash([4, 3]); ctx.beginPath();
        ctx.moveTo(xAxis.convertToPixel(t.i), yAxis.convertToPixel(t.px)); ctx.lineTo(xAxis.convertToPixel(j), yAxis.convertToPixel(t.xpx)); ctx.stroke(); ctx.setLineDash([]);
        tri(t.i, t.dir, ''); if (t.j != null) tri(t.j, -t.dir, zoomed ? pct(t.pct) : '');
      }
      ctx.restore(); return true;
    },
  });

  const chart = klinecharts.init('chart', { locale: 'mn', timezone: 'Asia/Ulaanbaatar' });
  let pushBar = null;                                        // дасгалын горимд шинэ лаа нэмэх функц
  chart.setDataLoader({
    // График дата асуухад бэлэн массивыг өгнө (дасгалд зөвхөн нээгдсэн хэсгийг)
    getBars: ({ callback }) => callback(S.rp ? S.bars.slice(0, S.rp.k) : S.bars, false),
    subscribeBar: ({ callback }) => { pushBar = callback; },
    unsubscribeBar: () => { pushBar = null; },
  });

  // Өнгөний горимыг графикт хэрэглэнэ
  // ch = будах график. Хуваасан дэлгэцийн жижиг графикууд ч мөн ижил загвартай
  function paint(ch = chart) {
    const c = n => css(n), txt = { color: c('--mute'), family: 'Onest,sans-serif' };
    const bar = { upColor: c('--up'), downColor: c('--dn'), noChangeColor: c('--mute'), upBorderColor: c('--up'), downBorderColor: c('--dn'), noChangeBorderColor: c('--mute'), upWickColor: c('--up'), downWickColor: c('--dn'), noChangeWickColor: c('--mute') };
    const full = !INDEX[S.m] || meta()?.full, type = full ? store.get('ctype', 'candle_solid') : 'area'; // зөвхөн хаалттай бол шугамаар
    const phone = innerWidth < 900;
    // Индикаторын нэрийн хажуудах товчнууд: тохируулах, арилгах
    const feat = (id, code, size) => ({ id, position: 'middle', type: 'icon_font', content: { family: 'Onest,Segoe UI Symbol,sans-serif', code }, size, color: c('--mute'), activeColor: c('--dn'), backgroundColor: 'transparent', activeBackgroundColor: c('--field'), borderRadius: 4, marginLeft: 4, marginTop: 1, marginRight: 0, marginBottom: 0, paddingLeft: 5, paddingRight: 5, paddingTop: 1, paddingBottom: 1 });
    ch.setStyles({
      grid: { horizontal: { color: c('--line'), style: 'solid', size: .5 }, vertical: { show: false } },
      candle: { type, bar, area: { lineColor: c('--blue'), lineSize: 2, value: 'close', backgroundColor: [{ offset: 0, color: c('--blue') + '05' }, { offset: 1, color: c('--blue') + '30' }], point: { color: c('--blue'), rippleColor: c('--blue') + '40' } },
        priceMark: { high: { color: c('--mute') }, low: { color: c('--mute') }, last: { upColor: c('--up'), downColor: c('--dn'), noChangeColor: c('--mute'), text: { family: 'Onest,sans-serif' } } },
        tooltip: { showRule: phone ? 'follow_cross' : 'always', offsetTop: 26, title: { show: false }, legend: { ...txt, size: 12 } } },
      indicator: { tooltip: { showRule: 'always', features: [feat('off', '×', 17)], title: { ...txt, size: 12 }, legend: { ...txt, size: 12 } }, bars: [{ upColor: c('--up') + '80', downColor: c('--dn') + '80', noChangeColor: c('--mute') }], lastValueMark: { show: false } },
      xAxis: { axisLine: { color: c('--line') }, tickLine: { show: false }, tickText: txt },
      yAxis: { axisLine: { show: false }, tickLine: { show: false }, tickText: txt },
      separator: { color: c('--line') },
      crosshair: { horizontal: { line: { color: c('--mute') }, text: { backgroundColor: c('--mute'), borderColor: c('--mute'), color: c('--pane') } }, vertical: { line: { color: c('--mute') }, text: { backgroundColor: c('--mute'), borderColor: c('--mute'), color: c('--pane') } } },
      overlay: { line: { color: c('--blue'), size: 1.5 }, point: { color: c('--blue'), borderColor: c('--blue') + '55', activeColor: c('--blue'), activeBorderColor: c('--blue') + '55' }, polygon: { color: c('--blue') + '22', borderColor: c('--blue') }, text: { color: c('--on'), backgroundColor: c('--blue'), family: 'Onest,sans-serif' } },
    });
  }

  // Нэг хэрэгсэл, нэг хугацааны лааг авна. Ойрхон давтаж асуувал санаснаа өгч, API-ийн эрхийг хэмнэнэ
  const memo = new Map();
  function fetchBars(m, sym, tf, age = 55e3) {
    const id = [m, sym, tf].join('|'), c = memo.get(id); if (c && Date.now() - c.t < age) return c.p.then(r => ({ ...r, bars: r.bars.slice() }));
    const p = (async () => {
      if (m === 'mse') return { bars: Data.group(await Data.mse(sym), tf) };
      if (m === 'world') return { bars: Data.group(await Data.world(sym), tf) };
      if (m === 'mt5') return { bars: await Data.mt5(sym, tf) };
      if (m === 'live') return Data.live(sym, tf, store.get('tdkey', ''));
      if (m === 'crypto') return Data.crypto(sym, tf);
      const f = await Data.files.get(sym); if (!f) throw new Error('Файл олдсонгүй. Дахин оруулна уу.'); return { bars: Data.group(f, tf) };
    })();
    memo.set(id, { t: Date.now(), p }); if (memo.size > 24) memo.delete(memo.keys().next().value);
    p.catch(() => memo.delete(id)); return p.then(r => ({ ...r, bars: r.bars.slice() }));
  }
  // ---------- ЖИНХЭНЭ ЦАГ ----------
  // Өдрийн лааны шошгыг жинхэнэ эхлэх цаг болгох зөрүү (times.js). Хэрэгсэл бүрд нэг удаа олно
  const zone = { id: '', off: null };
  const offOf = () => { if (zone.id !== S.m + S.sym) { zone.id = S.m + S.sym; zone.off = S.m === 'mt5' ? (z => t => -Data.brokerShift(t, z))(meta()?.z) : S.m === 'live' ? null : () => 0; } return zone.off; };
  const real = (t, tf = S.barsTf) => Times.isDay(tf) ? t + (offOf()?.(t) || 0) : t;
  // Датагаа авмагц зөрүүг тогтооно: MT5 бол яг мэдэгдэнэ, бусдад өдөр ба цагийн лааг тулгаж олно
  function learn(r, tf, other, otherTf) {
    if (offOf()) return; let f = null;
    if (r.z != null) f = t => -Data.brokerShift(t, r.z);
    else if (other?.length && r.bars.length && Times.isDay(tf) !== Times.isDay(otherTf)) f = Times.isDay(tf) ? Times.calib(r.bars, other) : Times.calib(other, r.bars);
    if (!f) return; zone.off = f; return f;
  }
  // Replay-ийн одоогийн мөч: сүүлийн нээгдсэн лаа хаагдсан жинхэнэ цаг
  const now = () => { const r = S.rp, n = S.bars[r.k]; return r.part ? r.part.at : n ? real(n.timestamp) : real(S.bars.at(-1).timestamp) + Times.len(S.barsTf); };

  // Сонгосон хувьцааг ачаалж бүх дэлгэцийг шинэчилнэ
  async function load() {
    stopLive();
    const seq = ++S.seq;                                     // хурдан сольсон үед хуучин хариуг хаяна
    // Replay дунд зөвхөн лааны хугацаа солигдвол данс, арилжаа, бөглөж байсан захиалгатайгаа тэр мөчөөсөө үргэлжилнэ (keep)
    const rp = S.rp; let keep = rp && S.loaded === S.m + S.sym && S.bars.length ? now() : 0;
    const old = keep ? { bars: S.bars, tf: S.barsTf, win: S.win, known: !!offOf(), k: rp.k, part: rp.part, ...Laa.trade.freeze() } : null;
    // Шинэ хугацаагаар үргэлжлүүлэх боломжгүй бол хуучин график руугаа юу ч алдалгүй буцна
    const back = msg => { S.tf = S.barsTf = old.tf; S.win = old.win; S.bars = old.bars; S.res = null; show(); renderTop(); startReplay(old.k, old); if (old.part) { S.bars[old.part.i] = old.part.now; S.rp.part = old.part; chart.resetData(); rpInfo(); } emit('bars'); notice(msg); };
    // Хугацаа солих зуур хуваасан цонхнууд хэвээр зогсоно (swap)
    S.swap = !!keep; if (rp) endReplay(false);
    pickReplay(false);
    if (!TFS[S.m].some(t => t[0] === S.tf)) S.tf = matchTf(S.m);
    tryAt = 0; renderTop(); notice('Датаг ачаалж байна'); $('older').hidden = true;
    try {
      const got = await fetchBars(S.m, S.sym, S.tf, keep ? 18e5 : 55e3); let bars = got.bars;
      if (S.m === 'live') { S.tdLast = got.last; S.base = got.base; S.note = got.note; }
      if (seq !== S.seq) return;
      if (!bars.length) throw new Error('Дата хоосон байна.');
      if (keep) {
        const src = old.bars.slice(0, old.k), f = learn(got, S.tf, src, old.tf);
        // Зөрүү дөнгөж тодорхой болсон бол өмнөх тэмдэглэсэн цагуудыг жинхэнэ цаг руу шилжүүлнэ
        if (f && !old.known && Times.isDay(old.tf)) { keep += f(keep); old.maxAt += f(old.maxAt); for (const x of old.recs) for (const k of ['at', 'at1', 't0', 't1']) if (x[k]) x[k] += f(x[k]); }
        // Нарийн лааны түүх тэр үе хүртэл хүрэхгүй бол тухайн үеийн хэсгийг тусад нь татна
        got.win = false;
        if (Times.count(bars.length, i => real(bars[i].timestamp, S.tf) < keep) < 60 && !Times.isDay(S.tf)) { const w = await Data.around(S.m, S.sym, S.tf, keep, store.get('tdkey', '')); if (seq !== S.seq) return; if (w.length) { bars = w; got.win = true; } }
      } else learn(got, S.tf);
      S.stale = got.stale ? [got.stale, got.why] : null; S.win = !!got.win; S.bars = bars; S.barsTf = S.tf; S.loaded = S.m + S.sym;
      store.set('last', { m: S.m, sym: S.sym, tf: S.tf });
    } catch (e) {
      if (seq !== S.seq) return;
      if (old) return back(e.message);
      S.bars = []; S.res = null; show(); clearStrat(); renderTop(); renderResults(); notice(e.message);
      // Хоосон графикийн голд шалтгаан, дараагийн алхмыг харуулна
      const need = S.m === 'live' && !window.claude && !store.get('tdkey', ''), b = document.createElement('button');
      b.className = 'main'; b.textContent = need ? 'Түлхүүр оруулах' : 'Дахин оролдох';
      b.onclick = () => { if (!need) return load(); $('symBtn').click(); mkt = 'live'; renderList(); };
      $('notice').classList.add('big'); $('notice').append(b); return;
    }
    if (keep) {
      // Одоогийн мөчид хаагдсан лаанууд ба дутуу лаа. Дутуу лааны үлдсэн хэсэг нь дараагийн алхамд нээгдэнэ
      const op = old.part, src = [...old.bars.slice(0, op ? op.i : old.k), ...(op ? [op.now] : [])], from = t => real(t, old.tf), c = Times.cut(S.bars, S.tf, t => real(t), keep, src, old.tf, from);
      let k = c.k, part = null;
      if (c.part) {
        const b = S.bars[k], end = S.bars[k + 1] ? real(S.bars[k + 1].timestamp) : real(b.timestamp) + Times.len(S.tf), R = [...(op?.rest ? [op.rest] : []), ...old.bars.slice(old.k)].filter(x => from(x.timestamp) < end);
        part = { i: k, at: keep, full: b, now: c.part, rest: R.length ? { ...Times.mix(R, b.timestamp), at: end } : null }; k++;
      }
      if (k < 30) return back('Энэ хугацаанд тэр өдрөөс өмнөх түүх хүрэлцэхгүй тул replay хэвээр үлдлээ.');
      if (part) { S.bars = S.bars.slice(); S.bars[part.i] = part.now; }
      S.res = null; show(); renderTop(); startReplay(k, old, part); emit('bars'); return;
    }
    show(); renderTop(); runTest(); emit('bars'); startLive(); olderBar();
    // Датаны чанарын анхааруулга
    const m = meta();
    notice(S.stale ? `Эх сурвалжтай холбогдсонгүй. Хадгалсан ханшийг ${date(S.stale[0]).slice(0, 10)} хүртэл харуулж байна.` : m && !m.full && S.m === 'world' ? 'Энэ хэрэгслийн өдөрт нэг л ханш байна (нээлт, дээд, доодгүй).' : m && !m.full ? 'Энэ хувьцааны зөвхөн хаалтын ханш байна (ширхэг, өдрийн дээд доодгүй). Бүтэн датаг татах заавар README файлд бий.'
      : m?.bad ? 'Энэ хувьцааны түүхэнд учир нь тодорхойгүй том үсрэлт бий. Тестийн дүнд бүү найд.' : '');
  }
  // ---------- БОДИТ ЦАГИЙН КРИПТО ----------
  let liveOff = null;                                        // холболт таслах функц
  function stopLive() { liveOff?.(); liveOff = null; S.now = null; S.on = false; }
  function startLive() {
    stopLive();
    if (S.m !== 'crypto' || S.rp || window.claude) return;
    liveOff = Data.stream(S.sym, S.tf, (bar, closed) => {
      const last = S.bars.at(-1); if (!last || bar.timestamp < last.timestamp) return;
      S.now = bar; pushBar?.(bar); renderQuote();            // хаагдаагүй лаа зөвхөн зурагдана, тестэд орохгүй
      if (closed && bar.timestamp > last.timestamp) {        // лаа хаагдмагц түүхэнд нэмж, тестийг шинэчилнэ
        S.bars.push(bar);
        if (S.rtab === 'sum' || S.rtab === 'trades') runTest();
      }
    }, on => { S.on = on; renderQuote(); });
  }
  const notice = t => { $('notice').classList.remove('big'); $('notice').textContent = t; $('notice').hidden = !t; };
  // Шууд API: хэдэн оноос хойших түүх байгааг хэлж, хуучныг нь нэмж татах товч гаргана
  function olderBar(msg = '') {
    const el = $('older'); el.hidden = S.m !== 'live' || !!S.rp || !S.bars.length; if (el.hidden) return;
    if (S.base) { el.innerHTML = `<span>${date(S.bars[0].timestamp).slice(0, 10)}-аас хойш${S.note ? '. ' + esc(S.note) : ''}</span>`; return; }
    el.innerHTML = `<span>${msg || `${date(S.bars[0].timestamp).slice(0, 10)}-аас хойш, ${num(S.bars.length, 0)} лаа`}</span>${S.tdLast ? '' : '<button class="ghost" id="olderGo">Хуучин түүх нэмэх</button>'}`;
    if ($('olderGo')) $('olderGo').onclick = async () => {
      const seq = S.seq, sym = S.sym, tf = S.tf; $('olderGo').disabled = true;
      try {
        // 6 хүсэлт: минутын 8 эрхээс 2-ыг нь өөр хэрэгсэл нээхэд үлдээнэ
        const r = await Data.older(sym, tf, store.get('tdkey', ''), 6, (i, n) => { if (seq === S.seq) $('olderGo').textContent = `Татаж байна ${i} / ${n}`; });
        if (seq !== S.seq || S.rp) return;                    // энэ хооронд өөр хэрэгсэл нээсэн бол дэлгэцийг өөрчлөхгүй
        S.bars = r.bars; S.tdLast = r.last; show(); renderTop(); runTest(); emit('bars');
        olderBar(r.limit ? 'Минутын хязгаарт хүрлээ. Нэг минутын дараа үргэлжлүүлнэ үү' : r.last ? 'Түүхийн эхэнд хүрлээ: ' + date(r.bars[0].timestamp).slice(0, 10) : '');
      } catch (e) { if (seq === S.seq) olderBar(esc(e.message)); }
    };
  }

  // ---------- ЭХ СУРВАЛЖ СОНГОХ ----------
  // Хэрэгслийг хаанаас авахыг программ өөрөө шийднэ: шууд API боломжгүй бол MT5, эсвэл багцалсан дата
  const has = (m, s) => INDEX[m].list.some(x => x.s === s);
  // Түлхүүргүй хүнд алт, еврог Binance-ийн нээлттэй ханшаар лаатай харуулна (яг ижил биш, ойролцоо ханш)
  const NEAR = { 'XAU/USD': ['PAXGUSDT'], 'EUR/USD': ['EURUSDT'] };
  function route(m, s) {
    if (m === 'live' && (window.claude || !store.get('tdkey', ''))) { const c = s.replace('/', ''); return S.mt.includes(c) ? [m, s] : has('mt5', c) ? ['mt5', c] : NEAR[s] && !window.claude ? ['crypto', NEAR[s][0]] : has('world', c) ? ['world', c] : window.claude ? null : [m, s]; }
    if (m === 'crypto' && window.claude) return has('world', s) ? ['world', s] : null;
    return m in INDEX && !has(m, s) ? null : [m, s];
  }
  // ---------- АВТОМАТ ШИНЭЧЛЭЛТ: шинэ лаа хаагдмагц өөрөө татна ----------
  let tryAt = 0;
  async function refresh() {
    if (S.m !== 'live' || S.rp || document.hidden || !S.bars.length || Date.now() < tryAt) return;
    const step = Data.STEP[S.tf], last = S.bars.at(-1).timestamp;
    if (Date.now() < last + 2 * step + 8000) return;         // дараагийн лаа хаагдаагүй байна
    tryAt = Date.now() + Math.min(step, 36e5);                // зах хаалттай үед эрхээ дэмий үрэхгүй
    const seq = S.seq, r = await Data.live(S.sym, S.tf, store.get('tdkey', '')).catch(() => null);
    if (!r || seq !== S.seq || S.rp) return;
    const add = r.bars.filter(b => b.timestamp > last); if (!r.stale && S.stale) { S.stale = null; notice(''); } if (!add.length) return;
    tryAt = 0;
    for (const b of add) { S.bars.push(b); pushBar?.(b); }    // графикийн байрлалыг хөдөлгөхгүйгээр араас нь залгана
    renderQuote(); if (S.rtab === 'sum' || S.rtab === 'trades') runTest();
  }
  setInterval(refresh, 15000);
  document.addEventListener('visibilitychange', refresh);     // өөр цонхноос буцаж ирэхэд шууд шалгана

  // Лааг графикт гаргана
  function show() {
    const t = TFS[S.m].find(x => x[0] === S.tf), last = S.bars.at(-1)?.close || 1;
    let span = [t[2], t[3]];
    if (S.m === 'csv' && isIntraday()) span = ['minute', Math.max(1, Math.round((S.bars[1].timestamp - S.bars[0].timestamp) / 6e4))];
    paint();
    chart.setSymbol({ ticker: S.sym, pricePrecision: digits(last), volumePrecision: S.m === 'crypto' ? 2 : 0 });
    chart.setPeriod({ type: span[0], span: span[1] });
    chart.resetData();                                       // getBars-ийг дахин дуудуулна
  }

  // ---------- ТЕСТ АЖИЛЛУУЛАХ ----------
  function COLORS() { return [css('--blue'), css('--gold'), '#a05bd6', '#1aa6b8', '#d9628f', '#7a8b3c']; }
  function clearStrat() {
    for (const p of ['main', 'rsi', 'macd', 'stoch', 'chg', 'vol']) chart.removeIndicator({ name: 'STR_' + p });
    chart.removeIndicator({ name: 'TRADES' });
  }
  // 2012 оны 7-р сараас өмнөх МХБ-ийн ханш замбараагүй үсэрдэг тул тест анхнаасаа энэ өдрөөс эхэлнэ.
  // Хэрэглэгч огноо сонгосон, эсвэл "хуучин түүх" сонголтыг асаасан бол түүнийг нь дагана
  const SAFE = Date.UTC(2012, 6, 2);
  const fromTs = m => S.from ? Date.parse(S.from) : m === 'mse' && !cfg().old ? SAFE : 0;
  const testCfg = () => ({ ...cfg(), short: S.m === 'mse' ? 0 : cfg().short, from: fromTs(S.m), fresh: S.m === 'mse' && !cfg().old ? SAFE : 0, to: S.to ? Date.parse(S.to) + 864e5 - 1 : 0 });
  // Тестийг дахин ажиллуулж, графикийн тэмдэг ба дүнг шинэчилнэ
  function runTest() {
    if (!S.bars.length || S.rp || !S.test) return;            // туршилтын самбар хаалттай бол график дээр юу ч нэмэхгүй
    S.res = Engine.run(S.bars, S.strat, testCfg());
    clearStrat();
    // Дүрэмд орсон индикаторуудыг хэсэг хэсгээр нь цуглуулна
    const panes = {}, seen = new Set(); let ci = 0; const col = COLORS();
    // Дүрэмд орсон шугам, арилжааны тэмдгийг самбар дахь сонголтоор нь харуулна
    if (store.get('lines', 1)) for (const r of [...S.strat.entry.rules, ...S.strat.exit.rules]) for (const op of [r.l, r.r]) {
      const pane = Ind.OPS[op.t].pane, key = Ind.label(op);
      if (!pane || seen.has(key)) continue; seen.add(key);
      const p = panes[pane] ||= { figs: [], data: {} }, id = 'k' + p.figs.length, color = col[ci++ % col.length];
      p.figs.push({ key: id, title: key + ': ', type: 'line', styles: () => ({ color, size: 1.5 }) });
      p.data[id] = Engine.series(op, S.bars, testCfg().fresh);
    }
    for (const [k, p] of Object.entries(panes)) {
      const name = 'STR_' + k;
      chart.createIndicator({ name, figures: p.figs, extendData: p.data, precision: k === 'vol' ? 0 : 2, ...(k === 'main' ? { paneId: 'candle_pane' } : {}) }, true);
      if (k !== 'main') { const id = chart.getIndicators({ name })[0]?.paneId; if (id) chart.setPaneOptions({ id, height: 76, minHeight: 40 }); }
    }
    if (S.res && store.get('marks', 1)) chart.createIndicator({ name: 'TRADES', paneId: 'candle_pane', extendData: S.res.open ? [...S.res.trades, S.res.open] : S.res.trades }, true);
    renderResults();
  }
  // Тоо бичих бүрд биш, түр зогсоход тестлэнэ
  let timer; const later = () => { clearTimeout(timer); timer = setTimeout(() => { store.set('strat', S.strat); store.set('cfg.' + cfgKey(), cfg()); runTest(); }, 180); };

  // ---------- ДЭЭД МӨР ----------
  function renderTop() {
    $('symCode').textContent = S.sym.replace('^', ''); $('symName').textContent = `${S.sym.replace('^', '')}  ${symName()}  ${TFS[S.m].find(t => t[0] === S.tf)?.[1] || ''}`;
    renderQuote();
    $('tfs').innerHTML = TFS[S.m].map(t => `<button data-tf="${t[0]}" aria-current="${t[0] === S.tf}">${t[1]}</button>`).join('');
  }
  // Ханшийн мөр: live бол одоогийн, эс бөгөөс сүүлийн хаагдсан лаагаар
  function renderQuote() {
    if (S.rp) return;
    const live = S.now, a = live || S.bars.at(-1), b = live && S.bars.at(-1)?.timestamp < live.timestamp ? S.bars.at(-1) : S.bars.at(-2), ch = a && b ? (a.close / b.close - 1) * 100 : NaN;
    $('quote').innerHTML = a ? `<b>${price(a.close)}</b> <span class="${cls(ch)}">${pct2(ch)}</span> ${live ? `<span class="live${S.on ? '' : ' off'}">${S.on ? 'Live' : 'Холболт тасарсан'}</span>` : `<span class="mute">${date(a.timestamp)}</span>`}` : '';
    emit('quote', a && { price: a.close, chg: ch, live: !!live });
  }
  // Replay-д хийсэн арилжаа алдагдах бол эхлээд асууна
  const leaveReplay = async () => !(S.rp?.ev.length || S.rp?.base?.recs.length) || (rpStop(), await ask('Replay-д хийсэн арилжаа чинь арилна. Үргэлжлүүлэх үү?', 'Тийм'));
  $('tfs').onclick = async e => { const t = e.target.dataset.tf; if (t && t !== S.tf) { S.tf = t; S.want = canon(t); store.set('want', S.want); load(); } };

  // ---------- СТРАТЕГИ БҮТЭЭГЧ ----------
  // Нөхцөлийг монгол өгүүлбэрийн дарааллаар: [EMA 20] [EMA 50] [-ыг дээш огтолбол]
  const CONDS = [['xu', '-ыг дээш огтолбол'], ['xd', '-ыг доош огтолбол'], ['gt', '-аас их бол'], ['lt', '-аас бага бол']];
  const opHTML = (g, i, side, op) => `<div class="op"><select data-p="${g}.${i}.${side}.t" aria-label="${side === 'l' ? 'Юу' : 'Юутай харьцуулах'}">${Object.entries(Ind.OPS).filter(([k]) => side === 'r' || k !== 'num').map(([k, d]) => `<option value="${k}"${k === op.t ? ' selected' : ''}>${d.n}</option>`).join('')}</select>${Ind.OPS[op.t].p.map((d, k) => `<input type="number" step="any" data-p="${g}.${i}.${side}.p.${k}" value="${Number(op.p[k])}" title="${d[0]}" aria-label="${d[0]}">`).join('')}</div>`;
  const groupHTML = (g, title) => {
    const G = S.strat[g];
    return `<section class="group ${g === 'entry' ? 'en' : 'ex'}"><h3>${title}${G.rules.length > 1 ? `<select data-m="${g}" aria-label="Дүрмүүдийг нэгтгэх"><option value="all"${G.m === 'all' ? ' selected' : ''}>бүгд биелбэл</option><option value="any"${G.m === 'any' ? ' selected' : ''}>аль нэг нь биелбэл</option></select>` : ''}</h3>
    ${G.rules.map((r, i) => `<div class="rule">${opHTML(g, i, 'l', r.l)}${opHTML(g, i, 'r', r.r)}<div class="op c"><select data-p="${g}.${i}.c" aria-label="Нөхцөл">${CONDS.map(c => `<option value="${c[0]}"${c[0] === r.c ? ' selected' : ''}>${c[1]}</option>`).join('')}</select></div><button class="del" data-del="${g}.${i}" aria-label="Дүрэм устгах">×</button></div>`).join('') || '<p class="about">Дүрэм алга. ' + (g === 'entry' ? 'Дор хаяж нэг авах дүрэм нэмнэ үү.' : 'Зөвхөн доорх хязгааруудаар гарна.') + '</p>'}
    <button class="add" data-add="${g}">Дүрэм нэмэх</button></section>`;
  };
  function renderStrat() {
    const mine = mineList(), c = cfg(), st = S.strat;
    const n = (k, t, v, tip = '') => `<label title="${tip}">${t}<input type="number" step="any" min="0" data-c="${k}" value="${v}"></label>`;
    $('strat').innerHTML = `<div class="phead"><h2>Стратеги турших</h2><button class="x" data-panel="" aria-label="Хаах">×</button></div>
      <p class="about" style="margin-top:0">Дүрмээ бичээд өнгөрсөн ханш дээр ажиллуулж үзнэ. Бодит арилжаа хийхгүй.</p>
      <div><select id="preset" aria-label="Стратеги сонгох"><option value="">${esc(st.name)}</option><optgroup label="Бэлэн стратеги">${STRATS.map((s, i) => `<option value="s${i}">${s.name}</option>`).join('')}</optgroup>${mine.length ? `<optgroup label="Миний хадгалсан">${mine.map((s, i) => `<option value="m${i}">${esc(s.name)}</option>`).join('')}</optgroup>` : ''}</select>
      <p class="about">${esc(st.about || 'Өөрийн стратеги')}</p></div>
      ${groupHTML('entry', 'Авах')}${groupHTML('exit', 'Зарах')}
      <section class="nums">${n('sl', 'Алдагдлын хязгаар %', st.sl, 'Авсан ханшаас ийм хувь буувал зарна. 0 = ашиглахгүй')}${n('tp', 'Ашгийн зорилт %', st.tp, 'Ийм хувь өсвөл зарна. 0 = ашиглахгүй')}${n('tr', 'Дагах хязгаар %', st.tr, 'Оргил ханшаас ийм хувь буувал зарна. 0 = ашиглахгүй')}</section>
      <details ${store.get('open', 1) ? 'open' : ''}><summary>Мөнгө ба зардал</summary><div class="nums">
        ${n('cap', `Эхний мөнгө ${c.cur}`, c.cap)}${n('pos', 'Нэг удаад орох %', c.pos)}${n('fee', 'Шимтгэл %', c.fee, 'Брокерынхоо бодит шимтгэлийг бичнэ үү')}${n('slip', 'Ханшийн зөрүү %', c.slip, 'Авах, зарах ханшийн зөрүүнээс болж алдах хувь')}
        ${n('volcap', 'Өдрийн ширхгийн хэдэн %', c.volcap, 'Тухайн өдөр арилжигдсан ширхгийн хэдэн хувиас ихийг авч, зарахгүй вэ. 0 = хязгааргүй')}</div>
        ${S.m === 'mse' ? `<label class="chk"><input type="checkbox" data-k="old"${c.old ? ' checked' : ''}> 2012 оноос өмнөх түүхийг тестэд оруулах</label>` : `<label class="chk"><input type="checkbox" data-k="short"${c.short ? ' checked' : ''}> Уналтад ч арилжих (short)</label>`}
        <p class="about">Шимтгэл, зөрүүний анхны утга нь таамаг. Өөрийн брокерын тоогоор солино уу.</p></details>
      <section><label class="chk"><input type="checkbox" data-v="marks"${store.get('marks', 1) ? ' checked' : ''}> Авсан, зарсан цэгийг график дээр харуулах</label><label class="chk"><input type="checkbox" data-v="lines"${store.get('lines', 1) ? ' checked' : ''}> Дүрмийн шугамуудыг харуулах</label></section>
      <section class="nums"><label>Эхлэх огноо<input type="date" data-d="from" value="${S.from}"></label><label>Дуусах огноо<input type="date" data-d="to" value="${S.to}"></label></section>
      <div class="row"><button class="main" id="saveSt">Хадгалах</button>${mine.some(x => x.name === st.name) ? '<button class="ghost" id="delSt">Устгах</button>' : ''}</div>`;
  }
  // Нүдний утга өөрчлөгдөхөд стратегийг шинэчилнэ
  $('strat').addEventListener('input', e => {
    const d = e.target.dataset, v = e.target.value;
    if (d.p) {
      const k = d.p.split('.'), rule = S.strat[k[0]].rules[k[1]];
      if (k[2] === 'c') rule.c = v;
      else if (k[3] === 't') { rule[k[2]] = { t: v, p: Ind.OPS[v].p.map(x => x[1]) }; renderStrat(); } // шинэ индикатор: анхны тоонууд
      else { if (v === '' || isNaN(+v)) return; rule[k[2]].p[k[4]] = +v; }
    } else if (d.m) S.strat[d.m].m = v;
    else if (d.c) { const x = Math.max(0, +v || 0); if (d.c in S.strat) S.strat[d.c] = Math.min(x, d.c === 'tp' ? 1e4 : 99); else cfg()[d.c] = d.c === 'pos' ? Math.min(100, x) : d.c === 'fee' || d.c === 'slip' ? Math.min(50, x) : x; }
    else if (d.k) cfg()[d.k] = e.target.checked ? 1 : 0;
    else if (d.d) S[d.d] = v;
    else if (d.v) { store.set(d.v, e.target.checked ? 1 : 0); return runTest(); }
    else return;
    later();
  });
  $('strat').addEventListener('change', e => {
    if (e.target.id !== 'preset' || !e.target.value) return;
    const [k, i] = [e.target.value[0], +e.target.value.slice(1)];
    S.strat = clone(k === 's' ? STRATS[i] : mineList()[i]); renderStrat(); later();
  });
  $('strat').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.add) S.strat[b.dataset.add].rules.push({ l: { t: 'rsi', p: [14] }, c: b.dataset.add === 'entry' ? 'lt' : 'gt', r: { t: 'num', p: [b.dataset.add === 'entry' ? 40 : 70] } });
    else if (b.dataset.del) { const [g, i] = b.dataset.del.split('.'); S.strat[g].rules.splice(+i, 1); }
    else if (b.id === 'saveSt') {
      const name = await ask('Стратегийн нэр', 'Хадгалах', S.strat.name); if (!name) return;
      const mine = mineList().filter(x => x.name !== name);          // ижил нэртэйг дарж бичнэ
      S.strat.name = name; if (!STRATS.some(x => x.about === S.strat.about && x.name === name)) S.strat.about = 'Миний хадгалсан стратеги';
      store.set('mine', [...mine, clone(S.strat)]);
    } else if (b.id === 'delSt') { if (!await ask(`"${S.strat.name}" стратегийг устгах уу?`, 'Устгах')) return; store.set('mine', mineList().filter(x => x.name !== S.strat.name)); }
    else return;
    renderStrat(); later();
  });
  $('strat').addEventListener('toggle', e => { if (e.target.tagName === 'DETAILS') store.set('open', e.target.open ? 1 : 0); }, true);

  // ---------- ДҮНГИЙН ХЭСЭГ ----------
  document.querySelector('#results .tabs').onclick = e => {
    const r = e.target.dataset.r; if (!r) return; S.rtab = r;
    document.querySelectorAll('#results .tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.r === r));
    renderResults();
  };
  function renderResults() {
    const R = S.res, el = $('rbody');
    if (S.rp) return emit('rp');                             // replay-ийн данс, позицыг trade.js харуулна
    if (!S.test) return;
    if (S.rtab === 'scan') return renderScan();
    if (!R) { el.innerHTML = '<p>Тестлэх лаа хүрэлцэхгүй байна. Өөр хувьцаа сонгох эсвэл огнооны хязгаараа уртасгана уу.</p>'; return; }
    ({ sum: renderSum, trades: renderTrades, opt: renderOpt })[S.rtab]();
  }

  function renderSum() {
    const R = S.res, s = R.stats, c = cfg(), beat = s.net - s.hold;
    // Хуурамч итгэл төрүүлэхгүйн тулд сул талыг шууд хэлнэ
    const warns = [];
    if (!s.n && !R.open) warns.push('Энэ хугацаанд авах дүрэм нэг ч удаа биелээгүй. Нөхцөлөө сулруулж үзнэ үү.');
    else if (s.n < 30) warns.push(`Ердөө ${s.n} арилжаа байна. 30-аас цөөн үед дүн нь азаар гарсан байх магадлал өндөр.`);
    if (R.capped) warns.push(`${R.capped} удаа зах зээл дээр хүссэн хэмжээгээр арилжих ширхэг хүрээгүй тул хэмжээг нь багасгаж, хэсэгчилсэн.`);
    if (S.m === 'mse' && meta()?.full === 2 && S.bars[0].timestamp < Date.UTC(2020, 11, 24)) warns.push('2020-12-24-өөс өмнөх лаанууд зөвхөн хаалттай. Тэр үед алдагдлын хязгаар, ашгийн зорилт, ширхгийн хязгаар бүдүүвч тооцогдоно.');
    if (S.m === 'mse' && !meta()?.full) warns.push('Зөвхөн хаалтын ханшаар тооцсон. Ширхгийн хязгаар ажиллаагүй.');
    if (S.m === 'mse' && S.bars[R.s].timestamp < SAFE - 7 * 864e5) warns.push('2008-2012 оны дата биржид алга, түүнээс өмнөх ханш олон дахин үсэрсэн тул энэ дүн бодит бус байж болно.');
    if (S.m === 'world' && !meta()?.full) warns.push('Өдөрт нэг ханштай тул алдагдлын хязгаар, ашгийн зорилт бүдүүвч тооцогдоно.');
    if (S.m === 'mse') warns.push('Ногдол ашиг ороогүй. Хадгалсан хүний бодит өгөөж үүнээс өндөр байж болно.');
    const sig = R.exitNow ? 'Зарах дохио гарсан' : R.signal > 0 ? 'Авах дохио гарсан' : R.signal < 0 ? 'Short дохио гарсан' : R.open ? 'Туршилтад авсан хэвээр' : 'Дохио алга';
    const row = (k, v, x = '', tip = '') => `<dt title="${tip}">${k}</dt><dd class="${x}">${v}</dd>`;
    const box = (k, v, x = '', tip = '') => `<div title="${tip}"><span>${k}</span><b class="${x}">${v}</b></div>`;
    $('rbody').innerHTML = `<p class="mute" style="margin:0 0 8px">Түүхэн туршилт, ${date(S.bars[R.s].timestamp).slice(0, 10)} – ${date(S.bars[R.e].timestamp).slice(0, 10)}. ${num(c.cap, 0)}${c.cur}-өөр энэ дүрмээр арилжсан бол ингэж дуусна:</p>
      <div class="kpi">${box('Эцсийн мөнгө', num(s.end, 0) + c.cur, cls(s.net))}${box('Стратегийн өгөөж', pct(s.net), cls(s.net))}${box('Зүгээр хадгалсан бол', pct(s.hold), cls(s.hold), 'Эхэнд нь аваад огт зараагүй бол')}${box('Хамгийн их уналт', '-' + num(s.dd, 1) + '%', 'dn', 'Оргилоосоо хамгийн ихдээ хэдэн хувь буусан')}${box('Арилжаа', s.n)}${box('Ашигтай нь', isNaN(s.winp) ? '–' : num(s.winp, 0) + '%')}</div>
      <div class="sum"><div><canvas id="eq"></canvas><div class="legend"><span><i style="background:var(--blue)"></i>Стратеги</span><span><i style="background:var(--gold)"></i>Зүгээр хадгалсан</span><span><i style="background:var(--dn)"></i>Уналт</span><span id="eqTip"></span></div></div>
      <div><p style="margin:0"><b>${beat >= 0 ? 'Стратеги зүгээр хадгалахаас илүү гарсан.' : 'Зүгээр аваад хадгалсан нь дээр байсан.'}</b></p>
      ${warns.map(w => `<p class="warn">${w}</p>`).join('')}
      <dl>${row('Жилийн дундаж өгөөж', pct(s.cagr), cls(s.cagr), '1 жилээс богино хугацаанд тооцохгүй')}${row('Ашиг / алдагдал', num(s.pf, 2), '', 'Нийт ашиг ÷ нийт алдагдал. 1-ээс их бол ашигтай')}${row('Дундаж ашиг, алдагдал', `${pct(s.avgw)}, ${pct(s.avgl)}`)}${row('Дараалсан алдагдал', s.worst)}${row('Sharpe', num(s.sharpe, 2), '', 'Эрсдэлд ногдох өгөөж. 1-ээс дээш бол сайн')}${row('Хувьцаа барьсан хугацаа', num(s.expo, 0) + '%')}${row('Төлсөн шимтгэл', num(s.fees, 0) + c.cur)}${row('Одоогийн байдал', sig)}</dl>
      <p class="about">Дохио лаа хаагдахад гарч, дараагийн лааны нээлтээр арилжина. Өнгөрсөн дүн ирээдүйг батлахгүй.</p></div></div>`;
    drawEq();
  }

  // Хөрөнгийн муруйг зурна: дээр нь мөнгө, доор нь уналт
  function drawEq(hover) {
    const cv = $('eq'), R = S.res; if (!cv || !R) return;
    const w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1; if (!w) return;
    cv.width = w * dpr; cv.height = h * dpr; const x = cv.getContext('2d'); x.scale(dpr, dpr);
    const eq = R.equity, base = S.bars[R.s].open, cap = cfg().cap, n = eq.length, H = h - 46, pad = 62;
    const bh = eq.map((_, i) => S.bars[R.s + i].close / base * cap);
    // Доод, дээд хязгаарыг хоёр муруйгаас олно
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { lo = Math.min(lo, eq[i], bh[i]); hi = Math.max(hi, eq[i], bh[i]); }
    if (hi === lo) hi = lo + 1;
    const X = i => i / Math.max(1, n - 1) * (w - pad), Y = v => 8 + (hi - v) / (hi - lo) * (H - 16);
    x.font = '11px Onest,sans-serif'; x.fillStyle = css('--mute');
    // Хэвтээ туслах шугам, тоонууд
    for (let k = 0; k < 4; k++) { const v = lo + (hi - lo) * k / 3, y = Y(v); x.strokeStyle = css('--line'); x.lineWidth = .5; x.beginPath(); x.moveTo(0, y); x.lineTo(w - pad, y); x.stroke(); x.fillText(short(v), w - pad + 6, y + 4); }
    const line = (a, c, lw) => { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); a.forEach((v, i) => i ? x.lineTo(X(i), Y(v)) : x.moveTo(X(i), Y(v))); x.stroke(); };
    line(bh, css('--gold'), 1.3); line(eq, css('--blue'), 2);
    // Уналтын талбай
    let pk = cap, mx = 1; const dd = eq.map(v => { pk = Math.max(pk, v); const q = (pk - v) / pk * 100; mx = Math.max(mx, q); return q; });
    x.fillStyle = css('--dn') + '55'; x.beginPath(); x.moveTo(0, H + 6); dd.forEach((v, i) => x.lineTo(X(i), H + 6 + v / mx * 36)); x.lineTo(X(n - 1), H + 6); x.fill();
    x.fillStyle = css('--mute'); x.fillText('-' + num(mx, 0) + '%', w - pad + 6, h - 4);
    // Хулгана хүрсэн цэгийн утга
    if (hover != null) {
      const i = Math.max(0, Math.min(n - 1, Math.round(hover / (w - pad) * (n - 1)))); x.strokeStyle = css('--mute'); x.lineWidth = 1; x.beginPath(); x.moveTo(X(i), 0); x.lineTo(X(i), h); x.stroke();
      $('eqTip').textContent = `${date(S.bars[R.s + i].timestamp)}: ${short(eq[i])}, хадгалсан ${short(bh[i])}`;
    } else $('eqTip').textContent = '';
  }
  // Том тоог богино бичнэ: 12.4 сая
  const short = v => Math.abs(v) >= 1e9 ? num(v / 1e9, 1) + ' тэрб' : Math.abs(v) >= 1e6 ? num(v / 1e6, 1) + ' сая' : num(v, 0);
  $('rbody').addEventListener('pointermove', e => { if (e.target.id === 'eq') drawEq(e.offsetX); });
  $('rbody').addEventListener('pointerout', e => { if (e.target.id === 'eq') drawEq(); });

  function renderTrades() {
    const R = S.res, all = [...R.trades, ...(R.open ? [{ ...R.open, j: null, why: 'Туршилтад хаагдаагүй' }] : [])].reverse();
    $('rbody').innerHTML = all.length ? `<div class="row" style="margin-bottom:8px"><button class="ghost" id="csvOut">CSV татах</button><span class="mute">Мөр дээр дарвал график тэр арилжаа руу очно</span></div><div class="scroll"><table><thead><tr><th>Авсан</th><th>Ханш</th><th class="l">Зарсан</th><th>Ханш</th><th>Ширхэг</th><th>Ашиг ${cfg().cur}</th><th>%</th><th class="l">Гарсан шалтгаан</th></tr></thead><tbody>
      ${all.slice(0, 500).map(t => `<tr data-go="${t.i}"><td>${date(S.bars[t.i].timestamp)}${t.dir < 0 ? ' short' : ''}</td><td>${price(t.px)}</td><td class="l">${t.j == null ? '' : date(S.bars[t.j].timestamp)}</td><td>${price(t.xpx)}</td><td>${num(t.qty, cfg().int ? 0 : 4)}</td><td class="${cls(t.pnl)}">${num(t.pnl, 0)}</td><td class="${cls(t.pct)}">${pct(t.pct)}</td><td class="l">${t.why}</td></tr>`).join('')}</tbody></table></div>`
      : '<p>Арилжаа хийгдээгүй байна. Авах дүрмээ сулруулж үзнэ үү.</p>';
  }

  // Файл татуулах ерөнхий функц
  async function download(name, text, type = 'text/csv') {
    const blob = text instanceof Blob ? text : new Blob([text], { type });
    // Claude artifact дотор бол зөвшөөрөгдсөн татах аргыг ашиглана
    if (window.claude?.use) { try { const d = await claude.use('downloads'); if (d) { await d.save({ filename: name, data: blob }); return; } } catch { /* хэрэглэгч болиулсан */ return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // --- ТОО ТААРУУЛАХ: эхний 70% дээр хайж, сүүлийн 30% дээр шалгана ---
  function renderOpt() {
    const ps = Engine.params(S.strat);
    const opts = k => ps.map((p, i) => `<option value="${i}"${i === k ? ' selected' : ''}>${esc(p.name)} (${p.val})</option>`).join('');
    const rng = v => { v = +v || 10; return [Math.max(1, Math.round(v * .4)), Math.round(v * 2), Math.max(1, Math.round(v * .2))]; };
    const block = (id, k, none) => { const r = rng(ps[k]?.val); return `<div class="row" data-o="${id}"><select>${none ? '<option value="">(хоёр дахь тоо байхгүй)</option>' : ''}${opts(k)}</select><label>доод<input type="number" value="${r[0]}" style="width:72px" step="any"></label><label>дээд<input type="number" value="${r[1]}" style="width:72px" step="any"></label><label>алхам<input type="number" value="${r[2]}" style="width:72px" step="any"></label></div>`; };
    $('rbody').innerHTML = `<p style="margin-top:0;max-width:75ch">Олон тоог туршиж хамгийн ашигтайг нь олно. Тоог түүхийн эхний 70% дээр сонгож, хараагүй үлдсэн 30% дээр шалгана. Шалгалт дээр муудсан бол тэр тоо зүгээр таарсан хэрэг.</p>
      ${block('a', 0)}<div style="height:8px"></div>${block('b', Math.min(1, ps.length - 1), 1)}<div class="row" style="margin:10px 0"><button class="main" id="optGo">Хайж эхлэх</button></div><div id="optOut"></div>`;
    $('rbody').querySelectorAll('[data-o] select').forEach(s => s.onchange = () => { if (s.value === '') return; const r = rng(ps[s.value].val); s.parentElement.querySelectorAll('input').forEach((x, i) => x.value = r[i]); });
  }
  function runOpt() {
    const ps = Engine.params(S.strat), out = $('optOut'), c = testCfg(), R = S.res;
    // Нэг мөрнөөс туршиж үзэх тоонуудын жагсаалт гаргана
    const read = id => { const d = $('rbody').querySelector(`[data-o=${id}]`), k = d.querySelector('select').value; if (k === '') return null; const [lo, hi, st] = [...d.querySelectorAll('input')].map(x => +x.value); if (!(st > 0) || hi < lo) return null; const v = []; for (let x = lo; x <= hi + 1e-9 && v.length < 200; x += st) v.push(+x.toFixed(4)); return { p: ps[k], v }; };
    const A = read('a'), B = read('b');
    if (!A) { out.textContent = 'Доод тоо дээдээсээ бага, алхам 0-ээс их байх ёстой.'; return; }
    const total = A.v.length * (B ? B.v.length : 1);
    if (total > 1500) { out.textContent = `${total} хослол болж байна. 1500-аас бага байхаар алхмаа томруулна уу.`; return; }
    // Түүхийг 70/30 харьцаагаар хуваах цэг
    const cut = R.s + Math.floor((R.e - R.s) * .7), t1 = S.bars[cut].timestamp, t2 = S.bars[cut + 1]?.timestamp;
    if (!t2 || cut - R.s < 60) { out.textContent = 'Түүх хэт богино байна.'; return; }
    const list = [], jobs = []; for (const a of A.v) for (const b of B ? B.v : [null]) jobs.push([a, b]);
    const seq = S.seq; let k = 0; $('optGo').disabled = true;
    // Дэлгэцийг гацаахгүйн тулд багцаар тооцно
    (function step() {
      if (seq !== S.seq || !$('optOut')) return;
      const t0 = performance.now();
      while (k < jobs.length && performance.now() - t0 < 40) {
        const [a, b] = jobs[k++]; let st = Engine.withParam(S.strat, A.p, a); if (B && B.p !== A.p) st = Engine.withParam(st, B.p, b);
        const tr = Engine.run(S.bars, st, { ...c, to: t1 }), te = Engine.run(S.bars, st, { ...c, from: t2 });
        if (tr && te) list.push({ a, b, tr: tr.stats, te: te.stats, st });
      }
      if (k < jobs.length) { out.textContent = `${k} / ${jobs.length}`; return void setTimeout(step); }
      $('optGo').disabled = false; S.opt = list.sort((p, q) => q.tr.net - p.tr.net);
      const top = S.opt.slice(0, 10), good = top.filter(x => x.te.net > x.te.hold).length, plus = top.filter(x => x.te.net > 0).length;
      // Дулааны зураг: ногоон = ашигтай, улаан = алдагдалтай
      const mx = Math.max(1, ...S.opt.map(x => Math.abs(x.tr.net))), heat = v => `background:color-mix(in srgb,var(${v >= 0 ? '--up' : '--dn'}) ${Math.round(Math.abs(v) / mx * 60)}%,transparent)`;
      const map = new Map(S.opt.map(x => [x.a + '|' + x.b, x]));
      out.innerHTML = `<p class="warn">Шилдэг ${top.length} хослолоос ${good} нь хараагүй хугацаанд "аваад хадгалах"-аас илүү, ${plus} нь ашигтай гарсан. ${Math.min(good, plus) < top.length / 2 ? 'Ихэнх нь шалгалтад тэнцээгүй тул эдгээр тоонд бүү найд.' : 'Дажгүй дохио боловч баталгаа биш.'}</p>
        <div class="scroll"><table><thead><tr><th>${esc(A.p.name)} (${A.p.val})</th>${B ? `<th>${esc(B.p.name)} (${B.p.val})</th>` : ''}<th>Хайлт (70%)</th><th>Шалгалт (30%)</th><th>Шалгалтад хадгалсан</th><th>Арилжаа</th><th></th></tr></thead><tbody>${top.map((x, i) => `<tr><td>${x.a}</td>${B ? `<td>${x.b}</td>` : ''}<td class="${cls(x.tr.net)}">${pct(x.tr.net)}</td><td class="${cls(x.te.net)}">${pct(x.te.net)}</td><td>${pct(x.te.hold)}</td><td>${x.tr.n} + ${x.te.n}</td><td><button class="ghost" data-use="${i}">Хэрэглэх</button></td></tr>`).join('')}</tbody></table></div>
        ${B && A.v.length <= 25 && B.v.length <= 25 ? `<h3 style="margin:16px 0 6px">Хайлтын газрын зураг</h3><p class="about">Ойролцоо нүднүүд бүгд ногоон бол тогтвортой. Ганц нүд тодорч байвал санамсаргүй.</p><div class="scroll"><table class="heat"><tr><th>${esc(A.p.name)} (${A.p.val}) \\ ${esc(B.p.name)} (${B.p.val})</th>${B.v.map(b => `<th>${b}</th>`).join('')}</tr>${A.v.map(a => `<tr><th>${a}</th>${B.v.map(b => { const x = map.get(a + '|' + b); return x ? `<td style="${heat(x.tr.net)}">${num(x.tr.net, 0)}</td>` : '<td></td>'; }).join('')}</tr>`).join('')}</table></div>` : ''}`;
    })();
  }

  // --- БҮХ ХУВЬЦААГААР: одоогийн стратегийг МХБ-ийн хувьцаа бүр дээр турших ---
  function renderScan() {
    const el = $('rbody');
    el.innerHTML = `<div class="row"><button class="main" id="scanGo">${S.m === 'mt5' ? 'MT5 хэрэгсэл' : S.m === 'world' || !MSE_INDEX.list.length ? 'Гадаад хэрэгсэл' : 'МХБ-ийн хувьцаа'} бүр дээр турших</button><label><input type="checkbox" id="scanAll"${S.scanAll ? ' checked' : ''}> Зөвхөн хаалтын ханштайг оруулах</label></div><div id="scanOut" style="margin-top:10px">${S.scan ? '' : '<p class="mute">Одоогийн стратегиа бүх хувьцаан дээр нэг дор тестэлж, хаана ажилласан, хаана одоо дохио гарсныг харна.</p>'}</div>`;
    if (S.scan) drawScan();
  }
  async function runScan() {
    const wm = S.m === 'world' || S.m === 'mt5' || !MSE_INDEX.list.length; S.scanM = S.m === 'mt5' ? 'mt5' : wm ? 'world' : 'mse'; const I = INDEX[S.scanM];
    S.scanAll = $('scanAll').checked; const list = I.list.filter(x => ((S.scanM === 'mse' ? x.full === 1 : x.full) || S.scanAll) && (x.k !== 'index' || S.scanM === 'mt5')), rows = [];
    $('scanGo').disabled = true;
    // Тухайн зах зээлийн тохиргоо. Хуучин түүхийг оруулах эсэхийг мөн эндээс авна
    const k = S.scanM, mc = { ...CFG[k], ...store.get('cfg.' + k, {}), ...(S.cfg[k] || {}) }, fresh = wm || mc.old ? 0 : SAFE;
    const c = { ...mc, short: wm ? mc.short : 0, fresh, from: S.from ? Date.parse(S.from) : fresh, to: testCfg().to };
    for (const [i, m] of list.entries()) {
      try { const b = await Data[S.scanM](m.s), r = Engine.run(b, S.strat, c); if (r) rows.push({ m, s: r.stats, sig: Data.day(I.updated) - Data.day(m.last) > 45 * 864e5 ? 'Арилжаа зогссон' : r.exitNow ? 'Зарах' : r.signal > 0 ? 'Авах' : r.open ? 'Эзэмшиж байна' : '' }); } catch { /* файл дутуу бол алгасна */ }
      if (i % 8 === 0) { const o = $('scanOut'); if (o) o.textContent = `${i + 1} / ${list.length}`; await new Promise(r => setTimeout(r)); }
    }
    S.scan = rows.sort((a, b) => b.s.net - a.s.net); S.scanName = S.strat.name;
    if (S.rtab === 'scan' && S.test && !S.rp) renderScan();  // replay эхэлсэн бол одоогийн дүнг харуулахгүй
  }
  function drawScan() {
    const R = S.scan, o = $('scanOut'); if (!R.length) { o.textContent = 'Тестлэх дата алга.'; return; }
    const beat = R.filter(x => x.s.net > x.s.hold).length, // Голч утга: цөөн хувьцааны хэт том өсөлтөд дундаж хазайдаг тул
      med = k => { const v = R.map(x => x.s[k]).sort((a, b) => a - b); return v[v.length >> 1]; }, avg = med('net'), avgH = med('hold');
    o.innerHTML = `<p><b>${esc(S.scanName)}</b>: ${R.length} хэрэгслийн ${beat} дээр нь "аваад хадгалах"-аас илүү гарсан. Голч өгөөж ${pct(avg)}, хадгалсан бол ${pct(avgH)}.</p><div class="scroll"><table><thead><tr><th>Хувьцаа</th><th>Стратеги</th><th>Хадгалсан</th><th>Их уналт</th><th>Арилжаа</th><th>Ашигтай</th><th class="l">Сүүлийн дохио</th></tr></thead><tbody>${R.map(x => `<tr data-sym="${x.m.s}" data-go><td><b>${x.m.s}</b> <span class="mute">${esc(x.m.n)}</span></td><td class="${cls(x.s.net)}">${pct(x.s.net)}</td><td>${pct(x.s.hold)}</td><td>-${num(x.s.dd, 0)}%</td><td>${x.s.n}</td><td>${isNaN(x.s.winp) ? '–' : num(x.s.winp, 0) + '%'}</td><td class="l">${x.sig}</td></tr>`).join('')}</tbody></table></div>`;
  }

  // Дүнгийн хэсэг доторх бүх товчийг нэг газраас удирдана
  $('rbody').addEventListener('click', e => {
    const b = e.target.closest('button'), tr = e.target.closest('tr[data-go]');
    if (b?.id === 'optGo') runOpt();
    else if (b?.id === 'scanGo') runScan();
    else if (b?.dataset.use) { S.strat = clone(S.opt[b.dataset.use].st); renderStrat(); later(); S.rtab = 'sum'; document.querySelector('[data-r=sum]').click(); }
    else if (b?.id === 'csvOut') download(`${S.sym}_trades.csv`, '\uFEFF' + ['Авсан,Авсан ханш,Зарсан,Зарсан ханш,Ширхэг,Ашиг,Хувь,Шалтгаан', ...S.res.trades.map(t => [date(S.bars[t.i].timestamp), t.px, date(S.bars[t.j].timestamp), t.xpx, t.qty, t.pnl.toFixed(2), t.pct.toFixed(2), t.why].join(','))].join('\n'));
    else if (tr?.dataset.sym) { S.m = S.scanM; S.sym = tr.dataset.sym; S.tf = 'D'; tab('chart'); load().then(renderStrat); }
    else if (tr) {
      // Арилжаа руу очиход тэмдгийг нь асааж харуулна
      if (!store.get('marks', 1)) { store.set('marks', 1); runTest(); renderStrat(); }
      tab('chart'); chart.scrollToDataIndex(Math.min(S.bars.length - 1, +tr.dataset.go + 40), 300); }
  });

  // ---------- REPLAY ГОРИМ: түүхийг лаа лаагаар нээж, гараар арилжиж дадлагажина ----------
  // 1-р шат: эхлэх цэгээ сонгоно (график дээр дарах, огноо бичих, эсвэл санамсаргүй)
  function pickReplay(on) {
    if (on && S.bars.length < 60) return notice('Replay хийхэд дор хаяж 60 лаа хэрэгтэй.');
    S.pick = on; $('rpPick').hidden = !on; $('repBtn').setAttribute('aria-pressed', !!on || !!S.rp);
    $('chartWrap').classList.toggle('picking', !!on);
    if (on) { const d = $('rpDate'); d.min = date(S.bars[30].timestamp).slice(0, 10); d.max = date(S.bars.at(-2).timestamp).slice(0, 10); d.value = ''; }
  }
  // k = дэлгэцэд харагдах лааны тоо. Түүнээс хойшхи нь нуугдана
  // old = өөр хугацаанаас авчирсан данс, захиалга; part = дутуу лаа
  function startReplay(k, old, part = null) {
    S.swap = false;
    pickReplay(false); stopLive();                           // дасгалын үед одоогийн ханш орж ирэхгүй
    k = Math.max(30, Math.min(S.bars.length - 1, k));
    // ev = хийсэн үйлдлүүд, max = хамгийн хол нээж үзсэн лаа
    S.rp = { k, k0: k, id: 0, ev: [], max: k, part, base: old ? { k, recs: old.recs } : null, form: old?.form };
    if (old) S.rp.max = Math.max(k, S.bars.filter(b => real(b.timestamp) < old.maxAt).length);
    $('rpSeek').max = S.bars.length; $('rpSeek').min = Math.min(30, k);
    clearStrat();                                            // ирээдүйн арилжааны тэмдэг, шугамыг нууна
    $('older').hidden = true; $('replay').hidden = false; $('repBtn').setAttribute('aria-pressed', true); notice('');
    layout(); emit('replay'); chart.resetData(); rpInfo(); $('quote').textContent = ''; tab('chart');
  }
  // Товчнуудын байдлыг шинэчилж, данс ба позицыг дахин бодуулна (trade.js 'rp' үйл явдлыг сонсоно)
  function rpInfo() {
    const r = S.rp; $('rpBack').disabled = $('rpRev').disabled = r.k <= +$('rpSeek').min; $('rpSeek').value = r.k;
    emit('rp');
  }
  // Нэг лаа урагшилна
  function rpStep() {
    const r = S.rp; if (!r) return;
    if (r.part) { fillPart(); return rpInfo(); }              // эхлээд дутуу лаагаа гүйцээнэ
    if (S.win && S.bars.length - r.k < 300) extend();
    if (r.k >= S.bars.length) { rpStop(); return notice('Түүх дууслаа. Доорх дүнгээ хараад "Дуусгах" дарна уу.'); }
    pushBar?.(S.bars[r.k++]); r.max = Math.max(r.max, r.k); rpInfo();
  }
  // Хэсэгчлэн татсан түүхийн төгсгөлд дөхөхөд дараагийн хэсгийг урьдчилж залгана
  let ahead = 0;
  async function extend() {
    const last = S.bars.at(-1).timestamp, seq = S.seq; if (ahead === last || last > Date.now() - 2 * Times.len(S.barsTf)) return; ahead = last;
    const w = await Data.around(S.m, S.sym, S.barsTf, last + 1200 * Times.len(S.barsTf), store.get('tdkey', '')).catch(() => []);
    if (seq !== S.seq || !S.rp) return; const add = w.filter(b => b.timestamp > last); if (!add.length) return;
    // Хоёр хэсгийн дунд цоорхой үлдэхээр бол залгахгүй
    if (w[0].timestamp <= last) { S.bars.push(...add); $('rpSeek').max = S.bars.length; }
  }
  // Дутуу лааг бүтэн болгоно. walk = үлдсэн хэсэгт нь SL, TP хүрсэн эсэхийг шалгах
  function fillPart(walk = true) {
    const r = S.rp, p = r.part; if (!p) return;
    if (walk) { r.base = { k: r.k, recs: Laa.trade.complete(p.rest) }; r.ev = []; }
    S.bars[p.i] = p.full; r.part = null; if (walk) pushBar?.(p.full);
  }
  // Дурын лаа руу үсэрнэ. Ухрахад тэр цэгээс хойш хийсэн арилжаа цуцлагдана
  function rpGo(k) {
    const r = S.rp, before = r.k; k = Math.max(+$('rpSeek').min, Math.min(S.bars.length, k));
    if (r.part && k !== r.k) fillPart(k > r.k);
    r.k = k; r.max = Math.max(r.max, r.k);
    r.k0 = Math.min(r.k0, r.k);                              // эхлэлээс цааш ухарвал эхлэл өөрөө зөөгдөнө
    r.ev = r.ev.filter(e => e.k <= r.k);
    if (r.base && r.k < r.base.k) r.base = { k: r.k, recs: Laa.trade.before(r.base.recs, now()) };   // авчирсан арилжааг тэр цаг руу нь буцаана
    // Хуучин хэсгийг харж байсан бол ухрахад харагдац нь үсрэхгүй
    const v = chart.getVisibleRange(), away = v.to < before - 1;
    chart.resetData();
    if (away) chart.scrollByDistance((chart.getVisibleRange().realTo - v.realTo) * chart.getBarSpace().bar, 0);
    rpInfo();
  }
  const rpBack = () => { rpStop(); rpGo(S.rp.k - 1); };
  const rpStop = () => { if (S.rp) { clearInterval(S.rp.id); S.rp.id = 0; } $('rpPlay').textContent = 'Тоглуулах'; $('rpRev').textContent = 'Ухраах'; };
  // Тоглуулах: dir=1 урагш, -1 хойш
  function rpPlay(dir) {
    rpStop(); const r = S.rp; r.dir = dir; $(dir > 0 ? 'rpPlay' : 'rpRev').textContent = 'Зогсоох';
    r.id = setInterval(() => { if (document.querySelector('dialog[open]')) return; if (dir > 0) return rpStep(); if (r.k <= +$('rpSeek').min) return rpStop(); rpGo(r.k - 1); }, 1000 / $('rpSpeed').value);
  }
  function endReplay(redraw = true) {
    rpStop(); if (S.rp?.part) S.bars[S.rp.part.i] = S.rp.part.full; S.rp = null; $('replay').hidden = true; $('repBtn').setAttribute('aria-pressed', false); chart.removeOverlay({ groupId: 'rp' }); layout(); emit('replay');
    if (redraw && S.win) { S.win = false; return load(); }     // replay-ийн тусгай хэсгээс ердийн график руу буцна
    if (redraw) { notice(''); show(); renderTop(); runTest(); startLive(); olderBar(); }
  }
  $('repBtn').onclick = () => S.rp ? endReplay() : pickReplay(!S.pick);
  $('rpCancel').onclick = () => pickReplay(false);
  // Санамсаргүй цэг: юу болохыг мэдэхгүй байх нь хамгийн сайн дасгал
  $('rpRand').onclick = () => startReplay(Math.floor(S.bars.length * (.3 + Math.random() * .5)));
  $('rpDate').onchange = e => { const t = Date.parse(e.target.value), k = S.bars.findIndex(b => b.timestamp >= t); if (t && k > 0) startReplay(k + 1); };
  // График дээр дарсан лаанаас эхлүүлнэ. Чирсэн (5 цэгээс их хөдөлсөн) бол тооцохгүй
  let down = null;
  $('chart').addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; }, true);
  $('chart').addEventListener('pointerup', e => {
    if (!S.pick || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    const x = e.clientX - $('chart').getBoundingClientRect().left, i = chart.convertFromPixel([{ x, y: 10 }], { paneId: 'candle_pane' })[0]?.dataIndex;
    if (i != null) setTimeout(() => startReplay(i + 1));
  }, true);
  $('rpEnd').onclick = () => endReplay();
  $('rpStep').onclick = rpStep; $('rpBack').onclick = rpBack;
  // Ижил товчийг дахин дарвал зогсоно, нөгөөг нь дарвал чиглэл солигдоно
  $('rpPlay').onclick = () => S.rp.id && S.rp.dir > 0 ? rpStop() : rpPlay(1);
  $('rpRev').onclick = () => S.rp.id && S.rp.dir < 0 ? rpStop() : rpPlay(-1);
  // Товч дарсны дараа гарын товч (сум, Space) буцаад графикт үйлчилнэ
  $('replay').addEventListener('click', e => e.target.closest('button')?.blur());
  $('ctype').addEventListener('change', () => $('ctype').blur());
  $('rpSeek').addEventListener('change', () => $('rpSeek').blur());
  // Гүйлгэгчийг чирэхэд тэр лаа руу очно
  $('rpSeek').oninput = e => { rpStop(); rpGo(+e.target.value); };
  $('rpSpeed').onchange = () => { $('rpSpeed').blur(); if (S.rp?.id) rpPlay(S.rp.dir); }; // явж байхад хурд солино

  // ---------- ХУВЬЦАА ХАЙХ ЦОНХ ----------
  // Шууд API-ийн бэлэн жагсаалт. Энд байхгүйг хайлтаар олно
  const CC = { USD: 'доллар', EUR: 'Евро', GBP: 'Фунт', JPY: 'иен', CHF: 'франк', CAD: 'канад доллар', AUD: 'Австрали доллар', NZD: 'Шинэ Зеланд доллар', CNH: 'юань' };
  const LIVE = [
    ['Алт', [['XAU/USD', 'Алт / доллар']]],
    ['Валют', 'EUR/USD GBP/USD USD/JPY USD/CHF AUD/USD USD/CAD NZD/USD USD/CNH EUR/GBP EUR/JPY EUR/CHF EUR/AUD EUR/CAD EUR/NZD GBP/JPY GBP/CHF GBP/AUD GBP/CAD GBP/NZD AUD/JPY AUD/CAD AUD/CHF AUD/NZD CAD/JPY CAD/CHF CHF/JPY NZD/JPY NZD/CAD NZD/CHF'.split(' ').map(x => { const [a, b] = x.split('/').map(c => CC[c]); return [x, a[0].toUpperCase() + a.slice(1) + ' / ' + b.toLowerCase()]; })],
    ['Индексийн сан (ETF)', [['SPY', 'S&P 500'], ['QQQ', 'Nasdaq 100'], ['DIA', 'Dow Jones 30'], ['IWM', 'Russell 2000'], ['GLD', 'Алт'], ['SLV', 'Мөнгө'], ['USO', 'Нефть'], ['TLT', 'АНУ-ын урт бонд'], ['COPX', 'Зэсийн уурхайнууд']]],
    ['АНУ-ын хувьцаа', [['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['NVDA', 'NVIDIA'], ['GOOGL', 'Alphabet (Google)'], ['AMZN', 'Amazon'], ['META', 'Meta (Facebook)'], ['TSLA', 'Tesla'], ['AMD', 'AMD'], ['INTC', 'Intel'], ['AVGO', 'Broadcom'], ['NFLX', 'Netflix'], ['JPM', 'JPMorgan'], ['V', 'Visa'], ['KO', 'Coca-Cola'], ['MCD', "McDonald's"], ['NKE', 'Nike'], ['DIS', 'Disney'], ['BA', 'Boeing'], ['XOM', 'ExxonMobil'], ['WMT', 'Walmart'], ['COIN', 'Coinbase'], ['PLTR', 'Palantir'], ['UBER', 'Uber'], ['BABA', 'Alibaba']]],
    ['Крипто', [['BTC/USD', 'Bitcoin'], ['ETH/USD', 'Ethereum']]],
  ];
  let mkt = S.m;
  async function renderList() {
    const q = $('symQ').value.trim().toUpperCase(), hit = (...a) => a.some(x => x.toUpperCase().includes(q)), el = $('symList');
    document.querySelectorAll('#mktTabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.m === mkt));
    $('mktTabs').hidden = mkt === 'all';
    if (mkt === 'all') {
      // Бүх зах зээлээс нэг дор хайна. Эх сурвалжийг route() өөрөө сонгоно
      const row = (f, n) => { const t = route(...f); return t ? `<button class="item" data-m="${t[0]}" data-s="${esc(t[1])}"><b>${esc(f[1])}</b><span style="grid-column:2/4">${esc(n)}</span></button>` : ''; };
      const names = new Map([...LIVE.flatMap(g => g[1].map(x => ['live' + x[0], x[1]])), ...Data.CRYPTO.map(x => ['crypto' + x[0], x[1]]), ...MSE_INDEX.list.map(x => ['mse' + x.s, x.n])]);
      const G = [...(q ? [] : [['Миний жагсаалт', S.favs.map(f => [f, names.get(f[0] + f[1]) || ''])]]),
        ...LIVE.slice(0, 2).map(([k, L]) => [k, L.map(x => [['live', x[0]], x[1]])]),
        ['Индекс, түүхий эд', INDEX.mt5.list.filter(x => /index|oil|metal/.test(x.k) && x.s !== 'XAUUSD').map(x => [['mt5', x.s], x.n])],
        ['Монголын хөрөнгийн бирж', MSE_INDEX.list.map(x => [['mse', x.s], x.n])],
        ['Крипто', Data.CRYPTO.map(x => [['crypto', x[0]], x[1]])],
        ...LIVE.slice(2, 4).map(([k, L]) => [k, L.map(x => [['live', x[0]], x[1]])])];
      const need = !window.claude && !store.get('tdkey', '');
      let n = 0;
      el.innerHTML = (need ? '<p class="pad mute" style="margin:0">Алт, хувьцааны шинэ ханшинд Twelve Data-гийн үнэгүй түлхүүр хэрэгтэй. <button class="ghost" data-src="live">Түлхүүр оруулах</button></p>' : '')
        + G.map(([k, L]) => { const h = L.filter(([f, nm]) => hit(f[1], f[1].replace('/', ''), nm, k)).map(([f, nm]) => row(f, nm)).join(''); if (h) n++; return h && `<h3 class="pad">${k}</h3>` + h; }).join('')
        + `<div id="tdMore"></div><p class="pad"><button class="ghost" data-src="${S.m}">Эх сурвалжаар нь үзэх</button> ${window.claude ? '' : '<button class="ghost" data-src="csv">Хадгалсан ханш, хуулбар</button>'}</p>`;
      clearTimeout(S.findT);
      if (q.length > 1 && !window.claude) S.findT = setTimeout(async () => {
        const L = (await Data.find(q)).filter(x => !names.has('live' + x[0]));
        if (mkt !== 'all' || $('symQ').value.trim().toUpperCase() !== q || !$('tdMore')) return;
        $('tdMore').innerHTML = L.length ? '<h3 class="pad">Бусад илэрц</h3>' + L.map(x => row(['live', x[0]], x[1])).join('') : n ? '' : '<p class="pad">Олдсонгүй. Өөр нэр эсвэл кодоор хайж үзнэ үү.</p>';
      }, 400);
    } else if (mkt === 'mse') {
      const L = MSE_INDEX.list.filter(x => hit(x.s, x.n));
      const u = String(MSE_INDEX.updated);
      el.innerHTML = `<p class="pad mute" style="margin:0">Дата ${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6)} хүртэл. Эх сурвалж: stock.bbe.mn</p>` + (L.map(x => `<button class="item" data-s="${x.s}"><b>${x.s}</b><span>${esc(x.n)}<br><small>${x.t ? x.t + '-р ангилал, ' : ''}${String(x.first || x.last).slice(0, 4)} оноос, ${num(x.days)} өдөр${x.full ? '' : ', зөвхөн хаалт'}</small></span><span style="text-align:right">${S.rp ? '' : `${price(x.c)}<br><small class="${cls(x.chg)}">${pct(x.chg)}</small>`}</span></button>`).join('') || '<p class="pad">Олдсонгүй. Биржийн кодоор нь (жишээ нь APU) хайж үзнэ үү.</p>');
    } else if (mkt === 'world') {
      const KIND = { index: 'Индекс', etf: 'ETF сан', stock: 'АНУ-ын хувьцаа', crypto: 'Крипто', fx: 'Валют', oil: 'Нефть, хий' }, u = String(WORLD_INDEX.updated);
      let prev = ''; // шинэ бүлэг эхлэхэд гарчиг тавина
      el.innerHTML = `<p class="pad mute" style="margin:0">Өдрийн ханш, ${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6)} хүртэл</p>` + (WORLD_INDEX.list.filter(x => hit(x.s, x.n, KIND[x.k])).map(x => { const h = x.k !== prev ? `<h3 class="pad">${KIND[x.k]}</h3>` : ''; prev = x.k; return h + `<button class="item" data-s="${esc(x.s)}"><b>${esc(x.s.replace('^', ''))}</b><span>${esc(x.n)}</span><span style="text-align:right">${S.rp ? '' : `${price(x.c)}<br><small class="${cls(x.chg)}">${pct(x.chg)}</small>`}</span></button>`; }).join('') || '<p class="pad">Олдсонгүй.</p>') + (WORLD_INDEX.list.some(x => x.k === 'stock') ? '' : '<p class="pad mute">АНУ-ын хувьцааг "Шууд API", криптог "Крипто live" табаас нээнэ.</p>') + ('<p class="pad mute">Жагсаалтад байхгүй хэрэгслийг "Шууд API" эсвэл "Миний файл"-аар нээнэ.</p>');
    } else if (mkt === 'mt5') {
      const KIND = { fx: 'Валют', metal: 'Металл', oil: 'Нефть, хий', index: 'Индекс', stock: 'АНУ-ын хувьцаа' }, I = INDEX.mt5, ym = d => `${String(d).slice(0, 4)}-${String(d).slice(4, 6)}`;
      let prev = '';                                         // шинэ бүлэг эхлэхэд гарчиг тавина
      el.innerHTML = `<p class="pad mute" style="margin:0">MT5 брокерын түүх, ${ym(I.updated)}-${String(I.updated).slice(6)} хүртэл</p>` + (I.list.filter(x => hit(x.s, x.n, KIND[x.k])).map(x => { const h = x.k !== prev ? `<h3 class="pad">${KIND[x.k]}</h3>` : ''; prev = x.k; return h + `<button class="item" data-s="${esc(x.s)}"><b>${esc(x.s)}</b><span>${esc(x.n)}<br><small>${ym(x.first)}-аас${I.updated - x.last > 100 ? `, ${ym(x.last)}-д зогссон` : ''}, 1 цаг ${ym(x.h1)}-аас, 15 минут ${ym(x.m15)}-аас</small></span><span style="text-align:right">${S.rp ? '' : `${num(x.c, x.d)}<br><small class="${cls(x.chg)}">${pct(x.chg)}</small>`}</span></button>`; }).join('') || '<p class="pad">Олдсонгүй.</p>');
    } else if (mkt === 'live') {
const hits = LIVE.map(([k, L]) => [k, L.filter(x => hit(...x))]).filter(x => x[1].length), have = new Set(hits.flatMap(x => x[1].map(y => y[0])));
      const btn = x => `<button class="item" data-s="${esc(x[0])}"><b>${esc(x[0])}</b><span style="grid-column:2/4">${esc(x[1])}</span></button>`;
      // Түлхүүр зөвхөн энэ хөтөчид хадгалагдаж, зөвхөн Twelve Data руу илгээгдэнэ
      el.innerHTML = window.claude ? '<p class="pad">Claude доторх хувилбарт гаднын API хаалттай. Татаж авсан Лаа программд ажиллана.</p>' : `<div class="pad"><label>Twelve Data түлхүүр<input id="tdKey" type="password" autocomplete="off" style="width:100%;margin-top:4px" value="${esc(store.get('tdkey', ''))}"></label><p class="about">twelvedata.com дээр үнэгүй бүртгүүлээд авна. Өдөрт 800 хүсэлт. Түлхүүр зөвхөн энэ хөтөчид хадгалагдана.</p></div>` + hits.map(([k, L]) => `<h3 class="pad">${k}</h3>` + L.map(btn).join('')).join('') + '<div id="tdMore"></div>' + (q ? '' : '<p class="pad mute">Энд байхгүй бол дээр нэр эсвэл кодоор нь хайна. АНУ-ын бүх хувьцаа, ETF, валютын хослолууд нээгдэнэ.</p>');
      // 2-оос олон үсэг бичвэл Twelve Data-гаас хайж, үнэгүй нээгддэгийг нь нэмж харуулна
      clearTimeout(S.findT);
      if (q.length > 1 && !window.claude) S.findT = setTimeout(async () => {
        const L = (await Data.find(q)).filter(x => !have.has(x[0]));
        if (mkt !== 'live' || $('symQ').value.trim().toUpperCase() !== q || !$('tdMore')) return; // энэ хооронд өөр зүйл бичсэн
        $('tdMore').innerHTML = L.length ? '<h3 class="pad">Хайлтын илэрц</h3>' + L.map(btn).join('') : have.size ? '' : '<p class="pad">Үнэгүй багцад ийм хэрэгсэл олдсонгүй.</p>';
      }, 400);
      if ($('tdKey')) $('tdKey').oninput = e => store.set('tdkey', e.target.value.trim());
    } else if (mkt === 'crypto') {
      // Эхлээд бэлэн жагсаалт, холбогдмогц Binance-ийн бүх хослолоор солино
      if (!S.pairs && !window.claude) Data.pairs().then(p => { if (p.length) { S.pairs = p; if (mkt === 'crypto' && $('symDlg').open) renderList(); } });
      const L = (S.pairs || Data.CRYPTO).filter(x => hit(x[0], x[1])).slice(0, 600), own = /^[A-Z0-9]{5,20}$/.test(q) && !L.some(x => x[0] === q);
      el.innerHTML = (S.pairs ? `<p class="pad mute" style="margin:0">Binance дээрх ${S.pairs.length} хослол, 24 цагийн арилжааны дүнгээр</p>` : '') + L.map(x => `<button class="item" data-s="${esc(x[0])}"><b style="grid-column:1/3">${esc(x[0])}</b><span style="text-align:right">${x.length > 2 ? `${price(x[2])}<br><small class="${cls(x[3])}">${pct(x[3])}</small>` : esc(x[1])}</span></button>`).join('') + (own ? `<button class="item" data-s="${q}"><b style="grid-column:1/4">${q} хослолыг Binance-ээс нээх</b></button>` : '') + '<p class="pad mute">Жагсаалтад байхгүй хослолыг бүтэн нэрээр нь бичнэ үү. Жишээ нь ARBUSDT</p>';
    } else {
      const names = await Data.files.list().catch(() => []);
      el.innerHTML = `<div class="pad"><label class="main" style="display:inline-block;padding:8px 14px;border-radius:6px;cursor:pointer">Файл оруулах<input type="file" id="csvIn" accept=".csv,.txt,.laa" multiple hidden></label><p class="about">MetaTrader, Yahoo Finance зэргээс гаргасан CSV. Багана: date, open, high, low, close, volume. MT5-ын урт түүхийг .laa файлаар оруулна. Файл зөвхөн энэ төхөөрөмжид хадгалагдана.</p><p id="csvErr" class="dn" role="alert"></p></div>${window.claude ? '' : '<div class="pad" id="keepBox"></div>'}`
        + names.filter(n => hit(n)).map(n => `<div class="row" style="flex-wrap:nowrap"><button class="item" data-s="${esc(n)}"><b style="grid-column:1/4">${esc(n)}</b></button><button data-rm="${esc(n)}" aria-label="Файл устгах">×</button></div>`).join('');
      emit('keepbox', $('keepBox'));
      $('csvIn').onchange = async e => {
// Олон файлыг нэг дор оруулж болно. Алдаатай файл бусдыг нь зогсоохгүй
        const bad = []; let last = '', laaN = 0;
        for (const f of e.target.files) try { if (/\.laa$/i.test(f.name)) { const n = await Data.importLaa(f, (i, m) => { $('csvErr').className = 'mute'; $('csvErr').textContent = `MT5 түүх хадгалж байна ${i} / ${m}`; }); laaN = n; continue; } const bars = Data.parseCSV(await f.text()), n = f.name.replace(/\.[^.]+$/, '').slice(0, 40); await Data.files.put(n, bars); last = n; } catch (x) { bad.push(`${f.name}: ${x.message}`); }
        // MT5 багц орвол алтны график руу шууд орно: түүх нь шинэ ханштай автоматаар залгагдана
        if (laaN) { S.mt = await Data.mtList(); store.set('mt', S.mt); if (!bad.length) return pick('live', 'XAU/USD'); }
        if (last && !bad.length) return pick('csv', last);
        await renderList(); $('csvErr').textContent = bad.join(' ');
      };
    }
  }
  async function pick(m, s) { if (!await leaveReplay()) return; S.m = m; S.sym = s; S.tf = matchTf(m); S.from = S.to = ''; $('symDlg').close(); renderStrat(); load(); }
  $('symBtn').onclick = () => { mkt = 'all'; $('symQ').value = ''; $('symDlg').showModal(); renderList(); };
  $('symQ').oninput = renderList;
  $('symQ').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); return $('symDlg').close(); } if (e.key === 'Enter') { e.preventDefault(); $('symList').querySelector('[data-s]')?.click(); } }; // Enter = эхний илэрц
  $('mktTabs').onclick = e => { if (e.target.dataset.m) { mkt = e.target.dataset.m; renderList(); } };
  $('symList').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.src) { mkt = b.dataset.src; return renderList(); }  // эх сурвалж тус бүрийн жагсаалт руу
    if (b.id) return;
    if (b.dataset.rm) { if (await ask(`"${b.dataset.rm}" файлыг устгах уу?`, 'Устгах')) { await Data.files.del(b.dataset.rm); renderList(); } } else if (b.dataset.s) pick(b.dataset.m || mkt, b.dataset.s);
  };

  // ---------- ЗАХ ЗЭЭЛИЙН ШИНЖИЛГЭЭ ----------
  const MK = { res: null, key: 'value', liq: 2 };            // эрэмбэлэх багана, хөрвөх чадварын шүүлт
  const MCOLS = [['close', 'Ханш'], ['m1', '1 сар'], ['m3', '3 сар'], ['ytd', 'Оны эхнээс'], ['y1', '1 жил'], ['fromHi', 'Жилийн дээдээс'], ['vol', 'Хэлбэлзэл'], ['dd', 'Их уналт'], ['value', 'Өдрийн дүн ₮'], ['traded', 'Арилжаатай өдөр'], ['surge', 'Идэвх']];
  $('mktBtn').onclick = async () => {
    $('mktDlg').showModal(); if (MK.res) { drawMarket(); return emit('market', MK.list); }
    // Бүх хувьцааны датаг ачаалж нэг дор тооцно
    const list = []; $('mktBody').textContent = 'Тооцож байна';
    for (const m of MSE_INDEX.list) try { list.push({ s: m.s, n: m.n, bars: await Data.mse(m.s) }); } catch { /* файл дутуу */ }
    MK.res = Market.run(list); MK.list = list; drawMarket(); emit('market', list);
  };
  function drawMarket() {
    const { asOf, rows, sum: s } = MK.res, d = new Date(asOf).toISOString().slice(0, 10), old = (Date.now() - asOf) / 864e5;
    const list = rows.filter(r => r.liq >= MK.liq).sort((a, b) => (isNaN(a[MK.key]) ? 1 : isNaN(b[MK.key]) ? -1 : b[MK.key] - a[MK.key]));
    const cell = (r, k) => k === 'close' ? price(r.close) : k === 'value' ? short(r.value) : k === 'surge' ? (isNaN(r.surge) ? '–' : num(r.surge, 1) + 'x') : k === 'traded' || k === 'vol' ? num(r[k], 0) + '%' : k === 'dd' ? '-' + num(r.dd, 0) + '%' : `<span class="${cls(r[k])}">${pct(r[k])}</span>`;
    const row = (k, v) => `<dt>${k}</dt><dd>${v}</dd>`;
    $('mktBody').innerHTML = `${old > 5 ? `<p class="warn">Дата ${d}-нд дууссан. Шинэчлэгчийг ажиллуулж нөхнө үү.</p>` : ''}
      <div class="sum"><div><p class="verdict">Идэвхтэй ${s.active} хувьцаанаас ${s.liquid} нь л чөлөөтэй авч, зарах хэмжээний арилжаатай</p>
      <dl>${row('Голч өгөөж, 1 сар', pct(s.m1))}${row('Голч өгөөж, оны эхнээс', pct(s.ytd))}${row('Голч өгөөж, 1 жил', pct(s.y1))}${row('50 өдрийн дунджаас дээш', num(s.up50, 0) + '%')}${row('200 өдрийн дунджаас дээш', num(s.up200, 0) + '%')}${row('Жилийн дээддээ ойр (5%)', s.nearHi)}${row('Жилийн доодод ойр (5%)', s.nearLo)}${row('Эхний 5 хувьцааны дүнд эзлэх хувь', num(s.top5, 0) + '%')}</dl></div>
      <div><canvas id="idx"></canvas><p class="about">Хөрвөх чадвартай ${s.liquid} хувьцааны жигд жинтэй индекс, 1 жил, эхлэл = 100. Одоо идэвхтэй хувьцаанаас бүрдсэн тул өнгөрсөн өгөөж бодит байдлаас сайхан харагдана. ${d} хүртэл. Ногдол ашиг ороогүй.</p></div></div>
      <div class="row" style="margin-bottom:8px"><label>Хөрвөх чадвар <select id="mLiq"><option value="2">өдөрт 10 сая ₮-өөс дээш</option><option value="1">1 сая ₮-өөс дээш</option><option value="0">бүгд</option></select></label><span class="mute">Баганын нэр дээр дарж эрэмбэлнэ. Идэвх = сүүлийн 5 өдрийн дүн ÷ өмнөх дундаж</span></div>
      <div class="scroll"><table><thead><tr><th>Хувьцаа</th>${MCOLS.map(c => `<th><button data-mk="${c[0]}" aria-pressed="${MK.key === c[0]}">${c[1]}</button></th>`).join('')}</tr></thead><tbody>${list.map(r => `<tr data-go data-sym="${r.s}"><td title="${esc(r.n)}"><b>${r.s}</b></td>${MCOLS.map(c => `<td>${cell(r, c[0])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    $('mLiq').value = MK.liq; drawIdx();
  }
  // Индексийн шугамыг зурна
  function drawIdx() {
    const cv = $('idx'), I = MK.res.index, w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1; if (!w || I.length < 2) return;
    cv.width = w * dpr; cv.height = h * dpr; const x = cv.getContext('2d'); x.scale(dpr, dpr);
    const lo = Math.min(...I.map(p => p.v)), hi = Math.max(...I.map(p => p.v)), X = i => i / (I.length - 1) * (w - 44), Y = v => 8 + (hi - v) / (hi - lo || 1) * (h - 34);
    x.font = '11px Onest,sans-serif'; x.fillStyle = css('--mute'); x.strokeStyle = css('--line');
    for (let k = 0; k < 4; k++) { const v = lo + (hi - lo) * k / 3; x.beginPath(); x.moveTo(0, Y(v)); x.lineTo(w - 44, Y(v)); x.stroke(); x.fillText(num(v, 0), w - 38, Y(v) + 4); }
    // Доод тэнхлэгт эхлэл, дунд, төгсгөлийн сар
    [0, I.length >> 1, I.length - 1].forEach((i, k) => { x.textAlign = ['left', 'center', 'right'][k]; x.fillText(new Date(I[i].t).toISOString().slice(0, 7), X(i), h - 4); });
    x.strokeStyle = css('--blue'); x.lineWidth = 2; x.beginPath(); I.forEach((p, i) => i ? x.lineTo(X(i), Y(p.v)) : x.moveTo(X(i), Y(p.v))); x.stroke();
  }
  $('mktBody').onclick = e => {
    const k = e.target.dataset.mk, tr = e.target.closest('tr[data-sym]');
    if (k) { MK.key = k; drawMarket(); } else if (tr) { $('mktDlg').close(); S.tf = 'D'; S.m = 'mse'; pick('mse', tr.dataset.sym); }
  };
  $('mktBody').onchange = e => { if (e.target.id === 'mLiq') { MK.liq = +e.target.value; drawMarket(); } };

  // ---------- БУСАД ТОВЧНУУД ----------
  // Цонхны гадна эсвэл × дээр дарвал хаана
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }));
  $('ctype').value = store.get('ctype', 'candle_solid');
  $('ctype').onchange = e => { store.set('ctype', e.target.value); paint(); };
  $('logBtn').onclick = e => { const on = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', on); chart.overrideYAxis({ paneId: 'candle_pane', name: on ? 'logarithm' : 'normal' }); };
  $('shotBtn').onclick = () => {
    // График зургийг base64-өөс файл болгоно
    const raw = atob(chart.getConvertPictureUrl(true, 'png', css('--pane')).split(',')[1]);
    download(`${S.sym}.png`, new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))], { type: 'image/png' }));
  };
  $('themeBtn').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; store.set('theme', t); paint(); emit('theme'); if (!S.rp) runTest(); };
  // ---------- САМБАРУУД ----------
  // Баруун талд нэг самбар: watch = жагсаалт, strat = стратеги турших, '' = хаалттай
  function openPanel(p) {
    S.panel = p; store.set('panel', p); S.test = p === 'strat';
    if (!p && innerWidth < 900) tab('chart');                 // утсан дээр самбар хаахад график руу буцна
    if (S.test) { renderStrat(); layout(); runTest(); } else { S.res = null; clearStrat(); layout(); }
    emit('panel', p);
  }
  // Аль хэсэг харагдахыг body дээрх тэмдгээр CSS-д мэдэгдэнэ
  function layout() {
    document.body.dataset.panel = S.panel; document.body.dataset.bottom = S.test || S.rp ? 'on' : '';
    document.querySelectorAll('#rail [data-panel]').forEach(b => b.setAttribute('aria-pressed', b.dataset.panel === S.panel));
    document.querySelector('#results .tabs').hidden = !!S.rp; document.body.classList.toggle('rp', !!S.rp);
    $('mktBtn').disabled = !!S.rp;                            // зах зээлийн цонх өнөөдрийн ханшийг харуулдаг тул replay-д хаана
    requestAnimationFrame(() => { chart.resize(); if (S.test && S.rtab === 'sum') drawEq(); });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-panel]'); if (!b || b === document.body) return;
    openPanel(b.dataset.panel === S.panel ? '' : b.dataset.panel);   // ижил товчийг дахин дарвал хаагдана
  });
  // Дүнгийн хэсгийн өндрийг чирж эсвэл сумаар өөрчилнө
  const setH = px => { const v = Math.max(120, Math.min(innerHeight - 260, px)); $('results').style.flexBasis = v + 'px'; $('results').style.flexGrow = 0; store.set('rh', v); chart.resize(); drawEq(); };
  if (store.get('rh', 0)) setTimeout(() => setH(store.get('rh', 0)));
  $('split').onpointerdown = e => {
    const y = e.clientY, h = $('results').offsetHeight; $('split').setPointerCapture(e.pointerId);
    $('split').onpointermove = m => setH(h + y - m.clientY); $('split').onpointerup = $('split').onpointercancel = () => { $('split').onpointermove = null; };
  };
  $('split').onkeydown = e => { const d = { ArrowUp: 30, ArrowDown: -30 }[e.key]; if (d) { e.preventDefault(); setH($('results').offsetHeight + d); } };
  // Бүтэн дэлгэц
  $('fullBtn').hidden = !document.documentElement.requestFullscreen;
  $('fullBtn').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
  document.addEventListener('fullscreenchange', () => { $('fullBtn').textContent = document.fullscreenElement ? 'Жижигрүүлэх' : 'Дэлгэц дүүрэн'; });
  // Доод мөр: харагдах хугацаа. Лааны өргөнийг тухайн хугацаанд таарах болтол өөрчилнө
  $('testPill').onclick = () => openPanel('');
  $('ranges').onclick = e => {
    const d = e.target.dataset.d; if (!d || !S.bars.length) return;
    const n = S.rp ? S.rp.k : S.bars.length, end = S.bars[n - 1].timestamp, from = d === 'all' ? 0 : end - d * 864e5;
    const i = S.bars.findIndex(b => b.timestamp >= from), cnt = Math.max(10, n - i), w = chart.getSize('candle_pane', 'main')?.width || 800;
    chart.setBarSpace(Math.max(1, Math.min(50, w / (cnt * 1.04)))); chart.scrollToRealTime();
  };
  // Утсан дээр дэлгэцүүдийн хооронд шилжинэ
  function tab(t) { document.body.dataset.tab = t; document.querySelectorAll('#mnav button').forEach(b => b.setAttribute('aria-current', b.dataset.t === t)); if (t === 'chart') chart.resize(); else if (t === 'results' && S.rtab === 'sum') drawEq(); }
  $('mnav').onclick = e => { const t = e.target.dataset.t; if (!t) return; if (t === 'strat' || t === 'results') { if (!S.test && !S.rp) openPanel('strat'); } else if (t === 'watch') openPanel('watch'); tab(t); };
  // Дасгалд: сум баруун = дараагийн лаа. Delete = сонгосон зураасыг устгах
  addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
    // Enter эсвэл / дарахад хайлтын цонх нээгдэнэ. Үсгүүд нь зурах товчлол (draw.js)
    if ((e.key === 'Enter' && !/^(BUTTON|A|SUMMARY)$/.test(e.target.tagName)) || e.key === '/') { e.preventDefault(); $('symBtn').click(); return; }
    if (S.rp && e.key === 'ArrowRight') { e.preventDefault(); rpStep(); }
    if (S.rp && e.key === 'ArrowLeft') { e.preventDefault(); rpBack(); }
    if (S.rp && e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('rpPlay').click(); }
    if (S.pick && e.key === 'Escape') pickReplay(false);
  });
  new ResizeObserver(() => { chart.resize(); drawEq(); }).observe($('center').firstElementChild);

  // ---------- ЭХЛҮҮЛЭХ ----------
  // Хадгалсан горим байхгүй бол төхөөрөмжийн тохиргоог дагана
  document.documentElement.dataset.theme = store.get('theme', document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'));
  // ---------- ХУВИЙН ХОЛБООС ----------
  // #k = түүхийн түлхүүр, t = Twelve Data түлхүүр, f = миний жагсаалт. Нэг нээхэд хадгалагдаж, хаягнаас арилна
  const link = new URLSearchParams(location.hash.slice(1));
  if (link.get('k')) {
    store.set('vk', link.get('k'));
    if (link.get('t')) store.set('tdkey', link.get('t'));
    try { const f = goodFavs(JSON.parse(link.get('f') || '[]')); if (f?.length) { S.favs = f; store.set('favs', f); } } catch { /* жагсаалт эвдэрсэн бол алгасна */ }
    history.replaceState(null, '', location.pathname + location.search);
  }
  // Сайт нээлттэй табд хувийн холбоос буулгахад хөтөч өөрөө шинэчилдэггүй тул бид шинэчилнэ
  addEventListener('hashchange', () => { if (/[#&]k=/.test(location.hash)) location.reload(); });
  async function start() {
    // Түлхүүртэй төхөөрөмж дээр MT5-ын түүхийн жагсаалтыг нээнэ
    const vk = !window.claude && store.get('vk', '');
    if (vk) try { INDEX.mt5 = await Data.vaultOpen(vk); store.set('mt5idx', INDEX.mt5); } catch { INDEX.mt5 = store.get('mt5idx', INDEX.mt5); }
    // Хадгалсан хувьцаа жагсаалтаас алга болсон бол АПУ-г нээнэ
    if (!TFS[S.m] || typeof S.sym !== 'string' || (INDEX[S.m] && !meta())) {
      if (MSE_INDEX.list.length) { S.m = 'mse'; S.sym = 'APU'; S.tf = 'D'; }
      else { S.m = 'crypto'; S.sym = 'BTCUSDT'; S.tf = '1d'; }  // МХБ-гүй хувилбар Bitcoin-оос эхэлнэ
    }
    // MT5-ын дата багцлаагүй хувилбарт (нээлттэй сайт) табыг нь нууна
    if (!INDEX.mt5.list.length) document.querySelector('#mktTabs [data-m=mt5]').hidden = true;
    // МХБ-ийн дата байхгүй бол холбогдох товчнуудыг нууна
    if (!MSE_INDEX.list.length) document.querySelectorAll('#mktTabs [data-m=mse],#mktBtn').forEach(b => { b.hidden = true; });
    paint();
    openPanel(innerWidth < 900 ? '' : /strat|trade/.test(store.get('panel', 'watch')) ? 'watch' : store.get('panel', 'watch')); emit('ready');
    renderStrat(); load();
    // Claude artifact дотор гаднын холболт хаалттай тул шууд API-ийн табуудыг нууна
    if (window.claude) document.querySelectorAll('#mktTabs [data-m=crypto],#mktTabs [data-m=live]').forEach(b => { b.hidden = true; });
  }
  // Бүх хэсгийн файл уншигдсаны дараа эхлүүлнэ
  addEventListener('DOMContentLoaded', start);
  // Утсанд нээх: QR кодыг утасны камераар уншуулахад түлхүүр, жагсаалт бүгд шилжинэ
  $('phoneBtn').hidden = !!window.claude;
  // Утсан дээр ховор хэрэглэх товчнуудыг "Бусад" цэсэнд хураана
  const phone = matchMedia('(max-width:900px)'), more = document.querySelector('.tools.end');
  const fit = () => phone.matches ? more.prepend($('ctype')) : document.querySelector('.tools').prepend($('ctype'));
  phone.addEventListener('change', fit); fit();
  document.addEventListener('click', e => { const o = !!e.target.closest('#moreBtn') && !more.classList.contains('open'); if (e.target.closest('#ctype')) return; more.classList.toggle('open', o); $('moreBtn').setAttribute('aria-expanded', o); });
  $('phoneBtn').onclick = () => {
    const p = new URLSearchParams({ k: store.get('vk', ''), t: store.get('tdkey', ''), f: JSON.stringify(S.favs) });
    const q = qrcode(0, 'L'); q.addData(location.origin + location.pathname + '#' + p); q.make();
    $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 12, scalable: true });
    $('qrMsg').textContent = store.get('vk', '') ? '' : 'Энэ төхөөрөмж дээр хувийн холбоосоо нээгээгүй тул урт түүх шилжихгүй.';
    $('phoneDlg').showModal();
  };
  // ---------- БУСАД ФАЙЛД НЭЭЛТТЭЙ ФУНЦУУД (draw.js, indui.js, watch.js) ----------
  window.Laa = { S, chart, $, esc, store, num, price, pct, pct2, cls, date, css, clone, ask, notice, on, emit, pick, route, INDEX, TFS, canon, isIntraday, LIVE, meta, download, symName, COLORS, load, openPanel, tab, digits, short, cfg, rpStop, rpInfo, paint, fetchBars, learn, real, now, matchTf };
  window.__laa = { S, chart };                               // алдаа хайхад хэрэгтэй
})();
