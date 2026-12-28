// Przegląd instalacji V6 – główna logika aplikacji + układy A/B/C i motyw Swiss / Dark CAD
'use strict';

// ===================================================================== stan i pomocniki statusów
let P = null, PLANS = [], ITEMS = [], curPlan = null, addMode = false, moveItem = null, editItem = null, selPin = null;
let prevView = 'vHome', splitTab = 'list';

const isVer = () => !!(P && (P.type === 'weryfikacja' || P.type === 'dokumentacja_ver'));
const isBase = it => isVer() && it.origin !== 'nowa';
const verStats = (t = P && P.type) => t === 'dokumentacja_ver' ? DOC_VER_STATS : STATS;
const verColMap = (t = P && P.type) => t === 'dokumentacja_ver' ? DOC_VER_COL : SCOL;
const verOpenStat = (t = P && P.type) => t === 'dokumentacja_ver' ? 'Nieuwzględniono' : 'Otwarta';
const verDoneStat = (t = P && P.type) => t === 'dokumentacja_ver' ? 'Uwzględniono' : 'Usunięta';
const statOf = (it, t = P && P.type) => (t === 'weryfikacja' || t === 'dokumentacja_ver') ? (it.origin === 'nowa' ? 'Nowa' : (it.status || verOpenStat(t))) : '';
const pinCls = it => { if (!isVer()) return katCls(it.kat); const s = statOf(it); return s === 'Nowa' ? 'sN' : 's' + (verStats().indexOf(s) + 1); };
const rewTxt = r => 'rew. ' + p2(num(r, 1));

let toastT;
function toast(t, ms = 2200) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), ms); }

