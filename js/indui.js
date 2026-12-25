/* ИНДИКАТОР: сонгох цонх, тохиргооны цонх, график дээр зурах
   Бүх тооцоо зөвхөн тухайн лаа ба түүнээс ӨМНӨХ лаануудыг ашиглана. Ирээдүйн лаа хэзээ ч орохгүй */
(() => {
  'use strict';
  const { S, chart, $, css, esc, store, num, price, COLORS, on, isIntraday, canon } = Laa;
  const phone = () => innerWidth < 900;
  const PANE = 'candle_pane';                                // лаатай үндсэн хэсгийн нэр

  // ---------- ТООЦООНЫ ТУСЛАХУУД ----------
  // Бүгд ижил урттай массив буцаана. Түүх хүрэлцээгүй лаан дээр NaN ("мэдэхгүй") байна
  const { sma, ema, rsi, atr } = Ind;
  const nan = n => new Array(n).fill(NaN);
  const col = (b, k) => b.map(x => x[k]);                    // лаануудаас нэг баганыг авна: high, low, close
  const vols = b => b.map(x => x.volume || 0);               // тодорхойгүй ширхгийг 0 гэж үзнэ
  const tps = b => b.map(x => (x.high + x.low + x.close) / 3); // лааны дундаж үнэ
  // Сүүлийн n утгын нийлбэр. Цонх бүхэлдээ 0 болоход бутархайн үлдэгдлийг цэвэрлэнэ
  function sum(x, n) {
    const o = nan(x.length); let s = 0, c = 0, nz = 0;
    for (let i = 0; i < x.length; i++) {
      if (isNaN(x[i])) continue;
      s += x[i]; c++; if (x[i]) nz++;
      if (c > n) { s -= x[i - n]; if (x[i - n]) nz--; }
      if (!nz) s = 0;
      if (c >= n) o[i] = s;
    }
    return o;
  }
  // Wilder-ийн жигдрүүлэлт = (өмнөх * (n-1) + шинэ) / n
  function rma(x, n) {
    const o = nan(x.length); let e = 0, c = 0;
    for (let i = 0; i < x.length; i++) {
      if (isNaN(x[i])) continue;
      if (c < n) { e += x[i] / n; if (++c === n) o[i] = e; } else o[i] = e = (e * (n - 1) + x[i]) / n;
    }
    return o;
  }
  // WMA: шинэ лаа n жинтэй, хамгийн хуучин нь 1 жинтэй дундаж
  function wma(x, n) {
    const o = nan(x.length), w = n * (n + 1) / 2; let a = 0, s = 0, c = 0;
    for (let i = 0; i < x.length; i++) {
      if (isNaN(x[i])) continue;
      if (c < n) { a += ++c * x[i]; s += x[i]; } else { a += n * x[i] - s; s += x[i] - x[i - n]; }
      if (c === n) o[i] = a / w;
    }
    return o;
  }
  // Сүүлийн n лааны хамгийн их (g=1) эсвэл бага (g=-1) утгын ДУГААР. Тэнцвэл хамгийн сүүлийнх
  function extAt(x, n, g) {
    const o = new Array(x.length).fill(-1), q = []; let h = 0, c = 0;
    for (let i = 0; i < x.length; i++) {
      if (isNaN(x[i])) continue;
      while (q.length > h && g * x[q[q.length - 1]] <= g * x[i]) q.pop();
      q.push(i); if (q[h] <= i - n) h++;
      if (++c >= n) o[i] = q[h];
    }
    return o;
  }
  const ext = (x, n, g) => extAt(x, n, g).map(i => i < 0 ? NaN : x[i]);
  const mid = (b, n) => { const l = ext(col(b, 'low'), n, -1); return ext(col(b, 'high'), n, 1).map((v, i) => (v + l[i]) / 2); };
  // Стандарт хазайлт
  const sd = (x, n) => sma(x, n).map((m, i) => { if (isNaN(m)) return NaN; let s = 0; for (let j = i - n + 1; j <= i; j++) s += (x[j] - m) ** 2; return Math.sqrt(s / n); });
  // Хүрээн доторх байрлал, 0-100. Хүрээ бараг 0 бол утгагүй тул дунд нь (50) тавина
  const pos = (v, l, h) => isNaN(h) ? NaN : h - l < 1e-9 * Math.max(1, Math.abs(h)) ? 50 : (v - l) / (h - l) * 100;
  const ago = (x, n, f) => x.map((v, i) => i < n ? NaN : f(v, x[i - n]));   // n лааны өмнөхтэй харьцуулна

  // Supertrend: стратегийн тооцоотой яг ижил (js/indicators.js), нэмээд чиглэлийг нь буцаана
  function superT(b, [n, k]) {
    const a = atr(b, n), up = nan(b.length), dn = nan(b.length); let u = NaN, d = NaN, dir = 1;
    b.forEach((x, i) => {
      if (isNaN(a[i])) return;
      const m = (x.high + x.low) / 2; let lo = m - k * a[i], hi = m + k * a[i];
      if (!isNaN(u)) {
        const p = b[i - 1].close;
        if (p > u) lo = Math.max(lo, u);                     // өсөх үед доод зурвас буудаггүй
        if (p < d) hi = Math.min(hi, d);                     // уналтад дээд зурвас өсдөггүй
        if (dir < 0 && x.close > d) dir = 1; else if (dir > 0 && x.close < u) dir = -1;
      }
      u = lo; d = hi; if (dir > 0) up[i] = lo; else dn[i] = hi;
    });
    return { up, dn };
  }
  // ADX: өсөх, унах хөдөлгөөний хүчийг Wilder-ийн аргаар жигдрүүлнэ. 2 дахь лаанаас эхэлнэ
  function adx(b, [n, m]) {
    const tr = nan(b.length), p = nan(b.length), q = nan(b.length);
    for (let i = 1; i < b.length; i++) {
      const x = b[i], y = b[i - 1], a = x.high - y.high, z = y.low - x.low;
      tr[i] = Math.max(x.high - x.low, Math.abs(x.high - y.close), Math.abs(x.low - y.close));
      p[i] = a > z && a > 0 ? a : 0; q[i] = z > a && z > 0 ? z : 0;
    }
    const t = rma(tr, n), pdi = rma(p, n).map((v, i) => t[i] ? v / t[i] * 100 : v), mdi = rma(q, n).map((v, i) => t[i] ? v / t[i] * 100 : v);
    return { pdi, mdi, adx: rma(pdi.map((v, i) => v + mdi[i] === 0 ? 0 : Math.abs(v - mdi[i]) / (v + mdi[i]) * 100), m) };
  }
  // Parabolic SAR: тренд үргэлжлэх тусам хурдасч ханшид ойртоно. Сэтлэгдвэл нөгөө тал руу гарна
  function sar(b, [st, inc, max]) {
    const up = nan(b.length), dn = nan(b.length); let u, s, e, a;
    for (let i = 1; i < b.length; i++) {
      const x = b[i], y = b[i - 1], z = b[i - 2] || y; let first = i === 1;
      if (first) { u = x.close > y.close; s = u ? y.low : y.high; e = u ? x.high : x.low; a = st; }
      s += a * (e - s);
      if (u ? s > x.low : s < x.high) { s = u ? Math.max(x.high, e) : Math.min(x.low, e); u = !u; e = u ? x.high : x.low; a = st; first = true; }
      if (!first && (u ? x.high > e : x.low < e)) { e = u ? x.high : x.low; a = Math.min(max, a + inc); }
      s = u ? Math.min(s, y.low, z.low) : Math.max(s, y.high, z.high);
      (u ? up : dn)[i] = s;
    }
    return { up, dn };
  }
  // VWAP: өдөр доторх хугацаанд өдөр бүр (UTC) шинээр, өдрийн ба түүнээс том хугацаанд сүүлийн n лаагаар
  function vwap(b, [n]) {
    const v = vols(b), t = tps(b).map((x, i) => x * v[i]);
    if (!isIntraday()) { const a = sum(t, n), w = sum(v, n); return { v: a.map((x, i) => w[i] > 0 ? x / w[i] : NaN) }; }
    let day, a = 0, w = 0;
    return { v: b.map((x, i) => { const d = Math.floor(x.timestamp / 864e5); if (d !== day) { day = d; a = w = 0; } a += t[i]; w += v[i]; return w > 0 ? a / w : NaN; }) };
  }
  // MFI: ширхгээр жинлэсэн RSI. Дундаж үнэ өссөн лааны мөнгийг буурсантай нь харьцуулна
  function mfi(b, [n]) {
    const t = tps(b), v = vols(b), f = g => sum(t.map((x, i) => i ? (g * (x - t[i - 1]) > 0 ? x * v[i] : 0) : NaN), n), p = f(1), q = f(-1);
    return { v: p.map((x, i) => isNaN(x) ? NaN : x + q[i] === 0 ? 50 : 100 * x / (x + q[i])) };
  }
  // CMF: лаа дээд хэсэгтээ хаагдсан бол авалт, доод хэсэгтээ бол зарагдалт гэж ширхгээр жинлэнэ
  function cmf(b, [n]) {
    const v = vols(b), w = sum(v, n);
    return { v: sum(b.map((x, i) => x.high === x.low ? 0 : (2 * x.close - x.low - x.high) / (x.high - x.low) * v[i]), n).map((x, i) => w[i] > 0 ? x / w[i] : NaN) };
  }
  // Pivot-ын өмнөх үе: өдөр доторх хугацаанд өмнөх өдөр, өдрийнхөд өмнөх сар, бусдад өмнөх жил
  const pvUnit = () => isIntraday() ? 'өдөр' : canon(S.tf) === 'D' ? 'сар' : 'жил';
  function pivot(b, [lv]) {
    const u = pvUnit(), o = {}; for (const k of PV) o[k] = nan(b.length);
    let key, h, l, c, cnt = 0, L = null;
    b.forEach((x, i) => {
      const d = new Date(x.timestamp), k = u === 'өдөр' ? Math.floor(x.timestamp / 864e5) : u === 'сар' ? d.getUTCFullYear() * 12 + d.getUTCMonth() : d.getUTCFullYear();
      if (k !== key) {
        // Датаны хамгийн эхний үе дутуу байж болох тул түүгээр түвшин гаргахгүй
        if (cnt++ > 1) { const p = (h + l + c) / 3, r = h - l; L = { p, r1: 2 * p - l, s1: 2 * p - h, r2: p + r, s2: p - r, r3: h + 2 * (p - l), s3: l - 2 * (h - p) }; }
        key = k; h = -Infinity; l = Infinity;
      }
      h = Math.max(h, x.high); l = Math.min(l, x.low); c = x.close;
      if (L) for (const q of PV) if (q === 'p' || +q[1] <= lv) o[q][i] = L[q];
    });
    return o;
  }
  const PV = ['p', 'r1', 's1', 'r2', 's2', 'r3', 's3'];
  // 52 долоо хоногийн дээд, доод: лааны тоогоор биш, огноогоор хэмжинэ (арилжаагүй өдөртэй хувьцаанд ч зөв)
  function hl52(b) {
    const span = 364 * 864e5, hi = nan(b.length), lo = nan(b.length), Q = [[], []], H = [0, 0];
    b.forEach((x, i) => [[x.high, 1, 'high', hi], [x.low, -1, 'low', lo]].forEach(([v, g, k, o], z) => {
      const q = Q[z];
      while (q.length > H[z] && g * b[q[q.length - 1]][k] <= g * v) q.pop();
      q.push(i); while (b[q[H[z]]].timestamp <= x.timestamp - span) H[z]++;
      if (b[0].timestamp <= x.timestamp - span) o[i] = b[q[H[z]]][k];   // бүтэн жил хуримтлагдсаны дараа л
    }));
    return { hi, lo };
  }
  // Ichimoku: a, b = тухайн лаан дээр харагдах үүл (өмнө тооцсон), fa, fb = урагш зурах үүл, ch = хойш зурах хаалт
  const ichShift = p => p[3] - 1;                            // одоогийн лааг оруулж тоолдог тул нэгээр бага
  function ichi(b, p) {
    const t = mid(b, p[0]), k = mid(b, p[1]), fa = t.map((v, i) => (v + k[i]) / 2), fb = mid(b, p[2]), s = ichShift(p);
    const back = x => x.map((_, i) => i < s ? NaN : x[i - s]);
    return { t, k, a: back(fa), b: back(fb), fa, fb, ch: col(b, 'close') };
  }

  // ---------- ИНДИКАТОРЫН ЖАГСААЛТ ----------
  /* s: богино нэр, n: бүтэн нэр, q: хайлтын нэмэлт үг, d: тайлбар, g: хэсэг, main: лаан дээр зурах эсэх
     p: тоонууд [нэр, анхны утга, доод, дээд, алхам], many: хэдэн ч шугам нэмж болно (анхны тоонууд)
     L: шугам [түлхүүр, нэр, өнгө (дугаар эсвэл css хувьсагч)], bar: багана, lv: хэвтээ хил, vol: ширхэг хэрэгтэй, f: тоо бичих хэлбэр */
  const len = (d, t = 'Урт (лааны тоо)') => [t, d, 1, 1000, 1], mul = (d, t = 'Үржүүлэгч') => [t, d, 0.1, 20, 0.1];
  const one = (t = 'Шугам', c = 0) => [['v', t, c]], sig = (n, t) => [['v', n, 0], ['m', t, 1]];
  const band = [['up', 'Дээд', 0], ['mid', 'Дунд', 1], ['dn', 'Доод', 0]];
  const updn = [['up', 'Өсөх үед', 'up'], ['dn', 'Унах үед', 'dn']];
  const G = { t: 'Трэнд', m: 'Хэлбэлзэл/момент', v: 'Ширхэг', s: 'Савлагаа' };
  // Олон шугамтай индикаторын тооцоо: тоо бүрд нэг шугам
  const each = f => (b, p) => Object.fromEntries(p.map((n, i) => ['m' + i, f(b, n)]));
  const C = b => col(b, 'close');
  const D = {
    MA: { s: 'MA', n: 'Энгийн дундаж', q: 'sma moving average хөдөлгөөнт', d: 'Сүүлийн хэдэн лааны дундаж ханш. Ерөнхий чиглэлийг харуулна', g: 't', main: 1, many: [20, 50, 200], calc: each((b, n) => sma(C(b), n)) },
    EMA: { s: 'EMA', n: 'Экспоненциал дундаж', q: 'exponential moving average жигнэсэн', d: 'Сүүлийн ханшийг илүү тооцдог дундаж. MA-аас хурдан эргэнэ', g: 't', main: 1, many: [20, 50], calc: each((b, n) => ema(C(b), n)) },
    WMA: { s: 'WMA', n: 'Жинлэсэн дундаж', q: 'weighted moving average', d: 'Шинэ лаанд илүү, хуучинд бага жин өгсөн дундаж', g: 't', main: 1, many: [20], calc: each((b, n) => wma(C(b), n)) },
    HMA: { s: 'HMA', n: 'Hull дундаж', q: 'hull moving average', d: 'Хоцрогдол багатай, гөлгөр дундаж. Эргэлтийг эрт харуулна', g: 't', main: 1, many: [21], calc: each((b, n) => { const c = C(b), a = wma(c, Math.max(1, Math.floor(n / 2))), z = wma(c, n); return wma(a.map((v, i) => 2 * v - z[i]), Math.max(1, Math.floor(Math.sqrt(n)))); }) },
    SUPER: { s: 'Supertrend', n: 'Трендийн шугам', q: 'super trend супертренд', d: 'Ногоон бол өсөх, улаан бол унах тренд. Шугамыг сэтэлбэл чиглэл солигдоно', g: 't', main: 1, p: [len(10, 'ATR-ын урт'), mul(3)], L: updn, calc: superT },
    ICHI: { s: 'Ichimoku', n: 'Ичимокү үүл', q: 'ишимоку cloud kinko hyo', d: 'Ханш үүлнээс дээш бол өсөх, доош бол унах тренд. Үүл урагшаа сунаж дэмжлэгийг заана', g: 't', main: 1, p: [len(9, 'Хурдан шугам (Tenkan)'), len(26, 'Удаан шугам (Kijun)'), len(52, 'Үүлний урт (Senkou B)'), ['Үүлийг урагшлуулах', 26, 1, 200, 1]], L: [['t', 'Хурдан', 0], ['k', 'Удаан', 1], ['a', 'Үүл A', 'up'], ['b', 'Үүл B', 'dn'], ['ch', 'Хоцорсон хаалт (Chikou)', 2]], hide: { ch: 1 }, calc: ichi, draw: drawIchi },
    SAR: { s: 'SAR', n: 'Parabolic SAR', q: 'параболик цэг stop reverse', d: 'Цэг ханшийн доор бол өсөх, дээр бол унах тренд. Гарах цэг тавихад тохиромжтой', g: 't', main: 1, p: [['Эхний хурд', 0.02, 0.001, 1, 0.001], ['Хурд нэмэх алхам', 0.02, 0.001, 1, 0.001], ['Хамгийн их хурд', 0.2, 0.01, 1, 0.01]], L: updn, dot: 1, calc: sar },
    DMI: { s: 'ADX', n: 'Трендийн хүч (DMI)', q: 'average directional index di dmi', d: 'ADX 25-аас дээш бол хүчтэй тренд. +DI их бол өсөлт, -DI их бол уналт давамгай', g: 't', p: [len(14, 'DI-ийн урт'), len(14, 'ADX жигдрүүлэлт')], L: [['adx', 'ADX', 0], ['pdi', '+DI', 'up'], ['mdi', '-DI', 'dn']], lv: [['Хүчтэй трендийн хил', 25]], calc: adx },
    AROON: { s: 'Aroon', n: 'Арун', q: 'арoон up down', d: 'Дээд, доод цэг хэр саяхан тогтсоныг хэлнэ. Өсөх шугам 100 орчим бол шинэ тренд', g: 't', p: [len(14)], L: [['up', 'Өсөх', 'up'], ['dn', 'Унах', 'dn']], mm: 1, lv: [['Дээд хил', 70], ['Доод хил', 30]], calc: (b, [n]) => { const f = (k, g) => extAt(col(b, k), n + 1, g).map((j, i) => j < 0 ? NaN : (n - i + j) / n * 100); return { up: f('high', 1), dn: f('low', -1) }; } },
    PIVOT: { s: 'Pivot', n: 'Эргэлтийн түвшин', q: 'pivot points пивот дэмжлэг эсэргүүцэл support resistance', d: 'Өмнөх өдөр, сар, жилийн ханшаас гаргасан дэмжлэг, эсэргүүцлийн түвшин', g: 't', main: 1, p: [['Дээш, доош хэдэн түвшин', 2, 1, 3, 1]], L: [['p', 'Төв (P)', 1], ['r', 'Эсэргүүцэл (R)', 'dn'], ['s', 'Дэмжлэг (S)', 'up']], own: PV, title: () => `Pivot (өмнөх ${pvUnit()})`, calc: pivot, draw: drawPivot, leg: r => [['p', r.p], ['r', r.r1], ['s', r.s1]] },
    HL52: { s: '52 долоо хоног', n: 'Жилийн дээд, доод', q: '52 week high low жил', d: 'Сүүлийн нэг жилийн хамгийн өндөр, хамгийн нам ханш', g: 't', main: 1, L: [['hi', 'Дээд', 'up'], ['lo', 'Доод', 'dn']], calc: hl52 },
    BBI: { s: 'BBI', n: 'Нийлмэл дундаж', q: 'bull bear index', d: 'Дөрвөн өөр урттай дундажийн дундаж. Ханш дээр нь байвал өсөх талдаа', g: 't', main: 1, p: [3, 6, 12, 24].map((d, i) => len(d, `${i + 1}-р урт`)), L: one(), calc: (b, p) => { const a = p.map(n => sma(C(b), n)); return { v: b.map((_, i) => (a[0][i] + a[1][i] + a[2][i] + a[3][i]) / 4) }; } },
    TRIX: { s: 'TRIX', n: 'Гурвалсан дундажийн хурд', q: 'triple ema', d: 'Гурав жигдрүүлсэн дундажийн өөрчлөлт. 0-ээс дээш бол өсөх тал', g: 't', p: [len(12), len(9, 'Дохионы урт')], L: sig('TRIX', 'Дохио'), zero: 1, f: 'x4', calc: (b, [n, m]) => { const v = ago(ema(ema(ema(C(b), n), n), n), 1, (x, y) => (x / y - 1) * 100); return { v, m: sma(v, m) }; } },

    RSI: { s: 'RSI', n: 'Харьцангуй хүч', q: 'relative strength index хэт авалт зарагдалт', d: '70-аас дээш бол хэт өссөн, 30-аас доош бол хэт унасан байж магадгүй', g: 'm', many: [14], mm: 1, lv: [['Дээд хил', 70], ['Доод хил', 30]], calc: each((b, n) => rsi(C(b), n)) },
    MACD: { s: 'MACD', n: 'Дундажуудын зөрүү', q: 'convergence divergence макд', d: 'Хурдан, удаан дундажийн зөрүү. Дохионы шугамаа дээш огтолбол өсөх дохио', g: 'm', p: [len(12, 'Хурдан урт'), len(26, 'Удаан урт'), len(9, 'Дохионы урт')], L: sig('MACD', 'Дохио'), bar: 'h', isUp: r => r.h >= 0, f: 'px', calc: (b, [x, y, z]) => { const s = ema(C(b), y), v = ema(C(b), x).map((q, i) => q - s[i]), m = ema(v, z); return { v, m, h: v.map((q, i) => q - m[i]) }; } },
    STOCH: { s: 'Stochastic', n: 'Стохастик %K, %D', q: 'стохастик', d: 'Ханш сүүлийн хүрээнийхээ хаана байгааг 0-100-аар. 80-аас дээш өндөр, 20-оос доош нам', g: 'm', p: [len(14), len(3, '%K жигдрүүлэлт'), len(3, '%D жигдрүүлэлт')], L: sig('%K', '%D'), mm: 1, lv: [['Дээд хил', 80], ['Доод хил', 20]], calc: (b, [n, k, d]) => { const h = ext(col(b, 'high'), n, 1), l = ext(col(b, 'low'), n, -1), v = sma(b.map((x, i) => pos(x.close, l[i], h[i])), k); return { v, m: sma(v, d) }; } },
    SRSI: { s: 'Stoch RSI', n: 'Стохастик RSI', q: 'stochastic rsi', d: 'RSI өөрөө хүрээнийхээ хаана байгааг харуулна. RSI-аас илүү мэдрэг', g: 'm', p: [len(14, 'RSI-ын урт'), len(14, 'Stochastic-ын урт'), len(3, '%K жигдрүүлэлт'), len(3, '%D жигдрүүлэлт')], L: sig('%K', '%D'), mm: 1, lv: [['Дээд хил', 80], ['Доод хил', 20]], calc: (b, [r, n, k, d]) => { const x = rsi(C(b), r), h = ext(x, n, 1), l = ext(x, n, -1), v = sma(x.map((q, i) => pos(q, l[i], h[i])), k); return { v, m: sma(v, d) }; } },
    KDJ: { s: 'KDJ', n: 'KDJ', q: 'stochastic', d: 'Stochastic-ын хувилбар. J шугам хамгийн түрүүнд эргэнэ', g: 'm', p: [len(9), len(3, 'K жигдрүүлэлт'), len(3, 'D жигдрүүлэлт')], L: [['k', 'K', 0], ['d', 'D', 1], ['j', 'J', 2]], calc: (b, [n, x, y]) => { const h = ext(col(b, 'high'), n, 1), l = ext(col(b, 'low'), n, -1), k = nan(b.length), d = nan(b.length); let p = 50, q = 50; b.forEach((c, i) => { const r = pos(c.close, l[i], h[i]); if (isNaN(r)) return; k[i] = p = (p * (x - 1) + r) / x; d[i] = q = (q * (y - 1) + p) / y; }); return { k, d, j: k.map((v, i) => 3 * v - 2 * d[i]) }; } },
    CCI: { s: 'CCI', n: 'Суваг индекс', q: 'commodity channel index', d: 'Ханш дундажаасаа хэр хазайсныг хэлнэ. +100-аас дээш хүчтэй, -100-аас доош сул', g: 'm', p: [len(20)], L: one('CCI'), lv: [['Дээд хил', 100], ['Доод хил', -100]], calc: (b, [n]) => { const t = tps(b), m = sma(t, n); return { v: t.map((x, i) => { if (isNaN(m[i])) return NaN; let s = 0; for (let j = i - n + 1; j <= i; j++) s += Math.abs(t[j] - m[i]); return s / n < 1e-9 * Math.abs(m[i]) ? 0 : (x - m[i]) / (0.015 * s / n); }) }; } },
    WR: { s: 'Williams %R', n: 'Вильямс %R', q: 'wr percent range', d: 'Ханш хүрээнийхээ оргилд хэр ойр байгааг -100-аас 0-ээр харуулна', g: 'm', many: [14], lv: [['Дээд хил', -20], ['Доод хил', -80]], calc: each((b, n) => { const h = ext(col(b, 'high'), n, 1), l = ext(col(b, 'low'), n, -1); return b.map((x, i) => pos(x.close, l[i], h[i]) - 100); }) },
    ROC: { s: 'ROC', n: 'Өөрчлөлтийн хурд', q: 'rate of change хувь', d: 'Хэдэн лааны өмнөхөөс хэдэн хувиар өөрчлөгдсөнийг харуулна', g: 'm', p: [len(12), len(6, 'Дундажийн урт')], L: sig('ROC', 'Дундаж'), zero: 1, calc: (b, [n, m]) => { const v = ago(C(b), n, (x, y) => (x / y - 1) * 100); return { v, m: sma(v, m) }; } },
    MTM: { s: 'Momentum', n: 'Момент', q: 'mtm хурд', d: 'Хэдэн лааны өмнөх ханшаас зөрөх зөрүү. 0-ээс дээш бол өсөж байна', g: 'm', p: [len(12), len(6, 'Дундажийн урт')], L: sig('Момент', 'Дундаж'), zero: 1, f: 'px', calc: (b, [n, m]) => { const v = ago(C(b), n, (x, y) => x - y); return { v, m: sma(v, m) }; } },
    AO: { s: 'AO', n: 'Awesome Oscillator', q: 'авсам осциллятор', d: 'Ойрын хөдөлгөөн урт хугацааныхаас хүчтэй эсэх. Багана 0-ээс дээш бол өсөх тал', g: 'm', p: [len(5, 'Хурдан урт'), len(34, 'Удаан урт')], L: [], bar: 'h', isUp: (r, q) => !(r.h < q?.h), f: 'px', calc: (b, [x, y]) => { const m = b.map(k => (k.high + k.low) / 2), s = sma(m, y); return { h: sma(m, x).map((v, i) => v - s[i]) }; } },
    BIAS: { s: 'BIAS', n: 'Дундажаас хазайлт', q: 'bias хувь', d: 'Ханш дундажаасаа хэдэн хувь холдсоныг харуулна', g: 'm', many: [20], zero: 1, calc: each((b, n) => { const c = C(b); return sma(c, n).map((m, i) => (c[i] / m - 1) * 100); }) },
    PSY: { s: 'PSY', n: 'Сэтгэл зүйн шугам', q: 'psychological line', d: 'Сүүлийн лаануудын хэдэн хувь нь өссөнийг харуулна', g: 'm', p: [len(12), len(6, 'Дундажийн урт')], L: sig('PSY', 'Дундаж'), mm: 1, calc: (b, [n, m]) => { const v = sum(b.map((x, i) => i ? (x.close > b[i - 1].close ? 100 : 0) : NaN), n).map(x => x / n); return { v, m: sma(v, m) }; } },

    VOL: { s: 'Ширхэг', n: 'Арилжааны хэмжээ, дундаж', q: 'vol volume moving average ma объём', d: 'Лаа бүрд хэдэн ширхэг арилжигдсан, дундажаасаа их эсэх', g: 'v', many: [20], few: 1, bar: 'h', isUp: r => r.g > 0, vol: 1, f: 'big', calc: (b, p) => ({ h: vols(b), g: b.map(x => x.close >= x.open ? 1 : 0), ...each((k, n) => sma(vols(k), n))(b, p) }) },
    VWAP: { s: 'VWAP', n: 'Ширхгээр жинлэсэн дундаж ханш', q: 'volume weighted average price', d: 'Хүмүүс дунджаар ямар ханшаар арилжсаныг харуулна. Өдөр доторх графикт өдөр бүр шинээр эхэлнэ', g: 'v', main: 1, vol: 1, p: [len(20, 'Гулсах цонх (өдрийн ба том графикт)')], L: one(), title: p => isIntraday() ? 'VWAP (өдөр бүр шинээр)' : `VWAP (гулсах ${p[0]} лаа)`, calc: vwap },
    OBV: { s: 'OBV', n: 'Ширхгийн урсгал', q: 'on balance volume', d: 'Өссөн өдрийн ширхгийг нэмж, унаснаас хасна. Ханшаас түрүүлж эргэх нь бий', g: 'v', vol: 1, f: 'big', p: [len(30, 'Дундажийн урт')], L: sig('OBV', 'Дундаж'), calc: (b, [m]) => { let s = 0; const v = b.map((x, i) => s += i ? Math.sign(x.close - b[i - 1].close) * (x.volume || 0) : 0); return { v, m: sma(v, m) }; } },
    MFI: { s: 'MFI', n: 'Мөнгөний урсгал', q: 'money flow index', d: 'Ширхэг оролцуулсан RSI. 80-аас дээш хэт авалт, 20-оос доош хэт зарагдалт', g: 'v', vol: 1, p: [len(14)], L: one('MFI'), mm: 1, lv: [['Дээд хил', 80], ['Доод хил', 20]], calc: mfi },
    CMF: { s: 'CMF', n: 'Chaikin мөнгөний урсгал', q: 'chaikin money flow чайкин', d: '0-ээс дээш бол авагч, доош бол зарагч давамгай байна', g: 'v', vol: 1, p: [len(20)], L: one('CMF'), zero: 1, f: 'x3', calc: cmf },
    PVT: { s: 'PVT', n: 'Үнэ-ширхгийн тренд', q: 'price volume trend', d: 'Ханшийн хувийн өөрчлөлтийг ширхгээр үржүүлж хуримтлуулна', g: 'v', vol: 1, f: 'big', L: one('PVT'), calc: b => { let s = 0; return { v: b.map((x, i) => s += i && b[i - 1].close ? (x.close / b[i - 1].close - 1) * (x.volume || 0) : 0) }; } },
    VR: { s: 'VR', n: 'Ширхгийн харьцаа', q: 'volume ratio', d: 'Өссөн өдрийн ширхгийг унаснаас нь харьцуулна. 100 бол тэнцүү', g: 'v', vol: 1, p: [len(26), len(6, 'Дундажийн урт')], L: sig('VR', 'Дундаж'), lv: [['Тэнцвэр', 100]], calc: (b, [n, m]) => { const f = g => sum(b.map((x, i) => Math.sign(i ? x.close - b[i - 1].close : 0) === g ? x.volume || 0 : 0), n), u = f(1), d = f(-1), z = f(0), v = u.map((x, i) => d[i] + z[i] / 2 > 0 ? (x + z[i] / 2) / (d[i] + z[i] / 2) * 100 : NaN); return { v, m: sma(v, m) }; } },
    EMV: { s: 'EMV', n: 'Хөдөлгөөний хялбар', q: 'ease of movement', d: 'Бага ширхгээр их хөдөлбөл утга нь том гарна', g: 'v', vol: 1, f: 'big', p: [len(14)], L: one('EMV'), zero: 1, calc: (b, [n]) => ({ v: sma(b.map((x, i) => !i ? NaN : !x.volume ? 0 : ((x.high + x.low) - (b[i - 1].high + b[i - 1].low)) / 2 * (x.high - x.low) / (x.volume / 1e8)), n) }) },

    BOLL: { s: 'Bollinger', n: 'Боллинжер зурвас', q: 'boll bands bb', d: 'Зурвас нарийсвал тайван, тэлбэл савлагаа ихэссэн. Ханш ихэнхдээ дотор нь байна', g: 's', main: 1, p: [len(20), mul(2, 'Хазайлтын үржүүлэгч')], L: band, fill: 1, calc: (b, [n, k]) => { const c = C(b), m = sma(c, n), s = sd(c, n); return { mid: m, up: m.map((v, i) => v + k * s[i]), dn: m.map((v, i) => v - k * s[i]) }; } },
    KELT: { s: 'Keltner', n: 'Кельтнер суваг', q: 'keltner channel', d: 'Дундажийн хоёр талд хэвийн савлагааны суваг. Гадагш гарвал хүчтэй хөдөлгөөн', g: 's', main: 1, p: [len(20, 'Дундажийн урт (EMA)'), mul(2), len(10, 'ATR-ын урт')], L: band, fill: 1, calc: (b, [n, k, a]) => { const m = ema(C(b), n), r = atr(b, a); return { mid: m, up: m.map((v, i) => v + k * r[i]), dn: m.map((v, i) => v - k * r[i]) }; } },
    DONCH: { s: 'Donchian', n: 'Дончиан суваг', q: 'donchian channel', d: 'Сүүлийн хэдэн лааны (одоогийнх орно) хамгийн дээд, доод. Сэтлэлтийг харахад хэрэгтэй', g: 's', main: 1, p: [len(20)], L: band, fill: 1, calc: (b, [n]) => ({ up: ext(col(b, 'high'), n, 1), dn: ext(col(b, 'low'), n, -1), mid: mid(b, n) }) },
    ATR: { s: 'ATR', n: 'Дундаж савлагаа', q: 'average true range', d: 'Нэг лаанд дунджаар хэр хөдөлдөгийг ханшийн нэгжээр. Алдагдлын хязгаар тавихад хэрэгтэй', g: 's', p: [len(14)], L: one('ATR'), f: 'px', calc: (b, [n]) => ({ v: atr(b, n) }) },
  };

  // ---------- ТӨЛӨВ ----------
  /* Нэмсэн индикатор бүр нэг бичлэг: id, n = код, p = тоонууд, c = {шугам: өнгө}, w = зузаан, h = өндөр,
     l = хэвтээ хил, x = нуусан эсэх, o = өнгөний эхлэл (олон шугам ижил өнгөтэй болохоос сэргийлнэ) */
  const uid = () => 'ind' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const defP = n => D[n].many ? [...D[n].many] : (D[n].p || []).map(x => x[1]);
  const fresh = n => ({ id: uid(), n, p: defP(n), c: {}, w: 1.5, h: 0, l: (D[n].lv || []).map(x => x[1]), x: 0, o: 0 });
  // Нэг тоо зөвшөөрөгдөх хүрээнд байгаа эсэх
  const okNum = (v, [, , lo, hi, st]) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi && (st !== 1 || Number.isInteger(v));
  // Хадгалсан бичлэгийг шалгаж засна: эвдэрсэн утга графикийг унагаахгүй
  function clean(r) {
    const d = D[r?.n]; if (!d) return null;
    const a = fresh(r.n), pOk = d.many ? Array.isArray(r.p) && r.p.length <= 8 && (r.p.length || d.few) && r.p.every(v => okNum(v, len(1))) : Array.isArray(r.p) && r.p.length === a.p.length && r.p.every((v, i) => okNum(v, d.p[i]));
    if (pOk) a.p = [...r.p];
    if (typeof r.id === 'string') a.id = r.id;
    for (const k in r.c || {}) if (/^#[0-9a-f]{6}$/i.test(r.c[k]) || Number.isInteger(r.c[k]) && r.c[k] >= 0) a.c[k] = r.c[k];
    if (r.w >= 1 && r.w <= 5) a.w = +r.w;
    if (r.h >= 40 && r.h <= 600) a.h = +r.h;
    if (Array.isArray(r.l) && r.l.length === a.l.length && r.l.every(Number.isFinite)) a.l = [...r.l];
    a.x = r.x ? 1 : 0; a.o = r.o | 0; return a;
  }
  // Өмнөх хувилбарын бүтцийг ({MA: 1, RSI: {p, w, h}}) шинэ жагсаалт болгож хөрвүүлнэ
  function migrate(v) {
    if (Array.isArray(v)) return v.map(clean).filter(Boolean);
    const out = [];
    for (const n in v || {}) if (v[n] && D[n]) { const r = typeof v[n] === 'object' ? { ...v[n] } : {}; if (n === 'SAR' || n === 'DMI') delete r.p; const a = clean({ ...r, n }); a.o = offset(out); out.push(a); }
    return out;
  }
  // Үндсэн график дээр хэдэн өнгө ашиглагдсаныг тоолж, дараагийнхыг өөр өнгөөр эхлүүлнэ
  const usedCol = a => D[a.n].many ? a.p.length : Math.max(0, ...D[a.n].L.map(l => typeof l[2] === 'number' ? l[2] + 1 : 0));
  const offset = list => list.filter(a => D[a.n].main).reduce((s, a) => s + usedCol(a), 0) % 6;
  const save = () => { store.set('inds3', S.inds); Laa.emit('inds'); };
  // Хуваасан дэлгэцийн хуулбар нь 'p:' угтвартай дугаартай, тохиргоо нь нэг
  const bare = id => String(id).replace(/^p:/, ''), get = id => S.inds.find(a => a.id === bare(id));
  const count = n => S.inds.filter(a => a.n === n).length;

  // ---------- ХАРАГДАХ БАЙДАЛ ----------
  let pal = [];                                              // өнгөний багц. Горим солигдоход шинэчилнэ
  const look = {}, note = {};                                // look: шугам бүрийн бэлэн загвар, note: зурж чадаагүй шалтгаан
  // Тухайн тохиргооны шугамууд: [түлхүүр, нэр, өнгө]
  const linesOf = a => D[a.n].many ? a.p.map((n, i) => ['m' + i, `${D[a.n].n} ${n}`, i]) : D[a.n].L;
  const BARS = [['up', 'Өссөн багана', 'up'], ['dn', 'Унасан багана', 'dn']];
  // Өнгө: хэрэглэгч сонгосон бол түүнийх, үгүй бол горимд тохирсон анхны өнгө
  // (тоо = багцын дугаар, тиймээс гэрэл, харанхуй горимд өөрөө тохирно)
  const slot = (a, k, t) => a.c[k] ?? (typeof t === 'number' ? (t + (D[a.n].main ? a.o : 0)) % 6 : css('--' + t));
  const colorOf = (a, [k, , t]) => { const c = slot(a, k, t); return typeof c === 'number' ? pal[c % 6] : c; };
  const title = a => D[a.n].title?.(a.p) || [D[a.n].s, a.p.join(', ')].join(' ').trim();
  // Шугамын загварыг нэг удаа бэлдэж, зурах бүрд дахин бодохгүй
  function dress(a) {
    const o = look[a.id] = {};
    for (const l of [...linesOf(a), ...(D[a.n].bar ? BARS : [])]) { const color = colorOf(a, l); o[l[0]] = { color, borderColor: color, size: a.w, style: D[a.n].dot ? 'fill' : 'solid', smooth: false, dashedValue: [2, 2] }; }
    if (D[a.n].bar) for (const k of ['up', 'dn']) { const color = o[k].color + 'a0'; o['_' + k] = { style: 'fill', color, borderColor: color }; }
  }
  // Графикийн сангийн ойлгох зургийн тодорхойлолт. type-гүй бол зөвхөн босоо хэмжээст тооцогдоно (өөрсдөө зурна)
  function figures(a) {
    const d = D[a.n], out = [];
    if (d.bar) out.push({ key: d.bar, type: 'bar', baseValue: 0, styles: ({ data, indicator }) => look[bare(indicator.id)]?.[d.isUp(data.current || {}, data.prev) ? '_up' : '_dn'] });
    if (d.own) return d.own.map(key => ({ key }));
    for (const [key] of linesOf(a)) if (!d.hide?.[key]) out.push({ key, type: d.dot ? 'circle' : 'line', styles: ({ indicator }) => look[bare(indicator.id)]?.[key], ...(d.dot ? { attrs: ({ barSpace }) => ({ r: Math.max(1, Math.min(2.5, barSpace.halfGapBar * .6)) * (look[a.id]?.up.size || 1.5) / 1.5 }) } : {}) });
    return out;
  }
  // Тоог богино, уншигдахуйц бичнэ
  const dig = v => { v = Math.abs(v); return v >= 1000 ? 0 : v >= 100 ? 1 : v >= 1 ? 2 : v >= .01 ? 4 : 6; };
  const big = v => { const m = Math.abs(v); return m >= 1e9 ? num(v / 1e9, 2) + 'B' : m >= 1e6 ? num(v / 1e6, 2) + 'M' : m >= 1e3 ? num(v / 1e3, 1) + 'K' : num(v, 0); };
  const FMT = { px: v => num(v, dig(v)), big, x3: v => num(v, 3), x4: v => num(v, 4) };
  const show = (d, v) => v == null ? '–' : d.main ? price(v) : (FMT[d.f] || (x => num(x, 2)))(v);
  // Босоо тэнхлэгийн орны тоо
  const prec = d => ({ big: 0, x3: 2, x4: 3, px: dig((S.bars.at(-1)?.close || 1) * .01) })[d.f] ?? (d.zero ? 2 : 0);

  // ---------- ГРАФИК ДЭЭРХ НЭРИЙН МӨР ----------
  // 24x24 зургийг хүссэн хэмжээнд нь багасгана. circ = дөрвөн муруйгаар зурсан тойрог
  const circ = (x, y, r) => { const k = r * .5523; return `M${x - r} ${y}C${x - r} ${y - k} ${x - k} ${y - r} ${x} ${y - r}C${x + k} ${y - r} ${x + r} ${y - k} ${x + r} ${y}C${x + r} ${y + k} ${x + k} ${y + r} ${x} ${y + r}C${x - k} ${y + r} ${x - r} ${y + k} ${x - r} ${y}Z`; };
  const spokes = [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i * Math.PI / 4, f = r => `${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`; return `M${f(6.4)}L${f(9.2)}`; }).join('');
  const eye = 'M2.5 12C5 7.5 8.5 5.5 12 5.5C15.5 5.5 19 7.5 21.5 12C19 16.5 15.5 18.5 12 18.5C8.5 18.5 5 16.5 2.5 12Z' + circ(12, 12, 2.8);
  const ICON = { eye, shut: eye + 'M4.5 20L19.5 4', set: circ(12, 12, 6.2) + circ(12, 12, 2.3) + spokes, off: 'M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5', dup: 'M8.5 8.5L19.5 8.5L19.5 19.5L8.5 19.5ZM15.5 8.5L15.5 4.5L4.5 4.5L4.5 15.5L8.5 15.5' };
  const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
  const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8L14.5 9.1L20.3 9.8L16 13.8L17.1 19.6L12 16.7L6.9 19.6L8 13.8L3.7 9.8L9.5 9.1Z"/></svg>';
  const scaled = (k, box, pad) => ICON[k].replace(/-?\d+(\.\d+)?/g, n => (pad + n / 24 * (box - 2 * pad)).toFixed(2));
  // Нэрийн хажуугийн товч. Утсанд хуруугаар дарахад амар том талбайтай
  const FE = {};
  function feature(k, id) {
    const t = phone(), box = t ? 28 : 20;
    return FE[k + t] ||= { id, position: 'middle', type: 'path', content: { path: scaled(k, box, t ? 5 : 2.5), style: 'stroke', lineWidth: 1.3 }, size: box, color: css('--mute'), activeColor: css(id === 'off' ? '--dn' : '--blue'), backgroundColor: 'transparent', activeBackgroundColor: css('--field'), borderRadius: 4, marginLeft: 1, marginTop: t ? -4 : 0, marginRight: 1, marginBottom: 0, paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0 };
  }
  // Нэрийн мөр: нэр, нүд, тохиргоо, арилгах, тухайн лааны утгууд
  function legend({ indicator, crosshair }) {
    const a = get(indicator.id); if (!a) return { name: '', calcParamsText: '', features: [], legends: [] };
    const d = D[a.n], r = indicator.result[crosshair.dataIndex] || {}, st = look[a.id] || {}, m = note[a.id];
    const text = (t, color) => ({ title: { text: '', color }, value: { text: t, color } });
    let L = [];
    if (m) L = [text(m, css('--mute'))];                    // зурж чадаагүй бол шалтгааныг нь бичнэ
    else if (d.leg) L = d.leg(r).map(([k, v], i) => text(`${['P', 'R1', 'S1'][i]} ${show(d, v)}`, st[k]?.color));
    else {
      const ls = linesOf(a).filter(l => !d.hide?.[l[0]] && (r[l[0]] != null || !(d.L === updn)));  // Supertrend, SAR: идэвхтэй талыг л бичнэ
      if (d.bar) L.push(text(show(d, r[d.bar]), st[d.isUp(r, indicator.result[crosshair.dataIndex - 1]) ? 'up' : 'dn']?.color));
      // Олон шугамтай, өргөн дэлгэцэд нэрийг нь хамт бичнэ
      for (const l of ls) L.push(text((!d.many && d.L.length > 1 && d.L !== updn && !phone() ? l[1] + ' ' : '') + show(d, r[l[0]]), st[l[0]]?.color));
    }
    return { name: title(a), calcParamsText: '', features: [feature(a.x ? 'shut' : 'eye', 'eye'), feature('set', 'set'), feature('off', 'off')], legends: L };
  }

  // ---------- ЗУРАХ ----------
  // Хоёр шугамын хоорондох талбайг будна. Огтлолцвол цэг дээр нь хувааж өнгийг солино
  function between(ctx, x1, a1, b1, x2, a2, b2, c1, c2) {
    const poly = (xa, p, q, xb, r, s, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(xa, p); ctx.lineTo(xb, r); ctx.lineTo(xb, s); ctx.lineTo(xa, q); ctx.fill(); };
    const d1 = a1 - b1, d2 = a2 - b2;                        // дэлгэцийн y доошоо өсдөг: d < 0 бол a дээр байна
    if (d1 * d2 >= 0) return poly(x1, a1, b1, x2, a2, b2, d1 + d2 <= 0 ? c1 : c2);
    const t = d1 / (d1 - d2), x = x1 + t * (x2 - x1), y = a1 + t * (a2 - a1);
    poly(x1, a1, b1, x, y, y, d1 < 0 ? c1 : c2); poly(x, y, y, x2, a2, b2, d2 < 0 ? c1 : c2);
  }
  // Дэлгэцэд харагдах лааны хүрээ (баруун талын хоосон зай орно)
  const span = (ch = chart) => { const v = ch.getVisibleRange(); return [Math.max(0, Math.floor(v.realFrom ?? v.from) - 1), Math.ceil(v.realTo ?? v.to) + 1]; };
  function drawIchi({ ctx, indicator, xAxis, yAxis, chart: ch }, a) {
    const R = indicator.result, n = R.length, s = ichShift(a.p), st = look[a.id], X = i => xAxis.convertToPixel(i), Y = v => yAxis.convertToPixel(v);
    const [from, to] = span(ch), at = (j, k) => j < n ? R[j]?.[k] : R[j - s]?.['f' + k];   // сүүлийн лаанаас цааш урагшлуулсан үүл
    const up = st.a.color + '26', dn = st.b.color + '26';
    for (let j = from; j < Math.min(to, n - 1 + s); j++) {
      const p = at(j, 'a'), q = at(j, 'b'), r = at(j + 1, 'a'), t = at(j + 1, 'b'); if ([p, q, r, t].some(v => v == null)) continue;
      between(ctx, X(j), Y(p), Y(q), X(j + 1), Y(r), Y(t), up, dn);
      if (j >= n - 1) for (const [k, v, w] of [['a', p, r], ['b', q, t]]) { ctx.strokeStyle = st[k].color; ctx.lineWidth = a.w; ctx.beginPath(); ctx.moveTo(X(j), Y(v)); ctx.lineTo(X(j + 1), Y(w)); ctx.stroke(); }
    }
    // Хоцорсон хаалт: i лааны хаалтыг s лаагаар зүүн тийш зурна
    ctx.strokeStyle = st.ch.color; ctx.lineWidth = a.w; ctx.beginPath(); let pen = false;
    for (let j = from; j <= to && j + s < n; j++) { const v = R[j + s]?.ch; if (v == null) continue; pen ? ctx.lineTo(X(j), Y(v)) : ctx.moveTo(X(j), Y(v)); pen = true; }
    ctx.stroke();
  }
  // Pivot: үе бүрийн түвшинг хэвтээ зураасаар, төгсгөлд нь нэртэй нь зурна
  function drawPivot({ ctx, indicator, xAxis, yAxis, chart: ch }, a) {
    const R = indicator.result, st = look[a.id], [from, to] = span(ch), end = Math.min(to, R.length - 1), half = Math.max(.5, (xAxis.convertToPixel(1) - xAxis.convertToPixel(0)) / 2);
    ctx.lineWidth = a.w; ctx.font = '11px Onest,sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    for (const k of PV) for (let i = from; i <= end;) {
      const v = R[i]?.[k], p = R[i]?.p; if (v == null) { i++; continue; }
      let j = i; while (j < end && R[j + 1]?.[k] === v && R[j + 1]?.p === p) j++;
      const x1 = xAxis.convertToPixel(i) - half, x2 = xAxis.convertToPixel(j) + half, y = yAxis.convertToPixel(v);
      ctx.strokeStyle = ctx.fillStyle = st[k[0]].color; ctx.setLineDash(k.length > 1 && k[1] > 1 ? [4, 3] : []);
      ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
      if (x2 - x1 > 34) ctx.fillText(k.toUpperCase(), x2 - 3, y - 2);
      i = j + 1;
    }
    ctx.setLineDash([]);
  }
  // Бүх индикаторт нийтлэг давхарга: хил, зурвасын дэвсгэр, мэдэгдэл
  function draw(o) {
    const a = get(o.indicator.id); if (!a || !look[a.id]) return false;
    const { ctx, bounding: B, yAxis, xAxis, indicator } = o, d = D[a.n];
    if (note[a.id]) return true;                             // дата хүрэлцээгүй: шалтгаан нь нэрийн мөрөнд бичигдсэн
    for (const v of [...a.l, ...(d.zero ? [0] : [])]) {      // хэвтээ хилийн тасархай шугам
      const y = yAxis.convertToPixel(v); ctx.strokeStyle = css('--mute') + '80'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(B.width, y); ctx.stroke(); ctx.setLineDash([]);
    }
    if (d.fill) {                                            // дээд, доод зурвасын хооронд бүдэг дэвсгэр
      const R = indicator.result, [from, to] = span(o.chart), pts = []; for (let i = from; i <= to && i < R.length; i++) if (R[i]?.up != null && R[i].dn != null) pts.push(i);
      if (pts.length > 1) { ctx.fillStyle = look[a.id].up.color + '12'; ctx.beginPath(); pts.forEach(i => ctx.lineTo(xAxis.convertToPixel(i), yAxis.convertToPixel(R[i].up))); pts.reverse().forEach(i => ctx.lineTo(xAxis.convertToPixel(i), yAxis.convertToPixel(R[i].dn))); ctx.fill(); }
    }
    d.draw?.(o, a);
    return !!d.own;                                          // true = сангийн өөрийн зургийг алгасна
  }
  // Индикатор бүрийг графикийн санд бүртгэнэ (сангийн ижил нэртэйг манай тооцоогоор орлуулна)
  for (const n in D) klinecharts.registerIndicator({
    name: n, shortName: D[n].s, series: D[n].main ? 'price' : 'normal', shouldFormatBigNumber: D[n].f === 'big', figures: [], createTooltipDataSource: legend, draw,
    ...(D[n].mm ? { minValue: 0, maxValue: 100 } : n === 'WR' ? { minValue: -100, maxValue: 0 } : {}),
    calc: (list, ind) => {
      delete note[ind.id];
      if (list.length && D[n].vol && !list.some(x => x.volume > 0)) { note[ind.id] = 'Энэ хэрэгсэлд ширхгийн дата байхгүй'; return list.map(() => ({})); }
      const r = D[n].calc(list, ind.calcParams), ks = Object.keys(r); let any = false;
      const out = list.map((_, i) => { const o = {}; for (const k of ks) { const v = r[k][i]; if (Number.isFinite(v)) { o[k] = v; any = true; } } return o; });
      if (list.length && !any) note[ind.id] = n === 'HL52' ? 'Нэг жилийн түүх хүрэхгүй байна' : 'Түүх хүрэлцэхгүй байна';
      return out;
    },
  });

  // ---------- НЭМЭХ, ӨӨРЧЛӨХ, АРИЛГАХ ----------
  let rev = 0;                                               // өөрчлөгдөх бүрд дахин зуруулах тоолуур
  const paneOf = a => D[a.n].main ? PANE : 'pane_' + a.id;
  // Тусдаа хэсгийн өндөр. Нуусан үед зөвхөн нэрийн мөр үлдэнэ
  function height(a) {
    if (D[a.n].main) return;
    const h = a.x ? 28 : a.h || (phone() ? 76 : 100);
    chart.setPaneOptions({ id: paneOf(a), height: h, minHeight: Math.min(h, 40) });
  }
  const conf = a => ({ id: a.id, name: a.n, calcParams: [...a.p], figures: figures(a), visible: !a.x, extendData: ++rev, ...(D[a.n].main ? {} : { precision: prec(D[a.n]) }) });
  function mount(a) {
    dress(a); chart.removeIndicator({ id: a.id }); chart.createIndicator({ ...conf(a), paneId: paneOf(a) }, true); height(a);
    if (!D[a.n].main) chart.overrideYAxis({ paneId: paneOf(a), gap: { top: 24, bottom: 6 } });   // нэрийн мөр шугам дээр давхцахгүй зай
  }
  // Бусад графикт үнийн дээрх индикаторуудыг (дундаж, зурвас г.м.) ижил загвараар нэмнэ
  Laa.copyInds = ch => {
    ch.removeIndicator();
    for (const a of S.inds) if (D[a.n].main && !a.x) { if (!look[a.id]) dress(a); ch.createIndicator({ ...conf(a), id: 'p:' + a.id, paneId: PANE, createTooltipDataSource: () => ({ name: '', calcParamsText: '', features: [], legends: [] }) }, true); }
  };
  function apply(a) { dress(a); chart.overrideIndicator(conf(a)); }
  function add(n, from) {
    const a = from ? { ...clean(from), id: uid(), x: 0 } : fresh(n);
    a.o = offset(S.inds); S.inds.push(a); mount(a); save(); return a;
  }
  function remove(id) { chart.removeIndicator({ id }); S.inds = S.inds.filter(a => a.id !== id); delete look[id]; delete note[id]; save(); }
  function toggleEye(id) { const a = get(id); a.x = a.x ? 0 : 1; apply(a); height(a); save(); }
  // Горим, дэлгэцийн хэмжээ солигдоход бүх өнгө, товчийг шинэчилнэ
  function restyle() { pal = COLORS(); for (const k in FE) delete FE[k]; S.inds.forEach(apply); }

  // График дээрх нүд, тохиргоо, арилгах товч
  chart.subscribeAction('onIndicatorTooltipFeatureClick', e => {
    const id = e?.feature?.id, a = e?.indicator; if (!a) return;
    if (a.name.startsWith('STR_')) {                         // стратегийн шугам: самбараас нь удирдана
      if (id === 'off') { store.set('lines', 0); Laa.openPanel('strat'); } return;
    }
    // График энэ даралтыг боловсруулж дууссаны дараа өөрчилнө
    setTimeout(() => { if (!get(a.id)) return; if (id === 'off') remove(a.id); else if (id === 'eye') toggleEye(a.id); else openSet(a.id); });
  });
  // Хэсгийн хилийг чирж өндрийг нь өөрчилбөл санана
  let dragT; chart.subscribeAction('onPaneDrag', () => {
    clearTimeout(dragT); dragT = setTimeout(() => {
      for (const a of S.inds) if (!D[a.n].main && !a.x) { const h = Math.round(chart.getSize(paneOf(a))?.height || 0); if (h >= 40 && h <= 600) a.h = h; }
      save();
    }, 300);
  });

  // ---------- СОНГОХ ЦОНХ ----------
  const dlg = $('indDlg'), list = $('indList'), q = document.createElement('input');
  Object.assign(q, { id: 'indQ', type: 'search', placeholder: 'Хайх: дундаж, RSI, ширхэг', autocomplete: 'off', spellcheck: false }); q.setAttribute('aria-label', 'Индикатор хайх');
  list.before(q);
  let favs = store.get('indFavs', []); if (!Array.isArray(favs)) favs = [];
  // Ө/о, ү/у-г ялгалгүй хайна
  const norm = s => s.toLowerCase().replace(/ө/g, 'о').replace(/ү/g, 'у').replace(/\s+/g, ' ').trim();
  const hay = Object.fromEntries(Object.keys(D).map(n => [n, norm([n, D[n].s, D[n].n, D[n].q, D[n].d].join(' '))]));
  const found = () => {
    const w = norm(q.value).split(' '), first = n => +(norm(D[n].s + ' ' + n).split(' ').some(x => x.startsWith(w[0])));
    return Object.keys(D).filter(n => w.every(x => hay[n].includes(x))).sort((a, b) => first(b) - first(a));  // товчлолоор таарсан нь эхэнд
  };
  // Нэг мөр: од, нэр, тайлбар, нэмсэн эсэх
  const row = n => { const c = count(n), f = favs.includes(n), d = D[n];
    return `<div class="ind-row"><button class="ind-star" data-fav="${n}" aria-pressed="${f}" aria-label="${esc(d.s)}: ${f ? 'одноос хасах' : 'одлох'}">${star}</button><button class="ind-add" data-add="${n}" aria-pressed="${!!c}"><span><b>${esc(d.s)}</b> ${esc(d.n)}<small>${esc(d.d)}</small></span><i>${c > 1 ? c + ' нэмсэн' : c ? 'Нэмсэн' : 'Нэмэх'}</i></button></div>`; };
  const sec = (t, ns) => ns.length ? `<h3>${t}</h3>${ns.map(row).join('')}` : '';
  function render() {
    const live = S.inds.map(a => `<div class="ind-live${a.x ? ' off' : ''}"><b>${esc(title(a))}</b>${[['eye', a.x ? 'shut' : 'eye', a.x ? 'Харуулах' : 'Нуух'], ['set', 'set', 'Тохируулах'], ['dup', 'dup', 'Ижлийг дахин нэмэх'], ['off', 'off', 'Арилгах']].map(b => `<button data-act="${b[0]}" data-id="${a.id}" title="${b[2]}" aria-label="${esc(title(a))}: ${b[2]}">${svg(b[1])}</button>`).join('')}</div>`).join('');
    const hit = q.value.trim() && found();
    list.innerHTML = hit ? hit.map(row).join('') || '<p class="pad mute">Ийм индикатор олдсонгүй. Өөр үгээр хайж үзээрэй.</p>'
      : (live ? `<h3>График дээр байгаа</h3>${live}` : '') + sec('Миний од', favs.filter(n => D[n])) + Object.keys(G).map(g => sec(G[g], Object.keys(D).filter(n => D[n].g === g))).join('');
    $('indClear').disabled = !S.inds.length;
  }
  // Дарсан мөр хуруун доороос үсрэхгүйн тулд гүйлгэлтийг нь тэгшилж дахин зурна
  function rerender(sel) {
    const all = [...list.querySelectorAll(sel)], i = all.indexOf(document.activeElement), old = all[Math.max(0, i)], y = old?.getBoundingClientRect().top;
    const back = old ? all.length - Math.max(0, i) : 1; render();
    const now = [...list.querySelectorAll(sel)], el = now[Math.max(0, now.length - back)]; if (!el) return;
    list.scrollTop += el.getBoundingClientRect().top - y; el.focus({ preventScroll: true });
  }
  $('indBtn').onclick = () => { q.value = ''; render(); dlg.showModal(); list.scrollTop = 0; q.focus(); };
  q.oninput = () => { render(); list.scrollTop = 0; };
  // Дарвал нэмнэ, дахин дарвал хамгийн сүүлд нэмснийг нь арилгана
  const toggle = n => { const a = S.inds.filter(x => x.n === n).pop(); if (a) remove(a.id); else add(n); };
  q.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); return q.closest('dialog').close(); } if (e.key === 'Enter' && q.value.trim()) { e.preventDefault(); const n = found()[0]; if (n && !count(n)) { add(n); render(); } } }; // Enter = эхний илэрцийг нэмнэ
  list.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const { add: n, fav, act, id } = b.dataset;
    if (n) { toggle(n); rerender(`[data-add="${n}"]`); }
    else if (fav) { favs = favs.includes(fav) ? favs.filter(x => x !== fav) : [...favs, fav]; store.set('indFavs', favs); rerender(`[data-fav="${fav}"]`); }
    else if (act === 'set') { dlg.close(); openSet(id); }     // график харагдаж байхын тулд сонгох цонхыг хаана
    else if (act) { if (act === 'eye') toggleEye(id); else if (act === 'dup') add(get(id).n, get(id)); else remove(id); render(); list.querySelector(`[data-act="${act}"][data-id="${id}"]`)?.focus(); }
  };
  // Нэг товчоор бүх индикаторыг арилгана. Гараар зурсан зураас хэвээр үлдэнэ
  $('indClear').onclick = () => { for (const a of [...S.inds]) remove(a.id); render(); q.focus(); };

  // ---------- ТОХИРГООНЫ ЦОНХ ----------
  const set = document.createElement('dialog'); set.id = 'indSet'; set.setAttribute('aria-labelledby', 'indSetT'); document.body.append(set);
  let cur = null, before = '', keep = false;                 // засаж буй индикатор, өмнөх байдал, хадгалах эсэх
  const nIn = (k, i, v, [t, , lo, hi, st]) => `<label>${esc(t)}<input type="number" data-${k}="${i}" value="${v}" min="${lo}" max="${hi}" step="${st}" inputmode="decimal"></label>`;
  const cIn = l => `<input type="color" data-c="${l[0]}" value="${esc(colorOf(cur, l))}" aria-label="${esc(l[1])}: өнгө">`;
  const lvDef = t => [t, 0, -1e6, 1e6, 'any'];
  function form() {
    const a = cur, d = D[a.n], ls = linesOf(a);
    set.classList.toggle('sub', !d.main);
    set.innerHTML = `<div class="dhead"><h2 id="indSetT">${esc(d.s)}</h2><button class="x" data-s="no" aria-label="Болих, өмнөх байдалд буцаах">×</button></div>
      <div class="ind-form"><p>${esc(d.d)}</p>
      ${d.many ? `<h3>${d.few ? 'Дундаж шугам' : 'Шугам'}</h3>${a.p.map((v, i) => `<div class="ind-line">${nIn('p', i, v, len(1))}${cIn(ls[i])}<button data-del="${i}" ${a.p.length > 1 || d.few ? '' : 'disabled'} aria-label="${v} урттай шугамыг хасах">${svg('off')}</button></div>`).join('')}<button class="add" data-s="line" ${a.p.length >= 8 ? 'disabled' : ''}>Шугам нэмэх</button>` : ''}
      ${d.p ? `<h3>Тооцоо</h3>${d.p.map((x, i) => nIn('p', i, a.p[i], x)).join('')}` : ''}
      ${d.lv ? `<h3>Хэвтээ хил</h3>${d.lv.map((x, i) => nIn('l', i, a.l[i], lvDef(x[0]))).join('')}` : ''}
      <h3>Харагдах байдал</h3>${[...(d.many ? [] : ls), ...(d.bar ? BARS : [])].map(l => `<label>${esc(l[1])}${cIn(l)}</label>`).join('')}
      ${ls.length ? `<label>${d.dot ? 'Цэгийн хэмжээ' : 'Шугамын зузаан'}<span><input type="range" data-w min="1" max="5" step="0.5" value="${a.w}"><output>${a.w}</output></span></label>` : ''}
      ${d.main ? '' : `<label>Хэсгийн өндөр<span><input type="range" data-h min="40" max="400" step="4" value="${a.h || (phone() ? 76 : 100)}"><output>${a.h || (phone() ? 76 : 100)}</output></span></label>`}
      <p id="indErr" class="dn" role="alert"></p></div>
      <div class="ind-foot"><button data-s="def">Анхны тохиргоо</button><button class="ghost" data-s="no">Болих</button><button class="main" data-s="ok">Болсон</button></div>`;
  }
  function openSet(id) {
    cur = get(id); if (!cur) return;
    before = JSON.stringify(cur); keep = false; form(); set.showModal();
    if (cur.x) { cur.x = 0; apply(cur); height(cur); }        // нуусан байсан ч засах үедээ харуулна
    if (!phone()) set.querySelector('input')?.focus();
  }
  // Бичих бүрд график дээр шууд харуулна. Буруу утгыг хэрэглэхгүй, шалтгааныг нь хэлнэ
  set.oninput = e => {
    const i = e.target, k = i.dataset, d = D[cur.n];
    if ('p' in k || 'l' in k) {
      const def = 'l' in k ? lvDef('') : d.many ? len(1) : d.p[k.p], v = i.value === '' ? NaN : +i.value, ok = okNum(v, def);
      i.setAttribute('aria-invalid', !ok);
      $('indErr').textContent = set.querySelector('[aria-invalid=true]') ? (ok ? $('indErr').textContent : 'l' in k ? 'Тоо бичнэ үү.' : `${def[2]}-аас ${def[3]} хооронд${def[4] === 1 ? ' бүхэл' : ''} тоо бичнэ үү.`) : '';
      if (!ok) return;
      if ('l' in k) cur.l[k.l] = v; else cur.p[k.p] = v;
    } else if ('c' in k) cur.c[k.c] = i.value;
    else if ('w' in k) { cur.w = +i.value; i.nextElementSibling.value = i.value; }
    else if ('h' in k) { cur.h = +i.value; i.nextElementSibling.value = i.value; return height(cur); }
    apply(cur);
  };
  set.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const s = b.dataset.s;
    if (s === 'ok') { keep = true; return set.close(); }
    if (s === 'no') return set.close();
    if (s === 'def') Object.assign(cur, { ...fresh(cur.n), id: cur.id, o: cur.o });
    else if (s === 'line') cur.p.push(Math.min(1000, (cur.p.at(-1) || 10) * 2));
    else if (b.dataset.del) {                                // шугам хасахад дараагийнхын өнгө байрандаа үлдэнэ
      const i = +b.dataset.del, cs = linesOf(cur).map(l => slot(cur, l[0], l[2])); cur.p.splice(i, 1); cs.splice(i, 1);
      for (const k in cur.c) if (/^m\d/.test(k)) delete cur.c[k]; cs.forEach((c, j) => { if (j >= i) cur.c['m' + j] = c; });
    }
    form(); apply(cur); height(cur);
    (s === 'line' ? [...set.querySelectorAll('[data-p]')].pop() : set.querySelector(s ? `[data-s=${s}]` : '[data-s=line]'))?.focus();
  };
  set.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); keep = true; set.close(); } }; // Enter = Болсон
  // Хаагдах мөчид: "Болсон" бол хадгална, бусад бүх тохиолдолд (Esc, ×, Болих) өмнөх байдалд нь буцаана
  set.onclose = () => {
    if (!cur) return;
    if (!keep) { const old = JSON.parse(before); Object.assign(cur, old); }
    apply(cur); height(cur); save(); cur = null;
  };

  // ---------- ЭХЛЭЛ БА ДОХИО ----------
  S.inds = migrate(store.get('inds3', []));                  // анхнаасаа хоосон
  on('ready', () => { pal = COLORS(); S.inds.forEach(mount); save(); });
  on('theme', restyle);
  on('bars', () => { for (const a of S.inds) apply(a); });    // хэрэгсэл солигдоход орны нарийвчлал, VWAP/Pivot-ын үеийг шинэчилнэ
  // Утас, компьютерын хэмжээний хооронд шилжихэд товчны хэмжээг тааруулна
  matchMedia('(max-width:899px)').addEventListener('change', () => { restyle(); S.inds.forEach(height); });
  Laa.inds = { add, remove, D };                             // тест ба бусад хэсэгт
})();
