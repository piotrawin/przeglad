// Przegląd instalacji – logika aplikacji
"use strict";
// ===================================================================== narzędzia
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const clamp01 = v => Math.min(1, Math.max(0, num(v, 0)));
const BOM = '\uFEFF';
const KATS = ['Krytyczna', 'Istotna', 'Drobna'];
const KCOL = { Krytyczna: ['#C00000', '#fff'], Istotna: ['#F4B084', '#111'], Drobna: ['#FFE699', '#111'] };
const katCls = k => { const i = KATS.indexOf(k); return i < 0 ? '' : 'k' + (i + 1); };
// weryfikacja poprawek
const STATS = ['Otwarta', 'Częściowo', 'Usunięta'];
const SCOL = { 'Otwarta': ['#C00000', '#fff'], 'Częściowo': ['#ED7D31', '#fff'], 'Usunięta': ['#2E7D32', '#fff'], 'Nowa': ['#7030A0', '#fff'] };
const isVer = () => !!(P && P.type === 'weryfikacja');
const isBase = it => isVer() && it.origin !== 'nowa';
const statOf = it => isVer() ? (it.origin === 'nowa' ? 'Nowa' : (it.status || 'Otwarta')) : '';
const pinCls = it => { if (!isVer()) return katCls(it.kat); const s = statOf(it); return s === 'Nowa' ? 'sN' : 's' + (STATS.indexOf(s) + 1); };
const rewTxt = r => 'rew. ' + p2(num(r, 1));
const DEF_INST = ['Instalacja oświetlenia','Instalacja oświetlenia awaryjnego i ewakuacyjnego','Gniazda i łączniki','Instalacja siłowa i zasilanie urządzeń','Rozdzielnice elektryczne','WLZ i linie zasilające','Trasy kablowe','Instalacja odgromowa','Uziemienia i połączenia wyrównawcze','Instalacja LAN (okablowanie strukturalne)','Instalacja SSP','Instalacja DSO','Instalacja CCTV','Instalacja KD / SSWiN','Instalacja fotowoltaiczna (PV)','Przejścia i przepusty pożarowe','Oznakowanie i opisy','Inne'];
let toastT;
function toast(t, ms = 2200) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), ms); }
const p2 = n => String(n).padStart(2, '0');
function today() { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
function fmtDate(ts) { const d = new Date(ts); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
const tsvEsc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\r?\n/g, '\\n').replace(/\r/g, '');
const tsvUn = s => String(s ?? '').replace(/\\(.)/g, (m, c) => c === 'n' ? '\n' : c === 't' ? '\t' : c);
const parseTsv = text => text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.length).map(l => l.split('\t').map(tsvUn));
const tsvFile = rows => BOM + rows.map(r => r.map(tsvEsc).join('\t')).join('\r\n') + '\r\n';
const safeName = s => String(s || 'przeglad').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^A-Za-z0-9._ -]+/g, '_').trim().slice(0, 60) || 'przeglad';
const toBlob = (c, type, q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('za mało pamięci na przetworzenie obrazu')), type, q));

// ===================================================================== własne okna pytań (zamiast prompt/confirm)
let askRes = null;
function ask(title, { msg = '', value = '', input = true, ok = 'OK', danger = false, cancel = true } = {}) {
  return new Promise(res => {
    askRes = res;
    $('#askT').textContent = title; $('#askM').textContent = msg; $('#askM').hidden = !msg;
    $('#askI').hidden = !input; $('#askI').value = value;
    $('#askYes').textContent = ok; $('#askYes').className = (danger ? 'dang' : 'pri') + ' grow';
    $('#askNo').hidden = !cancel;
    $('#ask').classList.add('on');
    if (input) setTimeout(() => { $('#askI').focus(); $('#askI').select(); }, 50);
  });
}
function askDone(v) { $('#ask').classList.remove('on'); const r = askRes; askRes = null; if (r) r(v); }
$('#askYes').onclick = () => askDone($('#askI').hidden ? true : $('#askI').value.trim());
$('#askNo').onclick = () => askDone($('#askI').hidden ? false : null);
$('#askI').onkeydown = e => { if (e.key === 'Enter') $('#askYes').click(); };
const confirmDlg = (title, msg, ok = 'Tak', danger = true) => ask(title, { msg, input: false, ok, danger });
const info = (title, msg) => ask(title, { msg, input: false, ok: 'OK', cancel: false });
function choose(title, msg, opts) {
  return new Promise(res => {
    dlg(`<h3>${esc(title)}</h3><p class="muted">${esc(msg)}</p><div class="menu">${opts.map(o => `<button data-v="${esc(o[0])}">${esc(o[1])}<span class="muted small">${esc(o[2] || '')}</span></button>`).join('')}</div>
      <div class="row" style="margin-top:12px"><button class="grow" id="dClose">Anuluj</button></div>`);
    $('#dClose').onclick = () => { dlgClose(); res(null); };
    $('#dlgIn').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { dlgClose(); res(b.dataset.v); } };
  });
}

// ===================================================================== ustawienia
const SET_KEY = 'przeglad.ustawienia.v1';
let SET = { inst: DEF_INST.slice(), px: 1600, pin: 30, bibl: [] };
try { const s = JSON.parse(localStorage.getItem(SET_KEY) || 'null'); if (s) SET = Object.assign(SET, s); } catch (e) {}
function saveSet() { try { localStorage.setItem(SET_KEY, JSON.stringify(SET)); } catch (e) { toast('Nie udało się zapisać ustawień'); } }
const applyPin = () => document.documentElement.style.setProperty('--pin', num(SET.pin, 30) + 'px');
applyPin();

// ===================================================================== baza IndexedDB
let db;
function openDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('przeglad', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('projects', { keyPath: 'id' });
      d.createObjectStore('plans', { keyPath: 'id' }).createIndex('p', 'projectId');
      d.createObjectStore('items', { keyPath: 'id' }).createIndex('p', 'projectId');
      d.createObjectStore('blobs', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function tx(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode); const s = t.objectStore(store); let out;
    Promise.resolve(fn(s)).then(v => out = v);
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const put = (st, v) => tx(st, 'readwrite', s => req(s.put(v)));
const get = (st, k) => tx(st, 'readonly', s => req(s.get(k)));
const del = (st, k) => tx(st, 'readwrite', s => req(s.delete(k)));
const all = st => tx(st, 'readonly', s => req(s.getAll()));
const byProj = (st, pid) => tx(st, 'readonly', s => req(s.index('p').getAll(pid)));
async function putBlob(blob) { if (!blob || !blob.size) throw new Error('pusty plik obrazu'); const id = uid(); await put('blobs', { id, blob }); return id; }
async function getBlob(id) { if (!id) return null; const r = await get('blobs', id); return r ? r.blob : null; }
async function delBlob(id) { if (!id) return; revokeUrl(id); await del('blobs', id); }

// ===================================================================== stan + adresy obrazów (zwalniane)
let P = null, PLANS = [], ITEMS = [], curPlan = null, addMode = false, moveItem = null, editItem = null, selPin = null;
const urls = new Map();
async function blobUrl(id) { if (!id) return ''; if (urls.has(id)) return urls.get(id); const b = await getBlob(id); if (!b) return ''; const u = URL.createObjectURL(b); urls.set(id, u); return u; }
function revokeUrl(id) { const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); } }
function revokeAll() { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); }

// ===================================================================== widoki
function show(v) {
  document.querySelectorAll('.view').forEach(e => e.classList.toggle('on', e.id === v));
  $('#bBack').hidden = v === 'vHome';
  $('#bMenu').hidden = v !== 'vPlan';
  if (v === 'vHome') $('#title').textContent = 'Przegląd instalacji';
}
$('#bBack').onclick = () => {
  if ($('#vList').classList.contains('on') && P) { showPlan(); return; }
  P = null; PLANS = []; ITEMS = []; curPlan = null; $('#planImg').removeAttribute('src'); revokeAll();
  renderHome(); show('vHome');
};
$('#title').onclick = async () => {
  if (!P) return;
  const n = await ask('Nazwa przeglądu', { value: P.name });
  if (n) { P.name = n; await touch(); $('#title').textContent = P.name; }
};