// ===================================================================== ujednolicony zapis pozycji (brak wyścigu saveT / altT)
let saveT = null;
function cancelPendingSave() {
  if (saveT !== null) { clearTimeout(saveT); saveT = null; }
}
async function saveItem(it = editItem) {
  if (!it || !ITEMS.includes(it)) return;
  it.updated = Date.now();
  await put('items', it);
  await touch();
}
function scheduleSave(it, immediate = false) {
  cancelPendingSave();
  if (!it || !ITEMS.includes(it)) return;
  if (immediate) saveItem(it);
  else saveT = setTimeout(() => { saveT = null; saveItem(it); }, 400);
}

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
      <div class="row" style="margin-top:12px"><button class="grow soft" id="dClose">Anuluj</button></div>`);
    $('#dClose').onclick = () => { dlgClose(); res(null); };
    $('#dlgIn').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { dlgClose(); res(b.dataset.v); } };
  });
}

// ===================================================================== ustawienia, motyw (Swiss / Dark CAD) i przełącznik układów (A/B/C)
const SET_KEY = 'przeglad.ustawienia.v1';
let SET = { inst: DEF_INST.slice(), px: 1600, pin: 30, bibl: [], layout: 'auto', theme: 'light' };
try { const s = JSON.parse(localStorage.getItem(SET_KEY) || 'null'); if (s) SET = Object.assign(SET, s); } catch (e) {}
function saveSet() { try { localStorage.setItem(SET_KEY, JSON.stringify(SET)); } catch (e) { toast('Nie udało się zapisać ustawień'); } }
const applyPin = () => document.documentElement.style.setProperty('--pin', num(SET.pin, 30) + 'px');
applyPin();

const ICO_MOON = '<path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>';
const ICO_SUN = '<circle cx="12" cy="12" r="5"/><path d="M12 1v2m0 18v2M4.22 4.22l1.42 1.42m12.72 12.72l1.42 1.42M1 12h2m18 0h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>';

function applyTheme() {
  const th = SET.theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = th;
  const mt = $('#metaTheme');
  if (mt) mt.setAttribute('content', th === 'dark' ? '#18202C' : '#FFFFFF');
  if ($('#icoTheme')) $('#icoTheme').innerHTML = th === 'dark' ? ICO_SUN : ICO_MOON;
  document.querySelectorAll('#themePicker button').forEach(b => b.classList.toggle('on', b.dataset.th === th));
}

function effectiveLayout() {
  const l = SET.layout || 'auto';
  if (l === 'a' || l === 'b' || l === 'c') return l;
  return window.innerWidth >= 840 ? 'b' : 'a';
}

function applyLayout() {
  const eff = effectiveLayout();
  document.body.dataset.layoutEff = eff;
  const labels = { a: 'A · Kciuk', b: 'B · Split-View', c: 'C · Szybki Teren' };
  const pill = $('#bLayQuick');
  if (pill) pill.textContent = 'Układ: ' + (SET.layout === 'auto' ? 'Auto (' + labels[eff].split(' · ')[1] + ')' : labels[eff]) + ' ▾';
  document.querySelectorAll('#layPicker button').forEach(b => b.classList.toggle('on', b.dataset.lay === (SET.layout || 'auto')));
  if (P && $('#vPlan').classList.contains('on')) {
    syncLayoutPlanControls();
    if (curPlan) setTimeout(() => fitZoom(), 20);
  }
}

applyTheme();
applyLayout();

$('#bTheme').onclick = () => {
  SET.theme = SET.theme === 'dark' ? 'light' : 'dark';
  saveSet();
  applyTheme();
  toast(SET.theme === 'dark' ? 'Tryb ciemny (Dark CAD)' : 'Tryb jasny (Swiss Pro)');
};
$('#themePicker').onclick = e => {
  const b = e.target.closest('[data-th]'); if (!b) return;
  SET.theme = b.dataset.th;
  saveSet();
  applyTheme();
};
$('#layPicker').onclick = e => {
  const b = e.target.closest('[data-lay]'); if (!b) return;
  SET.layout = b.dataset.lay;
  saveSet();
  applyLayout();
  toast('Zmieniono układ na: ' + b.querySelector('b').textContent);
};
if ($('#bLayQuick')) $('#bLayQuick').onclick = () => openSettings();

// ===================================================================== widoki i nawigacja
function activeViewId() {
  const v = document.querySelector('.view.on');
  return v ? v.id : 'vHome';
}
function show(v) {
  document.querySelectorAll('.view').forEach(e => e.classList.toggle('on', e.id === v));
  document.body.classList.toggle('on-home', v === 'vHome');
  if ($('#homeFabMenu')) $('#homeFabMenu').hidden = true;
  $('#bBack').hidden = v === 'vHome';
  $('#bMenu').hidden = v !== 'vPlan';
  $('#bHdrExport').hidden = !(v === 'vPlan' || v === 'vList');
  if ($('#vBadge')) $('#vBadge').hidden = v !== 'vHome';
  if ($('#bInfo')) $('#bInfo').hidden = v !== 'vHome';
  if ($('#bGear')) $('#bGear').hidden = v === 'vSet';
  if (v === 'vHome') $('#title').textContent = 'Przegląd';
  if (v === 'vSet') $('#title').textContent = 'Ustawienia i układ';
}
function openSettings() {
  const cur = activeViewId();
  if (cur !== 'vSet') prevView = cur;
  $('#sInst').value = SET.inst.join('\n');
  $('#sPx').value = SET.px;
  $('#sPin').value = String(SET.pin);
  if ($('#sDefKat')) $('#sDefKat').value = SET.defKat || '';
  if ($('#sDefNorm')) $('#sDefNorm').value = SET.defNorm === 'on' ? 'on' : 'off';
  if ($('#sAutoCam')) $('#sAutoCam').checked = !!SET.autoCam;
  if (typeof cloudCfg === 'function') {
    const c = cloudCfg();
    if ($('#sCloudUrl')) $('#sCloudUrl').value = c.url || '';
    if ($('#sCloudTok')) $('#sCloudTok').value = c.token || '';
    if ($('#sCloudAuto')) $('#sCloudAuto').checked = c.auto !== false;
    if ($('#cloudStat')) {
      $('#cloudStat').textContent = cloudConfigured() ? 'Skonfigurowano – kliknij „Zapisz i testuj”, aby sprawdzić połączenie.' : '';
      $('#cloudStat').style.color = 'var(--mut)';
    }
  }
  $('#biblCnt').textContent = SET.bibl.length;
  applyTheme();
  applyLayout();
  storeInfo();
  show('vSet');
}
$('#bGear').onclick = () => openSettings();
$('#tabSet').onclick = () => openSettings();
$('#tabHome').onclick = () => { if (activeViewId() !== 'vHome') show('vHome'); };
$('#tabImport').onclick = () => $('#fZip').click();
$('#tabBibl').onclick = () => biblDialog();

$('#bBack').onclick = () => {
  const cur = activeViewId();
  if (cur === 'vSet') {
    const back = prevView && (prevView === 'vHome' || P) ? prevView : 'vHome';
    if (back === 'vPlan' && P) { $('#title').textContent = P.name; showPlan(); }
    else if (back === 'vList' && P) { $('#title').textContent = P.name; show('vList'); renderList(); }
    else { renderHome(); show('vHome'); }
    return;
  }
  if (cur === 'vList' && P) { showPlan(); return; }
  P = null; PLANS = []; ITEMS = []; curPlan = null; $('#planImg').removeAttribute('src'); revokeAll();
  renderHome(); show('vHome');
};
$('#title').onclick = async () => {
  if (!P || activeViewId() === 'vSet' || activeViewId() === 'vHome') return;
  const n = await ask('Nazwa przeglądu', { value: P.name });
  if (n) { P.name = n; await touch(); $('#title').textContent = P.name; }
};

// ===================================================================== ekran główny + szybki start
async function quickStart(kind) {
  if ($('#homeFabMenu')) $('#homeFabMenu').hidden = true;
  if (kind === 'import') { $('#fZip').click(); return; }
  const curFold = activeFolder && activeFolder !== '__none__' ? activeFolder : '';
  if (kind === 'usterki') {
    const name = await ask('Nowy przegląd', { msg: 'Nazwa, np. obiekt i data:', value: 'Przegląd ' + today() });
    if (!name) return;
    const p = { id: uid(), name, type: 'usterki', folderId: curFold, created: Date.now(), updated: Date.now(), lastExport: 0 };
    await put('projects', p); await askPersist(); openProject(p.id);
    return;
  }
  if (kind === 'dokumentacja') {
    const name = await ask('Weryfikacja dokumentacji projektowej', { msg: 'Nazwa projektu / obiektu:', value: 'Weryfikacja projektu ' + today() });
    if (!name) return;
    const p = { id: uid(), name, type: 'dokumentacja', folderId: curFold, created: Date.now(), updated: Date.now(), lastExport: 0, dane: {} };
    await put('projects', p); await askPersist(); openProject(p.id);
    return;
  }
  if (ALT_OTHER.includes(kind)) {
    const name = await ask(MODES[kind].nazwa, { msg: 'Nazwa, np. obiekt i data:', value: { odbior: 'Odbiór końcowy', zanikajace: 'Roboty zanikające', pomiary: 'Pomiary', wizja: 'Wizja lokalna' }[kind] + ' ' + today() });
    if (!name) return;
    const p = { id: uid(), name, type: kind, folderId: curFold, created: Date.now(), updated: Date.now(), lastExport: 0, dane: {} };
    await put('projects', p); await askPersist(); openProject(p.id);
  }
}

$('#bNewProj').onclick = () => quickStart('usterki');
$('#bNewDoc').onclick = () => quickStart('dokumentacja');
$('#bNewOther').onclick = async () => {
  const t = await choose('Nowy – inny rodzaj', 'Zwykły przegląd usterek i weryfikację projektu zakładasz przyciskami u góry.', ALT_OTHER.map(k => [k, MODES[k].nazwa, MODES[k].opis]));
  if (t) quickStart(t);
};
$('#modeStrip').onclick = e => { const b = e.target.closest('[data-quick]'); if (b) quickStart(b.dataset.quick); };
$('#homeFabMenu').onclick = e => { const b = e.target.closest('[data-quick]'); if (b) quickStart(b.dataset.quick); };
$('#bHomeFab').onclick = e => { e.stopPropagation(); $('#homeFabMenu').hidden = !$('#homeFabMenu').hidden; };
document.addEventListener('click', e => {
  if ($('#homeFabMenu') && !$('#homeFabMenu').hidden && !e.target.closest('#homeFabWrap')) $('#homeFabMenu').hidden = true;
});

const PROJ_STRIPE = {
  usterki: '#1D4ED8',
  weryfikacja: '#7C3AED',
  dokumentacja: '#047857',
  dokumentacja_ver: '#7C3AED',
  odbior: '#166534',
  pomiary: '#0284C7',
  zanikajace: '#15803D',
  wizja: '#D97706'
};

let activeFolder = ''; // '' = wszystkie, '__none__' = bez katalogu, albo id katalogu
function getFolders() {
  if (!Array.isArray(SET.folders)) SET.folders = [];
  return SET.folders;
}
function folderNameById(fid) {
  if (!fid) return '';
  const f = getFolders().find(x => x.id === fid);
  return f ? f.name : '';
}
async function createFolderDialog(autoSelect = true) {
  const name = await ask('Nowy katalog', { msg: 'Nazwa katalogu (np. nazwa inwestycji, budowy albo „Archiwum”):', placeholder: 'np. Biurowiec Centrum' });
  if (!name || !name.trim()) return null;
  const f = { id: 'f_' + uid(), name: name.trim() };
  getFolders().push(f);
  saveSet();
  if (autoSelect) activeFolder = f.id;
  await renderHome();
  toast('Utworzono katalog „' + f.name + '”');
  return f;
}
async function manageFolderDialog(fid) {
  const f = getFolders().find(x => x.id === fid);
  if (!f) return;
  const act = await choose('Katalog: ' + f.name, 'Usunięcie katalogu nie usuwa przeglądów — trafią z powrotem do „Bez katalogu”.', [
    ['ren', 'Zmień nazwę katalogu', ''],
    ['del', 'Usuń katalog', 'przeglądy zostaną zachowane']
  ]);
  if (act === 'ren') {
    const nn = await ask('Nowa nazwa katalogu', { value: f.name });
    if (nn && nn.trim()) { f.name = nn.trim(); saveSet(); renderHome(); toast('Zmieniono nazwę katalogu'); }
  } else if (act === 'del') {
    if (!await confirmDlg('Usunąć katalog „' + f.name + '”?', 'Przeglądy z tego katalogu NIE zostaną usunięte – pozostaną na liście jako „Bez katalogu”.', 'Usuń katalog')) return;
    SET.folders = getFolders().filter(x => x.id !== fid);
    saveSet();
    const ps = await all('projects');
    for (const p of ps) if (p.folderId === fid) { p.folderId = ''; await put('projects', p); }
    if (activeFolder === fid) activeFolder = '';
    await renderHome();
    toast('Usunięto katalog');
  }
}
async function moveProjectToFolder(pid) {
  const p = await get('projects', pid); if (!p) return;
  const folds = getFolders();
  const opts = [['', 'Bez katalogu', 'widoczny na głównej liście']];
  for (const f of folds) opts.push([f.id, '📁 ' + f.name, p.folderId === f.id ? 'obecny katalog' : '']);
  opts.push(['__new__', '+ Utwórz nowy katalog i przenieś…', '']);
  const sel = await choose('Przenieś do katalogu', p.name, opts);
  if (sel == null) return;
  let targetId = sel;
  if (sel === '__new__') {
    const nf = await createFolderDialog(false);
    if (!nf) return;
    targetId = nf.id;
  }
  p.folderId = targetId;
  p.updated = Date.now();
  await put('projects', p);
  await renderHome();
  toast(targetId ? 'Przeniesiono do: ' + folderNameById(targetId) : 'Przeniesiono do „Bez katalogu”');
}

async function renderHome() {
  const psAll = (await all('projects')).sort((a, b) => b.updated - a.updated);
  const folds = getFolders();
  const foldIds = new Set(folds.map(f => f.id));
  if (activeFolder && activeFolder !== '__none__' && !foldIds.has(activeFolder)) activeFolder = '';

  // pasek katalogów
  const fbar = $('#folderBar');
  if (fbar) {
    const cntByF = {}; let uncat = 0;
    for (const p of psAll) {
      if (p.folderId && foldIds.has(p.folderId)) cntByF[p.folderId] = (cntByF[p.folderId] || 0) + 1;
      else uncat++;
    }
    const btns = [`<button class="${activeFolder === '' ? 'on' : ''}" data-fid="">Wszystkie (${psAll.length})</button>`];
    for (const f of folds) {
      btns.push(`<button class="${activeFolder === f.id ? 'on' : ''}" data-fid="${esc(f.id)}">📁 ${esc(f.name)} (${cntByF[f.id] || 0})</button>`);
    }
    if (folds.length && uncat > 0) {
      btns.push(`<button class="${activeFolder === '__none__' ? 'on' : ''}" data-fid="__none__">Bez katalogu (${uncat})</button>`);
    }
    btns.push(`<button class="f-add" data-fact="new">+ Katalog</button>`);
    if (activeFolder && activeFolder !== '__none__') {
      btns.push(`<button class="f-edit" data-fact="edit" title="Zmień nazwę lub usuń katalog">✏️</button>`);
    }
    fbar.innerHTML = btns.join('');
    fbar.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.fact === 'new') { createFolderDialog(true); return; }
      if (b.dataset.fact === 'edit') { manageFolderDialog(activeFolder); return; }
      if (b.dataset.fid !== undefined) { activeFolder = b.dataset.fid; renderHome(); }
    };
  }

  const ps = activeFolder === ''
    ? psAll
    : activeFolder === '__none__'
      ? psAll.filter(p => !p.folderId || !foldIds.has(p.folderId))
      : psAll.filter(p => p.folderId === activeFolder);

  const el = $('#projList');
  if (!ps.length) {
    el.innerHTML = activeFolder
      ? `<div class="card empty" style="grid-column:1/-1">Katalog „${esc(activeFolder === '__none__' ? 'Bez katalogu' : folderNameById(activeFolder))}” jest pusty.<br>Utwórz nowy przegląd albo użyj <b>⋯ → Przenieś do katalogu</b> na istniejącym raporcie.</div>`
      : '<div class="card empty" style="grid-column:1/-1">Nie masz jeszcze żadnego przeglądu.<br>Utwórz nowy albo zaimportuj paczkę ZIP.</div>';
  } else {
    const allItems = await all('items');
    const counts = {}, doneCounts = {}, baseCounts = {};
    for (const it of allItems) {
      counts[it.projectId] = (counts[it.projectId] || 0) + 1;
      if (it.origin !== 'nowa') {
        baseCounts[it.projectId] = (baseCounts[it.projectId] || 0) + 1;
        if (it.status === 'Usunięta' || it.status === 'Uwzględniono') doneCounts[it.projectId] = (doneCounts[it.projectId] || 0) + 1;
      }
    }
    el.innerHTML = ps.map(p => {
      const stale = !p.lastExport || p.lastExport < p.updated;
      const md = modeOf(p.type);
      const stripe = PROJ_STRIPE[p.type] || '#1D4ED8';
      const fName = activeFolder === '' ? folderNameById(p.folderId) : '';
      const fBadge = fName ? `<span class="badge fold">📁 ${esc(fName)}</span>` : '';
      const hasCloud = typeof cloudConfigured === 'function' && cloudConfigured();
      const statusBadge = hasCloud && typeof localCloudBadgeHtml === 'function'
        ? localCloudBadgeHtml(p)
        : `<span class="badge ${stale ? 'warn' : ''}">${p.lastExport ? (stale ? 'zmiany po eksporcie' : 'wyeksportowano') : 'bez eksportu'}</span>`;
      const typ = p.type === 'weryfikacja' ? `<span class="badge ver">Weryfikacja ${esc(rewTxt(p.rew))}</span>`
        : p.type === 'dokumentacja_ver' ? `<span class="badge docv">Weryfikacja projektu ${esc(rewTxt(p.rew))}</span>`
        : md.badge ? `<span class="badge" style="background:${md.badge[1]};color:${md.badge[2]}">${esc(md.badge[0])}</span>` : '';
      let progBar = '';
      if ((p.type === 'weryfikacja' || p.type === 'dokumentacja_ver') && baseCounts[p.id]) {
        const done = doneCounts[p.id] || 0, tot = baseCounts[p.id], pct = Math.round(done / tot * 100);
        progBar = `<div class="pbar" title="${done} z ${tot} (${pct}%)"><i style="width:${pct}%"></i></div>
          <div class="muted small" style="margin-top:4px;font-weight:600;color:var(--ok)">${done} / ${tot} ${p.type === 'dokumentacja_ver' ? 'uwzględniono' : 'usunięto'} (${pct}%)</div>`;
      }
      return `<div class="card proj" style="--stripe:${stripe}"><div class="grow" data-open="${esc(p.id)}"><b>${esc(p.name)}</b>
      <span class="muted">${counts[p.id] || 0} ${esc(md.items)} · ${esc(fmtDate(p.updated))}</span>
      <div class="proj-meta">${typ}${fBadge}${statusBadge}</div>
      ${progBar}</div>
      <button class="sm soft" data-menu="${esc(p.id)}" aria-label="Więcej" style="font-size:18px;min-width:38px">⋯</button></div>`;
    }).join('');
  }
  if (typeof renderCloudSection === 'function') renderCloudSection(psAll);
  applyLayout();
}

async function storeInfo() {
  let t = '';
  try {
    if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); t += 'Zajęte miejsce: ' + (e.usage / 1048576).toFixed(1) + ' MB. '; }
    if (navigator.storage && navigator.storage.persisted) { const p = await navigator.storage.persisted(); t += p ? 'Pamięć trwała: włączona.' : 'Pamięć trwała: wyłączona (dodaj aplikację do ekranu początkowego).'; }
  } catch (e) {}
  if ($('#storeInfo')) $('#storeInfo').textContent = t;
}
$('#projList').onclick = async e => {
  const o = e.target.closest('[data-open]'), m = e.target.closest('[data-menu]');
  if (m) { projMenu(m.dataset.menu); return; }
  if (o) openProject(o.dataset.open);
};
async function projMenu(pid) {
  const p = await get('projects', pid); if (!p) return;
  const n = (await byProj('items', pid)).length;
  const fCur = folderNameById(p.folderId);
  const canCloud = typeof cloudConfigured === 'function' && cloudConfigured();
  dlg(`<h3>${esc(p.name)}</h3><div class="menu">
    ${canCloud ? `<button data-a="cloud">☁️ Wyślij na Dysk Google<span class="muted small">${p.cloudFileId ? 'zaktualizuj wersję w chmurze' : 'udostępnij na pozostałych urządzeniach'}</span></button>` : ''}
    <button data-a="fold">📁 Przenieś do katalogu…<span class="muted small">${fCur ? 'obecnie: ' + esc(fCur) : 'obecnie: Bez katalogu'}</span></button>
    <button data-a="ren">Zmień nazwę</button>
    <button data-a="copy">Nowy przegląd z tych rzutów<span class="muted small">bez ${esc(modeOf(p.type).items)} – kolejna wizyta na obiekcie</span></button>
    ${n && (p.type === 'odbior' || !ALT_OTHER.includes(p.type)) ? `<button data-a="ver">${isDoc(p.type) ? 'Weryfikuj nową rewizję projektu' : 'Weryfikuj poprawki'}<span class="muted small">${isDoc(p.type) ? 'sprawdź ' + n + ' uwag po rewizji, podmień arkusze PDF, dodaj nowe uwagi' : p.type === 'odbior' ? 'sprawdź usunięcie uwag po odbiorze końcowym (pozycje OK przechodzą jako zamknięte)' : 'sprawdź usunięcie ' + n + ' usterek: statusy, zdjęcie PO, notatka'}</span></button>` : ''}
    <button data-a="del" class="dang">Usuń przegląd</button></div>
    <div class="row" style="margin-top:12px"><button class="grow soft" id="dClose">Zamknij</button></div>`);
  $('#dClose').onclick = dlgClose;
  $('#dlgIn').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; dlgClose();
    if (a === 'cloud' && typeof cloudUploadProject === 'function') { cloudUploadProject(pid, false); return; }
    if (a === 'fold') { moveProjectToFolder(pid); return; }
    if (a === 'ren') { const nn = await ask('Nazwa przeglądu', { value: p.name }); if (nn) { p.name = nn; p.updated = Date.now(); await put('projects', p); renderHome(); } }
    if (a === 'copy') copyFromPlans(pid);
    if (a === 'ver') makeVerification(pid);
    if (a === 'del') {
      if (!await confirmDlg('Usunąć przegląd?', '„' + p.name + '” razem ze zdjęciami i rzutami. Tej operacji nie można cofnąć – jeśli nie masz eksportu, najpierw go zrób.', 'Usuń')) return;
      await deleteProject(p.id); renderHome(); toast('Usunięto przegląd');
    }
  };
}

async function makeVerification(srcId) {
  const src = await get('projects', srcId); if (!src) return;
  const pls = (await byProj('plans', srcId)).sort((a, b) => a.order - b.order);
  const its = (await byProj('items', srcId)).sort((a, b) => a.nr - b.nr);
  const docMode = isDoc(src.type);
  const targetType = docMode ? 'dokumentacja_ver' : 'weryfikacja';
  const rew = isAnyVer(src.type) ? num(src.rew, 1) + 1 : 1;
  const base = String(src.baseName || src.name.replace(/\s*\(import\)$/, '').replace(/\s*–\s*(?:weryfikacja|rewizja)\s+rew\. \d+$/i, ''));
  const name = await ask(docMode ? 'Weryfikacja nowej rewizji projektu' : 'Weryfikacja poprawek', {
    msg: its.length + (docMode ? ' uwag z „' + src.name + '”. W menu „Arkusze” możesz podmienić podkłady PDF na nową rewizję i odhaczyć poprawki.' : ' usterek z „' + src.name + '”. Na rzucie zobaczysz stare pinezki – stuknij i zmień status.'),
    value: base + ' – weryfikacja ' + rewTxt(rew)
  });
  if (!name) return;
  const p = { id: uid(), name, type: targetType, folderId: src.folderId || '', rew, baseName: base, created: Date.now(), updated: Date.now(), lastExport: 0, dane: daneKopia(src, true, docMode) };
  dlg('<h3>Przygotowanie weryfikacji…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT"></p>');
  try {
    p.photoObj = await kopiujBlob(src.photoObj);
    await put('projects', p);
    const map = {}; let k = 0; const tot = Math.max(1, pls.length + its.length);
    for (const pl of pls) {
      k++; const b = await getBlob(pl.blobId); if (!b) throw new Error('uszkodzony arkusz „' + pl.name + '”');
      const prevId = pl.prevBlobId ? await kopiujBlob(pl.prevBlobId) : null;
      const np = { id: uid(), projectId: p.id, name: pl.name, blobId: await putBlob(b), prevBlobId: prevId, w: pl.w, h: pl.h, order: pl.order };
      await put('plans', np); map[pl.id] = np.id; $('#pg').style.width = (k / tot * 100) + '%';
    }
    const defSt = verOpenStat(targetType);
    const odbSrc = src.type === 'odbior';
    for (const it of its) {
      k++; $('#pgT').textContent = (docMode ? 'Uwaga ' : 'Usterka ') + num(it.nr, 0); $('#pg').style.width = (k / tot * 100) + '%';
      const odbOk = odbSrc && it.f && it.f.wynik === 'Odebrano';
      const instVal = odbSrc ? [it.f && it.f.element, it.inst].filter(Boolean).join(' – ') : it.inst;
      const n = Object.assign({}, it, { id: uid(), projectId: p.id, planId: it.planId ? map[it.planId] || null : null, exportUid: it.exportUid || it.id,
        inst: instVal || '',
        f: it.f ? JSON.parse(JSON.stringify(it.f)) : undefined,
        origin: 'baza',
        status: odbOk ? 'Usunięta' : (it.origin === 'nowa' || !it.status ? defSt : it.status),
        statusDate: odbOk ? (it.f.resData || Date.now()) : (it.statusDate || 0),
        note: odbOk ? (it.note || 'Odebrano bez uwag podczas odbioru końcowego') : (it.note || ''),
        created: Date.now(), updated: Date.now() });
      for (const f of ITEM_BLOBS) { n[f] = null; if (it[f]) { const b = await getBlob(it[f]); if (b) n[f] = await putBlob(b); } }
      await put('items', n);
    }
  } catch (err) {
    try { await deleteProject(p.id); } catch (e2) {}
    dlgClose(); await info('Nie udało się przygotować weryfikacji', err.message); return;
  }
  dlgClose(); askPersist(); await openProject(p.id); toast(docMode ? 'Weryfikacja rewizji gotowa – w „Arkusze” możesz podmienić PDF na nową rewizję' : 'Weryfikacja gotowa – stuknij pinezkę, żeby zmienić status', 4000);
}

async function copyFromPlans(srcId) {
  const src = await get('projects', srcId); if (!src) return;
  const pls = (await byProj('plans', srcId)).sort((a, b) => a.order - b.order);
  if (!pls.length) { await info('Brak rzutów', 'Ten przegląd nie ma rzutów do skopiowania.'); return; }
  const name = await ask('Nowy przegląd z rzutów', { msg: pls.length + ' rzut(y) z „' + src.name + '”. Usterki nie są kopiowane.', value: src.name.replace(/\s*\(import\)$/, '') + ' – ' + today() });
  if (!name) return;
  const p = { id: uid(), name, type: src.type === 'weryfikacja' ? 'usterki' : src.type === 'dokumentacja_ver' ? 'dokumentacja' : (src.type || 'usterki'), folderId: src.folderId || '', created: Date.now(), updated: Date.now(), lastExport: 0, dane: daneKopia(src, false, isDoc(src.type)) };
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

function daneKopia(src, ver, docMode = false) {
  const d = Object.assign({}, src.dane || {});
  delete d.dDataPrz; delete d.dDataWyd; delete d.dNazwa;
  if (!ver) { delete d.dRew; delete d.dUczestnicy; delete d.dWerdykt; delete d.dUwagiOgolne; delete d.dDataWpl; }
  else if (docMode) { delete d.dWerdykt; delete d.dDataWpl; delete d.dRewProj; }
  return d;
}

async function deleteProject(pid) {
  for (const it of await byProj('items', pid)) {
    for (const f of ITEM_BLOBS) await delBlob(it[f]);
    if (typeof rdBlobIds === 'function') for (const bid of rdBlobIds(it)) await delBlob(bid);
    await del('items', it.id);
  }
  for (const pl of await byProj('plans', pid)) { await delBlob(pl.blobId); if (pl.prevBlobId) await delBlob(pl.prevBlobId); await del('plans', pl.id); }
  const pr = await get('projects', pid); if (pr && pr.photoObj) await delBlob(pr.photoObj);
  await del('projects', pid);
}

$('#bInstDef').onclick = () => { $('#sInst').value = DEF_INST.join('\n'); };
if ($('#bSaveParams')) $('#bSaveParams').onclick = () => {
  const px = parseInt($('#sPx').value, 10); SET.px = px >= 800 && px <= 4000 ? px : 1600;
  SET.pin = num($('#sPin').value, 30); applyPin();
  SET.defKat = $('#sDefKat') ? $('#sDefKat').value : '';
  SET.defNorm = ($('#sDefNorm') && $('#sDefNorm').value === 'on') ? 'on' : 'off';
  SET.autoCam = $('#sAutoCam') ? !!$('#sAutoCam').checked : false;
  saveSet(); toast('Zapisano parametry zdjęć i zachowania');
};
if ($('#bSaveInst')) $('#bSaveInst').onclick = () => {
  const l = [...new Set($('#sInst').value.split('\n').map(s => s.trim()).filter(Boolean))];
  SET.inst = l.length ? l : DEF_INST.slice();
  saveSet(); toast('Zapisano listę instalacji (' + SET.inst.length + ')');
};
if ($('#bCloudSave')) $('#bCloudSave').onclick = () => {
  const c = cloudCfg();
  c.url = ($('#sCloudUrl') ? $('#sCloudUrl').value.trim() : '');
  c.token = ($('#sCloudTok') ? $('#sCloudTok').value.trim() : '');
  c.auto = $('#sCloudAuto') ? !!$('#sCloudAuto').checked : true;
  saveSet();
  if (!c.url && !c.token) {
    if ($('#cloudStat')) { $('#cloudStat').textContent = 'Wyłączono synchronizację z Dyskiem Google.'; $('#cloudStat').style.color = 'var(--mut)'; }
    toast('Wyłączono synchronizację z chmurą');
    return;
  }
  if (typeof cloudTestConnection === 'function') cloudTestConnection();
};
if ($('#bCloudMirrorSet')) $('#bCloudMirrorSet').onclick = () => { if (typeof cloudMirrorSync === 'function') cloudMirrorSync(); };
if ($('#bCloudSyncLib')) $('#bCloudSyncLib').onclick = () => { if (typeof cloudSyncLibraryAndFolders === 'function') cloudSyncLibraryAndFolders(); };
if ($('#bCloudHelp')) $('#bCloudHelp').onclick = () => { if (typeof showCloudHelpDialog === 'function') showCloudHelpDialog(); };
$('#bBackupAll').onclick = () => exportFullBackup();
$('#bRestoreAll').onclick = () => $('#fBackup').click();
$('#fBackup').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await importFullBackup(f); };

// ===================================================================== projekt
async function openProject(id) {
  P = await get('projects', id); if (!P) return;
  PLANS = (await byProj('plans', id)).sort((a, b) => a.order - b.order);
  ITEMS = (await byProj('items', id)).sort((a, b) => a.nr - b.nr);
  curPlan = PLANS[0] || null;
  showOldRev = false;
  $('#aDrawer').classList.remove('open');
  $('#title').textContent = P.name;
  showPlan();
}
async function touch() { if (!P) return; P.updated = Date.now(); await put('projects', P); }
function hint(text) { $('#addHintT').textContent = text; $('#addHint').hidden = !text; }
function showPlan(keepMove) {
  show('vPlan');
  if (keepMove) { addMode = false; syncAddButtons(); } else setAdd(false);
  return renderPlan();
}

// ===================================================================== rzut: wyświetlanie, zoom oraz kontrolki układów A / B / C
let zoom = 1, baseW = 0, lastPinch = 0;

function syncAddButtons() {
  const lbl = mode().add.replace(/^\+\s*/, '');
  $('#bAdd').classList.toggle('on', addMode);
  if ($('#bAddTxt')) $('#bAddTxt').textContent = addMode ? 'Dodawanie: WŁ.' : lbl;
  const fab = $('#bPlanFab');
  if (fab) { fab.classList.toggle('on', addMode); fab.textContent = addMode ? '×' : '+'; }
  // Układ B CAD dock
  const doc = isDoc();
  $('#cadCloud').hidden = !doc;
  $('#cadRect').hidden = !doc;
  $('#cadGen').hidden = !doc;
  $('#cadPinTxt').textContent = doc ? 'Pinezka' : lbl;
  $('#cadView').classList.toggle('on', !addMode);
  $('#cadPin').classList.toggle('on', addMode && (!doc || docTool === 'pin'));
  $('#cadCloud').classList.toggle('on', addMode && doc && docTool === 'cloud');
  $('#cadRect').classList.toggle('on', addMode && doc && docTool === 'rect');
}

function syncLayoutPlanControls() {
  if (!P) return;
  const n = ITEMS.length;
  $('#cnt').textContent = n;
  $('#aCnt').textContent = n;
  $('#spCnt').textContent = n;
  $('#cadCnt').textContent = n;
  $('#spPlCnt').textContent = PLANS.length;
  $('#bAddGen').hidden = !isDoc();
  $('#spAi').hidden = P.type === 'pomiary';
  $('#spNoPlan').textContent = isDoc() ? '+ Ogólna' : '+ Bez rzutu';
  syncAddButtons();

  // Układ A: pasek arkusza w szufladzie
  const idx = curPlan ? PLANS.indexOf(curPlan) : -1;
  $('#aPlanName').textContent = curPlan ? curPlan.name : (isDoc() ? 'Brak arkuszy' : 'Brak rzutów');
  $('#aPrevPlan').disabled = idx <= 0;
  $('#aNextPlan').disabled = idx < 0 || idx >= PLANS.length - 1;
  if ($('#aDrawer').classList.contains('open')) renderADrawerList();

  // Układ B: panel boczny Split-View
  if (effectiveLayout() === 'b' && window.innerWidth >= 840) renderSplitSide();

  // Układ C: zakładki kondygnacji / arkuszy u dołu
  const st = $('#sheetTabs');
  if (st) {
    st.innerHTML = PLANS.map(pl =>
      `<button class="${curPlan && curPlan.id === pl.id ? 'on' : ''}" data-sw="${esc(pl.id)}">${esc(pl.name)}</button>`
    ).join('') + `<button class="soft" data-sw="__add">+ ${isDoc() ? 'PDF' : 'Rzut'}</button>`;
  }
}

async function renderPlan() {
  $('#bMenu').textContent = (curPlan ? curPlan.name : (isDoc() ? 'Arkusze' : 'Rzuty')) + ' ▾';
  $('#noPlanT').textContent = isDoc() ? 'Brak arkuszy / plików PDF w tym projekcie' : 'Brak rzutów w tym przeglądzie';
  $('#noPlanM').textContent = isDoc() ? 'Dodaj rzuty, schematy i opis techniczny (możesz zaznaczyć wiele plików PDF naraz). Raport wydrukuje tylko strony z uwagami.' : 'Dodaj rzut kondygnacji z PDF projektu (każda strona = osobny rzut) albo ze zdjęcia/obrazu.';
  $('#bAddPlan2').innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>' + (isDoc() ? 'Dodaj PDF-y / arkusze' : 'Dodaj rzut (PDF lub obraz)');
  $('#noPlanS').textContent = isDoc() ? 'Uwagi ogólne (brakujące rysunki, obliczenia itp.) dodasz przyciskiem „+ Ogólna”.' : 'Możesz też dodawać usterki bez rzutu – przycisk „+ Bez rzutu” na liście.';

  const has = !!curPlan;
  $('#noPlan').hidden = has; $('#stage').hidden = !has; $('#zoomBox').hidden = !has;
  syncRevBar();
  syncLayoutPlanControls();
  if (!has) { if ($('#annSvg')) $('#annSvg').innerHTML = ''; return; }
  const img = $('#planImg');
  const blobId = (showOldRev && curPlan.prevBlobId) ? curPlan.prevBlobId : curPlan.blobId;
  const src = await blobUrl(blobId);
  if (img.getAttribute('src') !== src) { img.src = src; }
  fitZoom();
  renderPins();
}

// ---- Układ A: zdarzenia szuflady i FAB
$('#bPlanFab').onclick = () => $('#bAdd').click();
$('#aPlanName').onclick = () => plansDialog();
$('#aPrevPlan').onclick = () => { const i = PLANS.indexOf(curPlan); if (i > 0) { curPlan = PLANS[i - 1]; showOldRev = false; renderPlan(); } };
$('#aNextPlan').onclick = () => { const i = PLANS.indexOf(curPlan); if (i >= 0 && i < PLANS.length - 1) { curPlan = PLANS[i + 1]; showOldRev = false; renderPlan(); } };
function toggleADrawer() {
  const d = $('#aDrawer');
  const open = !d.classList.contains('open');
  d.classList.toggle('open', open);
  $('#aToggleList').innerHTML = `Lista (<span id="aCnt">${ITEMS.length}</span>) ${open ? '▾' : '▴'}`;
  if (open) renderADrawerList();
}
$('#aHandle').onclick = toggleADrawer;
$('#aToggleList').onclick = toggleADrawer;
$('#aFullList').onclick = () => { $('#aDrawer').classList.remove('open'); $('#bToList').click(); };

async function renderCompactItemsInto(container) {
  if (!ITEMS.length) {
    container.innerHTML = `<p class="muted small" style="text-align:center;padding:18px 8px">Brak pozycji. Kliknij <b>+</b>, aby dodać pierwszą.</p>`;
    return;
  }
  // najpierw pozycje z aktywnego arkusza, potem pozostałe
  const sorted = ITEMS.slice().sort((a, b) => {
    const am = curPlan && a.planId === curPlan.id ? 0 : 1;
    const bm = curPlan && b.planId === curPlan.id ? 0 : 1;
    return am - bm || num(a.nr, 0) - num(b.nr, 0);
  });
  container.innerHTML = sorted.map(it => {
    const c = isAlt() ? resCol(it) : null;
    const head = isAlt() ? altHead(it) : (it.inst || 'instalacja – nie wybrano');
    const sub = isAlt() ? altSub(it) : ((isVer() ? statOf(it) + ' · ' : '') + (it.kat || 'bez kategorii'));
    const txt = isAlt() ? altText(it) : (it.opis || '(brak opisu)');
    const onCur = curPlan && it.planId === curPlan.id;
    return `<div class="card it" data-cid="${esc(it.id)}" style="padding:9px 10px;margin-bottom:7px;${onCur ? 'border-color:var(--pri)' : ''}">
      <div class="grow">
        <span class="nr ${isAlt() ? '' : pinCls(it)}" style="${c ? 'background:' + c[0] : ''}">${esc(num(it.nr, 0))}</span>
        <b style="font-size:13.5px">${esc(head)}</b>
        <div class="muted small">${sub}</div>
        <p style="font-size:12.5px">${esc(txt)}</p>
      </div>
    </div>`;
  }).join('');
}
function renderADrawerList() { renderCompactItemsInto($('#aDrawerList')); }
$('#aDrawerList').onclick = e => {
  const c = e.target.closest('[data-cid]'); if (!c) return;
  const it = ITEMS.find(i => i.id === c.dataset.cid);
  if (!it) return;
  if (it.planId && (!curPlan || curPlan.id !== it.planId)) {
    const pl = PLANS.find(p => p.id === it.planId);
    if (pl) { curPlan = pl; showOldRev = false; renderPlan(); }
  }
  openItem(it.id);
};

// ---- Układ B: Split-View panel boczny + CAD dock
$('#spTabList').onclick = () => { splitTab = 'list'; $('#spTabList').classList.add('on'); $('#spTabPlans').classList.remove('on'); renderSplitSide(); };
$('#spTabPlans').onclick = () => { splitTab = 'plans'; $('#spTabPlans').classList.add('on'); $('#spTabList').classList.remove('on'); renderSplitSide(); };
$('#spDane').onclick = () => daneDialog();
$('#spAi').onclick = () => aiDialog();
$('#spNoPlan').onclick = async () => { const it = await newItem(null, 0, 0); renderSplitSide(); openItem(it.id); };

function renderSplitSide() {
  const body = $('#splitBody'); if (!body || !P) return;
  if (splitTab === 'plans') {
    body.innerHTML = PLANS.map(pl => {
      const cnt = ITEMS.filter(i => i.planId === pl.id).length;
      const on = curPlan && curPlan.id === pl.id;
      return `<div class="card" data-sppl="${esc(pl.id)}" style="padding:10px 12px;margin-bottom:7px;cursor:pointer;${on ? 'border-color:var(--pri);background:var(--pri-soft)' : ''}">
        <b style="font-size:14px">${esc(pl.name)}</b>
        <div class="muted small">${cnt} ${isDoc() ? 'uwag' : 'pinezek'}${pl.prevBlobId ? ' · ma starą rewizję' : ''}</div>
      </div>`;
    }).join('') + `<div class="row" style="margin-top:8px"><button class="pri sm grow" data-spact="add">+ Dodaj ${isDoc() ? 'PDF / arkusz' : 'rzut'}</button><button class="soft sm" data-spact="mgr">Zarządzaj…</button></div>`;
    return;
  }
  renderCompactItemsInto(body);
}
$('#splitBody').onclick = e => {
  const act = e.target.closest('[data-spact]');
  if (act) { if (act.dataset.spact === 'add') $('#fPlan').click(); else plansDialog(); return; }
  const plEl = e.target.closest('[data-sppl]');
  if (plEl) {
    const pl = PLANS.find(p => p.id === plEl.dataset.sppl);
    if (pl) { curPlan = pl; showOldRev = false; renderPlan(); }
    return;
  }
  const c = e.target.closest('[data-cid]');
  if (c) {
    const it = ITEMS.find(i => i.id === c.dataset.cid);
    if (!it) return;
    if (it.planId && (!curPlan || curPlan.id !== it.planId)) {
      const pl = PLANS.find(p => p.id === it.planId);
      if (pl) { curPlan = pl; showOldRev = false; renderPlan(); }
    }
    selPin = it.id; renderPins();
    openItem(it.id);
  }
};

$('#cadView').onclick = () => setAdd(false);
$('#cadPin').onclick = () => {
  if (!curPlan) { toast('Najpierw dodaj rzut / PDF'); return; }
  docTool = 'pin';
  document.querySelectorAll('#addTools button').forEach(x => x.classList.toggle('on', x.dataset.dt === 'pin'));
  setAdd(true);
};
$('#cadCloud').onclick = () => {
  if (!curPlan) { toast('Najpierw dodaj PDF / arkusz'); return; }
  docTool = 'cloud';
  document.querySelectorAll('#addTools button').forEach(x => x.classList.toggle('on', x.dataset.dt === 'cloud'));
  setAdd(true);
};
$('#cadRect').onclick = () => {
  if (!curPlan) { toast('Najpierw dodaj PDF / arkusz'); return; }
  docTool = 'rect';
  document.querySelectorAll('#addTools button').forEach(x => x.classList.toggle('on', x.dataset.dt === 'rect'));
  setAdd(true);
};
$('#cadGen').onclick = () => $('#bAddGen').click();
$('#cadBtnList').onclick = () => $('#bToList').click();

// ---- Układ C: zakładki arkuszy + przycisk Arkusze
$('#sheetTabs').onclick = e => {
  const b = e.target.closest('[data-sw]'); if (!b) return;
  if (b.dataset.sw === '__add') { $('#fPlan').click(); return; }
  const pl = PLANS.find(p => p.id === b.dataset.sw);
  if (pl) { curPlan = pl; showOldRev = false; renderPlan(); }
};
$('#bPlanTools').onclick = () => plansDialog();

// ---- zoom i obsługa rzutu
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
$('#zRotL').onclick = () => { if (curPlan) rotatePlan(curPlan, -1); };
$('#zRotR').onclick = () => { if (curPlan) rotatePlan(curPlan, 1); };
window.addEventListener('resize', () => {
  applyLayout();
  if (curPlan && $('#vPlan').classList.contains('on')) { const z = zoom; fitZoom(); if (z > 1) zoomAt(z, ...stCenter()); }
});

let pinch = null;
const touchDist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
$('#stage').addEventListener('touchstart', e => {
  if (e.touches.length === 2) pinch = { d: Math.max(1, touchDist(e.touches)), z: zoom };
}, { passive: true });
$('#stage').addEventListener('touchmove', e => {
  if (e.touches.length === 2 && pinch) {
    e.preventDefault();
    const t = e.touches;
    zoomAt(pinch.z * touchDist(t) / pinch.d, (t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2);
  }
}, { passive: false });
$('#stage').addEventListener('touchend', e => { if (pinch) lastPinch = Date.now(); if (e.touches.length < 2) pinch = null; });
document.addEventListener('gesturestart', e => e.preventDefault());
$('#stage').addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); zoomAt(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); } }, { passive: false });

function renderPins() {
  if (!curPlan) return;
  const hasShapes = i => isDoc() && i.f && Array.isArray(i.f.shapes) && i.f.shapes.length > 0;
  $('#pins').innerHTML = ITEMS.filter(i => i.planId === curPlan.id && !hasShapes(i)).map(i =>
    `<button class="pin ${isAlt() ? '' : pinCls(i)}${i.id === selPin ? ' sel' : ''}" data-id="${esc(i.id)}" style="left:${clamp01(i.x) * 100}%;top:${clamp01(i.y) * 100}%${isAlt() && resCol(i) ? ';background:' + resCol(i)[0] : ''}">${esc(num(i.nr, 0))}</button>`).join('');
  renderAnn();
  syncLayoutPlanControls();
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
    if (it) {
      const wantsCam = !!(SET.autoCam && !it.photo && !isDoc() && P && P.type !== 'pomiary');
      it.planId = curPlan.id; it.x = x; it.y = y; it.updated = Date.now();
      renderPins();
      openItem(it.id);
      if (wantsCam && $('#fCam')) $('#fCam').click();
      await put('items', it); await touch();
      toast('Pinezka ustawiona');
    }
    return;
  }
  if (!addMode) return;
  if (isDoc() && docTool !== 'pin') return;
  // synchroniczne utworzenie obiektu + natychmiastowy .click() na aparacie (wymagane przez gest użytkownika w iOS Safari!)
  const wantsCam = !!(SET.autoCam && !isDoc() && P && P.type !== 'pomiary');
  const it = createItemObj(curPlan.id, x, y);
  ITEMS.push(it);
  renderPins();
  openItem(it.id);
  if (wantsCam && $('#fCam')) $('#fCam').click();
  await put('items', it);
  await touch();
  if (isDoc()) { await autoCropItem(it, curPlan); if (editItem === it) openItem(it.id); }
});
function setAdd(on) {
  addMode = on; moveItem = null;
  if (!on) docShapeTarget = null;
  syncAddButtons();
  const showTools = on && isDoc();
  if ($('#addTools')) $('#addTools').hidden = !showTools;
  if ($('#board')) $('#board').classList.toggle('drawing', !!(on && isDoc() && docTool !== 'pin'));
  if (!on) hint('');
  else if (isDoc()) hint(docAddHint());
  else hint(SET.autoCam && P && P.type !== 'pomiary' ? 'Stuknij w rzut, aby postawić pinezkę i od razu uruchomić aparat' : 'Stuknij w rzut, aby postawić pinezkę');
}
$('#addHintX').onclick = () => { setAdd(false); toast('Anulowano'); };
$('#bAdd').onclick = () => { if (!curPlan) { toast(isDoc() ? 'Najpierw dodaj PDF/arkusz albo użyj „+ Ogólna”' : 'Najpierw dodaj rzut albo użyj „+ Bez rzutu” na liście'); return; } setAdd(!addMode); };
$('#bAddGen').onclick = async () => { setAdd(false); const it = await newItem(null, 0, 0); openItem(it.id); };

function createItemObj(planId, x, y) {
  const nr = ITEMS.reduce((m, i) => Math.max(m, num(i.nr, 0)), 0) + 1;
  const last = ITEMS[ITEMS.length - 1];
  const f = isAlt() ? altDefaults(last, planId) : undefined;
  const defK = (!isAlt() && !isVer() && SET.defKat && KATS.includes(SET.defKat)) ? SET.defKat : '';
  return { id: uid(), projectId: P.id, nr, planId, x, y, inst: last ? last.inst : '', kat: isDoc() ? ((f && f.klasyf) || '') : defK, opis: '',
    photo: null, photoOrig: null, photoThumb: null, photo2: null, photoPo: null, photoPoThumb: null, photoAuto: false,
    origin: isVer() ? 'nowa' : undefined, status: '', statusDate: 0, note: '', f, created: Date.now(), updated: Date.now() };
}
async function newItem(planId, x, y) {
  const it = createItemObj(planId, x, y);
  ITEMS.push(it); await put('items', it); await touch();
  syncLayoutPlanControls();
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
function dlg(html) {
  if (dlgOnClose) { const f = dlgOnClose; dlgOnClose = null; f(); }
  $('#dlgIn').onclick = null;
  $('#dlgIn').oninput = null;
  $('#dlgIn').innerHTML = html;
  $('#dlg').classList.add('on');
}
function dlgClose() {
  $('#dlg').classList.remove('on');
  $('#dlgIn').onclick = null;
  $('#dlgIn').oninput = null;
  if (dlgOnClose) { const f = dlgOnClose; dlgOnClose = null; f(); }
}
$('#dlg').addEventListener('click', e => { if (e.target.id === 'dlg') dlgClose(); });
async function savePlanOrder() { PLANS.forEach((p, i) => p.order = i + 1); for (const p of PLANS) await put('plans', p); await touch(); }

function plansDialog() {
  const doc = isDoc();
  dlg(`<h3>${doc ? 'Arkusze / strony PDF' : 'Rzuty'}</h3><div class="plans">${PLANS.map((p, i) => `<div><span class="n">${esc(p.name)}<br><span class="muted small">${ITEMS.filter(x => x.planId === p.id).length} ${doc ? 'uwag' : 'pinezek'}${p.prevBlobId ? ' · ma starą rewizję' : ''}</span></span>
    <button class="sm ${curPlan && curPlan.id === p.id ? 'pri' : 'soft'}" data-go="${esc(p.id)}">Pokaż</button>
    <button class="sm soft" data-rotl="${esc(p.id)}" title="Obróć o 90° w lewo">↺</button><button class="sm soft" data-rotr="${esc(p.id)}" title="Obróć o 90° w prawo">↻</button>
    ${doc ? `<button class="sm soft" data-repl="${esc(p.id)}" title="Podmień podkład na nową rewizję (zachowa uwagi)">Podmień</button>` : ''}
    <button class="sm soft" data-up="${i}" ${i ? '' : 'disabled'} aria-label="W górę">▲</button><button class="sm soft" data-dn="${i}" ${i < PLANS.length - 1 ? '' : 'disabled'} aria-label="W dół">▼</button>
    <button class="sm soft" data-ren="${esc(p.id)}">Nazwa</button><button class="sm soft" data-png="${esc(p.id)}">PNG</button><button class="sm dang" data-rm="${esc(p.id)}">Usuń</button></div>`).join('') || `<p class="muted">${doc ? 'Brak arkuszy.' : 'Brak rzutów.'}</p>`}</div>
    <p class="muted small">${doc ? 'Możesz wgrać wiele plików PDF naraz. Przyciski ↺/↻ obracają arkusz o 90° razem z pinezkami i chmurkami. „Podmień” zachowuje uwagi i pozwala porównywać starą i nową rewizję.' : 'Przyciski ↺/↻ obracają rzut o 90° razem z pinezkami. PNG = rzut z pinezkami do wysłania wykonawcy prosto z telefonu.'}</p>
    ${PLANS.length ? '<button class="grow soft" id="dTpl" style="width:100%;margin-top:6px">Eksportuj jako szablon (same rzuty)</button>' : ''}
    <div class="row" style="margin-top:10px"><button class="pri grow" id="dAddPlan">${doc ? 'Dodaj PDF-y / obrazy' : 'Dodaj rzut (PDF lub obraz)'}</button><button class="soft" id="dClose">Zamknij</button></div>`);
  $('#dClose').onclick = dlgClose;
  $('#dAddPlan').onclick = () => { dlgClose(); $('#fPlan').click(); };
  if ($('#dTpl')) $('#dTpl').onclick = () => exportZip(true);
  $('#dlgIn').onclick = async e => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.go) { curPlan = PLANS.find(p => p.id === d.go); showOldRev = false; dlgClose(); showPlan(!!moveItem); if (moveItem) hint('Stuknij nowe miejsce pinezki'); }
    else if (d.rotl || d.rotr) { const p = PLANS.find(x => x.id === (d.rotl || d.rotr)); if (p) { await rotatePlan(p, d.rotr ? 1 : -1); plansDialog(); } }
    else if (d.repl) { startReplacePlan(d.repl); }
    else if (d.up || d.dn) { const i = +(d.up ?? d.dn), j = d.up ? i - 1 : i + 1; [PLANS[i], PLANS[j]] = [PLANS[j], PLANS[i]]; await savePlanOrder(); plansDialog(); }
    else if (d.ren) { const p = PLANS.find(x => x.id === d.ren); const n = await ask(doc ? 'Nazwa arkusza' : 'Nazwa rzutu', { value: p.name }); if (n) { p.name = n; await put('plans', p); await touch(); plansDialog(); renderPlan(); } }
    else if (d.png) { exportPlanPng(PLANS.find(x => x.id === d.png)); }
    else if (d.rm) {
      const p = PLANS.find(x => x.id === d.rm); const n = ITEMS.filter(i => i.planId === p.id).length;
      if (!await confirmDlg('Usunąć ' + (doc ? 'arkusz' : 'rzut') + '?', '„' + p.name + '”' + (n ? ' – ' + n + ' pozycji straci powiązanie z arkuszem (opisy i zdjęcia zostaną).' : ''), 'Usuń')) return;
      for (const it of ITEMS.filter(i => i.planId === p.id)) { it.planId = null; await put('items', it); }
      await delBlob(p.blobId); if (p.prevBlobId) await delBlob(p.prevBlobId); await del('plans', p.id); PLANS = PLANS.filter(x => x !== p);
      if (curPlan === p) curPlan = PLANS[0] || null; await savePlanOrder(); plansDialog(); renderPlan();
    }
  };
}

$('#fPlan').onchange = async e => {
  const files = [...e.target.files]; e.target.value = ''; if (!files.length) return;
  try {
    let maxSide = 3600, q = 0.86;
    const hasPdf = files.some(f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    if (hasPdf && (files.length > 1 || isDoc())) {
      const opt = await pickPdfImportOpts(files);
      if (!opt) return;
      maxSide = opt.maxSide; q = opt.q;
      for (const f of files) {
        if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) await addPdf(f, maxSide, q, files.length === 1 ? opt.pages : null);
        else await addImagePlan(f, f.name.replace(/\.[^.]+$/, ''), maxSide);
      }
      return;
    }
    for (const f of files) {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) await addPdf(f, maxSide, q, null);
      else await addImagePlan(f, f.name.replace(/\.[^.]+$/, ''), maxSide);
    }
  } catch (err) { dlgClose(); await info('Nie udało się wczytać pliku', err.message); }
};

async function addPlanBlob(blob, w, h, name) {
  const pl = { id: uid(), projectId: P.id, name, blobId: await putBlob(blob), w, h, order: PLANS.length + 1 };
  await put('plans', pl); PLANS.push(pl); return pl;
}

async function addPdf(f, maxSide = 3600, q = 0.86, pageList = null) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  dlg('<h3>Wczytywanie PDF…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">' + esc(f.name) + '</p>');
  const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
  const base = f.name.replace(/\.pdf$/i, '');
  let pages = (pageList && pageList.length) ? pageList.filter(n => n >= 1 && n <= pdf.numPages) : Array.from({ length: pdf.numPages }, (_, i) => i + 1);
  if (pages.length > 40 && maxSide > 2000) {
    dlgClose();
    const useLight = await confirmDlg(
      'Duży plik PDF (' + pages.length + ' stron)',
      'Wczytanie ' + pages.length + ' stron w jakości wysokiej może zająć dużo pamięci. Przełączyć na jakość „Lekka” (1500 px) dla szybszego działania?',
      'Użyj lekkiej',
      false
    );
    if (useLight) { maxSide = 1500; q = 0.78; }
    dlg('<h3>Wczytywanie PDF…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">' + esc(f.name) + '</p>');
  }
  let first = null, idx = 0;
  try {
    for (const n of pages) {
      idx++;
      $('#pgT').textContent = base + ' – strona ' + n + ' z ' + pdf.numPages + ' (' + idx + '/' + pages.length + ')…';
      const page = await pdf.getPage(n);
      const v1 = page.getViewport({ scale: 1 });
      const maxPx = maxSide * maxSide * 1.15;
      const s = Math.min(maxSide / Math.max(v1.width, v1.height), Math.sqrt(Math.min(15e6, maxPx) / (v1.width * v1.height)));
      const vp = page.getViewport({ scale: s });
      const c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await toBlob(c, 'image/jpeg', q);
      const w = c.width, h = c.height; c.width = c.height = 1;
      page.cleanup();
      const pl = await addPlanBlob(blob, w, h, pdf.numPages > 1 ? base + ' – str. ' + n : base);
      if (!first) first = pl;
      $('#pg').style.width = (idx / Math.max(1, pages.length) * 100) + '%';
    }
  } finally { await pdf.destroy(); }
  await touch(); dlgClose(); if (first) curPlan = first; showPlan();
  toast(pages.length > 1 ? 'Dodano ' + pages.length + ' arkuszy z „' + base + '”' : 'Dodano arkusz');
}

async function addImagePlan(f, name, maxSide = 3600) {
  const { blob, w, h } = await shrink(f, maxSide, 0.88);
  curPlan = await addPlanBlob(blob, w, h, name); await touch(); showPlan(); toast('Dodano arkusz');
}

// Obrót rzutu / arkusza PDF o 90° (dir: +1 w prawo, -1 w lewo) razem ze wszystkimi pinezkami, chmurkami i starą rewizją
let rotPlanBusy = false;
async function rotateBlob90(blobId, dir) {
  const src = await getBlob(blobId);
  if (!src) throw new Error('brak obrazu arkusza w bazie');
  const { im, u } = await loadImg(src);
  const w = im.naturalWidth, h = im.naturalHeight;
  const c = document.createElement('canvas');
  c.width = h; c.height = w;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  if (dir > 0) { ctx.translate(h, 0); ctx.rotate(Math.PI / 2); }
  else { ctx.translate(0, w); ctx.rotate(-Math.PI / 2); }
  ctx.drawImage(im, 0, 0);
  URL.revokeObjectURL(u);
  const blob = await toBlob(c, 'image/jpeg', 0.9);
  const nw = c.width, nh = c.height;
  c.width = c.height = 1;
  const newId = await putBlob(blob);
  return { blobId: newId, oldId: blobId, w: nw, h: nh };
}

async function rotatePlan(pl, dir) {
  if (!pl || rotPlanBusy) return;
  rotPlanBusy = true;
  const newIds = [];
  const oldIds = [];
  try {
    toast(dir > 0 ? 'Obracanie o 90° w prawo…' : 'Obracanie o 90° w lewo…', 1500);
    const res = await rotateBlob90(pl.blobId, dir);
    newIds.push(res.blobId); oldIds.push(res.oldId);
    let prevRes = null;
    if (pl.prevBlobId) {
      try {
        prevRes = await rotateBlob90(pl.prevBlobId, dir);
        newIds.push(prevRes.blobId); oldIds.push(prevRes.oldId);
      } catch (e) {}
    }
    pl.blobId = res.blobId;
    pl.w = res.w;
    pl.h = res.h;
    if (prevRes) pl.prevBlobId = prevRes.blobId;
    await put('plans', pl);
    // usuwamy stare bloby dopiero PO bezpiecznym zapisaniu rekordu planu w IndexedDB
    for (const oid of oldIds) { try { await delBlob(oid); } catch (e) {} }
    oldIds.length = 0; newIds.length = 0;
    const affected = ITEMS.filter(i => i.planId === pl.id);
    for (const it of affected) {
      const x = clamp01(it.x), y = clamp01(it.y);
      if (dir > 0) { it.x = clamp01(1 - y); it.y = clamp01(x); }
      else { it.x = clamp01(y); it.y = clamp01(1 - x); }
      if (it.f && Array.isArray(it.f.shapes)) {
        it.f.shapes = it.f.shapes.map(s => {
          const x1 = clamp01(s.x1), y1 = clamp01(s.y1), x2 = clamp01(s.x2), y2 = clamp01(s.y2);
          return dir > 0
            ? { t: s.t, x1: clamp01(1 - y2), y1: x1, x2: clamp01(1 - y1), y2: x2 }
            : { t: s.t, x1: y1, y1: clamp01(1 - x2), x2: y2, y2: clamp01(1 - x1) };
        });
      }
      it.updated = Date.now();
      await put('items', it);
      if (isDoc() && it.photoAuto && typeof autoCropItem === 'function') {
        try { await autoCropItem(it, pl); } catch (e) {}
      }
    }
    await touch();
    if (curPlan && curPlan.id === pl.id) await renderPlan();
    toast(dir > 0 ? 'Obrócono arkusz o 90° w prawo' : 'Obrócono arkusz o 90° w lewo');
  } catch (err) {
    for (const nid of newIds) { try { await delBlob(nid); } catch (e) {} }
    await info('Nie udało się obrócić arkusza', err.message);
  } finally {
    rotPlanBusy = false;
  }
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
      const col = resCol(it) || ['#1F3864', '#fff'];
      const shapes = isDoc() && it.f && Array.isArray(it.f.shapes) ? it.f.shapes : [];
      if (shapes.length) {
        drawItemShapesCanvas(ctx, c.width, c.height, shapes, col, String(num(it.nr, 0)), r);
      } else {
        const x = clamp01(it.x) * c.width, y = clamp01(it.y) * c.height;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = col[0]; ctx.fill(); ctx.lineWidth = r / 6; ctx.strokeStyle = '#fff'; ctx.stroke();
        ctx.fillStyle = col[1]; ctx.font = `bold ${Math.round(r * 0.95)}px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(num(it.nr, 0)), x, y + r * 0.05);
      }
    }
    const blob = await toBlob(c, 'image/png'); c.width = c.height = 1;
    const name = 'Rzut_' + safeName(pl.name) + '_pinezki.png';
    await offerFile(blob, name, 'image/png', `<b>${esc(name)}</b>`, null);
  } catch (err) { dlgClose(); await info('Nie udało się', err.message); }
}

