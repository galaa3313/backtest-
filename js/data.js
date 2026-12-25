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

  // MT5-аас гаргасан түүх. Файлд d = өдрийн, q = 4 цагийн, h = 1 цагийн, m = 15 минутын лаа дараалан залгаастай
  // Брокерын цаг: АНУ-ын зуны цагт UTC+3, өвөл UTC+2. MOT Capital (z=0) 2026 оны 11 сараас өвөл ч UTC+3 болсон
  const sunday = (y, m, n) => { const d = new Date(Date.UTC(y, m, 1)).getUTCDay(); return Date.UTC(y, m, 1 + (7 - d) % 7 + (n - 1) * 7); };
  const usSummer = t => { const y = new Date(t).getUTCFullYear(); return t >= sunday(y, 2, 2) && t < sunday(y, 10, 1); };
  const brokerShift = (t, z) => (!z && t >= Date.UTC(2026, 10, 1)) || usSummer(t) ? 108e5 : 72e5;
  const mt5Job = {}, MT = '~mt|';                             // MT = хөтчийн санд хадгалах нэрийн угтвар
  // tail: MT5-ын сүүлчийн лаанаас хойшхи лаанууд (Twelve Data-гаас, жинхэнэ цагаар)
  function decode(D, tf, tail) {
    const { k, z, u } = D, step = { '15m': 9e5, '1h': 36e5, '4h': 144e5 }[tf] || 864e5, out = [];
    let key = null, end = 0;
    const put = (t, o, hi, lo, c, v, len) => {
      const g = Math.floor(t / step) * step; end = t + len;
      if (g !== key) { key = g; return out.push({ timestamp: g, open: o, high: hi, low: lo, close: c, volume: v }); }
      const x = out[out.length - 1]; x.high = Math.max(x.high, hi); x.low = Math.min(x.low, lo); x.close = c; x.volume += v;
    };
    // Зөрүүгээр бичсэн бүхэл тоонуудыг жинхэнэ ханш болгож сэргээнэ
    const eat = (a, len) => {
      let t = 0, c = 0;
      for (let i = 0; i < (a || []).length; i += 6) {
        t += a[i] * 9e5; const o = c + a[i + 1]; c = o + a[i + 4];
        put(t, o / k, (Math.max(o, c) + a[i + 2]) / k, (Math.min(o, c) - a[i + 3]) / k, c / k, a[i + 5], len);
      }
    };
    // Сонгосон хугацаанаас том лаатай хэсгийг алгасна: 1 цагийн графикт 4 цагийн лаа орохгүй
    if (step >= 864e5) eat(D.d, 864e5);
    if (step >= 144e5) eat(D.q, 144e5);
    if (step >= 36e5) eat(D.h, 36e5);
    eat(D.m, 9e5);
    let now = 0, gap = 0;
    if (tail) {
      const from = end;                                       // энэ цэг хүртэл MT5, цааш нь Twelve Data
      for (const b of tail) {
        const t = b.timestamp + brokerShift(b.timestamp + 72e5, z); if (t < from) continue;
        if (!gap) gap = t - from;
        put(t, b.open, b.high, b.low, b.close, b.volume || 0, step === 9e5 ? 9e5 : 36e5);
      }
      now = Date.now() + brokerShift(Date.now(), z);
    }
    // Хаагдаагүй байгаа сүүлийн лааг хасна: дохио нь эцсийнх биш
    if (now ? now < key + step : step < 864e5 ? end < key + step : key >= day(u)) out.pop();
    if (step < 864e5) for (const b of out) b.timestamp -= brokerShift(b.timestamp, z); // цагийн графикийг жинхэнэ цаг руу шилжүүлнэ
    return { bars: group(out, tf), gap };
  }
  // ---------- ХУВИЙН САН ----------
  // MT5-ын түүх сайтад шифрлэгдсэн (AES-GCM) байрлана. Зөвхөн хувийн холбоосоор орж, түлхүүр нь хадгалагдсан төхөөрөмж тайлж уншина
  let vaultKey = null, vaultList = [];
  async function vaultGet(name) {
    const r = await fetch(`data/x/${name}.bin${VER}`); if (!r.ok) throw new Error('Түүхийн файл татагдсангүй. Интернэтээ шалгана уу.');
    const raw = new Uint8Array(await r.arrayBuffer());        // эхний 12 байт нь шифрлэлтийн дугаар, үлдсэн нь дата
    const zip = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, vaultKey, raw.slice(12));
    return JSON.parse(await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  }
  // Түлхүүрээр сангийн жагсаалтыг нээнэ. Буруу бол алдаа өгнө
  async function vaultOpen(k) {
    const b = Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    vaultKey = await window.crypto.subtle.importKey('raw', b, 'AES-GCM', false, ['decrypt']);
    const idx = await vaultGet('index'); vaultList = idx.list; return idx;
  }
  // Нэг хэрэгслийн урт түүх: төхөөрөмжид байвал түүнийг, шинэчлэгдсэн эсвэл байхгүй бол сангаас татна
  async function baseOf(sym) {
    const old = await files.get(MT + sym).catch(() => null), it = vaultList.find(x => x.s === sym);
    if (!it || old?.d.u === it.u) return old;
    try { const x = { s: sym, x: it, d: await vaultGet(sym) }; files.put(MT + sym, x).catch(() => {}); return x; }
    catch (e) { if (old) return old; throw e; }
  }
  async function mt5(sym, tf = 'D') {
    if (!window.MT5_INDEX) { const b = await baseOf(sym); if (!b) throw new Error('Энэ хэрэгслийн түүх алга.'); return decode(b.d, tf).bars; }
    if (!window.MT5_DATA?.[sym]) await (mt5Job[sym] ||= loadScript(`data/mt5/${sym}.js`).catch(e => { delete mt5Job[sym]; throw e; }));
    return decode(MT5_DATA[sym], tf).bars;
  }
  // Сайтад нэг удаа оруулсан MT5 багц (.laa): хэрэгсэл бүрийг хөтчийн санд хадгална
  async function importLaa(file, onStep) {
    const text = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text();
    const L = text.split('\n').filter(Boolean); let n = 0;
    for (const l of L) { const x = JSON.parse(l); await files.put(MT + x.s, x); onStep?.(++n, L.length); }
    return n;
  }

  const mtList = () => tx('readonly', s => s.getAllKeys()).then(k => k.filter(x => x.startsWith(MT)).map(x => x.slice(MT.length)));

  // Twelve Data API: хэрэглэгчийн өөрийн үнэгүй түлхүүрээр хувьцаа, валютын шинэ ханш татна
  const STEP = { '5min': 3e5, '15min': 9e5, '1h': 36e5, '4h': 144e5, '1day': 864e5, '1week': 6048e5 };
  // Валютын зах Ням гарагийн 17:00-аас Баасан гарагийн 17:00 хүртэл (Нью-Йорк) нээлттэй. Бусад үеийн лаа жинхэнэ арилжаа биш
  function closedFx(t, step) {
    const d = new Date(t), w = d.getUTCDay();
    if (step > 864e5) return false;                           // 7 хоногийн лаанд хамаагүй
    if (step === 864e5) return w === 6 || w === 0;            // өдрийн лаа: Бямба, Ням
    const y = d.getUTCFullYear(), cut = t >= sunday(y, 2, 2) && t < sunday(y, 10, 1) ? 21 : 22, h = d.getUTCHours();
    return w === 6 || (w === 5 && h >= cut) || (w === 0 && h + step / 36e5 <= cut);
  }
  // Нэг хүсэлт = 5000 хүртэл лаа. end өгвөл түүнээс өмнөх хэсгийг авна
  async function tdPage(sym, interval, key, end) {
    let j;
    try {
      const r = await fetch(`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(sym)}&interval=${interval}&outputsize=5000&order=asc&timezone=UTC${end ? '&end_date=' + encodeURIComponent(new Date(end).toISOString().slice(0, 19).replace('T', ' ')) : ''}&apikey=${encodeURIComponent(key)}`);
      j = await r.json();
    } catch { throw new Error('Twelve Data-тай холбогдсонгүй. Интернэтээ шалгана уу.'); }
    if (j.status !== 'ok') {
      if (end && (j.code === 404 || j.code === 400)) return { bars: [], oldest: 0, last: true }; // түүхийн эхэнд хүрсэн
      // Түгээмэл алдаануудыг ойлгомжтой болгоно
      const e = j.code === 401 ? 'Түлхүүр буруу байна. "Шууд API" хэсэгт дахин оруулна уу.' : j.code === 429 ? 'Үнэгүй хязгаар дүүрлээ (минутад 8, өдөрт 800). Түр хүлээгээд дахин оролдоно уу.' : `"${sym}" нээгдсэнгүй: ` + (j.message || 'тодорхойгүй алдаа');
      throw Object.assign(new Error(e), { code: j.code });
    }
    const step = STEP[interval], fx = sym.includes('/') && !/digital|crypto/i.test(j.meta?.type || '') && !/^(BTC|ETH|BNB|SOL|XRP|ADA|DOGE|LTC)\//.test(sym);
    const all = j.values.map(v => ({ timestamp: Date.parse(v.datetime.replace(' ', 'T') + (v.datetime.length > 10 ? 'Z' : 'T00:00:00Z')), open: +v.open, high: +v.high, low: +v.low, close: +v.close, volume: v.volume == null ? null : +v.volume }));
    const ok = all.filter(b => b.close > 0 && b.timestamp + step <= Date.now() && !(fx && closedFx(b.timestamp, step))); // хаагдаагүй сүүлийн лаа, хаалттай үеийг хасна
    return {
      bars: fx ? trimRoll(ok, step) : ok,
      oldest: all[0].timestamp, last: all.length < 5000,
    };
  }
  // Валютын өдөр солигдох цагт (Нью-Йорк 17:00-18:00) зарим эх сурвалж худал урт сүүл өгдөг. Ердийн нэг лааны хэмжээнээс урт сүүлийг тайрна
  function trimRoll(bars, step) {
    if (step > 36e5) return bars;
    for (let i = 20; i < bars.length; i++) {
      const b = bars[i], d = new Date(b.timestamp), y = d.getUTCFullYear(), cut = b.timestamp >= sunday(y, 2, 2) && b.timestamp < sunday(y, 10, 1) ? 21 : 22;
      if (d.getUTCHours() !== cut) continue;
      const max = bars.slice(i - 20, i).map(x => x.high - x.low).sort((p, q) => p - q)[10]; // өмнөх 20 лааны голч хэмжээ
      const top = Math.max(b.open, b.close), bot = Math.min(b.open, b.close);
      if (b.high - top > max) b.high = top + max; if (bot - b.low > max) b.low = bot - max;
    }
    return bars;
  }
  // Нэр, кодоор хайна (түлхүүр шаардахгүй). Зөвхөн үнэгүй багцад нээгддэгийг үлдээнэ
  async function find(q) {
    const j = await fetch('https://api.twelvedata.com/symbol_search?outputsize=60&show_plan=true&symbol=' + encodeURIComponent(q)).then(x => x.json()).catch(() => ({}));
    const seen = new Set();
    return (j.data || []).filter(x => x.access?.plan === 'Basic' && !seen.has(x.symbol) && seen.add(x.symbol)).map(x => [x.symbol, x.instrument_name]);
  }
  // Хоёр хэсгийг огноогоор нь давхардалгүй нийлүүлнэ. Давхардвал b (шинэ) нь ялна
  const join = (a, b) => [...new Map([...a, ...b].map(x => [x.timestamp, x])).values()].sort((x, y) => x.timestamp - y.timestamp);
  const TD = '~td|', BN = '~bn|', TL = '~tl|';                // хөтчийн санд хадгалах нэрийн угтвар: Twelve Data, Binance, MT5-ын үргэлжлэл

  // ---------- АВСАН БҮХЭН ХАДГАЛАГДАНА ----------
  // Гаднаас ирсэн лаа бүр энэ төхөөрөмжид үлдэнэ. Эх сурвалж зогсвол хадгалсан хэсгээ харуулна, шинийг нь араас нь залгана.
  // Нэг лаа = 6 тоо, Float64Array хэлбэрээр (энгийн объектоос хэд дахин бага зай эзэлнэ)
  const pack = B => { const f = new Float64Array(B.length * 6); B.forEach((b, i) => f.set([b.timestamp, b.open, b.high, b.low, b.close, b.volume ?? NaN], i * 6)); return f; };
  const unpack = f => Array.from({ length: f.length / 6 }, (_, i) => ({ timestamp: f[i * 6], open: f[i * 6 + 1], high: f[i * 6 + 2], low: f[i * 6 + 3], close: f[i * 6 + 4], volume: isNaN(f[i * 6 + 5]) ? null : f[i * 6 + 5] }));
  const saved = async id => { const r = await files.get(id).catch(() => null); return r ? { ...r, f: undefined, bars: r.f ? unpack(r.f) : r.bars } : null; };
  const store = (id, r) => files.put(id, { f: pack(r.bars), oldest: r.oldest, last: r.last, t: Date.now() }).catch(() => {});   // хадгалж чадаагүй ч график ажиллана
  // Шинэ хэсгийг хадгалсантай залгана. Завсартай, эсвэл үнэ нь өөрчлөгдсөн (хувьцаа хуваагдсан) бол хуучныг устгахгүй, тусдаа үлдээнэ
  async function keep(id, p) {
    if (!p.bars.length) return p; const old = await saved(id); let r = p;
    if (old?.bars.length) {
      const now = new Map(p.bars.map(b => [b.timestamp, b.close])), same = old.bars.filter(b => now.has(b.timestamp));
      if (same.length && same.every(b => Math.abs(b.close / now.get(b.timestamp) - 1) < .02)) r = { bars: join(old.bars, p.bars), oldest: Math.min(old.oldest ?? Infinity, p.oldest ?? p.bars[0].timestamp), last: old.last || p.last };
      else await files.put(id + '|x' + old.bars.at(-1).timestamp, { f: pack(old.bars), t: Date.now() }).catch(() => {});
    }
    await store(id, r); return r;
  }
  // Эх сурвалж хариу өгөөгүй үед: хадгалсан байвал түүнийг stale тэмдэгтэй буцаана, үгүй бол алдааг хэвээр гаргана
  async function orSaved(id, job) {
    try { return await keep(id, await job()); }
    catch (e) { const old = await saved(id); if (!old?.bars.length) throw e; return { ...old, stale: old.bars.at(-1).timestamp, why: e.message }; }
  }

  // Сүүлийн хэсгийг татаж, өмнө нь хадгалсан түүхтэй залгана. Буцаах: {bars, last: түүхийн эхэнд хүрсэн эсэх}
  async function live(sym, interval, key) {
    // MT5-ын урт түүх оруулсан валют, алт: түүх + шинэ лаа = нэг тасралтгүй график
    const base = sym.includes('/') && interval !== '5min' && await baseOf(sym.replace('/', '')).catch(() => null);
    if (base) {
      const tf = { '15min': '15m', '1day': 'D', '1week': 'W' }[interval] || interval, src = tf === '15m' ? '15min' : '1h';
      const id = TL + sym + '|' + src, had = await saved(id); let tail = had?.bars || null, note = '';
      try {
        if (!key) throw new Error('Түлхүүр оруулбал шинэ ханш нэмэгдэнэ');
        const p = await tdPage(sym, src, key); if (had?.bars.length && had.bars.at(-1).timestamp >= p.oldest) { tail = join(had.bars, p.bars); p.oldest = Math.min(p.oldest, had.bars[0].timestamp); } else tail = p.bars;
        // MT5-ын түүх хуучирсан бол завсрыг хүртэл өмнөх хуудсыг нэмж татна (дээд тал нь 3)
        for (let i = 0, o = p; i < 3 && !o.last && o.oldest > day(base.d.u); i++) { o = await tdPage(sym, src, key, o.oldest); tail = join(o.bars, tail); }
        store(id, { bars: tail });
      } catch (e) { note = e.message + (tail ? '. Хадгалсан ханшаар харуулж байна' : ''); }
      const x = decode(base.d, tf, tail);
      return { bars: x.bars, oldest: 0, last: true, base: base.x.last, z: base.d.z, note };
    }
    return orSaved(TD + sym + '|' + interval, () => { if (!key) throw new Error('Энэ ханшийг үзэхэд Twelve Data-гийн үнэгүй түлхүүр хэрэгтэй.'); return tdPage(sym, interval, key); });
  }
  // Хуучин түүхийг хэд хэдэн хүсэлтээр нэмж татна. Хязгаарт хүрвэл татаж амжсанаа хадгална
  async function older(sym, interval, key, pages, onStep) {
    const id = TD + sym + '|' + interval;
    let r = await saved(id); if (!r) r = await live(sym, interval, key);
    let limit = false;
    for (let i = 0; i < pages && !r.last; i++) {
      onStep(i + 1, pages);
      let p;
      try { p = await tdPage(sym, interval, key, r.oldest); }
      catch (e) { if (e.code === 429) { limit = true; break; } if (i) break; throw e; }
      // Огноо ахихгүй бол цааш түүх байхгүй гэсэн үг
      const stuck = !p.last && p.oldest >= r.oldest;
      r = { bars: join(p.bars, r.bars), oldest: Math.min(r.oldest, p.oldest || r.oldest), last: p.last || stuck };
    }
    await store(id, r);
    return { ...r, limit };
  }

  // Binance-ээс сүүлийн ~4000 лааг хуудаслаж татна
  const crypto = (sym, interval) => orSaved(BN + sym + '|' + interval, async () => ({ bars: await binance(sym, interval) }));
  async function binance(sym, interval) {
    const page = end => ask('klines', { symbol: sym, interval, limit: 1000, ...(end && { endTime: end }) });
    let all;
    try { all = await page(0); }
    catch (e) { if (e.code === -1121) throw new Error(`"${sym}" гэсэн хослол Binance дээр алга. Жишээ нь BTCUSDT гэж бичнэ үү.`); throw e; }
    // Хуучин түүхийг зэрэг татна: нийт 20,000 лаа (1 цагийнх 2 жил гаруй). Эхэнд нь хүрвэл хоосон хариу ирнэ
    if (all.length === 1000) {
      const t0 = all[0][0], step = 1000 * { m: 6e4, h: 36e5, d: 864e5, w: 6048e5 }[interval.slice(-1)] * parseInt(interval), seen = new Map(), ends = [];
      for (let p = 0; p < 19 && t0 - 1 - p * step > 1483e9; p++) ends.push(t0 - 1 - p * step);   // Binance 2017 оноос эхэлсэн
      const old = await Promise.allSettled(ends.map(page));
      // Нэг хэсэг нь дутвал түүнээс хуучныг хаяна: дундаа цоорхойтой түүх харуулахгүй
      const cut = old.findIndex(r => r.status !== 'fulfilled'); for (const r of cut < 0 ? old : old.slice(0, cut)) for (const x of r.value) seen.set(x[0], x);
      for (const x of all) seen.set(x[0], x); all = [...seen.values()].sort((a, b) => a[0] - b[0]);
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
    list: () => tx('readonly', s => s.getAllKeys()).then(k => k.filter(x => x[0] !== '~')), // API-ийн түүхийг файлын жагсаалтад харуулахгүй
    get: k => tx('readonly', s => s.get(k)),
    put: (k, v) => tx('readwrite', s => s.put(v, k)),
    del: k => tx('readwrite', s => s.delete(k)),
  };

  // ---------- ХУУЛБАР ----------
  // Гаднаас авсан бүх ханш, мэдээг нэг файл болгоно. MT5-ын түүх сайтад шифртэй байдаг тул энд орохгүй
  const MINE = /^~(td|bn|tl|fh)\|/, all = () => tx('readonly', s => s.getAllKeys()).then(k => k.filter(x => MINE.test(x)));
  async function summary() {
    let bars = 0, last = 0; const set = new Set();
    for (const k of await all()) { const r = await files.get(k), n = r?.f ? r.f.length / 6 : r?.bars?.length || 0; if (n) { bars += n; set.add(k.split('|')[1]); last = Math.max(last, r.t || 0); } }
    return { syms: set.size, bars, last };
  }
  async function backup() {
    const out = [];
    for (const k of await all()) { const r = await files.get(k); out.push(JSON.stringify([k, r.f ? { ...r, f: [...r.f].map(x => isNaN(x) ? null : x) } : r])); }
    return new Response(new Blob(['{"laa":1,"items":[' + out.join(',\n') + ']}']).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  }
  // Хуулбараас сэргээнэ: байгаатай нь залгана, юуг ч дарж устгахгүй
  async function restore(file) {
    let j; try { j = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).json(); } catch { throw new Error('Энэ нь Лаагийн хуулбар файл биш байна.'); }
    if (j.laa !== 1 || !Array.isArray(j.items)) throw new Error('Энэ нь Лаагийн хуулбар файл биш байна.'); let n = 0;
    for (const [k, r] of j.items) {
      if (typeof k !== 'string' || !MINE.test(k) || !r) continue;
      if (Array.isArray(r.f) && r.f.length % 6 === 0) { const bars = unpack(Float64Array.from(r.f, x => x ?? NaN)).filter(b => b.timestamp > 0 && b.close > 0), old = await saved(k); await store(k, { ...r, bars: old ? join(bars, old.bars) : bars, oldest: Math.min(old?.oldest ?? Infinity, r.oldest ?? Infinity) }); n++; }
      else if (!r.f && !await files.get(k)) { await files.put(k, r); n++; }
    }
    return n;
  }

  // Replay-д зориулж хуучин үеийн цонх татна: now-оос өмнөх, цаашхи хэсгийг хамтад нь (нарийн лааны түүх богино тул)
  async function around(m, sym, tf, now, key) {
    const step = m === 'live' ? STEP[tf] : { m: 6e4, h: 36e5, d: 864e5, w: 6048e5 }[tf.slice(-1)] * parseInt(tf), end = Math.min(Date.now(), now + 1500 * step);
    if (m === 'live') return key ? (await tdPage(sym, tf, key, end)).bars : [];
    if (m !== 'crypto') return [];
    const P = await Promise.all([0, 1, 2].map(i => ask('klines', { symbol: sym, interval: tf, limit: 1000, endTime: end - i * 1000 * step })));
    return [...new Map(P.flat().map(x => [x[0], x])).values()].sort((a, b) => a[0] - b[0]).filter(r => r[6] < Date.now()).map(r => ({ timestamp: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] }));
  }
  return { summary, backup, restore, around, brokerShift, CRYPTO, mse, world, mt5, vaultOpen, importLaa, mtList, live, older, find, STEP, crypto, stream, pairs, parseCSV, group, files, day };
})();
