/* МХБ-ИЙН ЗАХ ЗЭЭЛИЙН ЗУРАГ: дөрвөлжин бүр нэг хувьцаа.
   Том нь арилжааны мөнгөн дүн, өнгө нь ханшийн өөрчлөлт (ногоон өссөн, улаан унасан). Дарвал график нь нээгдэнэ. */
(() => {
  const { S, $, esc, store, num, price, pct2, on, pick, short } = Laa, box = $('heatBody'), DAY = 864e5;
  const SPAN = [['d', 'Өдөр', 1, 3], ['w', '7 хоног', 7, 8], ['m', '1 сар', 30, 15], ['y', '1 жил', 365, 50]];   // [түлхүүр, нэр, хоног, бүтэн өнгөтэй болох хувь]
  let list = null, days = [], at = 0, span = 'd', view = 'heat';

  // Талбайг дүнгийнх нь хувиар аль болох дөрвөлжин хэсгүүдэд хуваана (squarified treemap)
  function tiles(items, x, y, w, h) {
    const out = [], sum = items.reduce((a, t) => a + t.v, 0), L = items.map(t => ({ ...t, a: t.v / sum * w * h })); let i = 0;
    while (i < L.length) {
      const side = Math.min(w, h), worst = (s, mn, mx) => Math.max(side * side * mx / (s * s), s * s / (side * side * mn)); let s = L[i].a, j = i + 1, mx = s, mn = s;
      // Мөрөнд нэмэхэд хэлбэр нь сайжирч байвал үргэлжлүүлнэ
      while (j < L.length) { const a = L[j].a; if (worst(s + a, Math.min(mn, a), Math.max(mx, a)) > worst(s, mn, mx)) break; s += a; mn = Math.min(mn, a); mx = Math.max(mx, a); j++; }
      const t = s / side; let p = 0;
      for (let k = i; k < j; k++) { const l = L[k].a / t; out.push(w >= h ? { ...L[k], x, y: y + p, w: t, h: l } : { ...L[k], x: x + p, y, w: l, h: t }); p += l; }
      if (w >= h) { x += t; w -= t; } else { y += t; h -= t; } i = j;
    }
    return out;
  }
  // Сонгосон үеийн дүн, өөрчлөлт. Өөрчлөлт = үеийн сүүлчийн хаалт / үеийн өмнөх хаалт
  function rows() {
    const to = days[at], n = SPAN.find(s => s[0] === span)[2], from = span === 'd' ? to - 1 : to - n * DAY, out = [];
    for (const x of list) {
      const b = x.bars; let i = b.length - 1; while (i >= 0 && b[i].timestamp > to) i--; if (i < 0) continue;
      let v = 0, j = i; while (j >= 0 && b[j].timestamp > from) { v += (b[j].volume || 0) * b[j].close; j--; }
      if (v > 0) out.push({ s: x.s, n: x.n, v, c: b[i].close, g: j >= 0 ? (b[i].close / b[j].close - 1) * 100 : 0, fresh: j < 0 });
    }
    return out.sort((a, b) => b.v - a.v);
  }
  const ymd = t => new Date(t).toISOString().slice(0, 10);
  function draw() {
    if (!list || view !== 'heat' || !$('mktDlg').open) return;
    const R = rows(), full = SPAN.find(s => s[0] === span)[3], up = R.filter(r => r.g > 0).length, dn = R.filter(r => r.g < 0).length, sum = R.reduce((a, r) => a + r.v, 0);
    box.innerHTML = `<div class="hbar"><div class="hseg">${SPAN.map(s => `<button data-s="${s[0]}" aria-pressed="${s[0] === span}">${s[1]}</button>`).join('')}</div>
      <div class="hday"><button data-go="-1" aria-label="Өмнөх арилжааны өдөр" ${at ? '' : 'disabled'}>‹</button><input type="date" id="hDate" aria-label="Огноо" value="${ymd(days[at])}" min="${ymd(days[0])}" max="${ymd(days.at(-1))}"><button data-go="1" aria-label="Дараагийн арилжааны өдөр" ${at < days.length - 1 ? '' : 'disabled'}>›</button></div>
      <p><b>${short(sum)}₮</b> арилжаа, <b class="up">${up}</b> өссөн, <b class="dn">${dn}</b> унасан, ${R.length - up - dn} хэвээр</p></div><div id="hMap"></div>
      <p class="about">Дөрвөлжингийн хэмжээ нь арилжааны мөнгөн дүн, өнгө нь ханшийн өөрчлөлт. Дарахад график нь нээгдэнэ.</p>`;
    const m = $('hMap'), W = m.clientWidth, H = m.clientHeight; if (!W || !R.length) { m.innerHTML = '<p class="pad mute">Энэ хугацаанд арилжаа алга.</p>'; return; }
    m.innerHTML = tiles(R, 0, 0, W, H).map(t => {
      // Бичвэрийн хэмжээ дөрвөлжиндөө багтана. Багтахгүй бол зөвхөн хулганаар заахад гарна
      const f = Math.min(34, t.w / Math.max(4.2, t.s.length * .82), t.h / 1.7), three = t.h > f * 3.6 && t.w > f * 4.4 && f > 11, two = t.h > f * 2.5 && f > 9, a = Math.round(74 + 26 * Math.min(1, Math.abs(t.g) / full));
      const tip = `${t.s}, ${t.n}. ${t.fresh ? 'Шинээр арилжаалагдсан' : pct2(t.g)}, ${price(t.c)}₮, арилжаа ${num(t.v, 0)}₮`;
      return `<button data-sym="${esc(t.s)}" title="${esc(tip)}" aria-label="${esc(tip)}" class="${t.g > 0 ? 'u' : t.g < 0 ? 'd' : 'z'}" style="left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px;--a:${a}%">${f >= 7 ? `<b style="font-size:${f}px">${esc(t.s)}</b>${two ? `<span style="font-size:${Math.max(9, f * .62)}px">${pct2(t.g)}</span>` : ''}${three ? `<span style="font-size:${Math.max(9, f * .55)}px">${short(t.v)}₮</span>` : ''}` : ''}</button>`;
    }).join('');
  }
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.s) { span = b.dataset.s; draw(); }
    else if (b.dataset.go) { at = Math.max(0, Math.min(days.length - 1, at + +b.dataset.go)); draw(); }
    else if (b.dataset.sym) { $('mktDlg').close(); pick('mse', b.dataset.sym); }
  };
  // Сонгосон өдөр арилжаагүй байсан бол түүнээс өмнөх хамгийн ойрын өдрийг авна
  box.onchange = e => { if (e.target.id !== 'hDate') return; const t = Date.parse(e.target.value); if (isNaN(t)) return; at = Math.max(0, Times.count(days.length, i => days[i] <= t) - 1); draw(); };
  $('mktView').onclick = e => {
    const v = e.target.dataset.v; if (!v) return; view = v; for (const b of $('mktView').children) b.setAttribute('aria-selected', b.dataset.v === v);
    box.hidden = v !== 'heat'; $('mktBody').hidden = v !== 'table'; if (v === 'heat') draw(); else dispatchEvent(new Event('resize'));
  };
  on('market', L => {
    if (list !== L) {
      list = L.filter(x => x.bars.some(b => b.volume > 0)); const cnt = new Map(); for (const x of list) for (const b of x.bars) if (b.volume > 0) cnt.set(b.timestamp, (cnt.get(b.timestamp) || 0) + 1);
      // Цөөхөн хувьцааны дата орсон өдрийг бүтэн өдөр гэж үзэхгүй
      days = [...cnt].filter(d => d[1] >= 5).map(d => d[0]).sort((a, b) => a - b); at = days.length - 1;
    }
    draw();
  });
  on('theme', draw); addEventListener('resize', draw);
})();
