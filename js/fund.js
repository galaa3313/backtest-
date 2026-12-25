/* КОМПАНИЙН МЭДЭЭЛЛИЙГ УНШИХ, ТООЦОХ (дэлгэцгүй хэсэг, tools/test_fund.js-ээр шалгана).
   mse()   = биржийн хуудаснаас хуулсан бичвэрийг тайлан, мэдээ болгож задална
   stats() = өдрийн лаанаас ханшийн үзүүлэлтүүдийг бодно
   ratio() = тайлан ба ханшаас P/E, P/B, зах зээлийн үнэлгээг бодно */
const Fund = (() => {
  const DAY = 864e5, n = s => +String(s).replace(/,/g, '');
  // Биржийн шошго -> манай товч нэр
  const MAP = [['assets', /^Нийт хөрөнгө$|^Хөрөнгийн нийт дүн$/], ['liab', /^Өр төлбөрийн нийт дүн$|^Нийт өр төлбөр$/], ['equity', /^Өөрийн хөрөнгийн дүн$|^Эздийн өмчийн дүн$|^Нийт өөрийн хөрөнгө$/],
    ['net', /^Татварын дараах ашиг|^Цэвэр ашиг/], ['gross', /^Нийт ашиг/], ['pre', /^Татварын өмнөх ашиг/], ['sales', /^Борлуулалтын.*орлого|^Нийт орлого$/], ['interest', /^Хүүгийн орлого$/], ['shares', /^Нийт гаргасан хувьцаа/], ['eps', /EPS/], ['roe', /ROE/], ['roa', /ROA/], ['bps', /дансны үнэ/]];

  // Тайлангийн мөрүүдээс мэдэгдэх үзүүлэлтүүдийг таньж тавина. Өмнө хадгалсан тайланд ч дахин хэрэглэнэ
  const label = q => { for (const [k, re] of MAP) { const r = q.rows?.find(x => re.test(x[0])); if (r) q[k] = r[1]; } return q; };

  // Хуулсан бичвэрээс код, ханш, улирлын тайлан, мэдээний гарчгийг ялгана. Танихгүй бол null
  function mse(text) {
    const T = String(text).replace(/\r/g, '').replace(/\u00a0/g, ' '), code = /\(([A-Z0-9]{2,6})\)\s*\n?\s*ISIN/.exec(T)?.[1] || /\(([A-Z0-9]{2,6})\)/.exec(T)?.[1]; if (!code) return null;
    const out = { s: code, q: [], news: [] }, px = /([\d,]+(?:\.\d+)?)₮\s*\n?\s*(-?[\d,.]+)₮\s*\((-?[\d.]+)%\)/.exec(T);
    if (px) Object.assign(out, { px: n(px[1]), chg: n(px[3]) });
    const head = [...T.matchAll(/(\d{4})\s*Он\s*(\d)\s*Улирал/g)], stop = T.indexOf('Холбоотой мэдээ');
    head.forEach((h, i) => {
      const end = head[i + 1]?.index ?? (stop > h.index ? stop : T.length), rows = [];
      // "Нийт хөрөнгө:28,082,661" хэлбэрийн хос бүр. Хооронд нь зай байхгүй ч тоо дуусмагц дараагийн шошго эхэлнэ
      for (const m of T.slice(h.index + h[0].length, end).matchAll(/([А-Яа-яӨөҮүЁё][^:\n]*?):\s*(-?[\d,]+(?:\.\d+)?)(%?)/g)) rows.push([m[1].trim(), n(m[2]), m[3]]);
      if (!rows.length) return; const q = { y: +h[1], q: +h[2], rows };
      out.q.push(label(q));
    });
    for (const m of T.matchAll(/^\s*\d+\t(.+?)\t(\d{4}-\d\d-\d\d)(?: (\d\d:\d\d))?/gm)) out.news.push({ t: m[2], h: m[1].trim() });
    return out.q.length || out.news.length || out.px ? out : null;
  }
  // Өмнө хадгалсан дээр шинийг нэмнэ: ижил улирал бол шинэ нь, ижил мэдээ бол нэг нь үлдэнэ
  function merge(a, b) {
    if (!a) { b.q?.forEach(label); return b; } const q = new Map([...a.q, ...b.q].map(label).map(x => [x.y * 10 + x.q, x])), w = new Map([...b.news, ...a.news].map(x => [x.t + x.h, x]));
    return { ...a, ...b, q: [...q.values()].sort((x, y) => y.y * 10 + y.q - x.y * 10 - x.q), news: [...w.values()].sort((x, y) => x.t < y.t ? 1 : x.t > y.t ? -1 : 0) };
  }
  // Тайлан нийтэд хүрэх өдөр: улирал дууссанаас 45 хоногийн дараа гэж үзнэ (Replay-д ирээдүйн тайлан гаргахгүй)
  const known = q => Date.UTC(q.y, q.q * 3, 0) + 45 * DAY;
  // Үзүүлэлт. Биржийн ашиг нь оны эхнээс өссөн дүн тул жилийнхэд шилжүүлнэ: хагас жилийнх бол хоёр дахин
  function ratio(q, price) {
    const k = 4 / q.q, eps = q.eps ?? (q.net != null && q.shares ? q.net / q.shares : null), bps = q.equity != null && q.shares ? q.equity / q.shares : q.bps;
    return { cap: q.shares ? q.shares * price : null, eps, pe: eps > 0 ? price / (eps * k) : null, bps, pb: bps > 0 ? price / bps : null, roe: q.net != null && q.equity > 0 ? q.net * k / q.equity * 100 : null, roa: q.net != null && q.assets > 0 ? q.net * k / q.assets * 100 : null, margin: q.net != null && q.sales > 0 ? q.net / q.sales * 100 : null, lev: q.liab != null && q.equity > 0 ? q.liab / q.equity : null };
  }

  // ---------- ХАНШИЙН ҮЗҮҮЛЭЛТ ----------
  function stats(B) {
    const L = B.at(-1); if (!L || B.length < 2) return null;
    const c = L.close, N = B.length, avg = (k, f) => N < k ? null : B.slice(-k).reduce((a, b) => a + f(b), 0) / k, far = v => v ? (c / v - 1) * 100 : null;
    // Тухайн өдөр буюу түүнээс өмнөх сүүлийн хаалтаас хойшх өөрчлөлт. Датаны эхлэлээс өмнө бол хоосон
    const since = t => { if (t < B[0].timestamp) return null; let i = N - 1; while (i > 0 && B[i].timestamp > t) i--; return (c / B[i].close - 1) * 100; };
    const back = m => { const d = new Date(L.timestamp), x = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - m); d.setUTCDate(Math.min(x, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return d.getTime(); };
    const Y = B.filter(b => b.timestamp > L.timestamp - 364 * DAY), hi = Math.max(...Y.map(b => b.high)), lo = Math.min(...Y.map(b => b.low));
    // RSI, ATR: Wilder-ийн жигдрүүлэлт (14)
    let g = 0, l = 0, atr = 0, rsi = null; const P = 14;
    for (let i = 1; i < N; i++) {
      const d = B[i].close - B[i - 1].close, tr = Math.max(B[i].high, B[i - 1].close) - Math.min(B[i].low, B[i - 1].close), w = i <= P ? i : P;
      g += (Math.max(d, 0) - g) / w; l += (Math.max(-d, 0) - l) / w; atr += (tr - atr) / w;
    }
    if (N > P) rsi = g + l ? 100 * g / (g + l) : 50; else atr = null;
    const vol = k => avg(k, b => (b.high - b.low) / b.low * 100), av = avg(Math.min(63, N), b => b.volume || 0);
    return { c, t: L.timestamp, prev: B[N - 2].close, chg: (c / B[N - 2].close - 1) * 100, hi, lo, full: B[0].timestamp <= L.timestamp - 364 * DAY, fromHi: far(hi), fromLo: far(lo), w: since(L.timestamp - 7 * DAY), m: since(back(1)), q: since(back(3)), h: since(back(6)), ytd: since(Date.UTC(new Date(L.timestamp).getUTCFullYear(), 0, 0)), y: since(back(12)), y3: since(back(36)), y5: since(back(60)), y10: since(back(120)), rsi, atr, s20: far(avg(20, b => b.close)), s50: far(avg(50, b => b.close)), s200: far(avg(200, b => b.close)), vw: vol(5), vm: vol(21), vol: L.volume || 0, av, rv: av ? (L.volume || 0) / av : null };
  }
  return { mse, merge, known, ratio, stats };
})();
if (typeof module !== 'undefined') module.exports = Fund;