// ===================================================================== ekran główny
async function renderHome() {
  const ps = (await all('projects')).sort((a, b) => b.updated - a.updated);
  const el = $('#projList');
  if (!ps.length) el.innerHTML = '<div class="card empty">Nie masz jeszcze żadnego przeglądu.<br>Utwórz nowy albo zaimportuj paczkę.</div>';
  else {
    const counts = {};
    for (const it of await all('items')) counts[it.projectId] = (counts[it.projectId] || 0) + 1;
    el.innerHTML = ps.map(p => {
      const stale = !p.lastExport || p.lastExport < p.updated;
      const md = modeOf(p.type);
      const typ = p.type === 'weryfikacja' ? `<span class="badge ver">Weryfikacja ${esc(rewTxt(p.rew))}</span> ` : md.badge ? `<span class="badge" style="background:${md.badge[1]};color:${md.badge[2]}">${esc(md.badge[0])}</span> ` : '';
      return `<div class="card proj"><div class="grow" data-open="${esc(p.id)}"><b>${esc(p.name)}</b>
      <span class="muted">${counts[p.id] || 0} ${esc(md.items)} · zmiana ${esc(fmtDate(p.updated))}</span><br>
      ${typ}<span class="badge ${stale ? 'warn' : ''}">${p.lastExport ? (stale ? 'zmiany po eksporcie' : 'wyeksportowano ' + esc(fmtDate(p.lastExport))) : 'jeszcze nie eksportowano'}</span></div>
      <button class="sm" data-menu="${esc(p.id)}" aria-label="Więcej" style="font-size:20px;min-width:44px">⋯</button></div>`;
    }).join('');
  }
  $('#sInst').value = SET.inst.join('\n');
  $('#sPx').value = SET.px; $('#sPin').value = String(SET.pin);
  $('#biblCnt').textContent = SET.bibl.length;
  storeInfo();
}
async function storeInfo() {
  let t = '';
  try {
    if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); t += 'Zajęte miejsce: ' + (e.usage / 1048576).toFixed(1) + ' MB. '; }
    if (navigator.storage && navigator.storage.persisted) { const p = await navigator.storage.persisted(); t += p ? 'Pamięć trwała: włączona.' : 'Pamięć trwała: wyłączona (dodaj aplikację do ekranu początkowego).'; }
  } catch (e) {}
  $('#storeInfo').textContent = t;
}
$('#projList').onclick = async e => {
  const o = e.target.closest('[data-open]'), m = e.target.closest('[data-menu]');
  if (m) { projMenu(m.dataset.menu); return; }
  if (o) openProject(o.dataset.open);
};
async function projMenu(pid) {
  const p = await get('projects', pid); if (!p) return;
  const n = (await byProj('items', pid)).length;
  dlg(`<h3>${esc(p.name)}</h3><div class="menu">
    <button data-a="ren">Zmień nazwę</button>
    <button data-a="copy">Nowy przegląd z tych rzutów<span class="muted small">bez ${esc(modeOf(p.type).items)} – kolejna wizyta na obiekcie</span></button>
    ${n && !ALT.includes(p.type) ? `<button data-a="ver">Weryfikuj poprawki<span class="muted small">sprawdź usunięcie ${n} usterek: statusy, zdjęcie PO, notatka</span></button>` : ''}
    <button data-a="del" class="dang">Usuń przegląd</button></div>
    <div class="row" style="margin-top:12px"><button class="grow" id="dClose">Zamknij</button></div>`);
  $('#dClose').onclick = dlgClose;
  $('#dlgIn').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; dlgClose();
    if (a === 'ren') { const nn = await ask('Nazwa przeglądu', { value: p.name }); if (nn) { p.name = nn; p.updated = Date.now(); await put('projects', p); renderHome(); } }
    if (a === 'copy') copyFromPlans(pid);
    if (a === 'ver') makeVerification(pid);
    if (a === 'del') {
      if (!await confirmDlg('Usunąć przegląd?', '„' + p.name + '” razem ze zdjęciami i rzutami. Tej operacji nie można cofnąć – jeśli nie masz eksportu, najpierw go zrób.', 'Usuń')) return;
      await deleteProject(p.id); renderHome(); toast('Usunięto przegląd');
    }
  };
}
const ITEM_BLOBS = ['photo', 'photoOrig', 'photo2', 'photoPo'];
// weryfikacja poprawek: nowy przegląd z rzutami i usterkami źródła (zdjęcia PRZED zostają)
async function makeVerification(srcId) {
  const src = await get('projects', srcId); if (!src) return;
  const pls = (await byProj('plans', srcId)).sort((a, b) => a.order - b.order);
  const its = (await byProj('items', srcId)).sort((a, b) => a.nr - b.nr);
  const rew = src.type === 'weryfikacja' ? num(src.rew, 1) + 1 : 1;
  const base = String(src.baseName || src.name.replace(/\s*\(import\)$/, '').replace(/\s*–\s*weryfikacja rew\. \d+$/, ''));
  const name = await ask('Weryfikacja poprawek', { msg: its.length + ' usterek z „' + src.name + '”. Na rzucie zobaczysz stare pinezki – stuknij i zmień status.', value: base + ' – weryfikacja ' + rewTxt(rew) });
  if (!name) return;
  const p = { id: uid(), name, type: 'weryfikacja', rew, baseName: base, created: Date.now(), updated: Date.now(), lastExport: 0, dane: daneKopia(src, true) };
  dlg('<h3>Przygotowanie weryfikacji…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT"></p>');
  try {
    p.photoObj = await kopiujBlob(src.photoObj);
    await put('projects', p);
    const map = {}; let k = 0; const tot = pls.length + its.length;
    for (const pl of pls) {
      k++; const b = await getBlob(pl.blobId); if (!b) throw new Error('uszkodzony rzut „' + pl.name + '”');
      const np = { id: uid(), projectId: p.id, name: pl.name, blobId: await putBlob(b), w: pl.w, h: pl.h, order: pl.order };
      await put('plans', np); map[pl.id] = np.id; $('#pg').style.width = (k / tot * 100) + '%';
    }
    for (const it of its) {
      k++; $('#pgT').textContent = 'Usterka ' + num(it.nr, 0); $('#pg').style.width = (k / tot * 100) + '%';
      const n = Object.assign({}, it, { id: uid(), projectId: p.id, planId: it.planId ? map[it.planId] || null : null, exportUid: it.exportUid || it.id,
        origin: 'baza', status: it.origin === 'nowa' || !it.status ? 'Otwarta' : it.status, created: Date.now(), updated: Date.now() });
      for (const f of ITEM_BLOBS) { n[f] = null; if (it[f]) { const b = await getBlob(it[f]); if (b) n[f] = await putBlob(b); } }
      await put('items', n);
    }
  } catch (err) {
    try { await deleteProject(p.id); } catch (e2) {}
    dlgClose(); await info('Nie udało się przygotować weryfikacji', err.message); return;
  }
  dlgClose(); askPersist(); await openProject(p.id); toast('Weryfikacja gotowa – stuknij pinezkę, żeby zmienić status', 3500);
}
// nowy przegląd z rzutami istniejącego (bez usterek) – np. kolejna wizyta na tym samym obiekcie
async function copyFromPlans(srcId) {
  const src = await get('projects', srcId); if (!src) return;
  const pls = (await byProj('plans', srcId)).sort((a, b) => a.order - b.order);
  if (!pls.length) { await info('Brak rzutów', 'Ten przegląd nie ma rzutów do skopiowania.'); return; }
  const name = await ask('Nowy przegląd z rzutów', { msg: pls.length + ' rzut(y) z „' + src.name + '”. Usterki nie są kopiowane.', value: src.name.replace(/\s*\(import\)$/, '') + ' – ' + today() });
  if (!name) return;
  const p = { id: uid(), name, type: src.type === 'weryfikacja' ? 'usterki' : (src.type || 'usterki'), created: Date.now(), updated: Date.now(), lastExport: 0, dane: daneKopia(src, false) };
  dlg('<h3>Kopiowanie rzutów…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT"></p>');
  try {
    for (const pl of pls) if (!await getBlob(pl.blobId)) throw new Error('uszkodzony rzut „' + pl.name + '” w przeglądzie źródłowym – usuń go tam i dodaj ponownie');
    p.photoObj = await kopiujBlob(src.photoObj);
    await put('projects', p);
    let k = 0;
    for (const pl of pls) {
      k++; $('#pgT').textContent = 'Rzut ' + k + ' z ' + pls.length + ': ' + pl.name;
      const b = await getBlob(pl.blobId);
      await put('plans', { id: uid(), projectId: p.id, name: pl.name, blobId: await putBlob(b), w: pl.w, h: pl.h, order: pl.order });
      $('#pg').style.width = (k / pls.length * 100) + '%';
    }
  } catch (err) {
    try { await deleteProject(p.id); } catch (e2) {}
    dlgClose(); await info('Nie udało się utworzyć przeglądu', err.message); return;
  }
  dlgClose(); askPersist();
  openProject(p.id); toast('Gotowe – możesz zaczynać przegląd');
}
// dane raportu przechodzą na kolejny przegląd (bez daty, numeru i tytułu)
function daneKopia(src, ver) {
  const d = Object.assign({}, src.dane || {}); delete d.dDataPrz; delete d.dDataWyd; delete d.dNazwa; if (!ver) { delete d.dRew; delete d.dUczestnicy; }
  return d;
}
async function kopiujBlob(id) { if (!id) return null; const b = await getBlob(id); return b ? putBlob(b) : null; }
async function askPersist() { try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {} }

async function deleteProject(pid) {
  for (const it of await byProj('items', pid)) { for (const f of ITEM_BLOBS) await delBlob(it[f]); await del('items', it.id); }
  for (const pl of await byProj('plans', pid)) { await delBlob(pl.blobId); await del('plans', pl.id); }
  const pr = await get('projects', pid); if (pr && pr.photoObj) await delBlob(pr.photoObj);
  await del('projects', pid);
}
$('#bNewProj').onclick = async () => {
  const name = await ask('Nowy przegląd', { msg: 'Nazwa, np. obiekt i data:', value: 'Przegląd ' + today() });
  if (!name) return;
  const p = { id: uid(), name, type: 'usterki', created: Date.now(), updated: Date.now(), lastExport: 0 };
  await put('projects', p);
  await askPersist();
  openProject(p.id);
};
$('#bNewOther').onclick = async () => {
  const t = await choose('Nowy – inny rodzaj', 'Zwykły przegląd usterek zakładasz przyciskiem „+ Nowy przegląd”.', ALT.map(k => [k, MODES[k].nazwa, MODES[k].opis]));
  if (!t) return;
  const name = await ask(MODES[t].nazwa, { msg: 'Nazwa, np. obiekt i data:', value: { zanikajace: 'Roboty zanikające', pomiary: 'Pomiary', wizja: 'Wizja lokalna' }[t] + ' ' + today() });
  if (!name) return;
  const p = { id: uid(), name, type: t, created: Date.now(), updated: Date.now(), lastExport: 0, dane: {} };
  await put('projects', p); await askPersist(); openProject(p.id);
};
$('#bInstDef').onclick = () => { $('#sInst').value = DEF_INST.join('\n'); };
$('#bSaveSet').onclick = () => {
  const l = [...new Set($('#sInst').value.split('\n').map(s => s.trim()).filter(Boolean))];
  SET.inst = l.length ? l : DEF_INST.slice();
  const px = parseInt($('#sPx').value, 10); SET.px = px >= 800 && px <= 4000 ? px : 1600;
  SET.pin = num($('#sPin').value, 30); applyPin();
  saveSet(); toast('Zapisano ustawienia');
};

