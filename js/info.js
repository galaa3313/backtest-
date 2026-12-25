/* МЭДЭЭЛЛИЙН САМБАР: графикийн зүүн талд тухайн хэрэгслийн үзүүлэлт, санхүү, мэдээ.
   Ханшийн үзүүлэлтийг өдрийн лаанаас бодно. МХБ-ийн санхүү, мэдээ нь биржийн хуудаснаас хуулж оруулснаас,
   гадаадынх нь хэрэглэгчийн өөрийн Finnhub түлхүүрээр шууд ирнэ. Replay-д тухайн үед мэдэгдэж байсныг л харуулна. */
(() => {
  const { S, $, esc, store, num, price, pct2, cls, on, INDEX, TFS, canon, fetchBars, real, notice, symName } = Laa, box = $('info'), btn = $('infoBtn'), DAY = 864e5;
  const ymd = t => new Date(t).toISOString().slice(0, 10), shown = () => document.body.dataset.info === 'on';
  // Том тоог богиносгоно: 28.08 их наяд
  const big = (v, u = '') => v == null || isNaN(v) ? null : (Math.abs(v) >= 1e12 ? num(v / 1e12, 2) + ' их наяд' : Math.abs(v) >= 1e9 ? num(v / 1e9, 2) + ' тэрбум' : Math.abs(v) >= 1e6 ? num(v / 1e6, 2) + ' сая' : num(v, 0)) + u;
  let seq = 0, D = null, timer = 0, paste = false;            // D = одоо харуулж буй хэрэгслийн дата

  // ---------- ЭХ МЭДЭЭЛЭЛ ----------
  const mseOf = s => { const a = window.MSE_FUND?.[s], b = store.get('fund.' + s, null); return b ? Fund.merge(a, b) : a || null; };
  // АНУ-ын хувьцаа, сан эсэх. Валют, металл, криптод ерөнхий мэдээ авна
  const ticker = () => S.m === 'live' && !S.sym.includes('/') ? S.sym : S.m === 'world' && /stock|etf/.test(Laa.meta()?.k) ? S.sym : '';
  const topic = () => S.m === 'crypto' || /^(BTC|ETH)/.test(S.sym) ? 'crypto' : S.m === 'csv' ? '' : S.sym.includes('/') || S.m === 'mt5' || Laa.meta()?.k === 'fx' ? 'forex' : 'general';
  // Finnhub: нэг асуултыг тодорхой хугацаанд санаж, эрхийг хэмнэнэ
  const memo = new Map();
  function ask(path, age = 9e5) {
    const c = memo.get(path); if (c && Date.now() - c.t < age) return c.p;
    const p = remember(path, async () => {
      const r = await fetch(`https://finnhub.io/api/v1/${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(store.get('fhkey', ''))}`).catch(() => { throw new Error('Мэдээний серверт холбогдсонгүй. Интернэтээ шалгана уу.'); });
      if (r.status === 401) throw new Error('Finnhub түлхүүр буруу байна.'); if (r.status === 429) throw new Error('Минутын хүсэлтийн тоо дууслаа. Нэг минутын дараа дахин нээнэ үү.');
      if (r.status === 403) throw new Error('Энэ мэдээлэл үнэгүй эрхэд багтдаггүй.'); if (!r.ok) throw new Error('Мэдээний сервер хариу өгсөнгүй.'); return r.json();
    });
    memo.set(path, { t: Date.now(), p }); if (memo.size > 60) memo.delete(memo.keys().next().value); p.catch(() => memo.delete(path)); return p;
  }

  // Хариу бүрийг энэ төхөөрөмжид хадгална. Мэдээ нэмэгдэж хуримтлагдана, сервер зогсвол хадгалснаас харуулна
  async function remember(path, job) {
    const q = new URLSearchParams(path.split('?')[1]), kind = path.split('?')[0], list = /news/.test(kind), id = `~fh|${q.get('symbol') || q.get('category') || ''}|${kind}`, old = await Data.files.get(id).catch(() => null);
    let v; try { v = await job(); } catch (e) { if (!old) throw e; v = null; }
    if (!list) { if (v && Object.keys(v).length) Data.files.put(id, { v, t: Date.now() }).catch(() => {}); return v || old.v; }
    const all = [...new Map([...(old?.v || []), ...(Array.isArray(v) ? v : [])].map(x => [x.id || x.url, { id: x.id, datetime: x.datetime, headline: x.headline, source: x.source, url: x.url }])).values()].sort((a, b) => b.datetime - a.datetime).slice(0, 3000);
    if (v?.length) Data.files.put(id, { v: all, t: Date.now() }).catch(() => {});
    const to = q.get('to') ? Date.parse(q.get('to')) / 1000 + 86400 : Infinity, from = q.get('from') ? Date.parse(q.get('from')) / 1000 : 0; return all.filter(x => x.datetime >= from && x.datetime <= to);
  }

  // Самбар нээлттэй үед л татна
  async function load() {
    if (!shown() || !S.bars.length) return; const my = ++seq, m = S.m, sym = S.sym, id = m + '|' + sym;
    if (D?.id !== id) { D = { id, day: null }; paste = false; box.scrollTop = 0; draw(); }
    const tf = TFS[m].find(t => canon(t[0]) === 'D')?.[0], ok = () => my === seq && m === S.m && sym === S.sym;
    try { const r = await fetchBars(m, sym, tf, 18e5); if (!ok()) return; D.day = r.bars; D.tf = tf; D.err = ''; } catch (e) { if (!ok()) return; D.err = e.message; }
    draw(); if (m === 'mse' || m === 'csv' || window.claude || !store.get('fhkey', '')) return;
    const T = ticker(), part = async (k, f) => { try { const v = await f(); if (ok()) { D[k] = v; D[k + 'Err'] = ''; } } catch (e) { if (ok()) { D[k] = null; D[k + 'Err'] = e.message; } } if (ok()) draw(); };
    if (T) { const q = encodeURIComponent(T.replace('-', '.')); part('met', () => ask('stock/metric?metric=all&symbol=' + q, 36e5)); part('pro', () => ask('stock/profile2?symbol=' + q, 36e5)); part('rec', () => ask('stock/recommendation?symbol=' + q, 36e5)); }
    news(ok, part, T);
  }
  // Мэдээ: хувьцаанд тухайн компанийнх, бусдад ерөнхий. Replay-д тэр үеийн 10 хоногийнх
  function news(ok, part, T) {
    const now = S.rp ? Laa.now() : Date.now(), topical = topic();
    if (T) { if (Date.now() - now > 365 * DAY) { D.news = null; D.newsErr = 'Нэг жилээс өмнөх үеийн мэдээ үнэгүй эрхэд багтдаггүй.'; return draw(); }
      return part('news', () => ask(`company-news?symbol=${encodeURIComponent(T.replace('-', '.'))}&from=${ymd(now - 10 * DAY)}&to=${ymd(now)}`)); }
    if (S.rp) { D.news = null; D.newsErr = 'Ерөнхий мэдээний хуучин түүх байхгүй тул Replay-д гарахгүй.'; return draw(); }
    if (topical) part('news', () => ask('news?category=' + topical));
  }

  // ---------- ЗУРАХ ----------
  const cell = (k, v, c = '', tip = '') => v == null || v === '' || v === '–' ? '' : `<div${tip ? ` title="${esc(tip)}"` : ''}><dt>${k}</dt><dd class="${c}">${v}</dd></div>`;
  const p2 = (k, v, tip) => v == null || isNaN(v) ? '' : cell(k, pct2(v), cls(v), tip), n2 = (k, v, tip, d = 2) => v == null || isNaN(v) ? '' : cell(k, num(v, d), '', tip), pc = (k, v, tip) => v == null || isNaN(v) ? '' : cell(k, num(v, 2) + '%', v < 0 ? 'dn' : '', tip);
  const grid = (t, h) => h ? `<section><h3>${t}</h3><dl class="fg">${h}</dl></section>` : '';
  // Багана график: [шошго, утга]
  function bars(title, L, f = v => num(v, 2)) {
    L = L.filter(x => x[1] != null && !isNaN(x[1])).slice(-9); if (L.length < 2) return '';
    const hi = Math.max(0, ...L.map(x => x[1])), lo = Math.min(0, ...L.map(x => x[1])), H = hi - lo || 1, z = hi / H * 100;
    return `<figure><figcaption>${title}</figcaption><div class="fb">${L.map(([k, v]) => `<div title="${esc(k)}: ${f(v)}"><span class="fv" style="bottom:${v >= 0 ? 100 - z + v / H * 100 : 100 - z}%">${f(v)}</span><i class="${v < 0 ? 'neg' : ''}" style="bottom:${v >= 0 ? 100 - z : 100 - z + v / H * 100}%;height:${Math.max(.8, Math.abs(v) / H * 100)}%"></i></div>`).join('')}</div><div class="fx">${L.map(x => `<span>${esc(x[0])}</span>`).join('')}</div></figure>`;
  }
  // Өдрийн лаанаас replay-ийн мөчид мэдэгдэж байсныг л үлдээнэ
  function daily() {
    if (!D.day) return null; if (!S.rp) return D.day;
    const src = S.bars.slice(0, S.rp.k), c = Times.cut(D.day, D.tf, t => real(t, D.tf), Laa.now(), src, S.barsTf, t => real(t)); return [...D.day.slice(0, c.k), ...(c.part ? [c.part] : [])];
  }
  function priceGrid(s) {
    const line = !!INDEX[S.m] && !Laa.meta()?.full;
    return grid('Ханш', p2('7 хоног', s.w) + p2('1 сар', s.m) + p2('3 сар', s.q) + p2('6 сар', s.h) + p2('Оны эхнээс', s.ytd) + p2('1 жил', s.y) + p2('3 жил', s.y3) + p2('5 жил', s.y5) + p2('10 жил', s.y10)
      + cell(s.full ? 'Жилийн дээд' : 'Дээд', `${price(s.hi)} <small class="${cls(s.fromHi)}">${pct2(s.fromHi)}</small>`) + cell(s.full ? 'Жилийн доод' : 'Доод', `${price(s.lo)} <small class="${cls(s.fromLo)}">${pct2(s.fromLo)}</small>`)
      + cell('Өмнөх хаалт', price(s.prev)))
      + grid('Техник үзүүлэлт', cell('RSI (14)', s.rsi == null ? null : num(s.rsi, 1), s.rsi > 70 ? 'dn' : s.rsi < 30 ? 'up' : '', '70-аас дээш бол хэт өссөн, 30-аас доош бол хэт унасан гэж үздэг') + (s.atr && !line ? cell('ATR (14)', price(s.atr), '', 'Нэг өдөрт дунджаар хөдөлдөг хэмжээ') : '')
      + p2('SMA 20-оос', s.s20, '20 өдрийн дунджаас хэр хол байгаа') + p2('SMA 50-аас', s.s50, '50 өдрийн дунджаас хэр хол байгаа') + p2('SMA 200-аас', s.s200, '200 өдрийн дунджаас хэр хол байгаа')
      + (line ? '' : pc('Хэлбэлзэл, 7 хоног', s.vw, 'Өдрийн дээд доодын зөрүүний дундаж') + pc('Хэлбэлзэл, сар', s.vm, 'Өдрийн дээд доодын зөрүүний дундаж'))
      + (s.av ? cell('Арилжаа', big(s.vol)) + cell('Дундаж арилжаа', big(s.av), '', 'Сүүлийн 3 сарын өдрийн дундаж') + n2('Дундажтай харьцуулбал', s.rv, '1-ээс их бол ердийнхөөс идэвхтэй') : ''));
  }

  // МХБ: хуулж оруулсан тайлан
  function mseHTML(s) {
    const F = mseOf(S.sym), now = S.rp ? Laa.now() : Date.now(), id = Laa.meta()?.id, link = id ? `https://open.mse.mn/securities/${encodeURIComponent(id)}` : 'https://open.mse.mn', Q = (F?.q || []).filter(q => Fund.known(q) <= now), q = Q[0];
    let h = '';
    if (F?.px && !S.rp && F.at > ymd(s.t)) h += `<p class="fnow">Биржийн ${F.at}-ний ханш <b>${price(F.px)}₮</b> <span class="${cls(F.chg)}">${pct2(F.chg)}</span></p>`;
    if (q) {
      const px = F.px && !S.rp && F.at > ymd(s.t) ? F.px : s.c, r = Fund.ratio(q, px), T = v => big(v, '₮'), part = q.q < 4 ? `Ашгийг ${q.q} улирлаас бүтэн жилд шилжүүлж бодсон` : 'Жилийн тайлангаар';
      h += grid(`Санхүү, ${q.y} оны ${q.q}-р улирал`, cell('Зах зээлийн үнэлгээ', T(r.cap)) + n2('P/E', r.pe, `Ханш / нэгж хувьцааны жилийн ашиг. ${part}`) + n2('P/B', r.pb, 'Ханш / нэгж хувьцааны дансны үнэ') + n2('EPS, оны эхнээс', r.eps, 'Нэгж хувьцаанд ногдох ашиг, ₮') + pc('ROE, жилээр', r.roe, `Өөрийн хөрөнгийн өгөөж. ${part}`) + pc('ROA, жилээр', r.roa, `Нийт хөрөнгийн өгөөж. ${part}`) + n2('Өр / өөрийн хөрөнгө', r.lev) + cell('Хувьцааны тоо', big(q.shares)));
      const ch = [...Q].reverse(), lab = x => `${x.y % 100}/${x.q}`; h += `<div class="fcs">${bars('Цэвэр ашиг, оны эхнээс, тэрбум ₮', ch.map(x => [lab(x), x.net / 1e9]), v => num(v, 1))}${bars('Нийт хөрөнгө, тэрбум ₮', ch.map(x => [lab(x), x.assets / 1e9]), v => num(v, 0))}</div>`;
      h += `<details class="fall"><summary>Тайлангийн бүх тоо</summary><dl>${q.rows.map(([k, v, u]) => `<div><dt>${esc(k)}</dt><dd>${num(v, Number.isInteger(v) ? 0 : 2)}${u}</dd></div>`).join('')}</dl></details>`;
    }
    h += priceGrid(s);
    const W = (F?.news || []).filter(w => Date.parse(w.t) + (S.rp ? DAY : 0) <= now);
    if (W.length) h += `<section><h3>Мэдээ</h3><ul class="fn">${W.slice(0, D.all ? 200 : 12).map(w => `<li><time>${w.t}</time><a href="${link}" target="_blank" rel="noopener">${esc(w.h)}</a></li>`).join('')}</ul>${W.length > 12 && !D.all ? `<button class="ghost" data-a="all">Бүгдийг харах (${W.length})</button>` : ''}</section>`;
    h += `<section class="fsrc"><p>Ханшийн эх сурвалж: <a href="https://stock.bbe.mn/Home/Stock/${encodeURIComponent(S.sym)}" target="_blank" rel="noopener">stock.bbe.mn</a>, Монголын хөрөнгийн биржийн арилжааны түүх.</p></section>`;
    if (F) h += `<section class="fsrc"><p>Компанийн тайлан, мэдээний эх сурвалж: Монголын хөрөнгийн бирж (<a href="${link}" target="_blank" rel="noopener">open.mse.mn</a>).</p></section>`;
    if (!S.rp) h += `<section class="fadd">${paste ? `<ol><li><a href="${link}" target="_blank" rel="noopener">Биржийн ${esc(S.sym)} хуудсыг</a> нээж "Санхүүгийн мэдээлэл" хэсэг рүү орно</li><li>Ctrl+A, Ctrl+C дарж бүгдийг хуулна</li><li>Доорх хэсэгт Ctrl+V дарна. Өөрөө уншаад хадгална</li></ol><textarea id="fText" rows="4" aria-label="Биржийн хуудаснаас хуулсан бичвэр" placeholder="Энд буулгана"></textarea><p id="fMsg" class="dn" role="status"></p>` : `${F ? '' : '<p class="mute">Энэ компанийн санхүү, мэдээ хараахан ороогүй байна. Биржийн хуудсыг хуулж буулгахад 10 секунд болно.</p>'}<button class="${F ? 'ghost' : 'main'}" data-a="paste">${F ? 'Мэдээлэл шинэчлэх' : 'Мэдээлэл оруулах'}</button>`}</section>`;
    return h;
  }

  // Гадаад: Finnhub-ийн хариу
  function worldHTML() {
    const T = ticker(); if (S.m === 'csv') return '';
    if (window.claude) return '<p class="pad mute">Санхүү, мэдээ вэб сайт дээрх хувилбарт гарна.</p>';
    if (!store.get('fhkey', '')) return `<section class="fadd"><h3>${T ? 'Санхүү, мэдээ' : 'Мэдээ'}</h3><p class="mute">Үнэгүй Finnhub түлхүүр нэг удаа оруулахад ${T ? 'АНУ-ын хувьцаа бүрийн P/E, ашиг, орлого, шинжээчдийн үнэлгээ, мэдээ' : 'валют, крипто, зах зээлийн мэдээ'} энд өөрөө гарна.</p><p><a href="https://finnhub.io/register" target="_blank" rel="noopener">Finnhub-д бүртгүүлж түлхүүр авах</a></p><label>Түлхүүр <input id="fKey" type="password" autocomplete="off" placeholder="Энд буулгана"></label><button class="main" data-a="key">Хадгалах</button><p class="mute">Зөвхөн энэ төхөөрөмжид хадгалагдана.</p></section>`;
    let h = ''; const M = D.met?.metric || {}, P = D.pro || {}, g = k => M[k] ?? null, now = S.rp ? Laa.now() : Infinity;
    if (T && !S.rp) {
      const mc = g('marketCapitalization') ?? P.marketCapitalization, usd = v => v == null ? null : '$' + big(v * 1e6);
      if (P.finnhubIndustry) h += `<p class="ftags">${[P.finnhubIndustry, P.country, P.exchange?.split(' ')[0]].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}</p>`;
      h += grid('Үнэлгээ', cell('Зах зээлийн үнэлгээ', usd(mc)) + cell('Компанийн үнэ (EV)', usd(g('enterpriseValue'))) + n2('P/E', g('peTTM')) + n2('Ирэх жилийн P/E', g('forwardPE')) + n2('P/S', g('psTTM')) + n2('P/B', g('pb') ?? g('pbQuarterly')) + n2('P/FCF', g('pfcfShareTTM')) + pc('Ногдол ашиг', g('currentDividendYieldTTM') ?? g('dividendYieldIndicatedAnnual'), 'Ханшид эзлэх жилийн хувь') + n2('Beta', g('beta'), 'Зах зээл 1% хөдлөхөд энэ хувьцаа хэдэн % хөдөлдөг') + cell('Хувьцааны тоо', P.shareOutstanding ? big(P.shareOutstanding * 1e6) : null) + cell('Биржид гарсан', P.ipo ? esc(P.ipo) : null))
        + grid('Ашиг, санхүүгийн байдал', n2('EPS, сүүлийн 12 сар', g('epsTTM')) + p2('EPS өсөлт, жилээр', g('epsGrowthTTMYoy')) + p2('Орлогын өсөлт, жилээр', g('revenueGrowthTTMYoy')) + pc('Нийт ашгийн хувь', g('grossMarginTTM')) + pc('Үйл ажиллагааны ашиг', g('operatingMarginTTM')) + pc('Цэвэр ашгийн хувь', g('netProfitMarginTTM')) + pc('ROE', g('roeTTM')) + pc('ROA', g('roaTTM')) + n2('Богино төлбөрийн чадвар', g('currentRatioQuarterly'), 'Current ratio: 1-ээс их бол ойрын өрөө төлөх чадвартай') + n2('Өр / өөрийн хөрөнгө', g('totalDebt/totalEquityQuarterly')));
    }
    // Түүхэн цуваа. Replay-д тайлан гарсан байх 60 хоногийг хүлээнэ
    const ser = k => (D.met?.series?.annual?.[k] || []).filter(x => Date.parse(x.period) + 60 * DAY <= now).sort((a, b) => a.period < b.period ? -1 : 1).map(x => ["'" + x.period.slice(2, 4), x.v]);
    const ch = T ? bars('EPS, жилээр ($)', ser('eps')) + bars('Нэгж хувьцаанд ногдох орлого ($)', ser('salesPerShare'), v => num(v, 1)) + bars('Цэвэр ашгийн хувь', ser('netMargin').map(([k, v]) => [k, v * 100]), v => num(v, 0) + '%') : ''; if (ch) h += `<section><h3>Он жилээр</h3><div class="fcs">${ch}</div></section>`;
    const R = D.rec?.[0]; if (R && T && !S.rp) { const n = R.strongBuy + R.buy + R.hold + R.sell + R.strongSell; if (n) h += `<section><h3>Шинжээчдийн үнэлгээ</h3><div class="frec"><i style="flex:${R.strongBuy + R.buy}" class="b"></i><i style="flex:${R.hold}" class="h"></i><i style="flex:${R.sell + R.strongSell}" class="s"></i></div><p><b class="up">${R.strongBuy + R.buy}</b> авах, <b>${R.hold}</b> барих, <b class="dn">${R.sell + R.strongSell}</b> зарах <span class="mute">(${esc(R.period)})</span></p></section>`; }
    if (T && D.metErr) h += `<p class="pad mute">${esc(D.metErr)}</p>`;
    // Мэдээ: зөвхөн http холбоосыг нээнэ
    const W = (D.news || []).filter(w => w.datetime * 1000 <= (S.rp ? now : Infinity) && /^https?:/.test(w.url)).sort((a, b) => b.datetime - a.datetime);
    h += `<section><h3>${T ? 'Мэдээ' : 'Зах зээлийн мэдээ'}</h3>${W.length ? `<ul class="fn">${W.slice(0, D.all ? 100 : 15).map(w => `<li><time>${new Date(w.datetime * 1000 + 288e5).toISOString().slice(5, 16).replace('T', ' ')}</time><a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.headline)}</a> <small class="mute">${esc(w.source || '')}</small></li>`).join('')}</ul>${W.length > 15 && !D.all ? `<button class="ghost" data-a="all">Бүгдийг харах (${Math.min(100, W.length)})</button>` : ''}` : `<p class="mute">${esc(D.newsErr || (D.news === undefined ? 'Мэдээ ачаалж байна' : 'Энэ үед мэдээ алга.'))}</p>`}</section>`;
    return h + '<p class="pad"><button class="ghost" data-a="unkey">Finnhub түлхүүр солих</button></p>';
  }

  function draw() {
    if (!shown() || !D) return; if (box.contains(document.activeElement) && /^(fText|fKey)$/.test(document.activeElement.id)) return;   // бичиж байхад хөндөхгүй
    const B = daily(), s = B && Fund.stats(B), open = !!box.querySelector('.fall[open]'), top = $('infoBody').scrollTop;
    $('infoT').innerHTML = `<b>${esc(S.sym.replace('^', ''))}</b> <span>${esc(symName())}</span>`;
    $('infoBody').innerHTML = !s ? `<p class="pad mute">${esc(D.err || (B ? 'Энэ үед өдрийн лаа хангалтгүй байна.' : 'Ачаалж байна'))}</p>${S.m === 'mse' ? '' : worldHTML()}` :
      `<p class="fbig"><b>${price(s.c)}</b> <span class="${cls(s.chg)}">${pct2(s.chg)}</span> <small class="mute">${ymd(s.t)}</small></p>${S.rp ? '<p class="fnow">Replay: энэ өдөр мэдэгдэж байсан зүйлс</p>' : ''}` + (S.m === 'mse' ? mseHTML(s) : priceGrid(s) + worldHTML());
    const d = box.querySelector('.fall'); if (d) d.open = open; $('infoBody').scrollTop = top;
  }

  // ---------- ҮЙЛДЭЛ ----------
  box.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'all') D.all = true; else if (a === 'paste') paste = true;
    else if (a === 'key') { const v = $('fKey').value.trim(); if (!v) return $('fKey').focus(); store.set('fhkey', v); memo.clear(); e.target.focus(); return load(); }
    else if (a === 'unkey') { store.set('fhkey', ''); D = { ...D, met: null, pro: null, rec: null, news: undefined }; }
    draw(); if (a === 'paste') $('fText')?.focus();
  });
  // Буулгамагц уншина. Өөр компанийн хуудас байсан ч зөв компанид нь хадгална
  box.addEventListener('input', e => {
    if (e.target.id !== 'fText') return; const r = Fund.mse(e.target.value), msg = $('fMsg');
    if (!r) { msg.textContent = 'Энэ бичвэрээс компанийн мэдээлэл олдсонгүй. Хуудсыг бүтнээр нь Ctrl+A дарж хуулна уу.'; return; }
    if (!INDEX.mse.list.some(x => x.s === r.s)) { msg.textContent = `${r.s} гэдэг хувьцаа жагсаалтад алга.`; return; }
    r.at = ymd(Date.now() + 288e5); store.set('fund.' + r.s, Fund.merge(store.get('fund.' + r.s, null), r)); e.target.blur(); paste = false; draw();
    notice(`${r.s}: ${r.q.length} улирлын тайлан, ${r.news.length} мэдээ хадгаллаа.`); setTimeout(() => notice(''), 5000);
  });
  const toggle = v => { document.body.dataset.info = v ? 'on' : ''; box.hidden = !v; btn.setAttribute('aria-pressed', v); store.set('info', v); if (v) load(); else seq++; };
  btn.onclick = () => toggle(!shown()); $('infoX').onclick = () => { toggle(false); btn.focus(); };
  // Зүүн, баруун тийш чирж өргөнийг өөрчилнө. Өргөн болгоход үзүүлэлтүүд олон баганаар эгнэнэ
  const wide = px => { const w = Math.max(280, Math.min(innerWidth * .5, px)); document.body.style.setProperty('--iw', w + 'px'); store.set('infoW', w); }, grip = $('infoGrip');
  if (store.get('infoW', 0)) wide(store.get('infoW', 0));
  grip.onpointerdown = e => { const x = e.clientX, w = box.offsetWidth; grip.setPointerCapture(e.pointerId); grip.onpointermove = m => wide(w + m.clientX - x); grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = null; }; };
  grip.onkeydown = e => { const d = { ArrowRight: 40, ArrowLeft: -40 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); wide(box.offsetWidth + d); } };
  const soon = () => { clearTimeout(timer); timer = setTimeout(draw, 120); };
  let lastDay = '';
  on('bars', load); on('rp', () => { soon(); if (!shown() || !S.rp || !D || S.m === 'mse' || !store.get('fhkey', '')) return; const d = ymd(Laa.now()); if (d === lastDay || S.rp.id) return; lastDay = d; clearTimeout(on.n); on.n = setTimeout(load, 900); });
  on('replay', () => { if (!S.swap) { soon(); clearTimeout(on.n); on.n = setTimeout(load, 300); } }); on('theme', soon);
  // Утсан дээр автоматаар нээхгүй: график эхэлж харагдана
  on('ready', () => { if (store.get('info', false) && innerWidth > 900) toggle(true); });
})();