async function offerFile(blob, name, type, html, onDone) {
  const file = new File([blob], name, { type });
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  const u = URL.createObjectURL(blob);
  dlg(`<h3>Plik gotowy</h3><p>${html}<br><span class="muted">${(blob.size / 1048576).toFixed(1)} MB</span></p>
    <div class="row">${canShare ? '<button class="pri grow" id="dShare">Udostępnij / zapisz…</button>' : ''}<a class="grow" href="${u}" download="${esc(name)}" id="dDl"><button class="grow soft" style="width:100%">Pobierz plik</button></a></div>
    <div class="row" style="margin-top:8px"><button class="grow soft" id="dClose">Zamknij</button></div>`);
  dlgOnClose = () => URL.revokeObjectURL(u);
  if (canShare) $('#dShare').onclick = async () => { try { await navigator.share({ files: [file], title: name }); if (onDone) await onDone(); toast('Gotowe'); } catch (e) { if (e.name !== 'AbortError') toast('Udostępnianie nie powiodło się – użyj „Pobierz plik”'); } };
  $('#dDl').onclick = () => { if (onDone) setTimeout(onDone, 500); };
  $('#dClose').onclick = dlgClose;
}

// ===================================================================== arkusz usterki (zakładki PO/PRZED + chipy ostatnich instalacji)
function fillInst(v) {
  const opts = SET.inst.slice(); if (v && !opts.includes(v)) opts.push(v);
  $('#shInst').innerHTML = '<option value="">— wybierz —</option>' + opts.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('');
  // szybkie chipy 4 ostatnio używanych instalacji w tym projekcie
  const box = $('#shRecentInst'); if (!box) return;
  const recent = [];
  for (const it of ITEMS.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0))) {
    if (it.inst && !recent.includes(it.inst)) { recent.push(it.inst); if (recent.length >= 4) break; }
  }
  box.hidden = !recent.length;
  box.innerHTML = recent.map(r => `<button type="button" class="${r === v ? 'on' : ''}" data-ri="${esc(r)}">${esc(r.replace(/^Instalacja\s+/i, ''))}</button>`).join('');
}
$('#shRecentInst').onclick = e => {
  const b = e.target.closest('[data-ri]'); if (!b || !editItem) return;
  editItem.inst = b.dataset.ri;
  fillInst(editItem.inst);
  scheduleSave(editItem, true);
};