// ===================================================================== projekt
async function openProject(id) {
  P = await get('projects', id); if (!P) return;
  PLANS = (await byProj('plans', id)).sort((a, b) => a.order - b.order);
  ITEMS = (await byProj('items', id)).sort((a, b) => a.nr - b.nr);
  curPlan = PLANS[0] || null;
  $('#title').textContent = P.name;
  showPlan();
}
async function touch() { P.updated = Date.now(); await put('projects', P); }
function hint(text) { $('#addHintT').textContent = text; $('#addHint').hidden = !text; }
function showPlan(keepMove) {
  show('vPlan');
  if (keepMove) { addMode = false; $('#bAdd').classList.remove('on'); $('#bAdd').textContent = mode().add; } else setAdd(false);
  return renderPlan();
}

// ===================================================================== rzut: wyświetlanie i zoom
let zoom = 1, baseW = 0, lastPinch = 0;
async function renderPlan() {
  $('#cnt').textContent = ITEMS.length;
  $('#bMenu').textContent = (curPlan ? curPlan.name : 'Rzuty') + ' ▾';
  const has = !!curPlan;
  $('#noPlan').hidden = has; $('#stage').hidden = !has; $('#zoomBox').hidden = !has;
  if (!has) return;
  const img = $('#planImg'); const src = await blobUrl(curPlan.blobId);
  if (img.getAttribute('src') !== src) { img.src = src; }
  fitZoom();
  renderPins();
}
function fitZoom() {
  if (!curPlan) return;
  const st = $('#stage'); const sw = st.clientWidth - 16, sh = st.clientHeight - 16;
  baseW = Math.max(100, Math.min(sw, sh * curPlan.w / curPlan.h));
  zoom = 1; applyZoom();
}
function applyZoom() {
  const b = $('#board'); const w = baseW * zoom, h = w * curPlan.h / curPlan.w;
  b.style.width = w + 'px'; b.style.height = h + 'px';
  b.style.marginTop = Math.max(8, ($('#stage').clientHeight - h) / 2) + 'px'; b.style.marginBottom = '8px';
}
function zoomAt(nz, cx, cy) {
  const st = $('#stage'); const r = st.getBoundingClientRect(); const b = $('#board');
  const bx = st.scrollLeft + (cx - r.left) - b.offsetLeft, by = st.scrollTop + (cy - r.top) - b.offsetTop;
  const old = zoom; zoom = Math.min(10, Math.max(1, nz)); applyZoom();
  const k = zoom / old;
  st.scrollLeft = b.offsetLeft + bx * k - (cx - r.left);
  st.scrollTop = b.offsetTop + by * k - (cy - r.top);
}
const stCenter = () => { const r = $('#stage').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
$('#zIn').onclick = () => zoomAt(zoom * 1.6, ...stCenter());
$('#zOut').onclick = () => zoomAt(zoom / 1.6, ...stCenter());
$('#zFit').onclick = () => fitZoom();
window.addEventListener('resize', () => { if (curPlan && $('#vPlan').classList.contains('on')) { const z = zoom; fitZoom(); if (z > 1) zoomAt(z, ...stCenter()); } });
let pinch = null;
const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
$('#stage').addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = { d: Math.max(1, dist(e.touches)), z: zoom }; }, { passive: true });
$('#stage').addEventListener('touchmove', e => {
  if (e.touches.length === 2 && pinch) { e.preventDefault(); const t = e.touches; zoomAt(pinch.z * dist(t) / pinch.d, (t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2); }
}, { passive: false });
$('#stage').addEventListener('touchend', e => { if (pinch) lastPinch = Date.now(); if (e.touches.length < 2) pinch = null; });
document.addEventListener('gesturestart', e => e.preventDefault());
$('#stage').addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); zoomAt(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); } }, { passive: false });

function renderPins() {
  if (!curPlan) return;
  $('#pins').innerHTML = ITEMS.filter(i => i.planId === curPlan.id).map(i =>
    `<button class="pin ${isAlt() ? '' : pinCls(i)}${i.id === selPin ? ' sel' : ''}" data-id="${esc(i.id)}" style="left:${clamp01(i.x) * 100}%;top:${clamp01(i.y) * 100}%${isAlt() && resCol(i) ? ';background:' + resCol(i)[0] : ''}">${esc(num(i.nr, 0))}</button>`).join('');
}
$('#pins').addEventListener('click', e => {
  const p = e.target.closest('.pin'); if (!p) return; e.stopPropagation();
  if (moveItem || Date.now() - lastPinch < 350) return;
  openItem(p.dataset.id);
});
$('#board').addEventListener('click', async e => {
  if (e.target.closest('.pin') || Date.now() - lastPinch < 350) return;
  const b = $('#board').getBoundingClientRect();
  const x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) return;
  if (moveItem) {
    const it = ITEMS.find(i => i.id === moveItem); moveItem = null; hint('');
    if (it) { it.planId = curPlan.id; it.x = x; it.y = y; it.updated = Date.now(); await put('items', it); await touch(); renderPins(); openItem(it.id); toast('Pinezka przesunięta'); }
    return;
  }
  if (!addMode) return;
  const it = await newItem(curPlan.id, x, y);
  renderPins(); openItem(it.id);
});
function setAdd(on) {
  addMode = on; moveItem = null;
  $('#bAdd').classList.toggle('on', on); $('#bAdd').textContent = on ? 'Dodawanie: WŁ.' : mode().add;
  hint(on ? 'Stuknij w rzut, aby postawić pinezkę' : '');
}
$('#addHintX').onclick = () => { setAdd(false); toast('Anulowano'); };
$('#bAdd').onclick = () => { if (!curPlan) { toast('Najpierw dodaj rzut albo użyj „+ Bez rzutu” na liście'); return; } setAdd(!addMode); };
async function newItem(planId, x, y) {
  const nr = ITEMS.reduce((m, i) => Math.max(m, num(i.nr, 0)), 0) + 1;
  const last = ITEMS[ITEMS.length - 1];
  const it = { id: uid(), projectId: P.id, nr, planId, x, y, inst: last ? last.inst : '', kat: '', opis: '', photo: null, photoOrig: null, photo2: null, photoPo: null,
    origin: isVer() ? 'nowa' : undefined, status: '', statusDate: 0, note: '', f: isAlt() ? altDefaults(last) : undefined, created: Date.now(), updated: Date.now() };
  ITEMS.push(it); await put('items', it); await touch(); $('#cnt').textContent = ITEMS.length;
  return it;
}
async function showOnPlan(it) {
  const pl = PLANS.find(p => p.id === it.planId); if (!pl) { toast('Ta pozycja nie ma pinezki'); return; }
  curPlan = pl; selPin = it.id; await showPlan();
  const st = $('#stage'); const b = $('#board');
  zoomAt(3, ...stCenter());
  st.scrollLeft = b.offsetLeft + clamp01(it.x) * b.offsetWidth - st.clientWidth / 2;
  st.scrollTop = b.offsetTop + clamp01(it.y) * b.offsetHeight - st.clientHeight / 2;
  setTimeout(() => { selPin = null; }, 3500);
}

