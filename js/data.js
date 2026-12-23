/* ДАТАНЫ ЭХ СУРВАЛЖУУД. Бүгд ижил бүтэцтэй лаа буцаана:
   {timestamp, open, high, low, close, volume}  (volume=null бол ширхэг мэдэгдэхгүй) */
const Data = (() => {
  // Криптоны бэлэн жагсаалт (Binance-ийн нээлттэй зах зээлийн дата)
  const CRYPTO = [['BTCUSDT', 'Bitcoin'], ['ETHUSDT', 'Ethereum'], ['BNBUSDT', 'BNB'], ['SOLUSDT', 'Solana'], ['XRPUSDT', 'XRP'], ['ADAUSDT', 'Cardano'], ['DOGEUSDT', 'Dogecoin'], ['TRXUSDT', 'TRON'], ['LINKUSDT', 'Chainlink'], ['LTCUSDT', 'Litecoin'], ['PAXGUSDT', 'PAX Gold (1 унци алт)'], ['EURUSDT', 'Евро / USDT']];
  // Binance-ийн албан ёсны WebSocket API: вэб хуудаснаас REST хаяг нь хаалттай тул үүгээр асууж хариулна
  let sock = null, reqId = 0;
  const waiting = new Map();                                  // асуултын дугаар -> хариу хүлээж буй функц
  const FAIL = () => new Error('Binance-тэй холбогдсонгүй. ' + (window.claude ? 'Claude доторх хувилбарт гаднын дата хаалттай. Крипто live GitHub дээрх сайтад ажиллана.' : 'Интернэт эсвэл VPN тохиргоогоо шалгана уу.'));
  function connect() {
    return sock ||= new Promise((ok, no) => {
      let ws; try { ws = new WebSocket('wss://ws-api.binance.com:443/ws-api/v3'); } catch { sock = null; return no(FAIL()); }
      ws.onopen = () => ok(ws);
      ws.onmessage = e => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
      // Холболт тасарвал хүлээж байсан бүх асуултад алдаа буцаана, дараагийн асуулт шинээр холбогдоно
      ws.onclose = ws.onerror = () => { sock = null; no(FAIL()); for (const f of waiting.values()) f(null); waiting.clear(); };
    });
  }
  // Нэг асуулт илгээж хариуг нь хүлээнэ
  async function ask(method, params) {
    const ws = await connect(), id = ++reqId;
    const m = await new Promise(ok => { waiting.set(id, ok); setTimeout(() => ok(null), 15000); ws.send(JSON.stringify({ id, method, params })); });
    if (!m) throw FAIL();
    if (m.status !== 200) throw Object.assign(new Error(m.error?.msg || 'Binance алдаа'), { code: m.error?.code });
    return m.result;
  }

  // Хуудасны хувилбарын дугаар (?v=...): шинэ хувилбар гарахад хөтөч хуучин дата хэрэглэхээс сэргийлнэ
  const VER = (document.currentScript?.src.match(/\?v=.*/) || [''])[0];
  // Скрипт файлыг нэмж ачаална (fetch-ээс ялгаатай нь файлыг шууд нээхэд ч ажиллана)
  const loadScript = src => new Promise((ok, no) => {
    const el = document.createElement('script');
    el.src = src + VER; el.onload = ok; el.onerror = () => no(new Error('Файл ачаалагдсангүй: ' + src));
    document.head.append(el);
  });

  // 20260930 -> UTC цагийн тамга
  const day = d => Date.UTC(Math.floor(d / 10000), Math.floor(d / 100) % 100 - 1, d % 100);

  // МХБ-ийн нэг хувьцааны өдрийн лаануудыг авна
  async function mse(sym) {
    window.MSE_DATA ||= {};
    if (!MSE_DATA[sym]) await loadScript(`data/mse/${MSE_INDEX.all ? 'all' : sym}.js`); // нэг удаа татаад санана. all = бүх хувьцаа нэг файлд
    return MSE_DATA[sym].rows.map(r => ({ timestamp: day(r[0]), open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));
  }

  // Гадаад зах зээлийн багцалсан өдрийн дата. Файл бүрийг анх хэрэг болоход нь нэг удаа ачаална
  const worldJob = {};
  async function world(sym) {
    const f = WORLD_INDEX.list.find(x => x.s === sym).f;       // энэ хэрэгсэл аль файлд байгааг жагсаалтаас олно
    if (!window.WORLD_DATA?.[sym]) await (worldJob[f] ||= loadScript(`data/world/${f}.js`));
    // Богино мөр [огноо, хаалт] бол дөрвөн үнийг хаалтаар дүүргэнэ
    return WORLD_DATA[sym].map(r => r.length === 2 ? { timestamp: day(r[0]), open: r[1], high: r[1], low: r[1], close: r[1], volume: null } : { timestamp: day(r[0]), open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] });
  }

  // MT5-аас гаргасан түүх. Файлд 15 минутын лаа, түүнээс өмнөх үед нь 1 цагийн лаа байгаа, бусад хугацааг эндээс нэгтгэнэ
  // Брокерын цаг: АНУ-ын зуны цагт UTC+3, өвөл UTC+2. 2026 оны 11 сараас өвөл ч UTC+3 болсон
  const sunday = (y, m, n) => { const d = new Date(Date.UTC(y, m, 1)).getUTCDay(); return Date.UTC(y, m, 1 + (7 - d) % 7 + (n - 1) * 7); };
  const brokerShift = t => { const y = new Date(t).getUTCFullYear(); return t >= Date.UTC(2026, 10, 1) || (t >= sunday(y, 2, 2) && t < sunday(y, 10, 1)) ? 108e5 : 72e5; };
  const mt5Job = {};
  async function mt5(sym, tf = 'D') {
    if (!window.MT5_DATA?.[sym]) await (mt5Job[sym] ||= loadScript(`data/mt5/${sym}.js`).catch(e => { delete mt5Job[sym]; throw e; }));
    const { k, h, m } = MT5_DATA[sym], step = { '15m': 9e5, '1h': 36e5, '4h': 144e5 }[tf] || 864e5, out = [];
    let key = null, end = 0;
    // Зөрүүгээр бичсэн тоонуудыг сэргээж, сонгосон хугацааны лаанд нэгтгэнэ
    const eat = (a, len) => {
      let t = 0, c = 0;
      for (let i = 0; i < a.length; i += 6) {
        t += a[i] * 9e5; const o = c + a[i + 1]; c = o + a[i + 4];
        const hi = Math.max(o, c) + a[i + 2], lo = Math.min(o, c) - a[i + 3], g = Math.floor(t / step) * step; end = t + len;
        if (g !== key) { key = g; out.push({ timestamp: g, open: o / k, high: hi / k, low: lo / k, close: c / k, volume: a[i + 5] }); continue; }
        const x = out[out.length - 1]; x.high = Math.max(x.high, hi / k); x.low = Math.min(x.low, lo / k); x.close = c / k; x.volume += a[i + 5];
      }
    };
    if (tf !== '15m') eat(h, 36e5);                           // 15 минутын график зөвхөн 15 минутын датагаас бүрдэнэ
    eat(m, 9e5);
    // Татах үед хаагдаагүй байсан сүүлийн лааг хасна: дохио нь эцсийнх биш
    if (step < 864e5 ? end < key + step : key >= day(MT5_INDEX.updated)) out.pop();
    if (step < 864e5) for (const b of out) b.timestamp -= brokerShift(b.timestamp); // цагийн графикийг жинхэнэ цаг руу шилжүүлнэ
    return group(out, tf);
  }

  // Twelve Data API: хэрэглэгчийн өөрийн үнэгүй түлхүүрээр хувьцаа, валютын шинэ ханш татна
  async function live(sym, interval, key) {
    if (!key) throw new Error('Эхлээд "Шууд API" хэсэгт үнэгүй түлхүүрээ оруулна уу.');
    let j;
    try {
      const r = await fetch(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(sym)}&interval=${interval}&outputsize=5000&order=asc&timezone=UTC&apikey=${encodeURIComponent(key)}`);
      j = await r.json();
    } catch { throw new Error('Twelve Data-тай холбогдсонгүй. Интернэтээ шалгана уу.'); }
    if (j.status !== 'ok') {
      // Түгээмэл алдаануудыг ойлгомжтой болгоно
      if (j.code === 401) throw new Error('Түлхүүр буруу байна. "Шууд API" хэсэгт дахин оруулна уу.');
      if (j.code === 429) throw new Error('Үнэгүй хязгаар дүүрлээ (минутад 8, өдөрт 800). Түр хүлээгээд дахин оролдоно уу.');
      throw new Error(`"${sym}" нээгдсэнгүй: ` + (j.message || 'тодорхойгүй алдаа'));
    }
    const step = { '15min': 9e5, '1h': 36e5, '4h': 144e5, '1day': 864e5, '1week': 6048e5 }[interval];
    return j.values.map(v => ({ timestamp: Date.parse(v.datetime.replace(' ', 'T') + (v.datetime.length > 10 ? 'Z' : 'T00:00:00Z')), open: +v.open, high: +v.high, low: +v.low, close: +v.close, volume: v.volume == null ? null : +v.volume }))
      .filter(b => b.close > 0 && b.timestamp + step <= Date.now()); // хаагдаагүй сүүлийн лааг хасна
  }

  // Binance-ээс сүүлийн ~4000 лааг хуудаслаж татна
  async function crypto(sym, interval) {
    let end = 0, all = [];
    for (let page = 0; page < 4; page++) {
      let rows;
      try { rows = await ask('klines', { symbol: sym, interval, limit: 1000, ...(end && { endTime: end }) }); }
      catch (e) {
        if (e.code === -1121) throw new Error(`"${sym}" гэсэн хослол Binance дээр алга. Жишээ нь BTCUSDT гэж бичнэ үү.`);
        if (all.length) break;                                // эхний хэсэг нь ирсэн бол түүгээрээ үргэлжлүүлнэ
        throw e;
      }
      all = rows.concat(all);                                 // хуучин лаануудыг урд нь залгана
      if (rows.length < 1000) break;                          // түүхийн эхэнд хүрсэн
      end = rows[0][0] - 1;
    }
    // Хаагдаагүй байгаа сүүлийн лааг хасна: дохио нь эцсийнх биш
    return all.filter(r => r[6] < Date.now()).map(r => ({ timestamp: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] }));
  }

  // Binance дээрх бүх USDT хослолын жагсаалтыг арилжааны дүнгээр нь эрэмбэлж авна
  let pairsJob = null;
  const pairs = () => pairsJob ||= ask('ticker.24hr', { type: 'MINI' }).then(all => all
    .filter(x => /^[A-Z0-9]+USDT$/.test(x.symbol) && +x.quoteVolume > 0)
    .sort((a, b) => b.quoteVolume - a.quoteVolume)
    .map(x => [x.symbol, x.symbol.slice(0, -4), +x.lastPrice, (x.lastPrice / x.openPrice - 1) * 100]))
    .catch(() => { pairsJob = null; return []; });             // амжилтгүй бол дараа дахин оролдоно

  // Бодит цагийн ханш: Binance-ийн нээлттэй урсгалд холбогдоно. onBar(лаа, хаагдсан эсэх) дуудагдана.
  // Буцаасан функцийг дуудвал холболт тасарна
  function stream(sym, interval, onBar, onState) {
    let ws = null, stopped = false, wait = 1000, timer = 0;
    (function open() {
      ws = new WebSocket(`wss://data-stream.binance.vision/ws/${sym.toLowerCase()}@kline_${interval}`);
      ws.onopen = () => { wait = 1000; onState(true); };
      ws.onmessage = e => {
        const k = JSON.parse(e.data).k; if (!k || stopped) return;
        onBar({ timestamp: k.t, open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v }, k.x);
      };
      // Тасарвал өөрөө дахин холбогдоно: 1, 2, 4 ... хамгийн ихдээ 30 секунд хүлээнэ
      ws.onclose = () => { if (stopped) return; onState(false); timer = setTimeout(open, wait); wait = Math.min(30000, wait * 2); };
    })();
    return () => { stopped = true; clearTimeout(timer); ws.close(); };
  }

  // CSV текстийг задална. MT4/MT5, Yahoo, Investing зэрэг түгээмэл хэлбэрүүдийг таньдаг
  function parseCSV(text) {
    const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
    // Тусгаарлагчийг эхний мөрөөс таамаглана
    const sep = ['\t', ';', ','].find(c => lines[0].includes(c)) || ',';
    // Хашилттай нүднүүдийг зөв салгана
    const split = l => sep === ',' ? (l.match(/("([^"]*)"|[^,]*)(,|$)/g) || []).map(x => x.replace(/,$/, '').replace(/^"|"$/g, '').trim()) : l.split(sep).map(x => x.replace(/^"|"$/g, '').trim());
    let head = split(lines[0]).map(x => x.toLowerCase().replace(/[<>]/g, ''));
    let start = 1;
    if (/^\d/.test(head[0])) {                              // толгойгүй файл (MT4): огноо, цаг, o, h, l, c, v
      start = 0;
      head = /^\d\d?:\d\d/.test(head[1] || '') ? ['date', 'time', 'open', 'high', 'low', 'close', 'volume'] : ['date', 'open', 'high', 'low', 'close', 'volume'];
    }
    // Баганын байрлалыг нэрээр нь хайна
    const col = (...names) => head.findIndex(h => names.includes(h));
    const ix = { d: col('date', 'timestamp', 'datetime', 'огноо', 'time'), t: col('time', 'цаг'), o: col('open', 'нээлт', 'нээлтийн ханш'), h: col('high', 'дээд'), l: col('low', 'доод'), c: col('close', 'price', 'хаалт', 'хаалтын ханш'), v: col('volume', 'vol', 'vol.', 'tickvol', 'ширхэг') };
    if (ix.d < 0 || ix.c < 0) throw new Error('Файлд date, open, high, low, close гэсэн багана хэрэгтэй.');
    // "1,234.5" болон "12.3K" хэлбэрийн тоог ердийн тоо болгоно
    const num = s => { if (s == null || s === '') return NaN; const k = { K: 1e3, M: 1e6, B: 1e9 }[s.slice(-1).toUpperCase()] || 1; return parseFloat(s.replace(/,/g, '')) * k; };
    const map = new Map();
    for (const l of lines.slice(start)) {
      const x = split(l);
      let d = x[ix.d] || '', ts;
      if (ix.t >= 0 && ix.t !== ix.d) d += ' ' + x[ix.t];
      if (/^\d{10}(\d{3})?$/.test(d)) ts = +d * (d.length === 10 ? 1000 : 1);   // unix цаг
      else {
        let m = d.match(/^(\d{4})[-./]?(\d\d?)[-./]?(\d\d?)(?:[T ]+(\d\d?):?(\d\d))?/);                 // 2026-01-31 12:00
        if (m) ts = Date.UTC(m[1], m[2] - 1, m[3], m[4] || 0, m[5] || 0);
        else if ((m = d.match(/^(\d\d?)\/(\d\d?)\/(\d{4})/))) ts = Date.UTC(m[3], m[1] - 1, m[2]);      // 01/31/2026
      }
      const c = num(x[ix.c]);
      if (!ts || !(c > 0)) continue;                        // танигдаагүй мөрийг алгасна
      const o = num(x[ix.o]) || c, h = num(x[ix.h]) || c, lo = num(x[ix.l]) || c, v = num(x[ix.v]);
      map.set(ts, { timestamp: ts, open: o, high: Math.max(o, h, lo, c), low: Math.min(o, h, lo, c), close: c, volume: v > 0 ? v : null });
    }
    const bars = [...map.values()].sort((a, b) => a.timestamp - b.timestamp); // хуучнаас шинэ рүү
    if (bars.length < 30) throw new Error(`Зөвхөн ${bars.length} лаа танигдлаа. Дор хаяж 30 хэрэгтэй. Огнооны хэлбэрээ 2026-01-31 болгоод дахин оролдоно уу.`);
    return bars;
  }

  // Өдрийн лааг 7 хоног (W) эсвэл сарын (M) лаа болгож нэгтгэнэ
  function group(bars, tf) {
    if (tf !== 'W' && tf !== 'M') return bars;
    const out = []; let key = null;
    for (const b of bars) {
      const d = new Date(b.timestamp);
      // 7 хоногийн түлхүүр = тухайн долоо хоногийн Даваа гараг
      const k = tf === 'M' ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) : Math.floor((b.timestamp / 864e5 + 3) / 7);
      if (k !== key) { out.push({ ...b }); key = k; continue; } // шинэ лаа эхэлнэ
      const x = out[out.length - 1];
      x.high = Math.max(x.high, b.high); x.low = Math.min(x.low, b.low); x.close = b.close;
      x.volume = x.volume == null || b.volume == null ? null : x.volume + b.volume;
    }
    return out;
  }

  // ХӨТЧИЙН САН (IndexedDB): оруулсан CSV файлууд зөвхөн энэ төхөөрөмжид хадгалагдана
  const db = () => new Promise((ok, no) => {
    const q = indexedDB.open('laa', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('csv');
    q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
  });
  // Санд нэг үйлдэл хийх ерөнхий функц
  const tx = async (mode, fn) => {
    const d = await db();
    return new Promise((ok, no) => { const r = fn(d.transaction('csv', mode).objectStore('csv')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  };
  const files = {
    list: () => tx('readonly', s => s.getAllKeys()),
    get: k => tx('readonly', s => s.get(k)),
    put: (k, v) => tx('readwrite', s => s.put(v, k)),
    del: k => tx('readwrite', s => s.delete(k)),
  };

  return { CRYPTO, mse, world, mt5, live, crypto, stream, pairs, parseCSV, group, files, day };
})();