function setVerTab(tab) {
  const po = tab === 'po';
  $('#vtPo').classList.toggle('on', po);
  $('#vtPrzed').classList.toggle('on', !po);
  $('#shVer').hidden = !po;
  $('#shMainPane').hidden = po;
}
$('#vtPo').onclick = () => setVerTab('po');
$('#vtPrzed').onclick = () => setVerTab('przed');

function findPrevDupSource(curIt) {
  if (!curIt || !P || P.type === 'pomiary') return null;
  const cand = ITEMS.filter(x => x.id !== curIt.id && ((x.opis || '').trim() || x.inst || x.kat))
    .sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
  return cand[0] || null;
}
function copyFieldsFromItem(dst, src) {
  dst.opis = src.opis || '';
  dst.inst = src.inst || '';
  dst.kat = src.kat || '';
  if (isAlt() && src.f) {
    const sf = src.f, df = itF(dst);
    if (sf.element) df.element = sf.element;
    if (sf.wynik) df.wynik = sf.wynik;
    if (sf.stan) df.stan = sf.stan;
    if (sf.klasyf) df.klasyf = sf.klasyf;
    if (sf.ilosc != null) df.ilosc = sf.ilosc;
    if (sf.jm) df.jm = sf.jm;
    if (sf.ref) df.ref = sf.ref;
  }
}
function updateDupPrevBtn(it) {
  const btn = $('#shDupPrev');
  if (!btn) return;
  const emptyOpis = !(it && (it.opis || '').trim());
  const prev = (emptyOpis && !isBase(it)) ? findPrevDupSource(it) : null;
  if (!prev) { btn.hidden = true; btn.dataset.src = ''; return; }
  const sn = (prev.opis || prev.inst || (prev.f && prev.f.element) || '').trim();
  const short = sn.length > 48 ? sn.slice(0, 48) + '…' : sn;
  const tag = prev.kat ? ` (${prev.kat})` : '';
  btn.textContent = `📋 Powiel z #${num(prev.nr, 0)}: „${short}”${tag}`;
  btn.dataset.src = prev.id;
  btn.hidden = false;
}

