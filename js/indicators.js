/* ИНДИКАТОРУУД: лаануудын массивыг аваад ижил урттай тоон массив буцаана.
   Хангалттай түүх хуримтлагдаагүй лаан дээр NaN байна (өөрөөр хэлбэл "мэдэхгүй").
   i-р утга зөвхөн 0..i лааг ашигладаг тул ирээдүйг хардаггүй. */
const Ind = (() => {
  // Урт нь n, бүх утга нь NaN массив үүсгэнэ
  const nan = n => new Array(n).fill(NaN);

  // SMA = сүүлийн n утгын нийлбэр / n
  function sma(x, n) {
    const out = nan(x.length);
    let sum = 0, cnt = 0;                       // cnt = цонхон доторх жинхэнэ тооны тоо
    for (let i = 0; i < x.length; i++) {
      if (!isNaN(x[i])) { sum += x[i]; cnt++; } // шинэ утгыг нэмнэ
      if (i >= n && !isNaN(x[i - n])) { sum -= x[i - n]; cnt--; } // цонхноос гарсныг хасна
      if (cnt === n) out[i] = sum / n;          // цонх дүүрсэн үед л утга өгнө
    }
    return out;
  }

  // EMA = өмнөх EMA + 2/(n+1) * (шинэ утга - өмнөх EMA)
  function ema(x, n) {
    const out = nan(x.length), k = 2 / (n + 1);
    let e = NaN, sum = 0, cnt = 0;
    for (let i = 0; i < x.length; i++) {
      if (isNaN(x[i])) continue;                // утгагүй лааг алгасна
      if (cnt < n) {                            // эхний n утгын дунджаар EMA-г эхлүүлнэ
        sum += x[i]; cnt++;
        if (cnt === n) out[i] = e = sum / n;
      } else out[i] = e = e + k * (x[i] - e);   // дараагийнх нь томьёогоор
    }
    return out;
  }

  // Wilder-ийн жигдрүүлэлт (RSI, ATR-д ашиглана) = (өмнөх*(n-1) + шинэ) / n
  function rma(x, n) {
    const out = nan(x.length);
    let e = NaN, sum = 0, cnt = 0;
    for (let i = 0; i < x.length; i++) {
      if (isNaN(x[i])) continue;
      if (cnt < n) { sum += x[i]; cnt++; if (cnt === n) out[i] = e = sum / n; }
      else out[i] = e = (e * (n - 1) + x[i]) / n;
    }
    return out;
  }

  // RSI = 100 - 100 / (1 + дундаж өсөлт / дундаж бууралт)
  function rsi(c, n) {
    const up = nan(c.length), dn = nan(c.length);
    for (let i = 1; i < c.length; i++) {
      const d = c[i] - c[i - 1];
      up[i] = Math.max(d, 0); dn[i] = Math.max(-d, 0); // өсөлт, бууралтыг салгана
    }
    const u = rma(up, n), w = rma(dn, n);
    // Огт хөдлөөгүй үед 50 (дунд), зөвхөн өссөн үед 100
    return u.map((v, i) => isNaN(v) ? NaN : w[i] === 0 ? (v === 0 ? 50 : 100) : 100 - 100 / (1 + v / w[i]));
  }

  // Стандарт хазайлт (Bollinger-т ашиглана)
  function stdev(x, n) {
    const m = sma(x, n);
    return m.map((avg, i) => {
      if (isNaN(avg)) return NaN;
      let s = 0;
      for (let j = i - n + 1; j <= i; j++) s += (x[j] - avg) ** 2;
      return Math.sqrt(s / n);
    });
  }

  // Сүүлийн n лааны хамгийн их (sign=1) эсвэл хамгийн бага (sign=-1) утга
  function extreme(x, n, sign) {
    return x.map((_, i) => {
      if (i < n - 1) return NaN;
      let m = -Infinity;
      for (let j = i - n + 1; j <= i; j++) m = Math.max(m, sign * x[j]);
      return sign * m;
    });
  }

  // Массивыг нэг лаагаар хойшлуулна (өнөөдрийн лааг оруулахгүйн тулд)
  const shift = x => [NaN, ...x.slice(0, -1)];

  // ATR = жинхэнэ хэлбэлзлийн дундаж
  function atr(b, n) {
    const tr = b.map((k, i) => i === 0 ? k.high - k.low
      : Math.max(k.high - k.low, Math.abs(k.high - b[i - 1].close), Math.abs(k.low - b[i - 1].close)));
    return rma(tr, n);
  }

  // Supertrend = дундаж үнэ -+ k*ATR. Ханш шугамаас дээш бол өсөх тренд
  function supertrend(b, n, k) {
    const a = atr(b, n), out = nan(b.length);
    let up = NaN, dn = NaN, dir = 1;
    for (let i = 0; i < b.length; i++) {
      if (isNaN(a[i])) continue;
      const mid = (b[i].high + b[i].low) / 2;
      let lo = mid - k * a[i], hi = mid + k * a[i];   // доод, дээд зурвас
      if (i > 0 && !isNaN(up)) {
        if (b[i - 1].close > up) lo = Math.max(lo, up); // өсөх үед доод зурвас буудаггүй
        if (b[i - 1].close < dn) hi = Math.min(hi, dn); // уналтад дээд зурвас өсдөггүй
        if (dir < 0 && b[i].close > dn) dir = 1;        // дээд зурвасыг сэтэлсэн: өсөх тренд
        else if (dir > 0 && b[i].close < up) dir = -1;  // доод зурвасыг сэтэлсэн: уналт
      }
      up = lo; dn = hi;
      out[i] = dir > 0 ? lo : hi;
    }
    return out;
  }

  /* ОПЕРАНД = дүрмийн нүдэнд сонгож болох зүйлс.
     n: нэр, p: параметрүүд [нэр, анхны утга], pane: график дээр хаана зурах, f: тооцох функц */
  const OPS = {
    close: { n: 'Хаалтын ханш', p: [], pane: null, f: b => b.map(k => k.close) },
    open: { n: 'Нээлтийн ханш', p: [], pane: null, f: b => b.map(k => k.open) },
    high: { n: 'Өдрийн дээд', p: [], pane: null, f: b => b.map(k => k.high) },
    low: { n: 'Өдрийн доод', p: [], pane: null, f: b => b.map(k => k.low) },
    ema: { n: 'EMA', p: [['урт', 20]], pane: 'main', f: (b, n) => ema(b.map(k => k.close), n) },
    sma: { n: 'SMA', p: [['урт', 50]], pane: 'main', f: (b, n) => sma(b.map(k => k.close), n) },
    bbu: { n: 'Bollinger дээд', p: [['урт', 20], ['хазайлт', 2]], pane: 'main', f: (b, n, k) => { const c = b.map(x => x.close), m = sma(c, n), s = stdev(c, n); return m.map((v, i) => v + k * s[i]); } },
    bbm: { n: 'Bollinger дунд', p: [['урт', 20]], pane: 'main', f: (b, n) => sma(b.map(k => k.close), n) },
    bbl: { n: 'Bollinger доод', p: [['урт', 20], ['хазайлт', 2]], pane: 'main', f: (b, n, k) => { const c = b.map(x => x.close), m = sma(c, n), s = stdev(c, n); return m.map((v, i) => v - k * s[i]); } },
    dhi: { n: 'Өмнөх N лааны дээд', p: [['урт', 20]], pane: 'main', f: (b, n) => shift(extreme(b.map(k => k.high), n, 1)) },
    dlo: { n: 'Өмнөх N лааны доод', p: [['урт', 10]], pane: 'main', f: (b, n) => shift(extreme(b.map(k => k.low), n, -1)) },
    st: { n: 'Supertrend', p: [['урт', 10], ['үржүүлэгч', 3]], pane: 'main', f: supertrend },
    rsi: { n: 'RSI', p: [['урт', 14]], pane: 'rsi', f: (b, n) => rsi(b.map(k => k.close), n) },
    macd: { n: 'MACD', p: [['хурдан', 12], ['удаан', 26]], pane: 'macd', f: (b, f, s) => { const c = b.map(k => k.close), x = ema(c, f), y = ema(c, s); return x.map((v, i) => v - y[i]); } },
    macds: { n: 'MACD дохио', p: [['хурдан', 12], ['удаан', 26], ['дохио', 9]], pane: 'macd', f: (b, f, s, g) => ema(OPS.macd.f(b, f, s), g) },
    stoch: { n: 'Stochastic %K', p: [['урт', 14], ['жигд', 3]], pane: 'stoch', f: (b, n, s) => { const h = extreme(b.map(k => k.high), n, 1), l = extreme(b.map(k => k.low), n, -1); return sma(b.map((k, i) => isNaN(h[i]) ? NaN : h[i] === l[i] ? 50 : (k.close - l[i]) / (h[i] - l[i]) * 100), s); } },
    chg: { n: 'Өөрчлөлт %', p: [['лаа', 10]], pane: 'chg', f: (b, n) => b.map((k, i) => i < n ? NaN : (k.close / b[i - n].close - 1) * 100) },
    vol: { n: 'Ширхэг', p: [], pane: 'vol', f: b => b.map(k => k.volume == null ? NaN : k.volume) },
    vma: { n: 'Дундаж ширхэг', p: [['урт', 20], ['үржүүлэгч', 1]], pane: 'vol', f: (b, n, k) => sma(b.map(x => x.volume == null ? NaN : x.volume), n).map(v => v * k) },
    num: { n: 'Тоо', p: [['утга', 30]], pane: null, f: (b, v) => new Array(b.length).fill(v) },
  };

  // Операндыг тооцно. Параметрийг бүхэл, эерэг болгож хамгаална ("тоо"-г хэвээр үлдээнэ)
  function calc(op, bars) {
    const def = OPS[op.t];
    const args = def.p.map((d, i) => {
      const v = Number(op.p?.[i] ?? d[1]);
      if (op.t === 'num') return v;
      if (d[0] === 'хазайлт' || d[0] === 'үржүүлэгч') return Math.max(0.1, v || 1);
      return Math.min(1000, Math.max(1, Math.round(v) || 1));
    });
    return def.f(bars, ...args);
  }

  // Хүнд уншигдах нэр: "EMA 20", "Тоо" бол зөвхөн тоо нь
  const label = op => op.t === 'num' ? String(op.p[0]) : [OPS[op.t].n, ...(op.p || [])].join(' ');

  return { OPS, calc, label, sma, ema, rsi, atr, supertrend };
})();
if (typeof module !== 'undefined') module.exports = Ind; // Node дээр тестлэхэд хэрэгтэй