// ===================================================================== rzuty: menu, kolejność, PDF, eksport PNG
$('#bMenu').onclick = () => plansDialog();
$('#bPlans').onclick = () => plansDialog();
$('#bAddPlan2').onclick = () => $('#fPlan').click();
let dlgOnClose = null;
function dlg(html) { if (dlgOnClose) { const f = dlgOnClose; dlgOnClose = null; f(); } $('#dlgIn').onclick = null; $('#dlgIn').innerHTML = html; $('#dlg').classList.add('on'); }
function dlgClose() { $('#dlg').classList.remove('on'); $('#dlgIn').onclick = null; if (dlgOnClose) { const f = dlgOnClose; dlgOnClose = null; f(); } }
$('#dlg').addEventListener('click', e => { if (e.target.id === 'dlg') dlgClose(); });
async function savePlanOrder() { PLANS.forEach((p, i) => p.order = i + 1); for (const p of PLANS) await put('plans', p); await touch(); }
function plansDialog() {
  dlg(`<h3>Rzuty</h3><div class="plans">${PLANS.map((p, i) => `<div><span class="n">${esc(p.name)}<br><span class="muted small">${ITEMS.filter(x => x.planId === p.id).length} pinezek</span></span>
    <button class="sm ${curPlan && curPlan.id === p.id ? 'pri' : ''}" data-go="${esc(p.id)}">Pokaż</button>
    <button class="sm" data-up="${i}" ${i ? '' : 'disabled'} aria-label="W górę">▲</button><button class="sm" data-dn="${i}" ${i < PLANS.length - 1 ? '' : 'disabled'} aria-label="W dół">▼</button>
    <button class="sm" data-ren="${esc(p.id)}">Nazwa</button><button class="sm" data-png="${esc(p.id)}">PNG</button><button class="sm dang" data-rm="${esc(p.id)}">Usuń</button></div>`).join('') || '<p class="muted">Brak rzutów.</p>'}</div>
    <p class="muted small">PNG = rzut z pinezkami do wysłania wykonawcy prosto z telefonu.</p>
    ${PLANS.length ? '<button class="grow" id="dTpl" style="width:100%;margin-top:6px">Eksportuj jako szablon (same rzuty)</button>' : ''}
    <div class="row" style="margin-top:10px"><button class="pri grow" id="dAddPlan">Dodaj rzut (PDF lub obraz)</button><button id="dClose">Zamknij</button></div>`);
  $('#dClose').onclick = dlgClose;
  $('#dAddPlan').onclick = () => { dlgClose(); $('#fPlan').click(); };
  if ($('#dTpl')) $('#dTpl').onclick = () => exportZip(true);
  $('#dlgIn').onclick = async e => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.go) { curPlan = PLANS.find(p => p.id === d.go); dlgClose(); showPlan(!!moveItem); if (moveItem) hint('Stuknij nowe miejsce pinezki'); }
    else if (d.up || d.dn) { const i = +(d.up ?? d.dn), j = d.up ? i - 1 : i + 1; [PLANS[i], PLANS[j]] = [PLANS[j], PLANS[i]]; await savePlanOrder(); plansDialog(); }
    else if (d.ren) { const p = PLANS.find(x => x.id === d.ren); const n = await ask('Nazwa rzutu', { value: p.name }); if (n) { p.name = n; await put('plans', p); await touch(); plansDialog(); renderPlan(); } }
    else if (d.png) { exportPlanPng(PLANS.find(x => x.id === d.png)); }
    else if (d.rm) {
      const p = PLANS.find(x => x.id === d.rm); const n = ITEMS.filter(i => i.planId === p.id).length;
      if (!await confirmDlg('Usunąć rzut?', '„' + p.name + '”' + (n ? ' – ' + n + ' usterek straci pinezki (usterki i zdjęcia zostaną).' : ''), 'Usuń')) return;
      for (const it of ITEMS.filter(i => i.planId === p.id)) { it.planId = null; await put('items', it); }
      await delBlob(p.blobId); await del('plans', p.id); PLANS = PLANS.filter(x => x !== p);
      if (curPlan === p) curPlan = PLANS[0] || null; await savePlanOrder(); plansDialog(); renderPlan();
    }
  };
}
$('#fPlan').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) await addPdf(f);
    else await addImagePlan(f, f.name.replace(/\.[^.]+$/, ''));
  } catch (err) { dlgClose(); await info('Nie udało się wczytać rzutu', err.message); }
};
async function addPlanBlob(blob, w, h, name) {
  const pl = { id: uid(), projectId: P.id, name, blobId: await putBlob(blob), w, h, order: PLANS.length + 1 };
  await put('plans', pl); PLANS.push(pl); return pl;
}
async function addPdf(f) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  dlg('<h3>Wczytywanie PDF…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT"></p>');
  const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
  const base = f.name.replace(/\.pdf$/i, '');
  let first = null;
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      $('#pgT').textContent = 'Strona ' + n + ' z ' + pdf.numPages + ' – renderowanie w wysokiej rozdzielczości…';
      const page = await pdf.getPage(n);
      const v1 = page.getViewport({ scale: 1 });
      const s = Math.min(3600 / Math.max(v1.width, v1.height), Math.sqrt(15e6 / (v1.width * v1.height)));
      const vp = page.getViewport({ scale: s });
      const c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await toBlob(c, 'image/jpeg', 0.86);
      const w = c.width, h = c.height; c.width = c.height = 1;
      page.cleanup();
      const pl = await addPlanBlob(blob, w, h, pdf.numPages > 1 ? base + ' – str. ' + n : base);
      if (!first) first = pl;
      $('#pg').style.width = (n / pdf.numPages * 100) + '%';
    }
  } finally { await pdf.destroy(); }
  await touch(); dlgClose(); curPlan = first; showPlan();
  toast(pdf.numPages > 1 ? 'Dodano ' + pdf.numPages + ' rzuty – nazwy i kolejność zmienisz w menu „Rzuty”' : 'Dodano rzut');
}
async function addImagePlan(f, name) {
  const { blob, w, h } = await shrink(f, 3600, 0.88);
  curPlan = await addPlanBlob(blob, w, h, name); await touch(); showPlan(); toast('Dodano rzut');
}
async function exportPlanPng(pl) {
  dlg('<h3>Rzut z pinezkami…</h3><div class="prog"><i id="pg" style="width:50%"></i></div>');
  try {
    const src = await getBlob(pl.blobId); if (!src) throw new Error('uszkodzony rzut „' + pl.name + '” – usuń go i dodaj ponownie');
    const { im, u } = await loadImg(src);
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const ctx = c.getContext('2d'); ctx.drawImage(im, 0, 0); URL.revokeObjectURL(u);
    const r = Math.max(16, c.width / 75);
    for (const it of ITEMS.filter(i => i.planId === pl.id)) {
      const x = clamp01(it.x) * c.width, y = clamp01(it.y) * c.height, col = resCol(it) || ['#1F3864', '#fff'];
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = col[0]; ctx.fill(); ctx.lineWidth = r / 6; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.fillStyle = col[1]; ctx.font = `bold ${Math.round(r * 0.95)}px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(num(it.nr, 0)), x, y + r * 0.05);
    }
    const blob = await toBlob(c, 'image/png'); c.width = c.height = 1;
    const name = 'Rzut_' + safeName(pl.name) + '_pinezki.png';
    await offerFile(blob, name, 'image/png', `<b>${esc(name)}</b>`, null);
  } catch (err) { dlgClose(); await info('Nie udało się', err.message); }
}
// wspólne okno „udostępnij / pobierz” – adres pliku zwalniany przy zamknięciu
async function offerFile(blob, name, type, html, onDone) {
  const file = new File([blob], name, { type });
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  const u = URL.createObjectURL(blob);
  dlg(`<h3>Plik gotowy</h3><p>${html}<br><span class="muted">${(blob.size / 1048576).toFixed(1)} MB</span></p>
    <div class="row">${canShare ? '<button class="pri grow" id="dShare">Udostępnij / zapisz…</button>' : ''}<a class="grow" href="${u}" download="${esc(name)}" id="dDl"><button class="grow" style="width:100%">Pobierz plik</button></a></div>
    <div class="row" style="margin-top:8px"><button class="grow" id="dClose">Zamknij</button></div>`);
  dlgOnClose = () => URL.revokeObjectURL(u);
  if (canShare) $('#dShare').onclick = async () => { try { await navigator.share({ files: [file], title: name }); if (onDone) await onDone(); toast('Gotowe'); } catch (e) { if (e.name !== 'AbortError') toast('Udostępnianie nie powiodło się – użyj „Pobierz plik”'); } };
  $('#dDl').onclick = () => { if (onDone) setTimeout(onDone, 500); };
  $('#dClose').onclick = dlgClose;
}

// ===================================================================== zdjęcia
function loadImg(blob) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(blob); const im = new Image(); im.onload = () => res({ im, u }); im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('nieobsługiwany format obrazu')); }; im.src = u; });
}
async function shrink(file, max, q) {
  const { im, u } = await loadImg(file);
  const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const w = Math.round(im.naturalWidth * s), h = Math.round(im.naturalHeight * s);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(im, 0, 0, w, h);
  URL.revokeObjectURL(u);
  try { return { blob: await toBlob(c, 'image/jpeg', q), w, h }; } finally { c.width = c.height = 1; }
}

// ===================================================================== arkusz usterki
function fillInst(v) {
  const opts = SET.inst.slice(); if (v && !opts.includes(v)) opts.push(v);
  $('#shInst').innerHTML = '<option value="">— wybierz —</option>' + opts.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('');
}
async function openItem(id) {
  const it = ITEMS.find(i => i.id === id); if (!it) return; editItem = it;
  const st = statOf(it);
 $('#shTitle').innerHTML = esc(mode().item) + ' ' + esc(num(it.nr, 0)) + (st ? ` <span class="vstat" style="background:${SCOL[st][0]}">${esc(st === 'Nowa' ? 'nowa – z weryfikacji' : st)}</span>` : '');
  const base = isBase(it);
  $('#shVer').hidden = !base;
  $('#shMainWrap').classList.toggle('ver', base); $('#shMainWrap').open = !base;
  if (base) {
    document.querySelectorAll('#shStat button').forEach(b => b.classList.toggle('on', b.dataset.s === (it.status || 'Otwarta')));
    $('#shStatDate').textContent = it.statusDate ? 'Status ustawiony: ' + fmtDate(it.statusDate) : 'Jeszcze nie sprawdzona w tej weryfikacji.';
    $('#shNote').value = it.note || '';
  }
  renderAlt(it); if (isAlt()) setAltTitle(it);
  fillInst(it.inst);
  $('#shOpis').value = it.opis || '';
  document.querySelectorAll('#shKat button').forEach(b => b.classList.toggle('on', b.dataset.k === it.kat));
  const pl = PLANS.find(p => p.id === it.planId);
  $('#shWhere').textContent = pl ? 'Rzut: ' + pl.name : 'Bez pinezki na rzucie';
  $('#shShow').hidden = !pl;
  $('#shLib').hidden = true;
  await showPhoto(it);
  $('#sheet').classList.add('on');
  $('#sheet .in').scrollTop = 0;
}
function bg(el, u, empty) { el.style.backgroundImage = u ? `url("${u}")` : ''; el.textContent = u ? '' : empty; }
async function showPhoto(it) {
  const u = await blobUrl(it.photo);
  bg($('#shPhoto'), u, 'brak zdjęcia');
  $('#shPhotoTools').hidden = !u; $('#shUndoDraw').hidden = !it.photoOrig;
  const u2 = await blobUrl(it.photo2);
  bg($('#shPhoto2'), u2, ''); $('#shDelCtx').hidden = !u2;
  $('#shCtxT').textContent = u2 ? 'Zdjęcie kontekstowe (szerszy kadr)' : 'Zdjęcie kontekstowe (szerszy kadr) – opcjonalne';
  if (isBase(it)) { bg($('#shPrzed'), u, 'PRZED: brak'); const up = await blobUrl(it.photoPo); bg($('#shPo'), up, 'brak zdjęcia PO'); $('#shDelPo').hidden = !up; }
}
// zapis zdjęcia do wybranego pola usterki (photo2 / photoPo)
async function setPhotoField(e, field, label) {
  const f = e.target.files[0]; e.target.value = ''; const it = editItem; if (!f || !it) return;
  try {
    const { blob } = await shrink(f, SET.px, 0.85);
    const newId = await putBlob(blob);
    if (!ITEMS.includes(it)) { await delBlob(newId); return; }
    const old = it[field]; it[field] = newId;
    if (field === 'photoPo' && (it.status || 'Otwarta') === 'Otwarta') { it.status = 'Usunięta'; it.statusDate = Date.now(); if (editItem === it) { document.querySelectorAll('#shStat button').forEach(b => b.classList.toggle('on', b.dataset.s === 'Usunięta')); $('#shStatDate').textContent = 'Status ustawiony: ' + fmtDate(it.statusDate) + ' (po dodaniu zdjęcia PO – zmień, jeśli trzeba)'; setVerTitle(it); } }
    await saveItem(it); await delBlob(old);
    if (editItem === it) await showPhoto(it); else toast(label + ' zapisane w usterce ' + num(it.nr, 0));
  } catch (err) { toast('Nie udało się zapisać zdjęcia: ' + err.message, 4000); }
}
async function delPhotoField(field, label) {
  const it = editItem; if (!it || !it[field]) return;
  if (!await confirmDlg('Usunąć ' + label + '?', '', 'Usuń')) return;
  const old = it[field]; it[field] = null; await saveItem(it); await delBlob(old); showPhoto(it);
}
$('#fCtx').onchange = e => setPhotoField(e, 'photo2', 'Zdjęcie kontekstowe');
$('#shDelCtx').onclick = () => delPhotoField('photo2', 'zdjęcie kontekstowe');
$('#fPoCam').onchange = $('#fPoGal').onchange = e => setPhotoField(e, 'photoPo', 'Zdjęcie PO');
$('#shDelPo').onclick = () => delPhotoField('photoPo', 'zdjęcie PO');
function setVerTitle(it) { const st = statOf(it); $('#shTitle').innerHTML = 'Usterka ' + esc(num(it.nr, 0)) + ` <span class="vstat" style="background:${SCOL[st][0]}">${esc(st)}</span>`; }
$('#shStat').onclick = e => {
  const b = e.target.closest('button'); const it = editItem; if (!b || !it) return;
  it.status = b.dataset.s; it.statusDate = Date.now();
  document.querySelectorAll('#shStat button').forEach(x => x.classList.toggle('on', x === b));
  $('#shStatDate').textContent = 'Status ustawiony: ' + fmtDate(it.statusDate);
  setVerTitle(it);
  saveItem(it);
};
$('#shNote').addEventListener('input', () => { const it = editItem; it.note = $('#shNote').value; clearTimeout(saveT); saveT = setTimeout(() => saveItem(it), 400); });
const viewBlob = async id => { const u = await blobUrl(id); if (!u) return; $('#vwImg').src = u; $('#vwArea').classList.remove('zoomed'); $('#viewer').classList.add('on'); };
$('#shPhoto2').onclick = () => editItem && viewBlob(editItem.photo2);
$('#shPo').onclick = () => editItem && viewBlob(editItem.photoPo);
$('#shPrzed').onclick = () => editItem && viewBlob(editItem.photo);
async function saveItem(it = editItem) { if (!it) return; it.updated = Date.now(); await put('items', it); await touch(); }
let saveT;
$('#shOpis').addEventListener('input', () => { const it = editItem; if (!it) return; it.opis = $('#shOpis').value; clearTimeout(saveT); saveT = setTimeout(() => saveItem(it), 400); });
$('#shInst').onchange = () => { if (!editItem) return; editItem.inst = $('#shInst').value; saveItem(); };
$('#shKat').onclick = e => { const b = e.target.closest('button'); if (!b || !editItem) return; editItem.kat = editItem.kat === b.dataset.k ? '' : b.dataset.k; document.querySelectorAll('#shKat button').forEach(x => x.classList.toggle('on', x.dataset.k === editItem.kat)); saveItem(); };
async function onPhoto(e) {
  const f = e.target.files[0]; e.target.value = ''; const it = editItem; if (!f || !it) return;
  if (editItem === it) $('#shPhoto').textContent = 'zapisywanie…';
  try {
    const { blob } = await shrink(f, SET.px, 0.85);
    const newId = await putBlob(blob);
    if (!ITEMS.includes(it)) { await delBlob(newId); return; }
    const old = [it.photo, it.photoOrig]; it.photo = newId; it.photoOrig = null;
    await saveItem(it);
    for (const o of old) await delBlob(o);
    if (editItem === it) await showPhoto(it); else toast('Zdjęcie zapisane w usterce ' + num(it.nr, 0));
  } catch (err) { if (editItem === it) $('#shPhoto').textContent = 'błąd zapisu zdjęcia'; toast('Nie udało się zapisać zdjęcia: ' + err.message, 4000); }
}
$('#fCam').onchange = onPhoto; $('#fGal').onchange = onPhoto;
$('#shDelPhoto').onclick = async () => {
  const it = editItem; if (!it || !it.photo) return;
  if (!await confirmDlg('Usunąć zdjęcie?', 'Usterka zostanie, zniknie tylko zdjęcie.', 'Usuń')) return;
  const old = [it.photo, it.photoOrig]; it.photo = null; it.photoOrig = null; await saveItem(it); for (const o of old) await delBlob(o); showPhoto(it);
};
async function closeSheet() {
  clearTimeout(saveT); const it = editItem; editItem = null;
  if (it) { it.opis = $('#shOpis').value; if (isBase(it)) it.note = $('#shNote').value; await saveItem(it); }
  $('#sheet').classList.remove('on');
  if ($('#vPlan').classList.contains('on')) renderPins(); else renderList();
}
$('#shDone').onclick = closeSheet;
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
$('#shShow').onclick = async () => { const it = editItem; await closeSheet(); showOnPlan(it); };
$('#shMove').onclick = async () => {
  if (!PLANS.length) { toast('Najpierw dodaj rzut'); return; }
  const it = editItem; it.opis = $('#shOpis').value; await saveItem(it);
  editItem = null; $('#sheet').classList.remove('on');
  const pl = PLANS.find(p => p.id === it.planId); if (pl) curPlan = pl;
  await showPlan(true); moveItem = it.id;
  hint('Stuknij nowe miejsce pinezki ' + num(it.nr, 0) + (PLANS.length > 1 ? ' (inny rzut: menu u góry)' : ''));
};
$('#shDel').onclick = async () => {
  const it = editItem;
  if (!await confirmDlg('Usunąć: ' + mode().item.toLowerCase() + ' ' + num(it.nr, 0) + '?', 'Razem ze zdjęciem. Numery pozostałych usterek się nie zmienią.', 'Usuń')) return;
  clearTimeout(saveT); editItem = null; $('#sheet').classList.remove('on');
  for (const f of ITEM_BLOBS) await delBlob(it[f]);
  await del('items', it.id); ITEMS = ITEMS.filter(i => i !== it);
  await touch(); $('#cnt').textContent = ITEMS.length;
  if ($('#vPlan').classList.contains('on')) renderPins(); else renderList();
  toast('Usunięto');
};
// podgląd zdjęcia na pełnym ekranie
$('#shPhoto').onclick = async () => { const u = editItem && await blobUrl(editItem.photo); if (!u) return; $('#vwImg').src = u; $('#vwArea').classList.remove('zoomed'); $('#viewer').classList.add('on'); };
$('#vwFit').onclick = () => $('#vwArea').classList.remove('zoomed');
$('#vw100').onclick = () => { const a = $('#vwArea'); a.classList.add('zoomed'); a.scrollLeft = (a.scrollWidth - a.clientWidth) / 2; a.scrollTop = (a.scrollHeight - a.clientHeight) / 2; };
$('#vwX').onclick = () => { $('#viewer').classList.remove('on'); $('#vwImg').removeAttribute('src'); };

// ===================================================================== rysowanie na zdjęciu (strzałka, okrąg, odręcznie)
let drImg = null, drShapes = [], drTool = 'arrow', drCur = null, drPtr = null;
$('#shDraw').onclick = async () => {
  const it = editItem; if (!it || !it.photo) return;
  const src = await getBlob(it.photo); if (!src) { toast('Brak pliku zdjęcia'); return; }
  const { im, u } = await loadImg(src); URL.revokeObjectURL(u);
  drImg = im; drShapes = []; const c = $('#drawCv'); c.width = im.naturalWidth; c.height = im.naturalHeight; drRedraw();
  $('#draw').classList.add('on');
};
document.querySelectorAll('#draw [data-t]').forEach(b => b.onclick = () => { drTool = b.dataset.t; document.querySelectorAll('#draw [data-t]').forEach(x => x.classList.toggle('on', x === b)); });
function drPt(e) { const c = $('#drawCv'), r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; }
function drShape(ctx, s, lw) {
  ctx.strokeStyle = '#ff1a1a'; ctx.fillStyle = '#ff1a1a'; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const [a, b] = [s.p[0], s.p[s.p.length - 1]];
  if (s.t === 'free') { ctx.beginPath(); s.p.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }
  else if (s.t === 'circle') { ctx.beginPath(); ctx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2 + 1, Math.abs(b[1] - a[1]) / 2 + 1, 0, 0, Math.PI * 2); ctx.stroke(); }
  else { const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hl = lw * 4.5;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0] - Math.cos(ang) * hl * .6, b[1] - Math.sin(ang) * hl * .6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] - hl * Math.cos(ang - .45), b[1] - hl * Math.sin(ang - .45)); ctx.lineTo(b[0] - hl * Math.cos(ang + .45), b[1] - hl * Math.sin(ang + .45)); ctx.closePath(); ctx.fill(); }
}
function drRedraw() {
  const c = $('#drawCv'), ctx = c.getContext('2d'); ctx.drawImage(drImg, 0, 0);
  const lw = Math.max(5, c.width / 140);
  for (const s of drShapes) drShape(ctx, s, lw);
  if (drCur) drShape(ctx, drCur, lw);
}
const cv = $('#drawCv');
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); if (drPtr !== null) return;           // drugi palec / dłoń – ignoruj
  drPtr = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (x) {}
  drCur = { t: drTool, p: [drPt(e)] };
});
cv.addEventListener('pointermove', e => { if (!drCur || e.pointerId !== drPtr) return; if (drCur.t === 'free') drCur.p.push(drPt(e)); else drCur.p[1] = drPt(e); drRedraw(); });
cv.addEventListener('pointerup', e => { if (e.pointerId !== drPtr) return; if (drCur && drCur.p.length > 1) drShapes.push(drCur); drCur = null; drPtr = null; drRedraw(); });
cv.addEventListener('pointercancel', e => { if (e.pointerId !== drPtr) return; drCur = null; drPtr = null; drRedraw(); });
$('#drUndo').onclick = () => { drShapes.pop(); drRedraw(); };
$('#drX').onclick = () => { $('#draw').classList.remove('on'); drImg = null; drCur = null; drPtr = null; const c = $('#drawCv'); c.width = c.height = 1; };
$('#drOk').onclick = async () => {
  const it = editItem; const btn = $('#drOk'); if (!it || btn.disabled) return;
  if (!drShapes.length) { $('#drX').click(); return; }
  btn.disabled = true;
  try {
    const blob = await toBlob($('#drawCv'), 'image/jpeg', 0.88);
    const id = await putBlob(blob);
    if (!ITEMS.includes(it)) { await delBlob(id); return; }
    if (!it.photoOrig) it.photoOrig = it.photo; else await delBlob(it.photo);
    it.photo = id; await saveItem(it); $('#drX').click(); showPhoto(it); toast('Oznaczenia zapisane (oryginał zachowany)');
  } catch (err) { toast('Nie udało się zapisać: ' + err.message, 4000); }
  finally { btn.disabled = false; }
};
$('#shUndoDraw').onclick = async () => {
  const it = editItem; if (!it || !it.photoOrig) return;
  if (!await confirmDlg('Usunąć oznaczenia?', 'Przywrócę oryginalne zdjęcie bez strzałek i okręgów.', 'Przywróć', false)) return;
  await delBlob(it.photo); it.photo = it.photoOrig; it.photoOrig = null; await saveItem(it); showPhoto(it);
};

// biblioteka w arkuszu
function renderLib() {
  const q = $('#shLibQ').value.trim().toLowerCase();
  const l = SET.bibl.filter(b => !q || (b.skrot + ' ' + b.opis + ' ' + b.inst).toLowerCase().includes(q));
  $('#shLibList').innerHTML = l.length ? l.map(b => `<div data-i="${SET.bibl.indexOf(b)}"><b>${esc(b.skrot)}</b>${esc(b.opis)}</div>`).join('') : '<div class="muted">Brak haseł. Wpisz opis i kliknij „Zapisz w bibliotece” albo wczytaj bibliotekę z Excela (ekran główny).</div>';
}
$('#shLibOpen').onclick = () => { $('#shLib').hidden = !$('#shLib').hidden; if (!$('#shLib').hidden) { $('#shLibQ').value = ''; renderLib(); } };
$('#shLibQ').oninput = renderLib;
$('#shLibList').onclick = e => {
  const d = e.target.closest('[data-i]'); if (!d) return; const b = SET.bibl[+d.dataset.i]; const it = editItem;
  it.opis = $('#shOpis').value.trim() ? $('#shOpis').value.trim() + ' ' + b.opis : b.opis; $('#shOpis').value = it.opis;
  if (!it.inst && b.inst) { it.inst = b.inst; fillInst(b.inst); }
  if (!it.kat && b.kat) { it.kat = b.kat; document.querySelectorAll('#shKat button').forEach(x => x.classList.toggle('on', x.dataset.k === b.kat)); }
  $('#shLib').hidden = true; saveItem(it);
};
$('#shLibSave').onclick = async () => {
  const opis = $('#shOpis').value.trim(); if (!opis) { toast('Najpierw wpisz opis'); return; }
  const it = editItem;
  const skrot = await ask('Zapisz w bibliotece', { msg: 'Krótkie hasło do wyszukiwania:', value: opis.slice(0, 40) }); if (!skrot) return;
  const ex = SET.bibl.find(b => b.skrot.toLowerCase() === skrot.toLowerCase());
  const rec = { skrot, inst: it.inst || '', kat: it.kat || '', opis };
  if (ex) { if (!await confirmDlg('Hasło już istnieje', 'Zastąpić opis hasła „' + skrot + '”?', 'Zastąp', false)) return; Object.assign(ex, rec); } else SET.bibl.push(rec);
  saveSet(); toast('Zapisano w bibliotece');
};

// ===================================================================== lista usterek z filtrami
$('#bToList').onclick = () => { setAdd(false); show('vList'); renderList(); };
$('#bBackPlan').onclick = () => showPlan();
function fillFilters() {
  const pv = $('#fPlanSel').value, iv = $('#fInst').value;
  $('#fPlanSel').innerHTML = '<option value="">Wszystkie rzuty</option>' + PLANS.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('') + '<option value="-">Bez rzutu</option>';
  const insts = [...new Set(ITEMS.map(i => i.inst).filter(Boolean))];
  $('#fInst').innerHTML = '<option value="">Wszystkie instalacje</option>' + insts.map(i => `<option>${esc(i)}</option>`).join('');
  $('#fPlanSel').value = pv; $('#fInst').value = iv;
}
['#fQ', '#fPlanSel', '#fKat', '#fInst', '#fBrak', '#fStat', '#fRes'].forEach(s => $(s).addEventListener('input', () => renderList()));
let listGen = 0;
async function renderList() {
  const gen = ++listGen;
  fillFilters();
  $('#title').textContent = P.name;
  $('#bAi').hidden = P.type === 'pomiary';
  if (!ITEMS.length) { $('#fInfo').textContent = ''; $('#itemList').innerHTML = `<div class="card empty">Pusto. Wróć do rzutu i włącz „${esc(mode().add)}”, albo dodaj pozycję bez rzutu.</div>`; return; }
  $('#fStat').hidden = !isVer(); if (!isVer()) $('#fStat').value = '';
  $('#fKat').hidden = isAlt(); if (isAlt()) $('#fKat').value = '';
  $('#fRes').hidden = !isAlt();
  if (isAlt()) { const rv = $('#fRes').value; $('#fRes').innerHTML = `<option value="">${esc(mode().resL)}: wszystkie</option>` + mode().res.map(r => `<option>${esc(r[0])}</option>`).join('') + '<option value="-">bez oceny</option>'; $('#fRes').value = rv; } else $('#fRes').value = '';
  const fr = $('#fRes').value;
  const q = $('#fQ').value.trim().toLowerCase(), fp = $('#fPlanSel').value, fk = $('#fKat').value, fi = $('#fInst').value, fb = $('#fBrak').value, fs = $('#fStat').value;
  const list = ITEMS.filter(it =>
    (!fs || (fs === 'todo' ? ['Otwarta', 'Częściowo'].includes(statOf(it)) : statOf(it) === fs)) &&
    (!fr || (fr === '-' ? !resOf(it) : resOf(it) === fr)) &&
    (!q || (it.opis + ' ' + it.inst + ' ' + (it.f ? Object.values(it.f).join(' ') : '')).toLowerCase().includes(q)) &&
    (!fp || (fp === '-' ? !it.planId : it.planId === fp)) &&
    (!fk || (fk === '-' ? !it.kat : it.kat === fk)) &&
    (!fi || it.inst === fi) &&
    (!fb || (fb === 'foto' ? !it.photo : fb === 'opis' ? !(it.opis || '').trim() : !it.planId)));
  let inf = list.length === ITEMS.length ? ITEMS.length + ' ' + mode().items : 'Pokazano ' + list.length + ' z ' + ITEMS.length;
  if (isAlt()) { const c = {}; for (const it of ITEMS) { const r = resOf(it) || 'bez oceny'; c[r] = (c[r] || 0) + 1; } inf += ' · ' + Object.entries(c).map(([k, v]) => k.toLowerCase() + ' ' + v).join(', '); }
  if (isVer()) { const c = {}; for (const it of ITEMS) c[statOf(it)] = (c[statOf(it)] || 0) + 1;
    inf += ' · usunięte ' + (c['Usunięta'] || 0) + ', częściowo ' + (c['Częściowo'] || 0) + ', otwarte ' + (c['Otwarta'] || 0) + (c['Nowa'] ? ', nowe ' + c['Nowa'] : ''); }
  $('#fInfo').textContent = inf;
  const thumbs = await Promise.all(list.map(it => blobUrl(isBase(it) && it.photoPo ? it.photoPo : it.photo)));
  if (gen !== listGen) return;
  $('#itemList').innerHTML = list.map((it, k) => { const u = thumbs[k]; const pl = PLANS.find(p => p.id === it.planId);
    if (isAlt()) { const c = resCol(it);
      return `<div class="card it" data-id="${esc(it.id)}"><div class="thumb" style="${u ? `background-image:url('${u}')` : ''}">${u ? '' : 'brak zdjęcia'}</div>
      <div class="grow"><span class="nr" style="${c ? 'background:' + c[0] : ''}">${esc(num(it.nr, 0))}</span><b>${esc(altHead(it))}</b>
      <div class="muted small">${altSub(it)}</div><p>${esc(altText(it))}</p>
      ${pl ? `<button class="sm" data-show="${esc(it.id)}" style="margin-top:6px">Pokaż na rzucie</button>` : ''}</div></div>`; }
    return `<div class="card it" data-id="${esc(it.id)}"><div class="thumb" style="${u ? `background-image:url('${u}')` : ''}">${u ? '' : 'brak zdjęcia'}</div>
    <div class="grow"><span class="nr ${pinCls(it)}">${esc(num(it.nr, 0))}</span><b>${esc(it.inst || 'instalacja – nie wybrano')}</b>
    <div class="muted small">${isVer() ? `<b style="color:${SCOL[statOf(it)][0]}">${esc(statOf(it))}</b> · ` : ''}${esc(it.kat || 'bez kategorii')} · ${esc(pl ? pl.name : 'bez rzutu')}${it.photo2 ? ' · 2 zdjęcia' : ''}</div><p>${esc(it.opis || '(brak opisu)')}</p>
    ${isBase(it) && it.note ? `<p class="muted"><i>Weryfikacja: ${esc(it.note)}</i></p>` : ''}
    ${pl ? `<button class="sm" data-show="${esc(it.id)}" style="margin-top:6px">Pokaż na rzucie</button>` : ''}</div></div>`; }).join('') || '<div class="card empty">Nic nie spełnia filtrów.</div>';
}
$('#itemList').onclick = e => {
  const s = e.target.closest('[data-show]'); if (s) { e.stopPropagation(); showOnPlan(ITEMS.find(i => i.id === s.dataset.show)); return; }
  const c = e.target.closest('[data-id]'); if (c) openItem(c.dataset.id);
};
$('#bRenum').onclick = async () => {
  const gaps = ITEMS.some((it, k) => num(it.nr, 0) !== k + 1);
  if (!gaps) { toast('Numeracja jest już ciągła'); return; }
  const warn = P.lastExport ? 'Ten przegląd był już eksportowany – numery w aplikacji przestaną się zgadzać z wcześniejszymi wydrukami i PNG. ' : '';
  if (!await confirmDlg('Przenumerować?', warn + 'Pozycje dostaną numery 1, 2, 3… w obecnej kolejności. Excel i tak numeruje pola po kolei przy wczytaniu.', 'Przenumeruj', false)) return;
  let n = 0; for (const it of ITEMS) { n++; if (it.nr !== n) { it.nr = n; await put('items', it); } }
  await touch(); renderList(); toast('Przenumerowano');
};
$('#bNoPlanItem').onclick = async () => { const it = await newItem(null, 0, 0); await renderList(); openItem(it.id); };

// ===================================================================== eksport paczki
$('#bExport').onclick = $('#bExport2').onclick = $('#bExport3').onclick = () => exportMenu();
async function exportZip(szablon) {
  if (!ITEMS.length && !PLANS.length) { toast('Nic do eksportu'); return; }
  const LIST = szablon ? [] : ITEMS;
  const noPhoto = ITEMS.filter(i => !i.photo).length, noOpis = ITEMS.filter(i => !(i.opis || '').trim()).length;
  dlg('<h3>Eksport paczki</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">Przygotowanie…</p>');
  try {
    const zip = new JSZip(); const pad = n => String(n).padStart(3, '0');
    const planRows = [['id', 'nazwa', 'plik', 'szer', 'wys']];
    PLANS.forEach((pl, k) => planRows.push([pl.id, pl.name, 'rzuty/R' + (k + 1) + '.jpg', pl.w, pl.h]));
    for (let k = 0; k < PLANS.length; k++) { const b = await getBlob(PLANS[k].blobId); if (!b) throw new Error('uszkodzony rzut „' + PLANS[k].name + '” – usuń go i dodaj ponownie'); zip.file('rzuty/R' + (k + 1) + '.jpg', b); }
    const itRows = [['uid', 'nr', 'rzut', 'x', 'y', 'instalacja', 'kategoria', 'opis', 'zdjecie', 'zdjecie2', 'status', 'data_weryf', 'notatka', 'zdjecie_po', 'pochodzenie', 'pola']];
    const addPh = async (id, fn) => { if (!id) return ''; const b = await getBlob(id); if (!b) return ''; zip.file(fn, b); return fn; };
    const dts = t => { if (!t) return ''; const d = new Date(t); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear(); };
    const jsonItems = [];
    let n = 0;
    for (const it of LIST) {
      n++; $('#pg').style.width = (n / LIST.length * 80) + '%'; $('#pgT').textContent = 'Usterka ' + n + ' z ' + LIST.length;
      const f = await addPh(it.photo, 'zdjecia/' + pad(it.nr) + '.jpg');
      const f2 = await addPh(it.photo2, 'zdjecia/' + pad(it.nr) + '_k.jpg');
      const fp = isVer() ? await addPh(it.photoPo, 'zdjecia/' + pad(it.nr) + '_po.jpg') : '';
      const eu = it.exportUid || it.id;
      const st = statOf(it), org = isVer() ? (it.origin === 'nowa' ? 'nowa' : 'baza') : '';
      itRows.push([eu, it.nr, it.planId || '', it.planId ? clamp01(it.x).toFixed(5) : '', it.planId ? clamp01(it.y).toFixed(5) : '', it.inst, it.kat, it.opis, f,
        f2, st, isVer() ? dts(it.statusDate) : '', isVer() ? (it.note || '') : '', fp, org, it.f ? JSON.stringify(it.f) : '']);
      jsonItems.push({ pola: it.f || null, uid: eu, nr: it.nr, rzut: it.planId, x: it.x, y: it.y, instalacja: it.inst, kategoria: it.kat, opis: it.opis, zdjecie: f,
        zdjecie2: f2, status: isVer() ? (it.status || '') : '', statusData: it.statusDate || 0, notatka: it.note || '', zdjecie_po: fp, pochodzenie: org });
    }
    zip.file('uwagi.tsv', tsvFile(itRows));
    zip.file('rzuty.tsv', tsvFile(planRows));
    zip.file('biblioteka.tsv', tsvFile([['haslo', 'instalacja', 'kategoria', 'opis']].concat(SET.bibl.map(b => [b.skrot, b.inst, b.kat, b.opis]))));
    zip.file('instalacje.tsv', tsvFile([['instalacja']].concat(SET.inst.map(i => [i]))));
    const dane = Object.assign({}, inspDane(), P.dane || {});
    zip.file('dane.tsv', tsvFile([['klucz', 'wartosc']].concat(Object.entries(dane).filter(([k, v]) => /^d[A-Z]/.test(k) && String(v || '').trim()).map(([k, v]) => [k, v]))));
    const fo = await addPh(P.photoObj, 'obiekt.jpg');
    zip.file('przeglad.json', JSON.stringify({ format: 'przeglad-1', szablon: !!szablon, nazwa: P.name, dane, obiekt: fo, typ: szablon ? 'usterki' : (P.type || 'usterki'), rew: P.rew || 0, bazowa: P.baseName || '', utworzono: P.created, eksport: Date.now(),
      rzuty: PLANS.map((p, i) => ({ id: p.id, nazwa: p.name, plik: 'rzuty/R' + (i + 1) + '.jpg', w: p.w, h: p.h })), uwagi: jsonItems }, null, 1));
    $('#pgT').textContent = 'Pakowanie…';
    const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType: 'application/zip' }, m => { $('#pg').style.width = (80 + m.percent * 0.2) + '%'; });
    const hasDate = P.name.includes(today());
    const name = (szablon ? 'Szablon_' + safeName(P.name) : 'Przeglad_' + safeName(P.name) + (hasDate ? '' : '_' + today())) + '.zip';
    const warn = (noPhoto ? `<br>Usterki bez zdjęcia: ${noPhoto}.` : '') + (noOpis ? `<br>Usterki bez opisu: ${noOpis}.` : '');
    const proj = P;
    if (szablon) await offerFile(blob, name, 'application/zip',
      `<b>${esc(name)}</b><br><span class="muted">Szablon: ${PLANS.length} rzutów, bez usterek</span><br><span class="muted small">Zapisz na iCloud Drive / Dysku Google. Na iPhonie/iPadzie: „Importuj paczkę” → wybierz ten plik → powstanie nowy przegląd z gotowymi rzutami.</span>`, null);
    else await offerFile(blob, name, 'application/zip',
      `<b>${esc(name)}</b><br><span class="muted">${isVer() ? 'Weryfikacja ' + esc(rewTxt(P.rew)) + ' · ' : ''}${ITEMS.length} ${esc(mode().items)} · ${PLANS.length} rzutów</span><span class="muted small">${isAlt() ? '' : warn}</span><br><span class="muted small">${isAlt() ? 'Kopia zapasowa / przeniesienie na inne urządzenie („Importuj”). Raport tego rodzaju robisz w aplikacji: Eksport → Raport PDF.' : 'Zapisz na Dysku Google / OneDrive albo wyślij AirDropem. W Excelu: START → „Wczytaj paczkę z aplikacji (ZIP)”.'}</span>`,
      async () => { proj.lastExport = Date.now(); await put('projects', proj); });
  } catch (err) { dlgClose(); await info('Eksport nie powiódł się', err.message); }
}

// ===================================================================== import paczki (kopia / przeniesienie iPhone ↔ iPad)
$('#bImport').onclick = () => $('#fZip').click();
$('#fZip').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  dlg('<h3>Import paczki…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">Sprawdzanie paczki…</p>');
  let pid = null;
  try {
    const zip = await JSZip.loadAsync(f);
    const jf = zip.file('przeglad.json'); if (!jf) throw new Error('to nie jest paczka z tej aplikacji (brak przeglad.json)');
    const j = JSON.parse(await jf.async('string'));
    const rz = Array.isArray(j.rzuty) ? j.rzuty : [], uw = Array.isArray(j.uwagi) ? j.uwagi : [];
    // 1) sprawdź komplet plików, zanim cokolwiek zapiszemy
    for (const r of rz) if (!r.plik || !zip.file(String(r.plik))) throw new Error('w paczce brakuje pliku rzutu ' + r.plik);
    // 2) zapis – zawsze z NOWYMI identyfikatorami (oryginał z paczki zostaje w exportUid)
    let pname = String(j.nazwa || 'Przegląd') + ' (import)';
    const srcTyp = j.typ === 'weryfikacja' || ALT.includes(j.typ) ? j.typ : 'usterki';
    let asVer = false, rew = srcTyp === 'weryfikacja' ? num(j.rew, 1) : 0;
    const base = String(j.bazowa || j.nazwa || 'Przegląd').replace(/\s*–\s*weryfikacja rew\. \d+$/, '');
    if (!j.szablon && uw.length && !ALT.includes(srcTyp)) {
      const how = await choose('Jak otworzyć paczkę?', '„' + String(j.nazwa || '') + '” – ' + uw.length + ' usterek, ' + rz.length + ' rzutów.' + (srcTyp === 'weryfikacja' ? ' To jest weryfikacja ' + rewTxt(rew) + '.' : ''),
        [['kopia', 'Kopia przeglądu', 'przeniesienie z innego urządzenia albo kopia zapasowa'],
         ['ver', srcTyp === 'weryfikacja' ? 'Kolejna weryfikacja (' + rewTxt(rew + 1) + ')' : 'Weryfikacja poprawek', 'statusy, zdjęcia PO i notatki dla tych usterek']]);
      if (!how) return;
      if (how === 'ver') {
        asVer = true; rew = srcTyp === 'weryfikacja' ? rew + 1 : 1;
        const n2 = await ask('Weryfikacja poprawek', { value: base + ' – weryfikacja ' + rewTxt(rew) }); if (!n2) return; pname = n2;
      }
      dlg('<h3>Import paczki…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT"></p>');
    }
    if (j.szablon) {
      dlgClose();
      const n2 = await ask('Nowy przegląd z szablonu', { msg: rz.length + ' rzut(y) z szablonu „' + String(j.nazwa || '') + '”.', value: String(j.nazwa || 'Przegląd') + ' – ' + today() });
      if (!n2) return;
      pname = n2;
      dlg('<h3>Import szablonu…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT"></p>');
    }
    pid = uid();
    const ptype = asVer || srcTyp === 'weryfikacja' ? 'weryfikacja' : ALT.includes(srcTyp) ? srcTyp : 'usterki';
    const p = { id: pid, name: pname, type: ptype, rew: ptype === 'weryfikacja' ? rew : 0, baseName: base, created: Date.now(), updated: Date.now(), lastExport: j.szablon || asVer ? 0 : Date.now(),
      dane: j.dane && typeof j.dane === 'object' ? (j.szablon ? daneKopia({ dane: j.dane }, false) : Object.assign({}, j.dane)) : {} };
    if (asVer) p.dane = daneKopia({ dane: p.dane }, true);
    if (j.obiekt && zip.file(String(j.obiekt))) p.photoObj = await putBlob(new Blob([await zip.file(String(j.obiekt)).async('blob')], { type: 'image/jpeg' }));
    await put('projects', p);
    const map = {}; let k = 0;
    for (const r of rz) {
      k++; const b = await zip.file(String(r.plik)).async('blob');
      const pl = { id: uid(), projectId: pid, name: String(r.nazwa || 'Rzut ' + k), blobId: await putBlob(new Blob([b], { type: 'image/jpeg' })), w: num(r.w, 1000), h: num(r.h, 1000), order: k };
      await put('plans', pl); map[r.id] = pl.id;
      $('#pgT').textContent = 'Rzut ' + k + ' z ' + rz.length; $('#pg').style.width = (k / Math.max(1, rz.length + uw.length) * 100) + '%';
    }
    let n = 0, noFile = 0;
    for (const u of uw) {
      n++; $('#pg').style.width = ((rz.length + n) / Math.max(1, rz.length + uw.length) * 100) + '%'; $('#pgT').textContent = 'Usterka ' + n + ' z ' + uw.length;
      const ld = async fn => { if (!fn) return null; const zf = zip.file(String(fn)); if (!zf) { noFile++; return null; } return putBlob(new Blob([await zf.async('blob')], { type: 'image/jpeg' })); };
      const ph = await ld(u.zdjecie), ph2 = await ld(u.zdjecie2), phPo = await ld(u.zdjecie_po);
      let origin, status = STATS.includes(u.status) ? u.status : '', sdate = num(u.statusData, 0);
      if (ptype === 'weryfikacja') {
        if (asVer) { origin = 'baza'; if (!status || u.pochodzenie === 'nowa') status = 'Otwarta'; }
        else origin = u.pochodzenie === 'nowa' ? 'nowa' : 'baza';
      }
      await put('items', { id: uid(), exportUid: String(u.uid || uid()), projectId: pid, nr: num(u.nr, n), planId: u.rzut ? map[u.rzut] || null : null,
        x: clamp01(u.x), y: clamp01(u.y), inst: String(u.instalacja || ''), kat: KATS.includes(u.kategoria) ? u.kategoria : String(u.kategoria || ''), opis: String(u.opis || ''),
        photo: ph, photoOrig: null, photo2: ph2, photoPo: phPo, origin, status, statusDate: sdate, note: String(u.notatka || ''),
        f: ALT.includes(ptype) && u.pola && typeof u.pola === 'object' ? u.pola : undefined, created: Date.now(), updated: Date.now() });
    }
    const bf = zip.file('biblioteka.tsv'); if (bf) mergeLib(parseTsv(await bf.async('string')).slice(1));
    const inf = zip.file('instalacje.tsv');
    if (inf) { const l = parseTsv(await inf.async('string')).slice(1).map(r => (r[0] || '').trim()).filter(Boolean); if (l.length) { SET.inst = [...new Set(SET.inst.concat(l))]; saveSet(); } }
    dlgClose(); askPersist();
    if (j.szablon) { await openProject(pid); toast('Przegląd gotowy – rzuty wczytane z szablonu', 3500); return; }
    if (asVer) { await openProject(pid); toast('Weryfikacja gotowa – stuknij pinezkę, żeby zmienić status', 3500); return; }
    await renderHome(); toast('Zaimportowano: ' + p.name + (noFile ? ' (brak ' + noFile + ' zdjęć w paczce)' : ''), 4000);
  } catch (err) {
    if (pid) { try { await deleteProject(pid); } catch (e2) {} }
    dlgClose(); await info('Import nie powiódł się', err.message + (pid ? ' Częściowo wczytane dane zostały usunięte.' : ''));
  }
};
function mergeLib(rows) {
  let add = 0;
  for (const r of rows) {
    if (!r[0] || !r[3]) continue;
    const ex = SET.bibl.find(b => b.skrot.toLowerCase() === r[0].toLowerCase());
    if (ex) Object.assign(ex, { inst: r[1] || '', kat: r[2] || '', opis: r[3] }); else { SET.bibl.push({ skrot: r[0], inst: r[1] || '', kat: r[2] || '', opis: r[3] }); add++; }
  }
  saveSet(); return add;
}

// ===================================================================== biblioteka i instalacje z Excela
$('#bBibl').onclick = () => biblDialog();
function biblDialog() {
  dlg(`<h3>Biblioteka opisów</h3><p class="muted small">Hasła z opisami do szybkiego wstawiania. Pliki z Excela (przycisk „Eksportuj bibliotekę do aplikacji”: biblioteka.tsv i instalacje.tsv) wczytasz poniżej – można zaznaczyć oba naraz. Twoje nowe hasła trafiają do Excela razem z paczką.</p>
  <div class="lib" style="max-height:44vh">${SET.bibl.map((b, i) => `<div><b>${esc(b.skrot)}</b>${esc(b.opis)}<br><button class="dang sm" data-rm="${i}" style="margin-top:6px">Usuń</button></div>`).join('') || '<div class="muted">Pusta.</div>'}</div>
  <div class="row" style="margin-top:12px"><button class="grow" id="dImpLib">Wczytaj pliki z Excela (.tsv)</button><button id="dClose">Zamknij</button></div>`);
  $('#dClose').onclick = () => { dlgClose(); renderHome(); };
  $('#dImpLib').onclick = () => $('#fLib').click();
  $('#dlgIn').onclick = async e => { const r = e.target.closest('[data-rm]'); if (r && await confirmDlg('Usunąć hasło?', SET.bibl[+r.dataset.rm].skrot, 'Usuń')) { SET.bibl.splice(+r.dataset.rm, 1); saveSet(); biblDialog(); } };
}
$('#fLib').onchange = async e => {
  const files = [...e.target.files]; e.target.value = ''; if (!files.length) return;
  const msg = [];
  try {
    for (const f of files) {
      const rows = parseTsv(await f.text()); const h = (rows[0] && rows[0][0] || '').toLowerCase();
      if (h === 'instalacja') { const l = rows.slice(1).map(r => (r[0] || '').trim()).filter(Boolean); if (l.length) { SET.inst = [...new Set(l)]; saveSet(); msg.push('instalacje: ' + l.length); } }
      else { const add = mergeLib(rows.slice(/has/.test(h) ? 1 : 0)); msg.push('biblioteka: +' + add + ' nowych'); }
    }
    toast('Wczytano – ' + msg.join(', '), 3500); biblDialog();
  } catch (err) { await info('Nie udało się wczytać', err.message); }
};

// ===================================================================== start
window.addEventListener('DOMContentLoaded', async () => {
  try { db = await openDb(); } catch (e) { document.body.innerHTML = '<p style="padding:20px">Ta przeglądarka nie pozwala zapisywać danych (IndexedDB). Otwórz aplikację w Safari, a nie w trybie prywatnym.</p>'; return; }
  await renderHome();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(r => {
      r.onupdatefound = () => { const w = r.installing; if (w) w.onstatechange = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Dostępna nowa wersja aplikacji – zamknij i otwórz ją ponownie', 5000); }; };
    }).catch(() => {});
  }
});