async function openItem(id) {
  const it = ITEMS.find(i => i.id === id); if (!it) return; editItem = it;
  const st = statOf(it), colMap = verColMap();
  $('#shTitle').innerHTML = esc(mode().item) + ' ' + esc(num(it.nr, 0)) + (st ? ` <span class="vstat" style="background:${(colMap[st] || ['#1F3864'])[0]}">${esc(st === 'Nowa' ? (isDocVer() ? 'nowa – z rewizji' : 'nowa – z weryfikacji') : st)}</span>` : '');
  const base = isBase(it);
  $('#shVerTabs').hidden = !base;
  if (base) {
    $('#vtPo').textContent = isDocVer() ? 'Weryfikacja PO' : 'Weryfikacja PO';
    $('#vtPrzed').textContent = isDocVer() ? 'Uwaga PRZED' : 'Usterka PRZED';
    setVerTab('po');
    const sts = verStats();
    $('#shStat').innerHTML = sts.map((s, idx) => `<button class="s${idx + 1}${(it.status || sts[0]) === s ? ' on' : ''}" data-s="${esc(s)}">${esc(s)}${idx === 2 ? ' ✓' : ''}</button>`).join('');
    $('#shStatDate').textContent = it.statusDate ? 'Status ustawiony: ' + fmtDate(it.statusDate) : 'Jeszcze nie sprawdzona w tej weryfikacji.';
    $('#shNote').value = it.note || '';
    $('#shPoLab').textContent = isDocVer() ? 'Wycinek / podgląd PO rewizji' : 'Zdjęcie PO naprawie';
    $('#shNoteL').textContent = isDocVer() ? 'Odpowiedź projektanta / komentarz z weryfikacji' : 'Notatka z weryfikacji';
    $('#shNote').placeholder = isDocVer() ? 'np. skorygowano w rew. 01 na rys. E-04, brakuje jeszcze obliczeń' : 'np. dławnice uzupełnione, brak jeszcze opisu obwodów';
    $('#shCropPo').hidden = !(isDocVer() && it.planId);
    $('#shPoCamWrap').hidden = isDocVer();
  } else {
    $('#shVer').hidden = true;
    $('#shMainPane').hidden = false;
  }
  renderAlt(it); if (isAlt()) setAltTitle(it);
  fillInst(it.inst);
  $('#shOpis').value = it.opis || '';
  document.querySelectorAll('#shKat button').forEach(b => b.classList.toggle('on', b.dataset.k === it.kat));
  updateDupPrevBtn(it);
  if ($('#shDupNew')) $('#shDupNew').hidden = !!(P && P.type === 'pomiary') || (typeof isRdItem === 'function' && isRdItem(it));
  const pl = PLANS.find(p => p.id === it.planId);
  const shCnt = isDoc() && it.f && Array.isArray(it.f.shapes) ? it.f.shapes.length : 0;
  $('#shWhere').textContent = pl ? (isDoc() ? 'Arkusz: ' : 'Rzut: ') + pl.name + (shCnt ? ' (' + shCnt + ' zazn.)' : '') : (isDoc() ? 'Uwaga ogólna (bez arkusza)' : 'Bez pinezki na rzucie');
  $('#shShow').hidden = !pl;
  if ($('#shDocShapeTools')) {
    $('#shDocShapeTools').hidden = !(isDoc() && pl);
    if ($('#shDelShape')) $('#shDelShape').hidden = !shCnt;
  }
  $('#shLib').hidden = true;
  await showPhoto(it);
  $('#sheet').classList.add('on');
  $('#sheet .in').scrollTop = 0;
}
function bg(el, u, empty) { el.style.backgroundImage = u ? `url("${u}")` : ''; el.textContent = u ? '' : empty; }
async function showPhoto(it) {
  const u = await blobUrl(it.photo);
  bg($('#shPhoto'), u, 'brak zdjęcia');
  $('#shDraw').hidden = !u;
  $('#shPhotoTools').hidden = !u;
  $('#shUndoDraw').hidden = !it.photoOrig;
  const u2 = await blobUrl(it.photo2);
  bg($('#shPhoto2'), u2, ''); $('#shDelCtx').hidden = !u2;
  $('#shCtxT').textContent = u2 ? 'Zdjęcie kontekstowe' : 'Zdjęcie kontekstowe – opcjonalne';
  if (isBase(it)) { bg($('#shPrzed'), u, 'PRZED: brak'); const up = await blobUrl(it.photoPo); bg($('#shPo'), up, 'brak zdjęcia PO'); $('#shDelPo').hidden = !up; }
}

async function setPhotoField(e, field, label) {
  const f = e.target.files[0]; e.target.value = ''; const it = editItem; if (!f || !it) return;
  try {
    const { blob } = await shrink(f, SET.px, 0.85);
    const newId = await putBlob(blob);
    const thId = field === 'photoPo' ? await putThumbFromBlob(blob) : null;
    if (!ITEMS.includes(it)) { await delBlob(newId); if (thId) await delBlob(thId); return; }
    const old = it[field], oldTh = field === 'photoPo' ? it.photoPoThumb : null;
    it[field] = newId;
    if (field === 'photoPo') it.photoPoThumb = thId;
    if (field === 'photoPo' && (it.status || verOpenStat()) === verOpenStat()) {
      it.status = verDoneStat(); it.statusDate = Date.now();
      if (editItem === it) {
        document.querySelectorAll('#shStat button').forEach(b => b.classList.toggle('on', b.dataset.s === it.status));
        $('#shStatDate').textContent = 'Status ustawiony: ' + fmtDate(it.statusDate) + ' (po dodaniu podglądu PO – zmień, jeśli trzeba)';
        setVerTitle(it);
      }
    }
    await saveItem(it);
    await delBlob(old);
    if (oldTh) await delBlob(oldTh);
    if (editItem === it) await showPhoto(it); else toast(label + ' zapisane w usterce ' + num(it.nr, 0));
  } catch (err) { toast('Nie udało się zapisać zdjęcia: ' + err.message, 4000); }
}
async function delPhotoField(field, label) {
  const it = editItem; if (!it || !it[field]) return;
  if (!await confirmDlg('Usunąć ' + label + '?', '', 'Usuń')) return;
  const old = it[field], oldTh = field === 'photoPo' ? it.photoPoThumb : null;
  it[field] = null; if (field === 'photoPo') it.photoPoThumb = null;
  await saveItem(it); await delBlob(old); if (oldTh) await delBlob(oldTh); showPhoto(it);
}
$('#fCtx').onchange = e => setPhotoField(e, 'photo2', 'Zdjęcie kontekstowe');
$('#shDelCtx').onclick = () => delPhotoField('photo2', 'zdjęcie kontekstowe');
$('#fPoCam').onchange = $('#fPoGal').onchange = e => setPhotoField(e, 'photoPo', 'Zdjęcie PO');
$('#shDelPo').onclick = () => delPhotoField('photoPo', 'zdjęcie PO');

function setVerTitle(it) { const st = statOf(it), c = verColMap()[st] || ['#1F3864', '#fff']; $('#shTitle').innerHTML = esc(mode().item) + ' ' + esc(num(it.nr, 0)) + ` <span class="vstat" style="background:${c[0]}">${esc(st)}</span>`; }
$('#shStat').onclick = e => {
  const b = e.target.closest('button'); const it = editItem; if (!b || !it) return;
  it.status = b.dataset.s; it.statusDate = Date.now();
  document.querySelectorAll('#shStat button').forEach(x => x.classList.toggle('on', x === b));
  $('#shStatDate').textContent = 'Status ustawiony: ' + fmtDate(it.statusDate);
  setVerTitle(it);
  scheduleSave(it, true);
};
$('#shNote').addEventListener('input', () => { const it = editItem; if (!it) return; it.note = $('#shNote').value; scheduleSave(it); });
$('#shOpis').addEventListener('input', () => { const it = editItem; if (!it) return; it.opis = $('#shOpis').value; if ($('#shDupPrev') && it.opis.trim()) $('#shDupPrev').hidden = true; scheduleSave(it); });
$('#shInst').onchange = () => { if (!editItem) return; editItem.inst = $('#shInst').value; fillInst(editItem.inst); scheduleSave(editItem, true); };
$('#shKat').onclick = e => { const b = e.target.closest('button'); if (!b || !editItem) return; editItem.kat = editItem.kat === b.dataset.k ? '' : b.dataset.k; document.querySelectorAll('#shKat button').forEach(x => x.classList.toggle('on', x.dataset.k === editItem.kat)); scheduleSave(editItem, true); };

async function onPhoto(e) {
  const f = e.target.files[0]; e.target.value = ''; const it = editItem; if (!f || !it) return;
  if (editItem === it) $('#shPhoto').textContent = 'zapisywanie…';
  try {
    const { blob } = await shrink(f, SET.px, 0.85);
    const newId = await putBlob(blob);
    const thId = await putThumbFromBlob(blob);
    if (!ITEMS.includes(it)) { await delBlob(newId); if (thId) await delBlob(thId); return; }
    const old = [it.photo, it.photoOrig, it.photoThumb];
    it.photo = newId; it.photoOrig = null; it.photoThumb = thId; it.photoAuto = false;
    await saveItem(it);
    for (const o of old) await delBlob(o);
    if (editItem === it) await showPhoto(it); else toast('Zdjęcie zapisane w usterce ' + num(it.nr, 0));
  } catch (err) { if (editItem === it) $('#shPhoto').textContent = 'błąd zapisu zdjęcia'; toast('Nie udało się zapisać zdjęcia: ' + err.message, 4000); }
}
$('#fCam').onchange = onPhoto; $('#fGal').onchange = onPhoto;
$('#shDelPhoto').onclick = async () => {
  const it = editItem; if (!it || !it.photo) return;
  if (!await confirmDlg('Usunąć zdjęcie?', 'Usterka zostanie, zniknie tylko zdjęcie.', 'Usuń')) return;
  const old = [it.photo, it.photoOrig, it.photoThumb];
  it.photo = null; it.photoOrig = null; it.photoThumb = null; it.photoAuto = false;
  await saveItem(it); for (const o of old) await delBlob(o); showPhoto(it);
};

