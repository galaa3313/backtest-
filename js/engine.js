/* BACKTEST ХӨДӨЛГҮҮР
   Үндсэн дүрэм:  дохио = лаа ХААГДАХАД,  гүйлгээ = ДАРААГИЙН лааны НЭЭЛТЭЭР.
   Тиймээс тест ирээдүйг мэддэггүй. */
const Engine = (() => {
  const I = typeof Ind !== 'undefined' ? Ind : require('./indicators.js');

  // Операндыг тооцно. fresh өгсөн бол түүнээс өмнөх лааг индикаторт огт оруулахгүй:
  // МХБ-ийн түүхэнд 2008-2012 оны завсар байдаг тул хуучин үнэ шинэ дундажийг гажуудуулна
  function series(op, bars, fresh) {
    const k = fresh ? bars.findIndex(b => b.timestamp >= fresh) : 0;
    if (k === 0) return I.calc(op, bars);
    if (k < 0) return bars.map(() => NaN);
    return [...new Array(k).fill(NaN), ...I.calc(op, bars.slice(k))];
  }

  // Нэг дүрмийг бүх лаан дээр шалгаж үнэн/худал массив буцаана
  function evalRule(r, bars, cache, fresh) {
    // Ижил операндыг дахин тооцохгүйн тулд санах ойд хадгална
    const get = op => { const k = JSON.stringify(op); return cache[k] ||= series(op, bars, fresh); };
    const a = get(r.l), b = get(r.r);
    return bars.map((_, i) => {
      if (isNaN(a[i]) || isNaN(b[i])) return false;            // утга дутуу бол дохио байхгүй
      if (r.c === 'gt') return a[i] > b[i];                    // A > B
      if (r.c === 'lt') return a[i] < b[i];                    // A < B
      if (i === 0 || isNaN(a[i - 1]) || isNaN(b[i - 1])) return false;
      if (r.c === 'xu') return a[i] > b[i] && a[i - 1] <= b[i - 1]; // дээш огтолсон
      return a[i] < b[i] && a[i - 1] >= b[i - 1];                   // доош огтолсон
    });
  }

  // Бүлэг дүрмийг нэгтгэнэ: all = бүгд биелэх, any = аль нэг нь биелэх
  function evalGroup(g, bars, cache, fresh) {
    if (!g.rules.length) return bars.map(() => false);
    const s = g.rules.map(r => evalRule(r, bars, cache, fresh));
    return bars.map((_, i) => g.m === 'any' ? s.some(x => x[i]) : s.every(x => x[i]));
  }

  /* Тестийг ажиллуулна.
     cfg: cap=эхний мөнгө, pos=нэг арилжаанд орох %, fee=шимтгэл %, slip=ханшийн зөрүү %,
          volcap=өдрийн арилжааны хэдэн %-иас хэтрэхгүй (0=хязгааргүй), int=зөвхөн бүхэл ширхэг,
          short=уналтад ч арилжих, from/to=хугацаа (мс) */
  function run(bars, strat, cfg) {
    const cache = {};
    const enter = evalGroup(strat.entry, bars, cache, cfg.fresh);  // авах дохио
    const exit = evalGroup(strat.exit, bars, cache, cfg.fresh);    // зарах дохио
    const fee = cfg.fee / 100, slip = cfg.slip / 100;   // хувийг бутархай болгоно
    // Тестийн эхлэх, дуусах лааны дугаар
    let s = 0, e = bars.length - 1;
    if (cfg.from) while (s < bars.length && bars[s].timestamp < cfg.from) s++;
    if (cfg.to) while (e >= 0 && bars[e].timestamp > cfg.to) e--;
    if (e - s < 1) return null;                         // тестлэх лаа хүрэлцэхгүй

    let cash = cfg.cap, qty = 0;                        // qty > 0 авсан, qty < 0 short
    let t = null;                                       // нээлттэй арилжааны мэдээлэл
    let want = 0;                                       // дараагийн нээлтэд хийх: 1 авах, -1 short
    let closing = '';                                   // гарах шалтгаан (хоосон = гарахгүй)
    let fees = 0, capped = 0, inMarket = 0;
    const trades = [], equity = [];

    // Тухайн лаан дээр хамгийн ихдээ хэдэн ширхэг арилжиж болох вэ
    const maxQty = b => !cfg.volcap || b.volume == null ? Infinity : b.volume * cfg.volcap / 100;
    // Ширхгийг бүхэл болгоно (хувьцаа), эсвэл бутархайгаар нь үлдээнэ (крипто)
    const round = q => cfg.int ? Math.floor(q + 1e-9) : q;

    // Позиц нээх
    function open(i, dir) {
      const b = bars[i];
      const px = b.open * (1 + dir * slip);             // зөрүү үргэлж бидний эсрэг талд
      let q = cash * (cfg.pos / 100) / (px * (1 + fee)); // шимтгэлийг багтаасан ширхэг
      const lim = maxQty(b);
      if (q > lim) { q = lim; capped++; }               // зах зээл дээр байгаагаас ихийг авч чадахгүй
      q = round(q);
      if (!(q > 0)) return;
      const c = q * px * fee;
      cash -= dir * q * px + c; fees += c; qty = dir * q; // мөнгө хасагдаж, хувьцаа нэмэгдэнэ
      t = { dir, i, px, qty: q, cost: c, out: 0, outQty: 0, peak: px };
    }

    // Позицоос гарах (зах зээл нимгэн бол хэсэгчлэн)
    function close(i, raw, why, isLimit) {
      const b = bars[i];
      const px = raw * (1 - t.dir * (isLimit ? 0 : slip));
      let q = Math.min(Math.abs(qty), maxQty(b));
      if (q < Math.abs(qty)) { q = round(q); capped++; } // үлдсэнийг дараагийн өдөр зарна
      closing = why;
      if (!(q > 0)) return;
      const c = q * px * fee;
      cash += t.dir * q * px - c; fees += c;
      qty -= t.dir * q;
      if (Math.abs(qty) < 1e-9) qty = 0;                // бутархайн алдааг цэвэрлэнэ
      t.out += q * px; t.outQty += q; t.cost += c;
      if (qty === 0) {                                  // бүрэн гарсан бол арилжааг бүртгэнэ
        const avg = t.out / t.outQty, pnl = t.dir * (avg - t.px) * t.qty - t.cost;
        trades.push({ dir: t.dir, i: t.i, j: i, px: t.px, xpx: avg, qty: t.qty, pnl, pct: pnl / (t.px * t.qty) * 100, why });
        t = null; closing = '';
      }
    }

    for (let i = s; i <= e; i++) {
      const b = bars[i];
      // 1-р алхам: өчигдрийн дохиог өнөөдрийн нээлтээр гүйцэтгэнэ
      if (t && closing) close(i, b.open, closing);
      if (!t && want) open(i, want);
      want = 0;

      // 2-р алхам: лааны дотор алдагдлын хязгаар, ашгийн зорилтыг шалгана
      if (t && !closing) {
        const d = t.dir, lo = d > 0 ? b.low : b.high, hi = d > 0 ? b.high : b.low;
        let stop = NaN, why = '';
        if (strat.sl > 0) { stop = t.px * (1 - d * strat.sl / 100); why = 'Алдагдлын хязгаар'; }
        if (strat.tr > 0) {                             // дагах хязгаар = оргил ханш - x%
          const x = t.peak * (1 - d * strat.tr / 100);
          if (isNaN(stop) || d * x > d * stop) { stop = x; why = 'Дагах хязгаар'; }
        }
        const tp = strat.tp > 0 ? t.px * (1 + d * strat.tp / 100) : NaN;
        // Хоёулаа нэг лаанд хүрсэн бол муу талыг нь (алдагдлыг) сонгоно
        if (!isNaN(stop) && d * lo <= d * stop) {
          // Ханш хязгаарыг алгасаж нээгдсэн бол нээлтийн ханшаар гарна
          close(i, i > t.i && d * b.open < d * stop ? b.open : stop, why);
        } else if (!isNaN(tp) && d * hi >= d * tp) {
          close(i, i > t.i && d * b.open > d * tp ? b.open : tp, 'Ашгийн зорилт', true);
        }
        if (t) t.peak = d > 0 ? Math.max(t.peak, b.high) : Math.min(t.peak, b.low);
      }

      // 3-р алхам: лаа хаагдахад нийт хөрөнгийг тооцно
      const eq = cash + qty * b.close;
      equity.push(eq);
      if (qty) inMarket++;
      if (eq <= 0) break;                               // мөнгө дууссан (short үед боломжтой)

      // 4-р алхам: шинэ дохиог шалгаж маргаашийн ажлыг товлоно
      if (t && !closing) {
        if (t.dir > 0 && exit[i]) { closing = 'Зарах дүрэм'; if (cfg.short && !enter[i]) want = -1; }
        else if (t.dir < 0 && enter[i]) { closing = 'Авах дүрэм'; if (!exit[i]) want = 1; }
      } else if (!t) {
        if (enter[i] && !exit[i]) want = 1;
        else if (cfg.short && exit[i] && !enter[i]) want = -1;
      }
    }

    const last = s + equity.length - 1;
    // Тестийн төгсгөлд зараагүй үлдсэн позиц
    const openT = t && { dir: t.dir, i: t.i, px: t.px, qty: Math.abs(qty), xpx: bars[last].close, pnl: t.dir * (bars[last].close - t.px) * Math.abs(qty) + t.dir * (t.out - t.px * t.outQty) - t.cost };
    if (openT) openT.pct = openT.pnl / (t.px * t.qty) * 100;
    return {
      s, e: last, trades, open: openT, equity, fees, capped,
      signal: want,                                     // сүүлийн лаан дээр гарсан дохио
      exitNow: !!(t && closing),
      stats: stats(bars, s, last, equity, trades, cfg, fees, inMarket),
    };
  }

  // Дүнгийн үзүүлэлтүүдийг тооцно
  function stats(bars, s, e, eq, trades, cfg, fees, inMarket) {
    const end = eq[eq.length - 1], cap = cfg.cap;
    const years = Math.max((bars[e].timestamp - bars[s].timestamp) / 31557600000, 1 / 365);
    // Хамгийн их уналт = оргилоос хамгийн гүн буусан хувь
    let peak = cap, dd = 0;
    for (const v of eq) { peak = Math.max(peak, v); dd = Math.max(dd, (peak - v) / peak); }
    // Sharpe = дундаж өгөөж / хэлбэлзэл * √(жилийн лааны тоо)
    const r = eq.map((v, i) => i ? v / eq[i - 1] - 1 : v / cap - 1);
    const m = r.reduce((a, x) => a + x, 0) / r.length;
    const sd = Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / Math.max(1, r.length - 1));
    const win = trades.filter(t => t.pnl > 0), los = trades.filter(t => t.pnl <= 0);
    const gw = win.reduce((a, t) => a + t.pnl, 0), gl = -los.reduce((a, t) => a + t.pnl, 0);
    // Дараалсан алдагдлын хамгийн урт цуваа
    let run = 0, worst = 0;
    for (const t of trades) { run = t.pnl <= 0 ? run + 1 : 0; worst = Math.max(worst, run); }
    return {
      end, net: (end / cap - 1) * 100,
      hold: (bars[e].close / bars[s].open - 1) * 100,   // эхэнд нь аваад зүгээр хадгалсан бол
      cagr: end > 0 && years >= 1 ? ((end / cap) ** (1 / years) - 1) * 100 : NaN, // 1 жилээс богино бол утгагүй
      dd: dd * 100, sharpe: sd > 0 ? m / sd * Math.sqrt(eq.length / years) : NaN,
      n: trades.length, winp: trades.length ? win.length / trades.length * 100 : NaN,
      pf: gl > 0 ? gw / gl : gw > 0 ? Infinity : NaN,   // ашиг/алдагдлын харьцаа
      avgw: win.length ? win.reduce((a, t) => a + t.pct, 0) / win.length : NaN,
      avgl: los.length ? los.reduce((a, t) => a + t.pct, 0) / los.length : NaN,
      worst, fees, expo: inMarket / eq.length * 100, years,
      hold_bars: trades.length ? trades.reduce((a, t) => a + t.j - t.i, 0) / trades.length : NaN,
    };
  }

  // Стратеги доторх өөрчилж болох бүх тоог олно. Ижил индикаторын ижил тоо хамт өөрчлөгдөнө
  function params(st) {
    const map = new Map();
    for (const g of ['entry', 'exit']) for (const r of st[g].rules) for (const side of ['l', 'r']) {
      const op = r[side];
      I.OPS[op.t].p.forEach((d, k) => {
        // "Тоо"-г холбохгүй: авах 30, зарах 70 нь тусдаа утгатай
        const other = side === 'r' ? r.l : r.r;
        const key = op.t === 'num' ? `num|${g}|${st[g].rules.indexOf(r)}|${side}` : `${op.t}|${k}|${op.p[k]}`;
        if (!map.has(key)) map.set(key, { name: op.t === 'num' ? `${I.label(other)} түвшин (${g === 'entry' ? 'авах' : 'зарах'})` : `${I.OPS[op.t].n} ${d[0]}`, val: op.p[k], refs: [] });
        map.get(key).refs.push([g, st[g].rules.indexOf(r), side, k]);
      });
    }
    // Эрсдэлийн тоонууд
    for (const [k, n] of [['sl', 'Алдагдлын хязгаар %'], ['tp', 'Ашгийн зорилт %'], ['tr', 'Дагах хязгаар %']])
      map.set(k, { name: n, val: st[k] || 0, refs: k });
    return [...map.values()];
  }

  // Параметрт шинэ утга өгсөн стратегийн хуулбар буцаана
  function withParam(st, par, v) {
    const c = JSON.parse(JSON.stringify(st));
    if (typeof par.refs === 'string') c[par.refs] = v;
    else for (const [g, i, side, k] of par.refs) c[g].rules[i][side].p[k] = v;
    return c;
  }

  return { run, params, withParam, evalGroup, series };
})();
if (typeof module !== 'undefined') module.exports = Engine;
