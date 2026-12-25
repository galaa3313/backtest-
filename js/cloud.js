/* БҮРТГЭЛ БА ХАДГАЛАЛТ: нэвтэрсэн хүний зураас, жагсаалт, индикатор, стратегийг сервертэй тааруулна.
   Нэвтрээгүй бол юу ч илгээхгүй, өмнөх шигээ зөвхөн хөтөч дотор хадгална.
   Доорх түлхүүр нь нийтэд ил байх зориулалттай. Хэн юу харахыг серверийн эрхийн дүрэм (supabase/001_users.sql) шийднэ. */
(() => {
  const URL_ = 'https://rglmlndqxhtjrxsnmfay.supabase.co', KEY = 'sb_publishable_8rrx-eHN1IU081A8v5B1Nw_VF9mW1iM';
  // Бүртгүүлэх функцийг дуудахад шаардлагатай нийтийн (anon) түлхүүр
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJnbG1sbmRxeGh0anJ4c25tZmF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxMjg3MzQsImV4cCI6MjExMzcwNDczNH0.Leb0VHuG42sXeOMvLYay34fCaWKQVCmXq9yI4Y_3bTw';
  const { S, $, esc, store, on, emit, ask, notice } = Laa, btn = $('accBtn'), dlg = $('accDlg');
  if (window.claude) { btn.hidden = true; return; }           // Claude доторх хувилбарт гадаад холболт хаалттай
  // Серверт хадгалах зүйлс. Twelve Data түлхүүр, хувийн түүхийн түлхүүр, өнгө, цонхны хэмжээ орохгүй
  const MINE = /^(favs|lists|notes|inds3|indFavs|mine|strat|open|(acc|cfg)\..+|fund\.[A-Z0-9]+|draw\.(mse|world|mt5|live|crypto|csv)\..+)$/;
  const META = 'laa.sync', raw = { get: () => { try { return JSON.parse(localStorage.getItem(META)) || {}; } catch { return {}; } }, set: m => { try { localStorage.setItem(META, JSON.stringify(m)); } catch { /* хадгалах боломжгүй */ } } };
  let sb = null, me = null, busy = null, timer = 0, state = '', touched = false, mode = 'in', users = null;

  // ---------- ХОЛБОЛТ ----------
  // Сан нь том тул зөвхөн нэвтэрсэн эсвэл нэвтрэх гэж байгаа хүнд ачаална
  let loading = null;
  const client = () => loading ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'vendor/supabase.js'; s.onerror = () => { loading = null; no(new Error('Интернэт холболтоо шалгана уу.')); };
    s.onload = () => { sb = supabase.createClient(URL_, KEY, { auth: { storageKey: 'laa.auth', detectSessionInUrl: false } }); ok(sb); };
    document.head.append(s);
  });
  // Серверийн алдааг ойлгомжтой болгоно
  const say = e => {
    const c = e?.code || '', m = e?.message || '';
    return { exists: 'Энэ имэйлээр бүртгэл үүссэн байна. "Нэвтрэх" хэсгээр орно уу.', email: 'Имэйл хаягаа шалгана уу.', password: 'Нууц үг 8-аас олон тэмдэгттэй байх ёстой.', weak_password: 'Нууц үг хэт амархан байна. Урт, өөр нууц үг сонгоно уу.', same_password: 'Шинэ нууц үг хуучнаасаа өөр байх ёстой.', limit: 'Олон удаа бүртгүүлэх гэж оролдлоо. Нэг цагийн дараа дахин оролдоно уу.', invalid_credentials: 'Имэйл эсвэл нууц үг буруу байна.', over_request_rate_limit: 'Олон удаа оролдлоо. Хэдэн минутын дараа дахин оролдоно уу.', blocked: 'Таны бүртгэлийг хаасан байна.' }[c]
      || (/fetch|network|load failed/i.test(m) ? 'Сервертэй холбогдож чадсангүй. Интернэтээ шалгаад дахин оролдоно уу.' : 'Сервер хариу өгсөнгүй. Дахин оролдоно уу.');
  };

  // ---------- ТААРУУЛАХ ----------
  // Түлхүүрүүдийн дараалал өөр байсан ч утга ижил эсэхийг шалгана
  const canon = v => Array.isArray(v) ? `[${v.map(canon)}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + canon(v[k]))}}` : JSON.stringify(v ?? null);
  const keys = () => Object.keys(localStorage).filter(k => k.startsWith('laa.')).map(k => k.slice(4)).filter(k => MINE.test(k));
  const write = store.set.bind(store);                       // серверээс ирснийг буцааж илгээхгүйн тулд анхны бичигч
  store.set = (k, v) => {
    if (!MINE.test(k)) return write(k, v);
    const same = localStorage.getItem('laa.' + k) != null && canon(store.get(k, null)) === canon(v); write(k, v); if (same) return;   // өөрчлөгдөөгүй бол илгээхгүй
    const m = raw.get(); if (!m.uid) return;
    if (!m.dirty?.includes(k)) { (m.dirty ||= []).push(k); raw.set(m); }
    later();
  };
  const later = (ms = 1200) => { clearTimeout(timer); timer = setTimeout(sync, ms); };
  const show = s => { state = s; const e = $('accSt'); if (e) e.textContent = s; btn.classList.toggle('warn-dot', /алдаа|чадсангүй|хэтэрсэн/i.test(s)); };

  // Серверээс шинэчлэгдсэнийг татна. Буцаах утга: солигдсон түлхүүрүүд
  async function pull(m, first) {
    const out = [];
    for (;;) {
      let q = sb.from('state').select('key,value,updated_at').order('updated_at').limit(500); if (m.since) q = q.gt('updated_at', m.since);
      const { data, error } = await q; if (error) throw error;
      for (const r of data) {
        m.since = r.updated_at; if (!MINE.test(r.key)) continue;
        const has = localStorage.getItem('laa.' + r.key) != null, mine = store.get(r.key, null);
        if (has && canon(mine) === canon(r.value)) { if (first) m.dirty = m.dirty.filter(k => k !== r.key); continue; }
        if (first && has && r.key.startsWith('draw.') && Array.isArray(mine) && Array.isArray(r.value)) {
          // Анх нэвтрэхэд хоёр талын зураасыг нийлүүлнэ, аль нь ч алга болохгүй
          const ids = new Set(r.value.map(o => o?.id)); write(r.key, [...r.value, ...mine.filter(o => !ids.has(o?.id))]); out.push(r.key); continue;
        }
        if (!first && m.dirty.includes(r.key)) continue;     // энд дөнгөж өөрчилсөн бол энэ төхөөрөмжийнх хүчинтэй
        m.dirty = m.dirty.filter(k => k !== r.key); write(r.key, r.value); out.push(r.key);
      }
      if (data.length < 500) return out;
    }
  }
  // Энд өөрчилснийг илгээнэ
  async function push(m) {
    let big = false;
    while (m.dirty.length) {
      const part = m.dirty.slice(0, 40), rows = [];
      for (const k of part) { const v = store.get(k, null); if (v == null) continue; if (k.length > 80 || new TextEncoder().encode(JSON.stringify(v)).length > 250000) { big = true; continue; } rows.push({ user_id: me.id, key: k, value: v }); }
      if (rows.length) { const { error } = await sb.from('state').upsert(rows, { onConflict: 'user_id,key' }); if (error) throw error; }
      // Илгээж байх зуур дахин өөрчлөгдсөн бол жагсаалтад үлдээнэ
      const sent = new Map(rows.map(r => [r.key, canon(r.value)])), now = raw.get(); if (now.uid !== me.id) return;
      now.dirty = (now.dirty || []).filter(k => !part.includes(k) || (sent.has(k) && canon(store.get(k, null)) !== sent.get(k))); raw.set(now); m.dirty = now.dirty.slice();
      if (m.dirty.some(k => part.includes(k))) return later();
    }
    if (big) throw Object.assign(new Error(), { code: 'big' });
  }
  function sync() { return busy ||= run().finally(() => { busy = null; }); }
  async function run() {
    if (!me || !sb) return;
    let m = raw.get(); const first = m.uid !== me.id;
    // Өмнө нь өөр хүн нэвтэрсэн төхөөрөмж бол түүний зүйлийг шинэ хүнд өгөхгүй
    if (first) { if (m.uid) wipe(); m = { uid: me.id, since: '', dirty: keys() }; raw.set(m); }
    m.dirty ||= []; show('Хадгалж байна');
    try {
      let got = [];
      if (first || !S.rp) {                                  // replay дунд юу ч солихгүй
        got = await pull(m, first); const now = raw.get();
        raw.set({ uid: me.id, since: m.since, dirty: [...new Set([...m.dirty, ...(now.dirty || []).filter(k => !got.includes(k) && !first)])] });
      }
      m = raw.get(); await push(m); show('Хадгалагдсан ' + new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }));
      if (got.length) apply(got, first);
    } catch (e) { show(e?.code === 'big' ? 'Нэг зүйл хэт том тул серверт багтсангүй, хэмжээ хэтэрсэн' : e?.code === '42501' ? say({ code: 'blocked' }) : 'Хадгалж чадсангүй, дахин оролдоно'); if (e?.code !== 'big') later(30000); }
  }
  // Ирсэн өөрчлөлтийг дэлгэцэд гаргана. Зураас шууд, бусад нь хуудас шинэчлэгдэж байж орно
  function apply(got, first) {
    if (got.some(k => k.startsWith('draw.'))) emit('sync', got);
    if (!got.some(k => !k.startsWith('draw.'))) return;
    if (!S.rp && (first || !touched)) return location.reload();
    notice('Өөр төхөөрөмж дээр хийсэн өөрчлөлт ирлээ. Хуудсаа шинэчлэхэд харагдана.');
  }
  const wipe = () => { for (const k of keys()) localStorage.removeItem('laa.' + k); };
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { touched = true; }, { once: true, capture: true });
  let seenAt = Date.now();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (raw.get().dirty?.length) sync(); } else if (me && Date.now() - seenAt > 30000) { seenAt = Date.now(); touched = true; sync(); } });
  addEventListener('online', () => me && sync());

  // ---------- НЭВТРЭХ, ГАРАХ ----------
  async function enter() {
    const { data } = await sb.auth.getSession(); if (!data.session) { me = null; face(); return false; }
    const { data: p, error } = await sb.rpc('hello'); if (error) { if (/^PGRST3|401/.test(error.code || '')) { await sb.auth.signOut({ scope: 'local' }); me = null; face(); return false; } throw error; }
    if (!p?.id || p.status !== 'active') { await sb.auth.signOut({ scope: 'local' }); me = null; face(); throw Object.assign(new Error(), { code: 'blocked' }); }
    me = p; face(); await sync(); return true;
  }
  function face() {
    btn.setAttribute('aria-pressed', !!me); btn.title = me ? me.email : 'Нэвтрэх, бүртгүүлэх'; if (dlg.open) render();
  }
  async function leave() {
    const m = raw.get(); if (m.dirty?.length) { await sync(); if (raw.get().dirty?.length && !await ask('Сүүлийн өөрчлөлт серверт хадгалагдаж амжаагүй. Тэгсэн ч гарах уу?', 'Гарах')) return; }
    await sb.auth.signOut({ scope: 'local' }); clearTimeout(timer); me = null; wipe(); localStorage.removeItem(META); location.reload();   // дараагийн хүнд үлдээхгүй
  }

  // ---------- ЦОНХ ----------
  const field = (id, t, type, ac, x = '') => `<label>${t}<input id="${id}" type="${type}" autocomplete="${ac}" ${x}></label>`;
  function render() {
    const body = $('accBody'); $('accT').textContent = me ? 'Миний бүртгэл' : mode === 'in' ? 'Нэвтрэх' : 'Бүртгүүлэх'; dlg.classList.toggle('wide', me?.role === 'admin');
    if (!me) {
      body.innerHTML = `<p class="about">Зураас, жагсаалт, индикатор, стратеги чинь бүртгэлд хадгалагдаж, аль ч төхөөрөмж дээр гарч ирнэ.</p>
        <form id="accF" class="accf">${mode === 'up' ? field('aName', 'Нэр', 'text', 'name', 'maxlength="60"') : ''}${field('aMail', 'Имэйл', 'email', 'username', 'required')}${field('aPass', mode === 'up' ? 'Нууц үг (8-аас олон тэмдэгт)' : 'Нууц үг', 'password', mode === 'up' ? 'new-password' : 'current-password', 'required minlength="' + (mode === 'up' ? 8 : 1) + '"')}
        <p class="warn" id="aErr" hidden></p><button class="main">${mode === 'in' ? 'Нэвтрэх' : 'Бүртгүүлэх'}</button></form>
        <p class="about">${mode === 'in' ? 'Бүртгэлгүй юу? <button class="add" data-a="up">Бүртгүүлэх</button>' : 'Нууц үг сэргээх имэйл одоогоор ажиллахгүй тул нууц үгээ сайн хадгалаарай. <button class="add" data-a="in">Бүртгэлтэй бол нэвтрэх</button>'}</p>`;
      return;
    }
    body.innerHTML = `<dl><dt>Нэр</dt><dd>${esc(me.name || '–')}</dd><dt>Имэйл</dt><dd>${esc(me.email)}</dd><dt>Эрх</dt><dd>${me.role === 'admin' ? 'Admin' : 'Хэрэглэгч'}</dd><dt>Хадгалалт</dt><dd id="accSt">${esc(state)}</dd></dl>
      <div class="row accb"><button class="ghost" data-a="sync">Одоо хадгалах</button><button class="ghost" data-a="pass">Нууц үг солих</button><button class="ghost" data-a="out">Гарах</button></div>
      <p class="about">Гарахад энэ төхөөрөмж дээрх зураас, жагсаалт цэвэрлэгдэнэ. Серверт хэвээр үлдэж, дахин нэвтрэхэд буцаж ирнэ.</p>
      ${me.role === 'admin' ? '<h3>Хэрэглэгчид</h3><input id="aQ" type="search" placeholder="Нэр, имэйлээр хайх" aria-label="Хэрэглэгч хайх"><div id="aList"><p class="mute">Ачаалж байна</p></div>' : ''}`;
    if (me.role === 'admin') { $('aQ').oninput = list; loadUsers(); }
  }
  // ---------- ADMIN ----------
  async function loadUsers() {
    const { data, error } = await sb.from('profiles').select('*').order('created_at', { ascending: false }).limit(1000);
    if (error) { $('aList').innerHTML = `<p class="warn">${say(error)}</p>`; return; } users = data; list();
  }
  function list() {
    if (!users || !$('aList')) return; const q = $('aQ').value.trim().toLowerCase(), L = users.filter(u => (u.email + ' ' + u.name).toLowerCase().includes(q)), day = t => t ? new Date(t).toLocaleDateString('sv-SE') : '–';
    $('aList').innerHTML = `<p class="about">Нийт ${users.length}, сүүлийн 7 хоногт орсон ${users.filter(u => Date.now() - Date.parse(u.last_seen) < 6048e5).length}</p><div class="scroll"><table class="ausers"><thead><tr><th>Хэрэглэгч</th><th>Бүртгүүлсэн</th><th>Сүүлд орсон</th><th>Эрх</th><th></th></tr></thead><tbody>${L.map(u => `<tr${u.status === 'blocked' ? ' class="off"' : ''}><td><b>${esc(u.name || u.email.split('@')[0])}</b><br><small class="mute">${esc(u.email)}</small></td><td>${day(u.created_at)}</td><td>${day(u.last_seen)}</td>${u.id === me.id ? '<td>Admin</td><td class="mute">Та</td>' : `<td><select data-role="${u.id}" aria-label="Эрх"><option value="user">Хэрэглэгч</option><option value="admin"${u.role === 'admin' ? ' selected' : ''}>Admin</option></select></td><td><button class="ghost" data-block="${u.id}">${u.status === 'blocked' ? 'Нээх' : 'Хаах'}</button></td>`}</tr>`).join('')}</tbody></table></div>`;
  }
  async function setUser(id, role, status) {
    const u = users.find(x => x.id === id), r = role || u.role, s = status || u.status;
    const t = role ? (role === 'admin' ? `${u.email} хүнд admin эрх өгөх үү? Тэр хүн бусдын эрхийг солих, хаах боломжтой болно.` : `${u.email} хүний admin эрхийг авах уу?`) : s === 'blocked' ? `${u.email} хүнийг хаах уу? Нэвтэрч чадахгүй болно, өгөгдөл нь устахгүй.` : `${u.email} хүнийг буцааж нээх үү?`;
    if (!await ask(t, 'Тийм')) return list();
    const { error } = await sb.rpc('admin_set', { target: id, new_role: r, new_status: s }); if (error) notice(say(error)); else { u.role = r; u.status = s; } list();
  }

  dlg.addEventListener('submit', async e => {
    if (e.target.id !== 'accF') return; e.preventDefault();
    const er = $('aErr'), b = e.target.querySelector('.main'), email = $('aMail').value.trim(), password = $('aPass').value, up = mode === 'up'; er.hidden = true; b.disabled = true;
    try {
      await client();
      if (up) {
        const r = await fetch(URL_ + '/functions/v1/signup', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: 'Bearer ' + ANON }, body: JSON.stringify({ email, password, name: $('aName').value }) });
        if (!r.ok) throw await r.json().catch(() => ({}));
      }
      const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error;
      await enter();
    } catch (x) { if ($('aErr')) { $('aErr').textContent = say(x); $('aErr').hidden = false; } }
    b.disabled = false;
  });
  dlg.addEventListener('click', async e => {
    const a = e.target.dataset.a; if (e.target.closest('[data-close]')) return dlg.close();
    if (a === 'in' || a === 'up') { mode = a; render(); $('aMail').focus(); }
    if (a === 'sync') sync();
    if (a === 'out') leave();
    if (a === 'pass') {
      $('accBody').innerHTML = `<form id="accP" class="accf">${field('aNew', 'Шинэ нууц үг (8-аас олон тэмдэгт)', 'password', 'new-password', 'required minlength="8"')}<p class="warn" id="aErr" hidden></p><button class="main">Солих</button></form>`;
      $('accP').onsubmit = async v => { v.preventDefault(); v.stopPropagation(); const { error } = await sb.auth.updateUser({ password: $('aNew').value }); if (error) { $('aErr').textContent = say(error); $('aErr').hidden = false; } else { render(); show('Нууц үг солигдлоо'); } };
    }
    if (e.target.dataset.block) { const u = users.find(x => x.id === e.target.dataset.block); setUser(u.id, '', u.status === 'blocked' ? 'active' : 'blocked'); }
  });
  dlg.addEventListener('change', e => { if (e.target.dataset.role) setUser(e.target.dataset.role, e.target.value, ''); });
  btn.onclick = () => { render(); dlg.showModal(); if (!me) client().catch(() => {}); };
  // Өмнө нэвтэрсэн бол чимээгүй сэргээнэ
  if (localStorage.getItem('laa.auth')) client().then(enter).catch(e => { if (e?.code === 'blocked') notice(say(e)); else later(30000); });
})();