async function closeSheet() {
  cancelPendingSave();
  const it = editItem; editItem = null;
  if (it && ITEMS.includes(it)) {
    it.opis = $('#shOpis').value;
    if (isBase(it)) it.note = $('#shNote').value;
    await saveItem(it);
  }
  $('#sheet').classList.remove('on');
  if ($('#vPlan').classList.contains('on')) renderPins(); else renderList();
}
$('#shDone').onclick = closeSheet;
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
$('#shShow').onclick = async () => { const it = editItem; await closeSheet(); showOnPlan(it); };
$('#shMove').onclick = async () => {
  if (!PLANS.length) { toast('Najpierw dodaj rzut'); return; }
  cancelPendingSave();
  const it = editItem; it.opis = $('#shOpis').value; await saveItem(it);
  editItem = null; $('#sheet').classList.remove('on');
  const pl = PLANS.find(p => p.id === it.planId); if (pl) curPlan = pl;
  await showPlan(true); moveItem = it.id;
  hint('Stuknij nowe miejsce pinezki ' + num(it.nr, 0) + (PLANS.length > 1 ? ' (inny rzut: menu u góry)' : ''));
};
if ($('#shDupPrev')) $('#shDupPrev').onclick = async () => {
  const it = editItem; if (!it) return;
  const src = ITEMS.find(x => x.id === $('#shDupPrev').dataset.src);
  if (!src) return;
  copyFieldsFromItem(it, src);
  await saveItem(it);
  renderAlt(it); if (isAlt()) setAltTitle(it);
  fillInst(it.inst);
  $('#shOpis').value = it.opis || '';
  document.querySelectorAll('#shKat button').forEach(b => b.classList.toggle('on', b.dataset.k === it.kat));
  $('#shDupPrev').hidden = true;
  toast(`Skopiowano dane z #${num(src.nr, 0)} (bez zdjęcia)`);
};
if ($('#shDupNew')) $('#shDupNew').onclick = async () => {
  const src = editItem; if (!src) return;
  cancelPendingSave();
  src.opis = $('#shOpis').value;
  await saveItem(src);
  const nit = createItemObj(src.planId || (curPlan ? curPlan.id : null), src.x || 0.5, src.y || 0.5);
  copyFieldsFromItem(nit, src);
  ITEMS.push(nit);
  await put('items', nit);
  await touch();
  syncLayoutPlanControls();
  editItem = null;
  $('#sheet').classList.remove('on');
  if (PLANS.length) {
    const pl = PLANS.find(p => p.id === src.planId) || curPlan || PLANS[0];
    if (pl) curPlan = pl;
    await showPlan(true);
    moveItem = nit.id;
    hint(`Powielono #${num(src.nr, 0)} → stuknij w rzut, gdzie postawić #${num(nit.nr, 0)}`);
    toast(`Utworzono #${num(nit.nr, 0)} – stuknij miejsce na rzucie`, 3000);
  } else {
    await renderList();
    openItem(nit.id);
    toast(`Powielono jako #${num(nit.nr, 0)} (bez zdjęcia)`);
  }
};
$('#shDel').onclick = async () => {
  const it = editItem; if (!it) return;
  if (!await confirmDlg('Usunąć: ' + mode().item.toLowerCase() + ' ' + num(it.nr, 0) + '?', 'Razem ze zdjęciem. Numery pozostałych usterek się nie zmienią.', 'Usuń')) return;
  cancelPendingSave();
  editItem = null;
  ITEMS = ITEMS.filter(i => i !== it);
  $('#sheet').classList.remove('on');
  for (const f of ITEM_BLOBS) await delBlob(it[f]);
  if (typeof rdBlobIds === 'function') for (const bid of rdBlobIds(it)) await delBlob(bid);
  await del('items', it.id);
  await touch();
  if ($('#vPlan').classList.contains('on')) renderPins(); else renderList();
  toast('Usunięto');
};

// ===================================================================== podgląd zdjęcia na pełnym ekranie (pinch-zoom + pan + double-tap)
let vwSc = 1, vwTx = 0, vwTy = 0, vwW = 1, vwH = 1, vwPts = new Map(), vwLast = null, vwPd = 0, vwTapAt = 0;
function vwApply() { $('#vwImg').style.transform = `translate(${vwTx}px, ${vwTy}px) scale(${vwSc})`; }
function vwFit() {
  const a = $('#vwArea');
  vwSc = Math.min(a.clientWidth / Math.max(1, vwW), a.clientHeight / Math.max(1, vwH));
  vwTx = (a.clientWidth - vwW * vwSc) / 2;
  vwTy = (a.clientHeight - vwH * vwSc) / 2;
  vwApply();
}
function vwZoomAt(factor, cx, cy) {
  const minS = Math.min($('#vwArea').clientWidth / Math.max(1, vwW), $('#vwArea').clientHeight / Math.max(1, vwH)) * 0.85;
  const ns = Math.max(minS, Math.min(vwSc * factor, 8));
  vwTx = cx - (cx - vwTx) * ns / vwSc;
  vwTy = cy - (cy - vwTy) * ns / vwSc;
  vwSc = ns;
  vwApply();
}
async function viewBlob(id) {
  const u = await blobUrl(id); if (!u) return;
  const im = $('#vwImg');
  im.onload = () => { vwW = im.naturalWidth || 1; vwH = im.naturalHeight || 1; vwFit(); };
  im.src = u;
  $('#viewer').classList.add('on');
  if (im.complete && im.naturalWidth) { vwW = im.naturalWidth; vwH = im.naturalHeight; vwFit(); }
}
$('#shPhoto').onclick = () => editItem && viewBlob(editItem.photo);
$('#shPhoto2').onclick = () => editItem && viewBlob(editItem.photo2);
$('#shPo').onclick = () => editItem && viewBlob(editItem.photoPo);
$('#shPrzed').onclick = () => editItem && viewBlob(editItem.photo);
$('#vwFit').onclick = () => vwFit();
$('#vw100').onclick = () => { const a = $('#vwArea'); vwSc = 1; vwTx = (a.clientWidth - vwW) / 2; vwTy = (a.clientHeight - vwH) / 2; vwApply(); };
function closeViewer() { $('#viewer').classList.remove('on'); $('#vwImg').removeAttribute('src'); vwPts.clear(); vwLast = null; vwPd = 0; }
$('#vwX').onclick = closeViewer;

const vwArea = $('#vwArea');
vwArea.addEventListener('pointerdown', e => {
  vwArea.setPointerCapture(e.pointerId);
  vwPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (vwPts.size === 1) {
    vwLast = { x: e.clientX, y: e.clientY };
    const now = Date.now();
    if (now - vwTapAt < 300) {
      const r = vwArea.getBoundingClientRect();
      const fitS = Math.min(r.width / Math.max(1, vwW), r.height / Math.max(1, vwH));
      if (vwSc > fitS * 1.3) vwFit(); else vwZoomAt(2.4, e.clientX - r.left, e.clientY - r.top);
      vwTapAt = 0;
    } else vwTapAt = now;
  } else if (vwPts.size === 2) {
    const [a, b] = [...vwPts.values()];
    vwPd = Math.hypot(a.x - b.x, a.y - b.y);
    vwTapAt = 0;
  }
});
vwArea.addEventListener('pointermove', e => {
  if (!vwPts.has(e.pointerId)) return;
  vwPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const r = vwArea.getBoundingClientRect();
  if (vwPts.size === 2) {
    const [a, b] = [...vwPts.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (vwPd > 0 && d > 0) vwZoomAt(d / vwPd, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
    vwPd = d;
  } else if (vwPts.size === 1 && vwLast) {
    vwTx += e.clientX - vwLast.x; vwTy += e.clientY - vwLast.y;
    vwLast = { x: e.clientX, y: e.clientY }; vwApply();
  }
});
function vwUp(e) { vwPts.delete(e.pointerId); if (vwPts.size < 2) vwPd = 0; vwLast = vwPts.size === 1 ? [...vwPts.values()][0] : null; }
vwArea.addEventListener('pointerup', vwUp);
vwArea.addEventListener('pointercancel', vwUp);
vwArea.addEventListener('wheel', e => { e.preventDefault(); const r = vwArea.getBoundingClientRect(); vwZoomAt(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX - r.left, e.clientY - r.top); }, { passive: false });

// ===================================================================== rysowanie na zdjęciu
let drImg = null, drShapes = [], drTool = 'arrow', drCur = null, drPtr = null, drOnSave = null;
async function openDrawBlob(blobId, onSaved) {
  const src = await getBlob(blobId); if (!src) { toast('Brak pliku zdjęcia'); return; }
  const { im, u } = await loadImg(src); URL.revokeObjectURL(u);
  drImg = im; drShapes = []; drOnSave = onSaved || null;
  const c = $('#drawCv'); c.width = im.naturalWidth; c.height = im.naturalHeight; drRedraw();
  $('#draw').classList.add('on');
}
$('#shDraw').onclick = async () => {
  const it = editItem; if (!it || !it.photo) return;
  await openDrawBlob(it.photo, null);
};
document.querySelectorAll('#draw [data-t]').forEach(b => b.onclick = () => { drTool = b.dataset.t; document.querySelectorAll('#draw [data-t]').forEach(x => x.classList.toggle('on', x === b)); });
function drPt(e) { const c = $('#drawCv'), r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; }
function drShape(ctx, s, lw) {
  ctx.strokeStyle = '#ff1a1a'; ctx.fillStyle = '#ff1a1a'; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const [a, b] = [s.p[0], s.p[s.p.length - 1]];
  if (s.t === 'free') { ctx.beginPath(); s.p.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }
  else if (s.t === 'circle') { ctx.beginPath(); ctx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2 + 1, Math.abs(b[1] - a[1]) / 2 + 1, 0, 0, Math.PI * 2); ctx.stroke(); }
  else {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hl = lw * 4.5;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0] - Math.cos(ang) * hl * .6, b[1] - Math.sin(ang) * hl * .6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] - hl * Math.cos(ang - .45), b[1] - hl * Math.sin(ang - .45)); ctx.lineTo(b[0] - hl * Math.cos(ang + .45), b[1] - hl * Math.sin(ang + .45)); ctx.closePath(); ctx.fill();
  }
}
function drRedraw() {
  const c = $('#drawCv'), ctx = c.getContext('2d'); ctx.drawImage(drImg, 0, 0);
  const lw = Math.max(5, c.width / 140);
  for (const s of drShapes) drShape(ctx, s, lw);
  if (drCur) drShape(ctx, drCur, lw);
}
const cv = $('#drawCv');
cv.addEventListener('pointerdown', e => { e.preventDefault(); if (drPtr !== null) return; drPtr = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (x) {} drCur = { t: drTool, p: [drPt(e)] }; });
cv.addEventListener('pointermove', e => { if (!drCur || e.pointerId !== drPtr) return; if (drCur.t === 'free') drCur.p.push(drPt(e)); else drCur.p[1] = drPt(e); drRedraw(); });
cv.addEventListener('pointerup', e => { if (e.pointerId !== drPtr) return; if (drCur && drCur.p.length > 1) drShapes.push(drCur); drCur = null; drPtr = null; drRedraw(); });
cv.addEventListener('pointercancel', e => { if (e.pointerId !== drPtr) return; drCur = null; drPtr = null; drRedraw(); });
$('#drUndo').onclick = () => { drShapes.pop(); drRedraw(); };
function closeDraw() { $('#draw').classList.remove('on'); drImg = null; drCur = null; drPtr = null; drOnSave = null; const c = $('#drawCv'); c.width = c.height = 1; }
$('#drX').onclick = closeDraw;
$('#drOk').onclick = async () => {
  const it = editItem; const btn = $('#drOk'); if (!it || btn.disabled) return;
  if (!drShapes.length) { closeDraw(); return; }
  btn.disabled = true;
  const customCb = drOnSave;
  try {
    const blob = await toBlob($('#drawCv'), 'image/jpeg', 0.88);
    const id = await putBlob(blob);
    if (customCb) {
      closeDraw();
      await customCb(id);
      toast('Oznaczenia zapisane');
      return;
    }
    const thId = await putThumbFromBlob(blob);
    if (!ITEMS.includes(it)) { await delBlob(id); if (thId) await delBlob(thId); return; }
    if (!it.photoOrig) it.photoOrig = it.photo; else await delBlob(it.photo);
    const oldTh = it.photoThumb;
    it.photo = id; it.photoThumb = thId; it.photoAuto = false;
    await saveItem(it);
    if (oldTh) await delBlob(oldTh);
    closeDraw(); showPhoto(it); toast('Oznaczenia zapisane (oryginał zachowany)');
  } catch (err) { toast('Nie udało się zapisać: ' + err.message, 4000); }
  finally { btn.disabled = false; }
};
$('#shUndoDraw').onclick = async () => {
  const it = editItem; if (!it || !it.photoOrig) return;
  if (!await confirmDlg('Usunąć oznaczenia?', 'Przywrócę oryginalne zdjęcie bez strzałek i okręgów.', 'Przywróć', false)) return;
  const oldPh = it.photo, oldTh = it.photoThumb;
  it.photo = it.photoOrig; it.photoOrig = null;
  const origBlob = await getBlob(it.photo);
  it.photoThumb = origBlob ? await putThumbFromBlob(origBlob) : null;
  await saveItem(it);
  await delBlob(oldPh); if (oldTh) await delBlob(oldTh);
  showPhoto(it);
};

