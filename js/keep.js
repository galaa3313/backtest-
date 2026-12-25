/* АВТОМАТ ХАДГАЛАЛТ: "Миний жагсаалт" дахь Twelve Data, Binance-ийн хэрэгсэл бүрийг бүх хугацаагаар өдөрт нэг удаа
   арын дэвсгэрт татаж, энэ төхөөрөмжид хуримтлуулна. Өөрөө нээж үзээгүй ч ханш нь хадгалагдсаар байна.
   Twelve Data-гийн үнэгүй эрхийг (минутад 8, өдөрт 800) бүү барагдуул: 25 секундэд нэг, өдөрт 200-аас хэтрэхгүй. */
(() => {
  const { S, $, store, num, on, TFS, download, notice } = Laa, DAY = 864e5; let rest = 0, box = null;
  // Хадгалах ёстой бүх (зах, код, хугацаа)
  function plan() {
    const L = [...S.favs, ...(store.get('lists', {}).more || []).flatMap(l => l.items || [])], key = store.get('tdkey', ''), out = new Map();
    for (const [m, s] of L) {
      if (m !== 'crypto' && !(m === 'live' && key)) continue;
      const base = m === 'live' && S.mt.includes(s.replace('/', ''));       // MT5-ын түүхтэй бол 1ц, 15м хоёроос бусад нь угсарна
      for (const t of TFS[m]) if (!base || /^(1h|15min|5min)$/.test(t[0])) out.set([m, s, t[0]].join('|'), [m, s, t[0]]);
    }
    return out;
  }
  async function tick() {
    if (window.claude || !navigator.onLine || Date.now() < rest) return;
    const P = plan(), done = store.get('kept', {}), day = new Date().toISOString().slice(0, 10), used = store.get('keptN', {});
    const id = [...P.keys()].filter(k => !(done[k] > Date.now() - .8 * DAY) && !(k[0] === 'l' && used.d === day && used.n >= 200)).sort((a, b) => (done[a] || 0) - (done[b] || 0))[0]; if (!id) return;
    // Хоёр цонх зэрэг нээлттэй байсан ч нэг нь л татна
    const lock = store.get('keptLock', 0); if (lock > Date.now() - 20e3) return; store.set('keptLock', Date.now());
    const [m, s, tf] = P.get(id); let wait = 0;
    try { const r = await (m === 'crypto' ? Data.crypto(s, tf) : Data.live(s, tf, store.get('tdkey', ''))); if (r.stale || r.note) wait = 1; } catch { wait = 1; }
    if (m === 'live') store.set('keptN', { d: day, n: (used.d === day ? used.n : 0) + 1 });
    // Амжилтгүй бол нэг цагийн дараа дахин оролдоно, бусдыг нь 3 минут түр зогсооно
    store.set('kept', { ...store.get('kept', {}), [id]: wait ? Date.now() - .8 * DAY + 36e5 : Date.now() }); if (wait) rest = Date.now() + 18e4; panel();
  }
  setTimeout(() => { navigator.storage?.persist?.().catch(() => {}); setInterval(tick, 25e3); }, 15e3);   // хөтчөөс энэ санг бүү цэвэрлээч гэж хүснэ

  // "Миний файл" табын хэсэг: юу хадгалагдсан, хуулбар авах, сэргээх
  async function panel() {
    if (!box?.isConnected) return; const s = await Data.summary().catch(() => null); if (!s || !box?.isConnected) return;
    const P = plan(), done = store.get('kept', {}), n = [...P.keys()].filter(k => done[k] > Date.now() - DAY).length;
    box.innerHTML = `<h3>Хадгалсан ханш</h3><p>${s.bars ? `${s.syms} хэрэгсэл, ${num(s.bars, 0)} лаа энэ төхөөрөмжид хадгалагдсан.` : 'Хараахан хадгалсан ханш алга.'}${P.size ? ` Жагсаалтын ${n} / ${P.size} цуваа өнөөдөр шинэчлэгдсэн.` : ''}</p><p class="mute">Гаднаас авсан ханш, мэдээ бүр өөрөө хадгалагдана. Эх сурвалж зогсвол хадгалснаасаа харуулна.</p><div class="row"><button class="ghost" id="kOut" ${s.bars ? '' : 'disabled'}>Файлд хуулбарлах</button><label class="ghost" style="cursor:pointer;padding:6px 10px;border-radius:6px">Хуулбараас сэргээх<input type="file" id="kIn" accept=".gz" hidden></label></div><p id="kMsg" role="status" class="mute"></p>`;
    $('kOut').onclick = async e => { e.target.disabled = true; $('kMsg').textContent = 'Хуулбар бэлдэж байна'; try { await download(`laa-huulbar-${new Date().toISOString().slice(0, 10)}.json.gz`, await Data.backup()); $('kMsg').textContent = 'Хуулбар татагдлаа.'; } catch (x) { $('kMsg').textContent = x.message; } e.target.disabled = false; };
    $('kIn').onchange = async e => { const f = e.target.files[0]; if (!f) return; $('kMsg').textContent = 'Сэргээж байна'; try { const k = await Data.restore(f); await panel(); $('kMsg').textContent = `${k} цуваа сэргээлээ.`; } catch (x) { $('kMsg').textContent = x.message; } };
  }
  on('keepbox', b => { box = b; panel(); }); Laa.keep = { tick, plan };
})();
