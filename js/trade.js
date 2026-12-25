/* REPLAY-ИЙН АРИЛЖАА: захиалгын самбар, данс, нээлттэй позиц, график дээрх TP/SL шугам.
   Тооцоог paper.js хийнэ. Энд зөвхөн дэлгэц ба үйлдэл. Бодит арилжаа огт хийхгүй. */
(() => {
  const { S, chart, $, esc, store, num, price, pct, pct2, cls, date, css, on, notice, meta, cfg, rpStop, rpInfo, openPanel, tab, digits } = Laa;
  const phone = matchMedia('(max-width:900px)'), box = $('trade'), body = $('rbody');
  let A = null, spec = null, acc = null, form = null, seq = 0, conv = null, rtab = 'open', prev = 'watch', setup = false, nClosed = 0;

  // ---------- ХЭРЭГСЛИЙН ТОДОРХОЙЛОЛТ ----------
  // size = 1 лот хэдэн нэгж вэ (MT5-ын түгээмэл хэмжээ, брокероос хамаарч өөр байж болно)
  function specOf() {
    if (S.m === 'mse') return { kind: 'mse', unit: 'ширхэг', size: 1, step: 1, cur: '₮', quote: '' };
    const k = meta()?.k, raw = S.sym.replace('/', '').toUpperCase(), base = raw.slice(0, 3), quote = raw.slice(3, 6);
    const lot = (kind, size, of, q = 'USD') => ({ kind, unit: 'лот', size, step: .01, of, cur: '$', quote: q });
    if (S.m === 'csv') return { kind: 'stock', unit: 'ширхэг', size: 1, step: 1, cur: '', quote: '' };
    if (S.m === 'crypto' || k === 'crypto' || /^(BTC|ETH|SOL|XRP|BNB)/.test(raw) && S.m === 'live') { const c = raw.replace(/USDT?$/, ''), last = S.bars.at(-1).close; return { kind: 'crypto', unit: c, size: 1, step: last > 1000 ? .001 : last > 10 ? .01 : 1, cur: '$', quote: 'USD' }; }
    if (/^XA[UG]|^XP[TD]/.test(raw)) return base === 'XAG' ? lot('fx', 5000, 'унц') : lot('fx', 100, 'унц');
    if (k === 'fx' || S.m === 'live' && S.sym.includes('/')) return lot('fx', 100000, base, quote);
    if (k === 'oil') return /GAS/.test(raw) ? lot('fx', 10000, 'MMBtu') : lot('fx', 1000, 'баррель');
    if (k === 'index') return lot('fx', 1, 'индекс', /^JPN/.test(raw) ? 'JPY' : 'USD');
    return { kind: 'stock', unit: 'ширхэг', size: 1, step: 1, cur: '$', quote: 'USD' };
  }
  // Ханш доллараар биш хэрэгсэлд (жишээ нь EUR/GBP) ашгийг доллар болгох өдрийн ханшийг ачаална
  async function loadConv() {
    const q = spec.quote, me = ++seq; conv = null;
    const fixed = r => { acc.rate = r; acc.ready = true; };
    acc.inv = false;
    if (!q || q === 'USD') return fixed(() => 1);
    if (/^USD/.test(S.sym.replace('/', ''))) { acc.inv = true; return fixed((t, p) => 1 / p); }  // USD/JPY: өөрийнх нь ханш хөрвүүлнэ
    const qq = q === 'CNH' ? 'CNY' : q, L = Laa.INDEX.world.list, d = L.find(x => x.s === qq + 'USD'), i = L.find(x => x.s === 'USD' + qq);
    acc.ready = false;
    try {
      const B = await Data.world((d || i).s); if (me !== seq) return;
      conv = B.map(b => [b.timestamp, d ? b.close : 1 / b.close]);
      // Тухайн өдрөөс ӨМНӨХ хамгийн сүүлийн хаалтын ханш: ирээдүйн ханш хэрэглэхгүй
      fixed(t => { const day = Math.floor(t / 864e5) * 864e5; let a = 0, z = conv.length - 1; while (a < z) { const m = (a + z + 1) >> 1; if (conv[m][0] < day) a = m; else z = m - 1; } return conv[a][1]; });
    } catch { if (me === seq) acc.err = 'Валют хөрвүүлэх ханш ачаалагдсангүй. Интернэтээ шалгаад replay-г дахин эхлүүлнэ үү.'; }
    if (me === seq && S.rp) update();
  }

  // ---------- ДАНС ----------
  const accKey = () => 'acc.' + spec.kind;
  function loadAcc() {
    const c = cfg(), a = store.get(accKey(), {}), ok = (v, d, lo, hi) => typeof v === 'number' && v >= lo && v <= hi ? v : d;
    acc = { cap: ok(a.cap, c.cap, 1, 1e15), lev: spec.kind === 'mse' ? 1 : ok(a.lev, spec.kind === 'fx' ? 100 : 1, 1, 1000), fee: ok(a.fee, c.fee, 0, 10), slip: ok(a.slip, c.slip, 0, 10), size: spec.size, ready: true, rate: () => 1, when: clock, real: t => Laa.real(t) };
    const t = Laa.TFS[S.m].find(x => x[0] === S.barsTf) || []; acc.len = { minute: 6e4, hour: 36e5, day: DAY, week: 7 * DAY, month: 31 * DAY }[t[2]] * t[3] || 0;   // нэг лааны урт
  }
  const money = (v, sign) => `${sign && v > 0 ? '+' : ''}${num(v, spec.cur === '$' ? 2 : 0)}${spec.cur}`;
  const lotsText = v => `${num(v, spec.step >= 1 ? 0 : spec.step >= .01 ? 2 : 3)} ${esc(spec.unit)}`;
  const bar = () => S.bars[S.rp.k - 1];
  // "1,000" = мянга, "0,5" = нэгийн тав: таслалын ард яг 3 орон биш бол бутархай гэж үзнэ
  const read = v => { const s = String(v ?? '').trim().replace(/^(\d+),(\d{1,2}|\d{4,})$/, '$1.$2').replace(/[,\s₮$]/g, ''); return s === '' ? NaN : Number(s); };
  const round = v => Math.floor(v / spec.step + 1e-9) * spec.step;
  const dp = () => digits(bar().close), px = v => +v.toFixed(dp());
  // Мөнгөөр хэдэн лот/ширхэг авч болохыг бодно (шимтгэл, барьцааг оруулаад)
  const need = (lots, dir) => { const p = bar().close * (1 + dir * acc.slip / 100), val = lots * acc.size * p * acc.rate(bar().timestamp, p); return { val, margin: val / acc.lev, fee: val * acc.fee / 100, px: p }; };
  const lotsFor = (sum, dir) => { const n = need(1, dir); return Math.max(0, +round(sum / (n.margin + n.fee)).toFixed(6)); };

  // ---------- ЗАХИАЛГЫН САМБАР ----------
  // Лааны хугацаа солих үед app.js эдгээрийг дуудна
  const run = (ev = S.rp.ev, seg) => Paper.run(S.bars, S.rp.k, acc.ready ? acc : { ...acc, rate: () => 1 }, acc.ready ? ev : [], S.rp.base, seg);
  const clock = i => S.rp?.part?.i === i ? S.rp.part.at : S.bars[i + 1] ? Laa.real(S.bars[i + 1].timestamp) : Laa.real(S.bars[i].timestamp) + 1;
  Laa.trade = {
    freeze: () => ({ recs: Paper.recs(run()), form: form && { ...form }, maxAt: clock(Math.min(S.rp.max, S.bars.length) - 1) }),
    complete: rest => Paper.recs(run(S.rp.ev, rest)),
    before: (recs, now) => Paper.recs({ closed: recs.filter(p => p.at1), open: recs.filter(p => !p.at1) }, now),
  };
  // Хуваасан дэлгэцийн бусад графикт позиц, SL, TP-ийг ижил харуулна
  Laa.trade.marks = () => !S.rp || !A ? { lines: [], trades: [] } : { lines: [...wanted()].map(([id, w]) => ({ id, ...w })), trades: [...A.closed, ...A.open] };
  Laa.trade.tag = tagOf;
  const traded = () => S.rp.ev.length || S.rp.base?.recs.length;
  // Барьсан хугацааг уншихад амар болгоно: 45 мин, 4 цаг 30 мин, 2 өдөр 5 цаг, 23 өдөр
  const held = ms => {
    const m = Math.max(0, Math.round(ms / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), r = m % 60;
    return d ? `${num(d, 0)} өдөр${h && d < 14 ? ` ${h} цаг` : ''}` : h ? `${h} цаг${r ? ` ${r} мин` : ''}` : `${r} мин`;
  };
  // Өдрийн график дээр амралтын өдрийг хассан арилжааны өдрийг бас хэлнэ
  const tdays = n => Laa.canon(S.barsTf) === 'D' ? `<br><small class="mute">${num(n, 0)} арилжааны өдөр</small>` : '';
  // Арилжааны хэв маяг: барьсан хугацаагаар нь бүлэглэнэ
  const DAY = 864e5, SPAN = [['Day trade, 1 өдрөөс бага', DAY], ['1-7 өдөр', 7.0001 * DAY], ['1-4 долоо хоног', 28.0001 * DAY], ['1-3 сар', 92 * DAY], ['3 сараас урт', Infinity]];
  function spans(C) {
    const avg = L => L.length ? held(L.reduce((a, p) => a + p.t1 - p.t0, 0) / L.length) : '–', W = C.filter(p => p.pnl > 0), Z = C.filter(p => p.pnl <= 0);
    const rows = SPAN.map(([n, hi], i) => [n, C.filter(p => p.t1 - p.t0 < hi && p.t1 - p.t0 >= (i ? SPAN[i - 1][1] : 0))]).filter(r => r[1].length);
    return `<p class="about">Дундаж барьсан хугацаа: <b>${avg(C)}</b>. Ашигтай нь ${avg(W)}, алдагдалтай нь ${avg(Z)}.</p>
      <div class="scroll"><table class="tspan"><thead><tr><th>Барьсан хугацаа</th><th>Тоо</th><th>Ашигтай нь</th><th>Нийт ашиг</th></tr></thead><tbody>${rows.map(([n, L]) => { const s = L.reduce((a, p) => a + p.pnl, 0); return `<tr><td>${n}</td><td>${L.length}</td><td>${num(L.filter(p => p.pnl > 0).length / L.length * 100, 0)}%</td><td class="${cls(s)}">${money(s, 1)}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  const newForm = dir => ({ dir, lots: '', sl: '', tp: '' });
  // SL, TP-ийн анхны санал: ердийн хэлбэлзлийн (ATR 14) 2 ба 4 дахин
  function suggest(what) {
    const k = S.rp.k, L = S.bars.slice(Math.max(1, k - 14), k); let s = 0;
    L.forEach((b, i) => { const c = S.bars[Math.max(1, k - 14) + i - 1].close; s += Math.max(b.high - b.low, Math.abs(b.high - c), Math.abs(b.low - c)); });
    const atr = s / L.length || bar().close * .01;
    return Math.max(px(bar().close * .001), px(bar().close + form.dir * atr * (what === 'tp' ? 4 : -2)));
  }
  // SL, TP буруу талд байвал шалтгааныг хэлнэ
  function bad(dir, sl, tp) {
    const c = bar().close, t = v => price(v);
    if (sl && dir * (c - sl) <= 0) return `SL нь одоогийн ханшаас (${t(c)}) ${dir > 0 ? 'доогуур' : 'дээгүүр'} байх ёстой.`;
    if (tp && dir * (tp - c) <= 0) return `TP нь одоогийн ханшаас (${t(c)}) ${dir > 0 ? 'дээгүүр' : 'доогуур'} байх ёстой.`;
    return '';
  }
  const gain = (dir, lots, from, to) => { const g = dir * (to - from) * lots * acc.size * acc.rate(bar().timestamp, to), f = (from + to) * lots * acc.size * acc.rate(bar().timestamp, to) * acc.fee / 100; return g - f; };

  function renderTicket() {
    if (!S.rp || !acc) return;
    const mse = spec.kind === 'mse', d = form.dir;
    const levs = spec.kind === 'fx' ? [1, 10, 20, 30, 50, 100, 200, 500] : [1, 2, 5, 10, 20, 50, 100];
    box.innerHTML = `<div class="phead"><b>Дасгалын арилжаа</b><button class="x" data-t="hide" aria-label="Хаах">×</button></div>
      <div class="tacc"><span>Данс <b>${money(acc.cap)}</b>${mse ? '' : `<span class="mute">, хөшүүрэг 1:${acc.lev}</span>`}</span><button class="ghost" data-t="setup" aria-expanded="${setup}">Тохируулах</button></div>
      ${setup ? `<form id="tSet" class="tset">
        <label>Эхлэх мөнгө ${spec.cur}<input id="tCap" inputmode="decimal" value="${num(acc.cap, 0)}"></label>
        ${mse ? '' : `<label>Хөшүүрэг<select id="tLev">${levs.map(v => `<option value="${v}"${v === acc.lev ? ' selected' : ''}>${v === 1 ? 'Байхгүй (1:1)' : '1:' + v}</option>`).join('')}</select></label>`}
        <label>Шимтгэл %<input id="tFee" inputmode="decimal" value="${acc.fee}"></label>
        <label>Ханшийн зөрүү %<input id="tSlip" inputmode="decimal" value="${acc.slip}"></label>
        <p class="about">${mse ? 'Шимтгэлээ өөрийн брокерынхоор солиорой.' : 'Хөшүүрэг өндөр бол барьцаа бага, харин алдагдал хурдан данс хоослоно. Хоногийн хүү (swap) тооцоогүй.'}${traded() ? ' Хадгалахад хийсэн арилжаа арилж, данс шинээр эхэлнэ.' : ''}</p>
        <p class="warn" id="tSetErr" hidden></p><button class="main">Хадгалах</button></form>` : ''}
      ${mse ? '' : `<div class="tside"><button data-t="buy" class="b" aria-pressed="${d > 0}">Авах</button><button data-t="sell" class="s" aria-pressed="${d < 0}">Зарах (short)</button></div>`}
      <p class="tpx"><span class="mute">Одоогийн ханш</span> <b id="tPx"></b></p>
      <div class="tpair"><label>Хэмжээ, ${esc(spec.unit)}<input id="tLots" inputmode="decimal" autocomplete="off" value="${esc(form.lots)}" placeholder="0"></label>
        <label>${acc.lev > 1 ? 'Барьцаа' : 'Мөнгөн дүн'}, ${spec.cur || 'дүн'}<input id="tSum" inputmode="decimal" autocomplete="off" placeholder="0"></label></div>
      <div class="tq">${[25, 50, 75, 100].map(v => `<button class="ghost" data-q="${v}">${v}%</button>`).join('')}</div>
      ${['sl', 'tp'].map(k => `<div class="tlv ${k}"><label class="chk"><input type="checkbox" data-c="${k}"${form[k] !== '' ? ' checked' : ''}> ${k === 'sl' ? 'SL: алдагдлаа зогсоох' : 'TP: ашгаа авах'}</label>
        ${form[k] !== '' ? `<div class="tpair"><label>Ханш<input data-v="${k}" inputmode="decimal" autocomplete="off" value="${esc(form[k])}"></label><label>Хувь %<input data-p="${k}" inputmode="decimal" autocomplete="off"></label></div>` : ''}</div>`).join('')}
      <dl id="tInfo"></dl><p class="warn" id="tErr" hidden></p><p class="about" id="tWarn"></p>
      <button class="tgo ${d > 0 ? 'b' : 's'}" id="tGo"></button>`;
    calc();
  }
  // Оруулсан тоо өөрчлөгдөх бүрд холбоотой нүд, тайлбарыг шинэчилнэ. skip = хэрэглэгч яг одоо бичиж байгаа нүд
  function calc(skip) {
    if (!S.rp || !form || !$('tGo')) return;
    const set = (el, v) => { if (el && el !== skip && el !== document.activeElement) el.value = v; };
    const d = form.dir, c = bar().close, lots = read(form.lots) || 0, n = need(lots, d), sl = read(form.sl) || 0, tp = read(form.tp) || 0;
    $('tPx').textContent = price(c) + (spec.quote && spec.quote !== 'USD' ? ' ' + spec.quote : spec.cur);
    if (skip !== $('tSum')) set($('tSum'), lots ? num(n.margin + n.fee, spec.cur === '$' ? 2 : 0) : '');
    set($('tLots'), form.lots);
    for (const k of ['sl', 'tp']) { const v = read(form[k]); set(box.querySelector(`[data-v=${k}]`), form[k]); set(box.querySelector(`[data-p=${k}]`), v ? Math.abs((v / n.px - 1) * 100).toFixed(2) : ''); }
    const row = (a, b, x = '') => `<dt>${a}</dt><dd class="${x}">${b}</dd>`, g = v => gain(d, lots, n.px, v), share = v => ` (${pct2(v / A.eq * 100)})`;
    let h = '';
    if (spec.unit === 'лот' && lots) h += row('Нийт хэмжээ', `${num(lots * acc.size, 0)} ${esc(spec.of)}`);
    if (lots) h += (acc.lev > 1 ? row('Позицын үнэ', money(n.val)) : '') + row('Орох шимтгэл', money(n.fee));
    if (lots && sl) h += row('SL-д хүрвэл', money(g(sl), 1) + share(g(sl)), 'dn');
    if (lots && tp) h += row('TP-д хүрвэл', money(g(tp), 1) + share(g(tp)), g(tp) > 0 ? 'up' : 'dn');
    if (sl && tp) h += row('Эрсдэл : ашиг', '1 : ' + num(Math.abs((tp - n.px) / (n.px - sl)), 1));
    h += row('Чөлөөт мөнгө', money(A.free));
    $('tInfo').innerHTML = h;
    // Захиалга өгөх боломжгүй шалтгаан
    const max = lotsFor(A.free, d), other = A.open.some(p => p.dir !== d);
    const err = acc.err || (other ? 'Эсрэг чиглэлийн позиц нээлттэй байна. Эхлээд түүнийгээ хаана уу.' : lots < 0 || form.lots !== '' && isNaN(read(form.lots)) ? 'Хэмжээг эерэг тоогоор бичнэ үү.'
      : Math.abs(lots - +round(lots).toFixed(6)) > 1e-9 ? `Хамгийн бага алхам ${spec.step} ${spec.unit}.` : lots > max ? `Мөнгө хүрэлцэхгүй. Дээд тал нь ${lotsText(max).replace(/&[^;]+;/g, '')}.` : bad(d, sl, tp));
    $('tErr').hidden = !err; $('tErr').textContent = err;
    // МХБ: тэр өдрийн арилжаанаас хэт том захиалга бодитоор биелэхгүй
    const v = bar().volume; $('tWarn').textContent = spec.kind === 'mse' && lots && v > 0 && lots > v * .2 ? `Энэ өдөр нийт ${num(v, 0)} ширхэг арилжигдсан. Захиалга чинь түүний ${num(lots / v * 100, 0)}% тул бодит байдалд бүтнээрээ биелэхгүй байж магадгүй.` : '';
    // Хөшүүрэгтэй үед SL-д хүрэхээс өмнө барьцаа дуусах эсэхийг туршиж үзээд сануулна
    if (!err && lots && acc.ready) {
      const t = run([...S.rp.ev, { k: S.rp.k, type: 'open', id: 'x', dir: d, lots, sl: 0, tp: 0 }]).stop;
      if (t && (!sl || d * (t - sl) > 0)) $('tWarn').textContent = sl ? `Анхаар: ханш SL-д хүрэхээс өмнө ${price(t)} дээр барьцаа дуусаж, позиц хүчээр хаагдана. Хэмжээгээ багасгаарай.` : `Ханш ${price(t)} хүрвэл барьцаа дуусаж, позиц хүчээр хаагдана.`;
    }
    $('tGo').disabled = !!err || !lots || !acc.ready;
    $('tGo').textContent = !acc.ready ? 'Валютын ханш ачаалж байна' : lots ? `${A.open.length ? 'Нэмж ' : ''}${d > 0 ? A.open.length ? 'авах' : 'Авах' : A.open.length ? 'зарах' : 'Зарах'}: ${num(lots, spec.step >= 1 ? 0 : spec.step >= .01 ? 2 : 3)} ${spec.unit}` : 'Хэмжээгээ оруулна уу';
    lines();
  }
  const setLots = v => { form.lots = v ? String(v) : ''; };
  box.oninput = e => {
    const t = e.target, v = read(t.value);
    if (t.id === 'tLots') form.lots = t.value.trim() === '' ? '' : String(read(t.value));
    else if (t.id === 'tSum') setLots(v > 0 ? lotsFor(v, form.dir) : 0);
    else if (t.dataset.v) form[t.dataset.v] = String(read(t.value) || 0);
    else if (t.dataset.p) { const k = t.dataset.p, s = form.dir * (k === 'tp' ? 1 : -1); form[k] = v > 0 ? String(px(need(1, form.dir).px * (1 + s * v / 100))) : '0'; }
    else if (t.dataset.c) { form[t.dataset.c] = t.checked ? String(suggest(t.dataset.c)) : ''; return renderTicket(); }
    else return;
    calc(t);
  };
  box.onclick = e => {
    const q = e.target.dataset.q, t = e.target.dataset.t;
    if (q) { setLots(lotsFor(A.free * q / 100, form.dir)); calc(); }
    if (t === 'setup') { setup = !setup; renderTicket(); }
    if (t === 'hide') close();
    if (t === 'buy' || t === 'sell') turn(t === 'buy' ? 1 : -1);
    if (e.target.id === 'tGo') send();
  };
  // Чиглэл солиход SL, TP-ийг нөгөө талд нь шилжүүлнэ
  function turn(dir) {
    if (form.dir !== dir) { form.dir = dir; for (const k of ['sl', 'tp']) if (form[k] !== '') form[k] = String(suggest(k)); }
    renderTicket();
  }
  box.onsubmit = e => {
    e.preventDefault();
    const cap = read($('tCap').value), fee = read($('tFee').value), slip = read($('tSlip').value), er = $('tSetErr');
    er.textContent = !(cap > 0) ? 'Эхлэх мөнгөө 0-ээс их тоогоор бичнэ үү.' : !(fee >= 0 && fee <= 10 && slip >= 0 && slip <= 10) ? 'Шимтгэл, зөрүү 0-10 хувийн хооронд байна.' : '';
    er.hidden = !er.textContent; if (er.textContent) return;
    store.set(accKey(), { cap, fee, slip, lev: $('tLev') ? +$('tLev').value : 1 });
    Object.assign(acc, { cap, fee, slip, lev: $('tLev') ? +$('tLev').value : 1 }); setup = false; reset();
  };
  function reset() { S.rp.ev = []; S.rp.base = null; S.rp.k0 = S.rp.k; nClosed = 0; rtab = 'open'; update(); renderTicket(); notice(''); }
  // Захиалга өгөх
  function send() {
    const r = S.rp, sl = read(form.sl) || 0, tp = read(form.tp) || 0;
    r.ev.push({ k: r.k, type: 'open', id: 'p' + Date.now(), dir: form.dir, lots: read(form.lots), sl, tp, seen: r.k < r.max });
    form = { ...newForm(form.dir), lots: form.lots }; rtab = 'open'; update(); renderTicket();   // хэмжээ үлдэнэ: дахин дарж нэмж авна
    if (phone.matches) close();
  }
  // Самбарыг нээх, хаах. Утсан дээр доороос гарч ирнэ
  function open(dir) {
    rpStop(); if (dir && form.dir !== dir) form = newForm(dir);
    if (phone.matches) { document.body.classList.add('tk'); tab('chart'); } else if (S.panel !== 'trade') openPanel('trade');
    renderTicket(); if (!phone.matches) $('tLots').focus();
  }
  function close() { document.body.classList.remove('tk'); if (S.panel === 'trade') openPanel(''); lines(); }
  $('rpBuy').onclick = () => open(1); $('rpShort').onclick = () => open(-1);
  $('rpSell').onclick = () => { for (const p of A.open) S.rp.ev.push({ k: S.rp.k, type: 'close', id: p.id }); rpStop(); update(); };

  // ---------- НЭЭЛТТЭЙ БА ХААГДСАН ПОЗИЦ ----------
  const side = p => `<b class="${p.dir > 0 ? 'up' : 'dn'}">${p.dir > 0 ? 'Авсан' : 'Зарсан'}</b>`;
  const pl = p => `${money(p.pnl, 1)} <small>${pct(p.pct)}</small>`;
  const kpis = () => {
    const tot = A.eq - acc.cap, un = A.open.reduce((a, p) => a + p.pnl, 0), k = (a, b, x = '') => `<div><span>${a}</span><b class="${x}">${b}</b></div>`;
    return k('Дансны үнэлгээ', money(A.eq)) + k('Нийт ашиг', `${money(tot, 1)} (${pct2(tot / acc.cap * 100)})`, cls(tot)) + k('Нээлттэй ашиг', money(un, 1), cls(un)) + k('Чөлөөт мөнгө', money(A.free))
      + (acc.lev > 1 ? k('Барьцаа', money(A.margin)) + k('Барьцааны түвшин', A.margin ? num(A.eq / A.margin * 100, 0) + '%' : '–', A.margin && A.eq / A.margin < 1 ? 'dn' : '') : '');
  };
  function table() {
    // SL, TP нүдэнд бичиж байх үед хүснэгтийг дахин зурахгүй, зөвхөн ашгийг шинэчилнэ
    if (body.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && body.querySelector('.kpi')) {
      body.querySelector('.kpi').innerHTML = kpis();
      if (A.open.every(p => body.querySelector(`[data-pl="${p.id}"]`)) && body.querySelectorAll('[data-pl]').length === A.open.length) { for (const p of A.open) { const c = body.querySelector(`[data-pl="${p.id}"]`); c.innerHTML = pl(p); c.className = cls(p.pnl); } return; }
    }
    const O = A.open, C = A.closed, win = C.filter(p => p.pnl > 0).length, seen = C.filter(p => p.seen).length;
    const inp = (p, k) => `<input data-m="${k}" data-id="${p.id}" inputmode="decimal" autocomplete="off" aria-label="${k.toUpperCase()}" value="${p[k] ? +p[k].toFixed(dp()) : ''}" placeholder="–">`;
    body.innerHTML = `<div class="kpi">${kpis()}</div>
      <div class="ttabs"><button data-r="open" aria-pressed="${rtab === 'open'}">Нээлттэй позиц ${O.length}</button><button data-r="closed" aria-pressed="${rtab === 'closed'}">Хаагдсан ${C.length}</button>${traded() ? '<button data-r="reset">Данс шинээр эхлэх</button>' : ''}</div>`
      + (rtab === 'open' ? (O.length ? `<div class="scroll"><table class="tpos"><thead><tr><th>Тал</th><th>Хэмжээ</th><th>Орсон ханш</th><th>Одоо</th><th>SL</th><th>TP</th><th>Ашиг</th><th></th></tr></thead><tbody>${O.map(p => `<tr><td>${side(p)} <small class="mute">${date(S.bars[p.i].timestamp)}, ${held(p.held)}</small></td><td>${lotsText(p.lots)}</td><td>${price(p.px)}</td><td>${price(bar().close)}</td><td>${inp(p, 'sl')}</td><td>${inp(p, 'tp')}</td><td data-pl="${p.id}" class="${cls(p.pnl)}">${pl(p)}</td><td>${round(p.lots / 2) > 0 && p.lots > spec.step ? `<button class="ghost" data-half="${p.id}">Хагасыг</button> ` : ''}<button class="ghost" data-x="${p.id}">Хаах</button></td></tr>`).join('')}</tbody></table></div>${O.length > 1 ? `<p class="about">Нийт ${lotsText(O.reduce((a, p) => a + p.lots, 0))}, дундаж орсон ханш <b>${price(O.reduce((a, p) => a + p.px * p.lots, 0) / O.reduce((a, p) => a + p.lots, 0))}</b>, нийлбэр ашиг <b class="${cls(O.reduce((a, p) => a + p.pnl, 0))}">${money(O.reduce((a, p) => a + p.pnl, 0), 1)}</b></p>` : ''}${A.stop ? `<p class="about">Ханш ${price(A.stop)} хүрвэл барьцаа дуусаж, бүх позиц хүчээр хаагдана.</p>` : ''}`
        : '<p class="mute">Нээлттэй позиц алга. "Авах" дарж хэмжээ, SL, TP-гээ оруулна уу. Гарын товч: сум = урагш, хойш нэг лаа, Space = тоглуулах.</p>')
        : C.length ? `<p class="about">${C.length} арилжаа, ${num(win / C.length * 100, 0)}% нь ашигтай.${seen ? ` Үүнээс ${seen}-г өмнө нь үзсэн хэсэгт нээсэн тул дүнд бүү тооц.` : ''}</p><div class="scroll"><table class="tcl"><thead><tr><th>Тал</th><th>Хэмжээ</th><th>Нээсэн</th><th>Ханш</th><th>Хаасан</th><th>Ханш</th><th>Барьсан</th><th>Шалтгаан</th><th>Ашиг</th></tr></thead><tbody>${[...C].reverse().map(p => `<tr><td>${side(p)}</td><td>${lotsText(p.lots)}</td><td>${date(S.bars[p.i].timestamp)}</td><td>${price(p.px)}</td><td>${date(S.bars[p.j].timestamp)}</td><td>${price(p.xpx)}</td><td><b>${held(p.t1 - p.t0)}</b>${tdays(p.j - p.i)}</td><td>${p.why === 'Барьцаа' ? 'Барьцаа дууссан' : p.why}</td><td class="${cls(p.pnl)}">${pl(p)}</td></tr>`).join('')}</tbody></table></div>${spans(C)}`
          : '<p class="mute">Хаагдсан арилжаа алга.</p>');
  }
  body.addEventListener('click', e => {
    if (!S.rp) return; const t = e.target.dataset, ev = (id, lots) => { S.rp.ev.push({ k: S.rp.k, type: 'close', id, lots }); update(); };
    if (t.r === 'reset') return Laa.ask('Бүх арилжааг арилгаж, дансаа эхний мөнгөөр шинээр эхлүүлэх үү?', 'Тийм').then(y => y && S.rp && reset());
    if (t.r) { rtab = t.r; table(); }
    if (t.x) ev(t.x);
    if (t.half) { const p = A.open.find(o => o.id === t.half); ev(t.half, +round(p.lots / 2).toFixed(6)); }
  });
  // Хүснэгтээс эсвэл графикаас SL, TP өөрчлөх
  function modify(id, k, v) {
    const p = A.open.find(o => o.id === id); if (!p) return;
    const n = { sl: p.sl, tp: p.tp, [k]: v }, er = isNaN(v) || v < 0 ? 'Ханшийг тоогоор бичнэ үү.' : bad(p.dir, k === 'sl' ? v : 0, k === 'tp' ? v : 0);
    notice(er); if (!er) S.rp.ev.push({ k: S.rp.k, type: 'mod', id, ...n });
    update();
  }
  body.addEventListener('change', e => { const t = e.target; if (S.rp && t.dataset.m) { const v = t.value.trim() === '' ? 0 : read(t.value); t.blur(); modify(t.dataset.id, t.dataset.m, v); } });
  body.addEventListener('keydown', e => { if (S.rp && e.key === 'Enter' && e.target.dataset.m) e.target.blur(); });

  // ---------- ГРАФИК ДЭЭРХ ШУГАМ ----------
  klinecharts.registerOverlay({
    name: 'laaOrder', totalStep: 2,
    createPointFigures: ({ coordinates: c, overlay: o, bounding: b }) => {
      if (!c.length) return []; const x = o.extendData, y = c[0].y, v = o.points[0].value, col = css(x.c);
      return [{ type: 'line', attrs: { coordinates: [{ x: 0, y }, { x: b.width, y }] }, styles: { color: col, size: 1, style: x.k ? 'dashed' : 'solid', dashedValue: [5, 4] } },
        { type: 'text', attrs: { x: x.k ? b.width - 8 - (x.dx || 0) : 8 + (x.dx || 0), y, text: x.text(v), align: x.k ? 'right' : 'left', baseline: 'middle' }, styles: { color: css('--pane'), backgroundColor: col, size: 12, family: 'Onest,sans-serif', paddingLeft: 6, paddingRight: 6, paddingTop: 4, paddingBottom: 4, borderRadius: 4, borderSize: 0 } }];
    },
    createYAxisFigures: ({ coordinates: c, overlay: o }) => c.length ? [{ type: 'text', ignoreEvent: true, attrs: { x: 0, y: c[0].y, text: price(o.points[0].value), align: 'left', baseline: 'middle' }, styles: { color: css('--pane'), backgroundColor: css(o.extendData.c), size: 12, family: 'Onest,sans-serif', paddingLeft: 4, paddingRight: 4, paddingTop: 3, paddingBottom: 3, borderSize: 0 } }] : [],
  });
  const have = new Set(); let drag = '';
  // Байх ёстой шугамуудыг жагсааж, графикт байгаатай нь тулгана
  function wanted() {
    const W = new Map(), shownForm = form && (S.panel === 'trade' || document.body.classList.contains('tk'));
    if (S.rp && A) {
      for (const p of A.open) {
        W.set('p' + p.id, { v: p.px, c: p.pnl >= 0 ? '--up' : '--dn', text: () => `${p.dir > 0 ? 'Авсан' : 'Зарсан'} ${lotsText(p.lots)}  ${money(p.pnl, 1)} (${pct(p.pct)})` });
        for (const k of ['sl', 'tp']) if (p[k]) W.set(k + p.id, { v: p[k], k, c: k === 'sl' ? '--dn' : '--up', text: v => `${k.toUpperCase()}  ${money(gain(p.dir, p.lots, p.px, v), 1)}`, set: v => modify(p.id, k, v) });
      }
      if (shownForm) for (const k of ['sl', 'tp']) if (read(form[k]) > 0) W.set('f' + k, { v: read(form[k]), k, c: k === 'sl' ? '--dn' : '--up', text: v => { const l = read(form.lots) || 0; return `Шинэ ${k.toUpperCase()}${l ? '  ' + money(gain(form.dir, l, need(1, form.dir).px, v), 1) : ''}`; }, set: v => { form[k] = String(v); calc(); } });
    }
    return W;
  }
  function lines() {
    const W = wanted();
    // Позицын шошго зүүн захад, SL/TP-ийнх баруун захад. Ойрхон бол дараагийнхыг нь хажуу тийш шилжүүлнэ
    const used = []; for (const w of W.values()) { const y = chart.convertToPixel([{ value: w.v }], { paneId: 'candle_pane' })[0]?.y ?? 0; w.dx = used.filter(u => u[1] === !!w.k && Math.abs(u[0] - y) < 22).length * (phone.matches ? 120 : 250); used.push([y, !!w.k]); }
    for (const id of [...have]) if (!W.has(id)) { chart.removeOverlay({ id: 'ord-' + id }); have.delete(id); }
    for (const [id, w] of W) {
      if (drag === id) continue; const o = { id: 'ord-' + id, points: [{ value: w.v }], extendData: w };
      if (have.has(id)) chart.overrideOverlay(o);
      else { have.add(id); chart.createOverlay({ ...o, name: 'laaOrder', groupId: 'rp', lock: !w.k, needDefaultPointFigure: false,
        onPressedMoveStart: () => { drag = id; rpStop(); return false; },
        onPressedMoveEnd: e => { drag = ''; const v = px(e.overlay.points[0].value); e.overlay.extendData.set?.(v); return false; } }); }
    }
  }
  // Арилжаа бүрийг орсон цэгээс гарсан (эсвэл одоогийн) цэг хүртэл зурна: ашигтай бол ногоон, алдагдалтай бол улаан
  klinecharts.registerOverlay({
    name: 'laaTrade', totalStep: 3,
    createPointFigures: ({ coordinates: [a, b], overlay: o }) => {
      if (!a || !b) return []; const x = o.extendData, col = css(x.c), F = [], tag = (p, text, bg, up) => ({ type: 'text', ignoreEvent: true, attrs: { x: p.x, y: p.y + (up ? -14 : 14), text, align: 'center', baseline: up ? 'bottom' : 'top' }, styles: { color: css('--pane'), backgroundColor: bg, size: 12, family: 'Onest,sans-serif', paddingLeft: 5, paddingRight: 5, paddingTop: 3, paddingBottom: 3, borderRadius: 4, borderSize: 0 } });
      if (x.open && b.x > a.x) F.push({ type: 'polygon', ignoreEvent: true, attrs: { coordinates: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }] }, styles: { style: 'fill', color: col + '2e' } });
      F.push({ type: 'line', ignoreEvent: true, attrs: { coordinates: [a, b] }, styles: { color: col, size: 2, style: x.open ? 'solid' : 'dashed', dashedValue: [4, 4] } });
      // Орсон цэг: яг орсон ханш дээр цагаан хүрээтэй дугуй, дэргэд нь чиглэлийн сум
      const s = x.dir, ink = css('--blue');
      F.push({ type: 'circle', ignoreEvent: true, attrs: { x: a.x, y: a.y, r: 5 }, styles: { style: 'stroke_fill', color: ink, borderColor: css('--pane'), borderSize: 2 } });
      F.push({ type: 'polygon', ignoreEvent: true, attrs: { coordinates: [{ x: a.x, y: a.y + 7 * s }, { x: a.x - 6, y: a.y + 14 * s }, { x: a.x + 6, y: a.y + 14 * s }] }, styles: { style: 'fill', color: ink } });
      F.push(tag(a, x.from, ink, s < 0));
      if (!x.open) { F.push({ type: 'circle', ignoreEvent: true, attrs: { x: b.x, y: b.y, r: 5 }, styles: { style: 'stroke_fill', color: col, borderColor: css('--pane'), borderSize: 2 } }); F.push(tag(b, x.to, col, s > 0)); }
      return F;
    },
  });
  function tagOf(p) { return { dir: p.dir, open: !p.at1, c: p.pnl >= 0 ? '--up' : '--dn', from: p.dir > 0 ? 'Авав' : 'Зарав', to: `${p.why === 'Гараар' ? 'Хаав' : p.why || ''} ${pct(p.pct)}${p.t1 ? ', ' + held(p.t1 - p.t0) : ''}` }; }
  let marks = '';
  function marker() {
    const M = !S.rp || !A ? [] : [...A.closed, ...A.open].map(p => [p.i, p.px, p.at1 ? p.j : S.rp.k - 1, p.at1 ? p.xpx : bar().close, tagOf(p)]);
    const key = JSON.stringify(M); if (key === marks) return; marks = key;
    chart.removeOverlay({ groupId: 'rpm' });
    for (const [i, v, j, w, x] of M) chart.createOverlay({ name: 'laaTrade', groupId: 'rpm', lock: true, needDefaultPointFigure: false, extendData: x, points: [{ timestamp: S.bars[i].timestamp, value: v }, { timestamp: S.bars[j].timestamp, value: w }] });
  }

  // ---------- ШИНЭЧЛЭЛ ----------
  function update() {
    const r = S.rp; if (!r || !acc) return;
    A = run();
    // TP, SL ажиллавал тоглуулахыг зогсоож мэдэгдэнэ
    const fresh = A.closed.slice(nClosed).filter(p => p.why !== 'Гараар' && p.j === r.k - 1); nClosed = A.closed.length;
    if (fresh.length) { rpStop(); notice(fresh.map(p => `${p.why === 'Барьцаа' ? 'Барьцаа дуусаж позиц хүчээр хаагдлаа' : p.why + ' ажиллалаа'}: ${money(p.pnl, 1)}, ${held(p.t1 - p.t0)} барьсан`).join('. ')); }
    const t = A.eq - acc.cap, un = A.open.reduce((a, p) => a + p.pnl, 0);
    $('rpInfo').innerHTML = `${date(bar().timestamp)} <span class="mute">Данс</span> <b>${money(A.eq)}</b> <b class="${cls(t)}">${pct2(t / acc.cap * 100)}</b>${A.open.length ? ` <span class="mute">Нээлттэй</span> <b class="${cls(un)}">${money(un, 1)}</b>` : ''}`;
    $('rpSell').disabled = !A.open.length; $('rpSell').textContent = A.open.length > 1 ? 'Бүгдийг хаах' : 'Хаах';
    table(); marker(); calc(); lines(); Laa.emit('marks');
  }
  on('rp', update);
  on('replay', () => {
    seq++; have.clear(); marks = ''; drag = ''; nClosed = 0; A = null; form = null; setup = false; rtab = 'open';
    chart.removeOverlay({ groupId: 'rp' }); chart.removeOverlay({ groupId: 'rpm' }); document.body.classList.remove('tk');
    if (!S.rp) { box.innerHTML = ''; if (S.panel === 'trade') openPanel(prev); return; }
    spec = specOf(); loadAcc(); form = S.rp.form ? { ...S.rp.form } : newForm(1); $('rpShort').hidden = spec.kind === 'mse'; $('rpShort').textContent = 'Зарах';
    loadConv(); A = run([]); nClosed = A.closed.length;
    if (S.panel !== 'trade') prev = S.panel;
    if (!phone.matches) openPanel('trade'); renderTicket();
  });
  on('panel', p => { if (p === 'trade' && S.rp) renderTicket(); else lines(); });
  on('theme', () => { if (S.rp) lines(); });
})();