// biblioteka w arkuszu
function renderLib() {
  const q = $('#shLibQ').value.trim().toLowerCase();
  const l = SET.bibl.filter(b => !q || (b.skrot + ' ' + b.opis + ' ' + b.inst).toLowerCase().includes(q));
  $('#shLibList').innerHTML = l.length ? l.map(b => `<div data-i="${SET.bibl.indexOf(b)}"><b>${esc(b.skrot)}</b>${esc(b.opis)}</div>`).join('') : '<div class="muted">Brak haseł. Wpisz opis i kliknij „Zapisz w bibliotece” albo wczytaj bibliotekę z Excela (w Ustawieniach ⚙️).</div>';
}
$('#shLibOpen').onclick = () => { $('#shLib').hidden = !$('#shLib').hidden; if (!$('#shLib').hidden) { $('#shLibQ').value = ''; renderLib(); } };
$('#shLibQ').oninput = renderLib;
$('#shLibList').onclick = e => {
  const d = e.target.closest('[data-i]'); if (!d) return; const b = SET.bibl[+d.dataset.i]; const it = editItem;
  it.opis = $('#shOpis').value.trim() ? $('#shOpis').value.trim() + ' ' + b.opis : b.opis; $('#shOpis').value = it.opis;
  if (!it.inst && b.inst) { it.inst = b.inst; fillInst(b.inst); }
  if (!it.kat && b.kat) { it.kat = b.kat; document.querySelectorAll('#shKat button').forEach(x => x.classList.toggle('on', x.dataset.k === b.kat)); }
  $('#shLib').hidden = true; scheduleSave(it, true);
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

// ===================================================================== lista usterek z chipami filtrów i szybką zmianą statusu
$('#bToList').onclick = () => { setAdd(false); show('vList'); renderList(); };
$('#bBackPlan').onclick = () => showPlan();
$('#bMoreFilt').onclick = () => {
  const box = $('#advFilters');
  box.hidden = !box.hidden;
  $('#bMoreFilt').textContent = box.hidden ? 'Filtry ▾' : 'Filtry ▴';
};

function fillFilters() {
  const pv = $('#fPlanSel').value, iv = $('#fInst').value;
  $('#fPlanSel').innerHTML = `<option value="">${isDoc() ? 'Wszystkie arkusze' : 'Wszystkie rzuty'}</option>` + PLANS.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('') + `<option value="-">${isDoc() ? 'Uwagi ogólne (bez arkusza)' : 'Bez rzutu'}</option>`;
  const insts = [...new Set(ITEMS.map(i => i.inst).filter(Boolean))];
  $('#fInst').innerHTML = '<option value="">Wszystkie instalacje</option>' + insts.map(i => `<option>${esc(i)}</option>`).join('');
  $('#fPlanSel').value = pv; $('#fInst').value = iv;
}

function renderListChips() {
  const box = $('#listChips'); if (!box || !P) return;
  const chips = [];
  const fs = $('#fStat').value, fk = $('#fKat').value, fr = $('#fRes').value, fb = $('#fBrak').value;
  const anyActive = !!(fs || fk || fr || fb);
  chips.push({ k: 'all', v: '', lbl: 'Wszystkie (' + ITEMS.length + ')', on: !anyActive });
  if (isVer()) {
    const sts = verStats();
    const openSt = verOpenStat();
    const todoCnt = ITEMS.filter(i => [openSt, 'Częściowo'].includes(statOf(i))).length;
    chips.push({ k: 'stat', v: 'todo', lbl: 'Do sprawdzenia (' + todoCnt + ')', on: fs === 'todo' });
    for (const s of sts) {
      const cnt = ITEMS.filter(i => statOf(i) === s).length;
      chips.push({ k: 'stat', v: s, lbl: s + ' (' + cnt + ')', on: fs === s });
    }
  } else if (isAlt()) {
    for (const [r] of mode().res) {
      const cnt = ITEMS.filter(i => resOf(i) === r).length;
      if (cnt) chips.push({ k: 'res', v: r, lbl: r + ' (' + cnt + ')', on: fr === r });
    }
  } else {
    for (const k of KATS) {
      const cnt = ITEMS.filter(i => i.kat === k).length;
      chips.push({ k: 'kat', v: k, lbl: k + ' (' + cnt + ')', on: fk === k });
    }
  }
  const noPh = ITEMS.filter(i => !i.photo).length;
  if (noPh) chips.push({ k: 'brak', v: 'foto', lbl: 'Bez zdjęcia (' + noPh + ')', on: fb === 'foto' });
  box.innerHTML = chips.map(c => `<button class="chip${c.on ? ' on' : ''}" data-ck="${c.k}" data-cv="${esc(c.v)}">${esc(c.lbl)}</button>`).join('');
}
$('#listChips').onclick = e => {
  const b = e.target.closest('.chip'); if (!b) return;
  const k = b.dataset.ck, v = b.dataset.cv;
  $('#fStat').value = ''; $('#fKat').value = ''; $('#fRes').value = ''; $('#fBrak').value = '';
  if (k === 'stat') $('#fStat').value = v;
  else if (k === 'kat') $('#fKat').value = v;
  else if (k === 'res') $('#fRes').value = v;
  else if (k === 'brak') $('#fBrak').value = v;
  renderList();
};

const renderListDebounced = debounce(() => renderList(), 180);
$('#fQ').addEventListener('input', renderListDebounced);
['#fPlanSel', '#fKat', '#fInst', '#fBrak', '#fStat', '#fRes'].forEach(s => $(s).addEventListener('input', () => renderList()));

let listGen = 0;
async function renderList() {
  const gen = ++listGen;
  fillFilters();
  $('#title').textContent = P.name;
  $('#bNoPlanTxt').textContent = isDoc() ? 'Uwaga ogólna' : 'Bez rzutu';
  $('#bPlans').textContent = isDoc() ? 'Arkusze…' : 'Rzuty…';
  $('#bBackPlanTxt').textContent = isDoc() ? 'Arkusz' : 'Rzut';
  $('#bAi').hidden = P.type === 'pomiary';
  if (!ITEMS.length) {
    $('#listChips').innerHTML = '';
    $('#fInfo').textContent = '';
    $('#itemList').innerHTML = `<div class="card empty">Pusto. Wróć do ${isDoc() ? 'arkusza' : 'rzutu'} i dodaj pierwszą pozycję, albo użyj „+ ${isDoc() ? 'Uwaga ogólna' : 'Bez rzutu'}”.</div>`;
    return;
  }
  $('#fStat').hidden = !isVer();
  if (isVer()) {
    const sv = $('#fStat').value, sts = verStats();
    $('#fStat').innerHTML = '<option value="">Wszystkie statusy</option>' + sts.map(s => `<option>${esc(s)}</option>`).join('') + '<option>Nowa</option><option value="todo">Do sprawdzenia (' + sts[0].toLowerCase() + ' + częściowo)</option>';
    $('#fStat').value = sv;
  } else $('#fStat').value = '';
  $('#fKat').hidden = isAlt(); if (isAlt()) $('#fKat').value = '';
  const showRes = isAlt() && !isDocVer();
  $('#fRes').hidden = !showRes;
  if (showRes) { const rv = $('#fRes').value; $('#fRes').innerHTML = `<option value="">${esc(mode().resL)}: wszystkie</option>` + mode().res.map(r => `<option>${esc(r[0])}</option>`).join('') + '<option value="-">bez oceny</option>'; $('#fRes').value = rv; } else $('#fRes').value = '';
  renderListChips();
  const fr = $('#fRes').value;
  const q = $('#fQ').value.trim().toLowerCase(), fp = $('#fPlanSel').value, fk = $('#fKat').value, fi = $('#fInst').value, fb = $('#fBrak').value, fs = $('#fStat').value;
  const openSt = verOpenStat();
  const list = ITEMS.filter(it =>
    (!fs || (fs === 'todo' ? [openSt, 'Częściowo'].includes(statOf(it)) : statOf(it) === fs)) &&
    (!fr || (fr === '-' ? !resOf(it) : resOf(it) === fr)) &&
    (!q || (it.opis + ' ' + it.inst + ' ' + (it.note || '') + ' ' + (it.f ? Object.values(it.f).filter(v => typeof v === 'string').join(' ') : '')).toLowerCase().includes(q)) &&
    (!fp || (fp === '-' ? !it.planId : it.planId === fp)) &&
    (!fk || (fk === '-' ? !it.kat : it.kat === fk)) &&
    (!fi || it.inst === fi) &&
    (!fb || (fb === 'foto' ? !it.photo : fb === 'opis' ? !(it.opis || '').trim() : !it.planId)));
  let inf = list.length === ITEMS.length ? ITEMS.length + ' ' + mode().items : 'Pokazano ' + list.length + ' z ' + ITEMS.length;
  if (isAlt() && !isVer()) { const c = {}; for (const it of ITEMS) { const r = resOf(it) || 'bez oceny'; c[r] = (c[r] || 0) + 1; } inf += ' · ' + Object.entries(c).map(([k, v]) => k.toLowerCase() + ' ' + v).join(', '); }
  if (isVer()) {
    const c = {}; for (const it of ITEMS) c[statOf(it)] = (c[statOf(it)] || 0) + 1;
    const sts = verStats();
    inf += ' · ' + sts[2].toLowerCase() + ' ' + (c[sts[2]] || 0) + ', częściowo ' + (c['Częściowo'] || 0) + ', ' + sts[0].toLowerCase() + ' ' + (c[sts[0]] || 0) + (c['Nowa'] ? ', nowe ' + c['Nowa'] : '');
  }
  $('#fInfo').textContent = inf;
  const thumbs = await Promise.all(list.map(it => getThumbUrl(it, isBase(it) && !!it.photoPo)));
  if (gen !== listGen) return;
  $('#itemList').innerHTML = list.map((it, k) => {
    const u = thumbs[k]; const pl = PLANS.find(p => p.id === it.planId);
    const verPill = isBase(it)
      ? `<button class="stat-pill" data-cyc="${esc(it.id)}" style="background:${(verColMap()[statOf(it)] || ['#1F3864'])[0]}" title="Kliknij, aby szybko przełączyć status">${esc(statOf(it))} ↻</button>`
      : '';
    if (isAlt()) {
      const c = resCol(it);
      return `<div class="card it" data-id="${esc(it.id)}"><div class="thumb" style="${u ? `background-image:url('${u}')` : ''}">${u ? '' : (isDoc() ? 'brak wycinka' : 'brak zdjęcia')}</div>
      <div class="grow"><span class="nr" style="${c ? 'background:' + c[0] : ''}">${esc(num(it.nr, 0))}</span><b>${esc(altHead(it))}</b>
      <div class="muted small">${altSub(it)}</div><p>${esc(altText(it))}</p>
      ${isBase(it) && it.note ? `<p class="muted"><i>Weryfikacja: ${esc(it.note)}</i></p>` : ''}
      <div class="it-foot">${pl ? `<button class="sm soft" data-show="${esc(it.id)}">${isDoc() ? 'Pokaż na arkuszu' : 'Pokaż na rzucie'}</button>` : '<span></span>'}${verPill}</div></div></div>`;
    }
    return `<div class="card it" data-id="${esc(it.id)}"><div class="thumb" style="${u ? `background-image:url('${u}')` : ''}">${u ? '' : 'brak zdjęcia'}</div>
    <div class="grow"><span class="nr ${pinCls(it)}">${esc(num(it.nr, 0))}</span><b>${esc(it.inst || 'instalacja – nie wybrano')}</b>
    <div class="muted small">${isVer() ? `<b style="color:${SCOL[statOf(it)][0]}">${esc(statOf(it))}</b> · ` : ''}${esc(it.kat || 'bez kategorii')} · ${esc(pl ? pl.name : 'bez rzutu')}${it.photo2 ? ' · 2 zdjęcia' : ''}</div><p>${esc(it.opis || '(brak opisu)')}</p>
    ${isBase(it) && it.note ? `<p class="muted"><i>Weryfikacja: ${esc(it.note)}</i></p>` : ''}
    <div class="it-foot">${pl ? `<button class="sm soft" data-show="${esc(it.id)}">Pokaż na rzucie</button>` : '<span></span>'}${verPill}</div></div></div>`;
  }).join('') || '<div class="card empty">Nic nie spełnia filtrów.</div>';
}
$('#itemList').onclick = async e => {
  const cyc = e.target.closest('[data-cyc]');
  if (cyc) {
    e.stopPropagation();
    const it = ITEMS.find(i => i.id === cyc.dataset.cyc); if (!it) return;
    const sts = verStats();
    const cur = it.status || sts[0];
    it.status = sts[(sts.indexOf(cur) + 1) % sts.length];
    it.statusDate = Date.now();
    await saveItem(it);
    toast('Pozycja ' + num(it.nr, 0) + ': ' + it.status);
    renderList();
    return;
  }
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

// ===================================================================== eksport paczki projektu (ZIP)
$('#bHdrExport').onclick = $('#bExport3').onclick = () => exportMenu();
async function exportZip(szablon) {
  if (!ITEMS.length && !PLANS.length) { toast('Nic do eksportu'); return; }
  const LIST = szablon ? [] : ITEMS;
  const noPhoto = ITEMS.filter(i => !i.photo).length, noOpis = ITEMS.filter(i => !(i.opis || '').trim()).length;
  dlg('<h3>Eksport paczki</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">Przygotowanie…</p>');
  try {
    const zip = new JSZip(); const pad = n => String(Math.max(0, Math.floor(num(n, 0)))).padStart(3, '0');
    const usedNames = new Set();
    const uniqFile = (base, ext) => {
      let fn = base + ext, k = 1;
      while (usedNames.has(fn)) { k++; fn = base + '_' + k + ext; }
      usedNames.add(fn);
      return fn;
    };
    const planRows = [['id', 'nazwa', 'plik', 'szer', 'wys']];
    const jsonPlans = [];
    for (let k = 0; k < PLANS.length; k++) {
      const pl = PLANS[k], fn = 'rzuty/R' + (k + 1) + '.jpg';
      planRows.push([pl.id, pl.name, fn, pl.w, pl.h]);
      const b = await getBlob(pl.blobId); if (!b) throw new Error('uszkodzony arkusz „' + pl.name + '” – usuń go i dodaj ponownie');
      zip.file(fn, b);
      let prevFn = '';
      if (pl.prevBlobId) { const pb = await getBlob(pl.prevBlobId); if (pb) { prevFn = 'rzuty/R' + (k + 1) + '_prev.jpg'; zip.file(prevFn, pb); } }
      jsonPlans.push({ id: pl.id, nazwa: pl.name, plik: fn, plik_prev: prevFn || undefined, w: pl.w, h: pl.h });
    }
    const itRows = [['uid', 'nr', 'rzut', 'x', 'y', 'instalacja', 'kategoria', 'opis', 'zdjecie', 'zdjecie2', 'status', 'data_weryf', 'notatka', 'zdjecie_po', 'pochodzenie', 'pola']];
    const rdRows = [['uid', 'nr', 'oznaczenie', 'rzut', 'wynik', 'ok_cnt', 'nok_cnt', 'nd_cnt', 'uwagi_og', 'typ_karty', 'norma', 'tot_pkt']];
    const rdPktRows = [['rd_uid', 'kod', 'sekcja', 'punkt', 'status', 'waga', 'uwaga', 'zdjecie']];
    const rdFotoRows = [['rd_uid', 'nr', 'podpis', 'zdjecie']];
    const addPh = async (id, base, ext) => { if (!id) return ''; const b = await getBlob(id); if (!b) return ''; const fn = uniqFile(base, ext); zip.file(fn, b); return fn; };
    const jsonItems = [];
    let n = 0;
    for (const it of LIST) {
      n++; $('#pg').style.width = (n / Math.max(1, LIST.length) * 80) + '%'; $('#pgT').textContent = mode().item + ' ' + n + ' z ' + LIST.length;
      const f = await addPh(it.photo, 'zdjecia/' + pad(it.nr), '.jpg');
      const f2 = await addPh(it.photo2, 'zdjecia/' + pad(it.nr) + '_k', '.jpg');
      const fp = isVer() ? await addPh(it.photoPo, 'zdjecia/' + pad(it.nr) + '_po', '.jpg') : '';
      const eu = it.exportUid || it.id;
      const st = statOf(it), org = isVer() ? (it.origin === 'nowa' ? 'nowa' : 'baza') : '';
      const katOut = isDoc() ? ((it.f && it.f.klasyf) || it.kat || '') : it.kat;
      let polaExp = it.f ? JSON.parse(JSON.stringify(it.f)) : null;
      if (typeof isRdItem === 'function' && isRdItem(it) && polaExp && polaExp.rd) {
        const rd = polaExp.rd, rSt = rdStats(it), tpl = hasRdTemplate(it);
        const plObj = PLANS.find(p => p.id === it.planId);
        const ozn = (rd.ozn || ('#' + num(it.nr, 0))).trim();
        rdRows.push([eu, it.nr, ozn, plObj ? plObj.name : '', resOf(it) || rSt.verdict || '', rSt.ok, rSt.totalNok, rSt.nd, it.opis || '', tpl ? tpl.cardTitle : 'KARTA ODBIORU ROZDZIELNICY ELEKTRYCZNEJ', tpl ? tpl.norm : 'PN-EN 61439 / PN-HD 60364', rSt.total]);
        let fIdx = 0;
        if (Array.isArray(rd.photos)) {
          for (const ph of rd.photos) {
            fIdx++;
            const fn = await addPh(ph.photo, 'rozdzielnice/RD' + pad(it.nr) + '_f' + fIdx, '.jpg');
            ph.photo = fn; delete ph.photoOrig;
            if (fn) rdFotoRows.push([eu, fIdx, ph.caption || ('Zdjęcie ' + fIdx), fn]);
          }
        }
        if (rd.pkt && typeof rd.pkt === 'object' && tpl) {
          for (const p of tpl.allItems) {
            const v = rd.pkt[p.id] || {};
            const fn = v.photo ? await addPh(v.photo, 'rozdzielnice/RD' + pad(it.nr) + '_' + p.id, '.jpg') : '';
            if (rd.pkt[p.id]) { rd.pkt[p.id].photo = fn; delete rd.pkt[p.id].photoOrig; }
            rdPktRows.push([eu, p.id, p.secTitle, p.t, rdStatusLabel(v.s || ''), v.s === 'nok' ? (v.waga || p.waga) : '', v.s === 'nok' ? (v.opis || '') : '', fn]);
          }
        }
        delete rd.byTpl;
        if (Array.isArray(rd.extra)) {
          let eIdx = 0;
          for (const ex of rd.extra) {
            eIdx++;
            const fn = ex.photo ? await addPh(ex.photo, 'rozdzielnice/RD' + pad(it.nr) + '_ex' + eIdx, '.jpg') : '';
            ex.photo = fn; delete ex.photoOrig;
            rdPktRows.push([eu, 'X' + eIdx, 'Uwagi spoza listy', 'Uwaga dodatkowa #' + eIdx, 'Niespełnione', ex.waga || 'Istotna', ex.opis || '', fn]);
          }
        }
      } else if (polaExp && polaExp.rd) {
        delete polaExp.rd;
      }
      // dla uwagi.tsv w trybie odbior zapisujemy lekkie pola (element, wynik, oznaczenie) bez wielkiego obiektu rd
      const polaTsv = polaExp ? (polaExp.rd ? { element: polaExp.element, wynik: polaExp.wynik, oznaczenie: polaExp.rd.ozn || '' } : polaExp) : null;
      itRows.push([eu, it.nr, it.planId || '', it.planId ? clamp01(it.x).toFixed(5) : '', it.planId ? clamp01(it.y).toFixed(5) : '', it.inst, katOut, it.opis, f,
        f2, st, isVer() ? fmtPlDate(it.statusDate) : '', isVer() ? (it.note || '') : '', fp, org, polaTsv ? JSON.stringify(polaTsv) : '']);
      jsonItems.push({ pola: polaExp, uid: eu, nr: it.nr, rzut: it.planId, x: it.x, y: it.y, instalacja: it.inst, kategoria: katOut, opis: it.opis, zdjecie: f,
        zdjecie2: f2, status: isVer() ? (it.status || '') : '', statusData: it.statusDate || 0, notatka: it.note || '', zdjecie_po: fp, pochodzenie: org, photoAuto: !!it.photoAuto });
    }
    zip.file('uwagi.tsv', tsvFile(itRows));
    if (rdRows.length > 1) {
      zip.file('rozdzielnice.tsv', tsvFile(rdRows));
      zip.file('rozdzielnice_pkt.tsv', tsvFile(rdPktRows));
      zip.file('rozdzielnice_foto.tsv', tsvFile(rdFotoRows));
    }
    zip.file('rzuty.tsv', tsvFile(planRows));
    zip.file('biblioteka.tsv', tsvFile([['haslo', 'instalacja', 'kategoria', 'opis']].concat(SET.bibl.map(b => [b.skrot, b.inst, b.kat, b.opis]))));
    zip.file('instalacje.tsv', tsvFile([['instalacja']].concat(SET.inst.map(i => [i]))));
    const dane = Object.assign({}, inspDane(), P.dane || {});
    if (!dane.dNazwa && P.type && P.type !== 'usterki') dane.dNazwa = mode().title;
    zip.file('dane.tsv', tsvFile([['klucz', 'wartosc']].concat(Object.entries(dane).filter(([k, v]) => /^d[A-Z]/.test(k) && String(v || '').trim()).map(([k, v]) => [k, v]))));
    const fo = await addPh(P.photoObj, 'obiekt', '.jpg');
    zip.file('przeglad.json', JSON.stringify({ format: 'przeglad-1', wersja: APP_VER, szablon: !!szablon, nazwa: P.name, dane, obiekt: fo, typ: szablon ? (isDoc() ? 'dokumentacja' : 'usterki') : (P.type || 'usterki'), rew: P.rew || 0, bazowa: P.baseName || '', utworzono: P.created, eksport: Date.now(),
      rzuty: jsonPlans, uwagi: jsonItems }, null, 1));
    $('#pgT').textContent = 'Pakowanie…';
    const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType: 'application/zip' }, m => { $('#pg').style.width = (80 + m.percent * 0.2) + '%'; });
    const hasDate = P.name.includes(today());
    const name = (szablon ? 'Szablon_' + safeName(P.name) : (isDoc() ? 'Dokumentacja_' : isOdb() ? 'Odbior_koncowy_' : 'Przeglad_') + safeName(P.name) + (hasDate ? '' : '_' + today())) + '.zip';
    const warn = (noPhoto ? `<br>Pozycje bez zdjęcia/wycinka: ${noPhoto}.` : '') + (noOpis ? `<br>Pozycje bez opisu: ${noOpis}.` : '');
    const proj = P;
    if (szablon) await offerFile(blob, name, 'application/zip',
      `<b>${esc(name)}</b><br><span class="muted">Szablon: ${PLANS.length} arkuszy/rzutów, bez uwag</span><br><span class="muted small">Zapisz na iCloud Drive / Dysku Google. Na innym urządzeniu: „Importuj paczkę” → powstanie nowy projekt z gotowymi arkuszami.</span>`, null);
    else await offerFile(blob, name, 'application/zip',
      `<b>${esc(name)}</b><br><span class="muted">${isVer() ? 'Weryfikacja ' + esc(rewTxt(P.rew)) + ' · ' : ''}${ITEMS.length} ${esc(mode().items)} · ${PLANS.length} ${isDoc() ? 'arkuszy' : 'rzutów'}${rdRows.length > 1 ? ' · ' + (rdRows.length - 1) + ' kart normowych' : ''}</span><span class="muted small">${ALT_OTHER.includes(P.type) ? '' : warn}</span><br><span class="muted small">${(P.type === 'pomiary' || P.type === 'wizja') ? 'Kopia zapasowa / przeniesienie na inne urządzenie („Importuj”). Raport tego rodzaju robisz w aplikacji: Eksport → Raport PDF.' : 'Możesz zaimportować tę paczkę w aplikacji V8 (na innym urządzeniu) albo w Excelu V4: START → „Wczytaj paczkę z aplikacji (ZIP)”.'}</span>`,
      async () => { proj.lastExport = Date.now(); await put('projects', proj); });
  } catch (err) { dlgClose(); await info('Eksport nie powiódł się', err.message); }
}

// ===================================================================== import paczki projektu (ZIP)
$('#bImport').onclick = () => $('#fZip').click();
$('#fZip').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  dlg('<h3>Import paczki…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">Sprawdzanie paczki…</p>');
  let pid = null;
  try {
    const zip = await JSZip.loadAsync(f);
    if (zip.file('backup.json') && !zip.file('przeglad.json')) {
      dlgClose();
      await importFullBackup(f);
      return;
    }
    const jf = zip.file('przeglad.json'); if (!jf) throw new Error('to nie jest paczka z tej aplikacji (brak przeglad.json)');
    const j = JSON.parse(await jf.async('string'));
    const rz = Array.isArray(j.rzuty) ? j.rzuty : [], uw = Array.isArray(j.uwagi) ? j.uwagi : [];
    for (const r of rz) if (!r.plik || !zip.file(String(r.plik))) throw new Error('w paczce brakuje pliku rzutu ' + r.plik);
    let pname = String(j.nazwa || 'Przegląd') + ' (import)';
    const srcTyp = j.typ === 'weryfikacja' || ALT.includes(j.typ) ? j.typ : 'usterki';
    const srcDoc = isDoc(srcTyp);
    let asVer = false, rew = isAnyVer(srcTyp) ? num(j.rew, 1) : 0;
    const base = String(j.bazowa || j.nazwa || 'Przegląd').replace(/\s*–\s*weryfikacja rew\. \d+$/, '');
    if (!j.szablon && uw.length && (srcTyp === 'odbior' || !ALT_OTHER.includes(srcTyp))) {
      const how = await choose('Jak otworzyć paczkę?', '„' + String(j.nazwa || '') + '” – ' + uw.length + (srcDoc ? ' uwag, ' + rz.length + ' arkuszy.' : ' usterek, ' + rz.length + ' rzutów.') + (isAnyVer(srcTyp) ? ' To jest weryfikacja ' + rewTxt(rew) + '.' : ''),
        [['kopia', srcDoc ? 'Kopia weryfikacji projektu' : 'Kopia przeglądu', 'przeniesienie na komputer / inne urządzenie albo kopia zapasowa'],
         ['ver', isAnyVer(srcTyp) ? 'Kolejna weryfikacja (' + rewTxt(rew + 1) + ')' : (srcDoc ? 'Weryfikacja nowej rewizji projektu' : 'Weryfikacja poprawek'), srcDoc ? 'sprawdź wprowadzenie uwag w nowej rewizji PDF' : 'statusy, zdjęcia PO i notatki dla tych usterek']]);
      if (!how) return;
      if (how === 'ver') {
        asVer = true; rew = isAnyVer(srcTyp) ? rew + 1 : 1;
        const n2 = await ask(srcDoc ? 'Weryfikacja nowej rewizji projektu' : 'Weryfikacja poprawek', { value: base + ' – weryfikacja ' + rewTxt(rew) }); if (!n2) return; pname = n2;
      }
      dlg('<h3>Import paczki…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT"></p>');
    }
    if (j.szablon) {
      dlgClose();
      const n2 = await ask('Nowy projekt z szablonu', { msg: rz.length + ' arkuszy/rzutów z szablonu „' + String(j.nazwa || '') + '”.', value: String(j.nazwa || 'Przegląd') + ' – ' + today() });
      if (!n2) return;
      pname = n2;
      dlg('<h3>Import szablonu…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT"></p>');
    }
    pid = uid();
    const ptype = asVer ? (srcDoc ? 'dokumentacja_ver' : 'weryfikacja') : (isAnyVer(srcTyp) || ALT.includes(srcTyp) ? srcTyp : 'usterki');
    const p = { id: pid, name: pname, type: ptype, folderId: (activeFolder && activeFolder !== '__none__') ? activeFolder : '', rew: isAnyVer(ptype) ? rew : 0, baseName: base, created: Date.now(), updated: Date.now(), lastExport: j.szablon || asVer ? 0 : Date.now(),
      dane: j.dane && typeof j.dane === 'object' ? (j.szablon ? daneKopia({ dane: j.dane }, false, srcDoc) : Object.assign({}, j.dane)) : {} };
    if (asVer) p.dane = daneKopia({ dane: p.dane }, true, srcDoc);
    if (j.obiekt && zip.file(String(j.obiekt))) p.photoObj = await putBlob(new Blob([await zip.file(String(j.obiekt)).async('blob')], { type: 'image/jpeg' }));
    await put('projects', p);
    const map = {}; let k = 0;
    for (const r of rz) {
      k++; const b = await zip.file(String(r.plik)).async('blob');
      let prevBlobId = null;
      if (r.plik_prev && zip.file(String(r.plik_prev))) prevBlobId = await putBlob(new Blob([await zip.file(String(r.plik_prev)).async('blob')], { type: 'image/jpeg' }));
      const pl = { id: uid(), projectId: pid, name: String(r.nazwa || 'Rzut ' + k), blobId: await putBlob(new Blob([b], { type: 'image/jpeg' })), prevBlobId, w: num(r.w, 1000), h: num(r.h, 1000), order: k };
      await put('plans', pl); map[r.id] = pl.id;
      $('#pgT').textContent = 'Arkusz ' + k + ' z ' + rz.length; $('#pg').style.width = (k / Math.max(1, rz.length + uw.length) * 100) + '%';
    }
    let n = 0, noFile = 0;
    const validStats = verStats(ptype), defOpen = verOpenStat(ptype);
    for (const u of uw) {
      n++; $('#pg').style.width = ((rz.length + n) / Math.max(1, rz.length + uw.length) * 100) + '%'; $('#pgT').textContent = 'Pozycja ' + n + ' z ' + uw.length;
      const ld = async fn => { if (!fn) return null; const zf = zip.file(String(fn)); if (!zf) { noFile++; return null; } return putBlob(new Blob([await zf.async('blob')], { type: 'image/jpeg' })); };
      const ph = await ld(u.zdjecie), ph2 = await ld(u.zdjecie2), phPo = await ld(u.zdjecie_po);
      let origin, status = validStats.includes(u.status) ? u.status : '', sdate = num(u.statusData, 0);
      if (isAnyVer(ptype)) {
        if (asVer) {
          origin = 'baza';
          const odbOk = srcTyp === 'odbior' && u.pola && u.pola.wynik === 'Odebrano';
          if (odbOk) status = 'Usunięta';
          else if (!status || u.pochodzenie === 'nowa') status = defOpen;
        }
        else origin = u.pochodzenie === 'nowa' ? 'nowa' : 'baza';
      }
      let fImp = ALT.includes(ptype) && u.pola && typeof u.pola === 'object' && !Array.isArray(u.pola) ? JSON.parse(JSON.stringify(u.pola)) : undefined;
      if (fImp && fImp.rd) {
        if (Array.isArray(fImp.rd.photos)) for (const ph of fImp.rd.photos) { ph.photo = await ld(ph.photo); ph.photoOrig = null; }
        if (fImp.rd.pkt && typeof fImp.rd.pkt === 'object') for (const k of Object.keys(fImp.rd.pkt)) { if (fImp.rd.pkt[k].photo) fImp.rd.pkt[k].photo = await ld(fImp.rd.pkt[k].photo); fImp.rd.pkt[k].photoOrig = null; }
        if (Array.isArray(fImp.rd.extra)) for (const ex of fImp.rd.extra) { if (ex.photo) ex.photo = await ld(ex.photo); ex.photoOrig = null; }
      }
      await put('items', { id: uid(), exportUid: String(u.uid || uid()), projectId: pid, nr: num(u.nr, n), planId: u.rzut ? map[u.rzut] || null : null,
        x: clamp01(u.x), y: clamp01(u.y), inst: String(u.instalacja || ''), kat: KATS.includes(u.kategoria) ? u.kategoria : String(u.kategoria || ''), opis: String(u.opis || ''),
        photo: ph, photoOrig: null, photoThumb: null, photo2: ph2, photoPo: phPo, photoPoThumb: null, photoAuto: !!u.photoAuto,
        origin, status, statusDate: sdate, note: String(u.notatka || ''),
        f: fImp, created: Date.now(), updated: Date.now() });
    }
    const bf = zip.file('biblioteka.tsv'); if (bf) mergeLib(parseTsv(await bf.async('string')).slice(1));
    const inf = zip.file('instalacje.tsv');
    if (inf) { const l = parseTsv(await inf.async('string')).slice(1).map(r => (r[0] || '').trim()).filter(Boolean); if (l.length) { SET.inst = [...new Set(SET.inst.concat(l))]; saveSet(); } }
    dlgClose(); askPersist();
    if (j.szablon) { await openProject(pid); toast('Przegląd gotowy – rzuty wczytane z szablonu', 3500); return; }
    if (asVer) { await openProject(pid); toast('Weryfikacja gotowa – stuknij pinezkę, żeby zmienić status', 3500); return; }
    await renderHome(); show('vHome'); toast('Zaimportowano: ' + p.name + (noFile ? ' (brak ' + noFile + ' zdjęć w paczce)' : ''), 4000);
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
  const canCloud = typeof cloudConfigured === 'function' && cloudConfigured();
  dlg(`<h3>Biblioteka opisów</h3><p class="muted small">Hasła z opisami do szybkiego wstawiania. Pliki z Excela (przycisk „Eksportuj bibliotekę do aplikacji”: biblioteka.tsv i instalacje.tsv) wczytasz poniżej – można zaznaczyć oba naraz. Twoje nowe hasła trafiają do Excela razem z paczką.</p>
  <div class="lib" style="max-height:44vh">${SET.bibl.map((b, i) => `<div><b>${esc(b.skrot)}</b>${esc(b.opis)}<br><button class="dang sm" data-rm="${i}" style="margin-top:6px">Usuń</button></div>`).join('') || '<div class="muted">Pusta.</div>'}</div>
  <div class="row" style="margin-top:12px">
    ${canCloud ? '<button class="pri grow sm" id="dCloudLib">☁️ Synchronizuj z Dyskiem</button>' : ''}
    <button class="grow soft sm" id="dImpLib">Wczytaj z Excela (.tsv)</button>
    <button class="soft sm" id="dClose">Zamknij</button>
  </div>`);
  $('#dClose').onclick = () => { dlgClose(); if ($('#biblCnt')) $('#biblCnt').textContent = SET.bibl.length; };
  $('#dImpLib').onclick = () => $('#fLib').click();
  if ($('#dCloudLib')) $('#dCloudLib').onclick = async () => { await cloudSyncLibraryAndFolders(); biblDialog(); };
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

// ===================================================================== skróty klawiaturowe (desktop)
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if ($('#ask').classList.contains('on')) { askDone($('#askI').hidden ? false : null); return; }
    if ($('#draw').classList.contains('on')) { closeDraw(); return; }
    if ($('#viewer').classList.contains('on')) { closeViewer(); return; }
    if ($('#dlg').classList.contains('on')) { dlgClose(); return; }
    if ($('#sheet').classList.contains('on')) { closeSheet(); return; }
    if (addMode || moveItem) { setAdd(false); toast('Anulowano'); return; }
    return;
  }
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if ($('#ask').classList.contains('on') || $('#dlg').classList.contains('on') || $('#sheet').classList.contains('on') || $('#draw').classList.contains('on') || $('#viewer').classList.contains('on')) return;
  if ($('#vPlan').classList.contains('on') && curPlan) {
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomAt(zoom * 1.4, ...stCenter()); }
    else if (e.key === '-') { e.preventDefault(); zoomAt(zoom / 1.4, ...stCenter()); }
    else if (e.key === '0') { e.preventDefault(); fitZoom(); }
  }
});

// ===================================================================== start
window.addEventListener('DOMContentLoaded', async () => {
  try { db = await openDb(); } catch (e) { document.body.innerHTML = '<p style="padding:20px">Ta przeglądarka nie pozwala zapisywać danych (IndexedDB). Otwórz aplikację w Safari, a nie w trybie prywatnym.</p>'; return; }
  applyTheme();
  applyLayout();
  await renderHome();
  if (typeof cloudConfigured === 'function' && cloudConfigured() && cloudCfg().auto !== false) {
    cloudRefreshList(true);
  }
  if ('serviceWorker' in navigator) {
    let hadCtrl = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadCtrl && !reloaded) {
        const busy = ($('#sheet') && $('#sheet').classList.contains('on')) || ($('#dlg') && $('#dlg').classList.contains('on'));
        if (!busy) { reloaded = true; location.reload(); }
        else toast('Zainstalowano nową wersję – odśwież stronę po zakończeniu edycji', 5000);
      }
      hadCtrl = true;
    });
    navigator.serviceWorker.register('sw.js').then(r => {
      r.update().catch(() => {});
      r.onupdatefound = () => { const w = r.installing; if (w) w.onstatechange = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Aktualizacja aplikacji – odświeżam…', 2500); }; };
    }).catch(() => {});
  }
});
