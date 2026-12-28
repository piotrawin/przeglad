'use strict';
// ======================================================================
//  V8: Synchronizacja z Dyskiem Google przez prywatny Google Apps Script
//  – zero preflight CORS (GET z query + POST z Content-Type: text/plain)
//  – każdy raport w chmurze to standardowy ZIP V8 (czytelny także w Excelu V4!)
//  – 2 sekcje na ekranie głównym: „Na tym urządzeniu” + „Dysk Google (chmura)”
// ======================================================================

const CLOUD_CACHE_KEY = 'przeglad.cloudCache.v1';

function cloudCfg() {
  if (!SET.cloud || typeof SET.cloud !== 'object') SET.cloud = { url: '', token: '', auto: true };
  return SET.cloud;
}

function cloudConfigured() {
  const c = cloudCfg();
  return !!(c.url && /^https:\/\/script\.google\.com\/macros\/s\//i.test(c.url.trim()) && c.token && c.token.trim());
}

function readCloudCache() {
  try {
    const raw = localStorage.getItem(CLOUD_CACHE_KEY);
    if (!raw) return null;
    const j = JSON.parse(raw);
    return (j && Array.isArray(j.projects)) ? j : null;
  } catch (e) { return null; }
}

function saveCloudCache(data) {
  try { localStorage.setItem(CLOUD_CACHE_KEY, JSON.stringify(data)); } catch (e) {}
}

function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => {
      const s = String(fr.result || '');
      const i = s.indexOf(',');
      res(i >= 0 ? s.slice(i + 1) : s);
    };
    fr.onerror = () => rej(fr.error || new Error('Błąd odczytu danych binarnych'));
    fr.readAsDataURL(blob);
  });
}

function base64ToBlob(b64, mime = 'application/zip') {
  const bin = atob(b64);
  const len = bin.length;
  const arr = new Uint8Array(len);
  for (let i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

async function cloudGet(action, params = {}) {
  const c = cloudCfg();
  if (!cloudConfigured()) throw new Error('Najpierw skonfiguruj adres Web App i token w Ustawieniach ⚙️.');
  const u = new URL(c.url.trim());
  u.searchParams.set('action', action);
  u.searchParams.set('token', c.token.trim());
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== '') u.searchParams.set(k, String(v));
  }
  const resp = await fetch(u.toString(), { method: 'GET', redirect: 'follow' });
  const txt = await resp.text();
  let j;
  try { j = JSON.parse(txt); } catch (e) {
    throw new Error('Nieprawidłowa odpowiedź skryptu Google (sprawdź, czy wdrożenie ma dostęp „Każdy” i czy URL kończy się na /exec).');
  }
  if (!j.ok) throw new Error(j.error || 'Błąd skryptu Google Apps Script');
  return j;
}

async function cloudPost(action, body = {}) {
  const c = cloudCfg();
  if (!cloudConfigured()) throw new Error('Najpierw skonfiguruj adres Web App i token w Ustawieniach ⚙️.');
  // text/plain omija CORS preflight OPTIONS, którego Google Apps Script nie obsługuje
  const payload = Object.assign({}, body, { action, token: c.token.trim() });
  const resp = await fetch(c.url.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow'
  });
  const txt = await resp.text();
  let j;
  try { j = JSON.parse(txt); } catch (e) {
    throw new Error('Nieprawidłowa odpowiedź POST ze skryptu Google (sprawdź wdrożenie /exec).');
  }
  if (!j.ok) throw new Error(j.error || 'Błąd zapisu w Google Apps Script');
  return j;
}

// ====================================================================== Budowa standardowej paczki ZIP dla dowolnego projektu z IndexedDB
async function buildProjectZipBlobById(pid, onProg) {
  const proj = await get('projects', pid);
  if (!proj) throw new Error('Nie znaleziono projektu');
  const plans = (await byProj('plans', pid)).sort((a, b) => a.order - b.order);
  const items = (await byProj('items', pid)).sort((a, b) => a.nr - b.nr);
  const typ = proj.type || 'usterki';
  const isV = isAnyVer(typ), isD = isDoc(typ), isO = isOdb(typ);
  const pad = n => String(Math.max(0, Math.floor(num(n, 0)))).padStart(3, '0');
  const zip = new JSZip();
  const usedNames = new Set();
  const uniqFile = (base, ext) => {
    let fn = base + ext, k = 1;
    while (usedNames.has(fn)) { k++; fn = base + '_' + k + ext; }
    usedNames.add(fn);
    return fn;
  };
  const addPh = async (id, base, ext) => {
    if (!id) return '';
    const b = await getBlob(id); if (!b) return '';
    const fn = uniqFile(base, ext); zip.file(fn, b); return fn;
  };

  const planRows = [['id', 'nazwa', 'plik', 'szer', 'wys']];
  const jsonPlans = [];
  for (let k = 0; k < plans.length; k++) {
    const pl = plans[k], fn = 'rzuty/R' + (k + 1) + '.jpg';
    planRows.push([pl.id, pl.name, fn, pl.w, pl.h]);
    const b = await getBlob(pl.blobId);
    if (!b) throw new Error('uszkodzony arkusz „' + pl.name + '”');
    zip.file(fn, b);
    let prevFn = '';
    if (pl.prevBlobId) { const pb = await getBlob(pl.prevBlobId); if (pb) { prevFn = 'rzuty/R' + (k + 1) + '_prev.jpg'; zip.file(prevFn, pb); } }
    jsonPlans.push({ id: pl.id, nazwa: pl.name, plik: fn, plik_prev: prevFn || undefined, w: pl.w, h: pl.h });
  }

  const itRows = [['uid', 'nr', 'rzut', 'x', 'y', 'instalacja', 'kategoria', 'opis', 'zdjecie', 'zdjecie2', 'status', 'data_weryf', 'notatka', 'zdjecie_po', 'pochodzenie', 'pola']];
  const rdRows = [['uid', 'nr', 'oznaczenie', 'rzut', 'wynik', 'ok_cnt', 'nok_cnt', 'nd_cnt', 'uwagi_og', 'typ_karty', 'norma', 'tot_pkt']];
  const rdPktRows = [['rd_uid', 'kod', 'sekcja', 'punkt', 'status', 'waga', 'uwaga', 'zdjecie']];
  const rdFotoRows = [['rd_uid', 'nr', 'podpis', 'zdjecie']];
  const jsonItems = [];

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (onProg) onProg(0.05 + 0.65 * (i + 1) / Math.max(1, items.length), `Pakowanie pozycji ${i + 1} z ${items.length}…`);
    const f = await addPh(it.photo, 'zdjecia/' + pad(it.nr), '.jpg');
    const f2 = await addPh(it.photo2, 'zdjecia/' + pad(it.nr) + '_k', '.jpg');
    const fp = isV ? await addPh(it.photoPo, 'zdjecia/' + pad(it.nr) + '_po', '.jpg') : '';
    const eu = it.exportUid || it.id;
    const st = statOf(it, typ), org = isV ? (it.origin === 'nowa' ? 'nowa' : 'baza') : '';
    const katOut = isD ? ((it.f && it.f.klasyf) || it.kat || '') : it.kat;
    let polaExp = it.f ? JSON.parse(JSON.stringify(it.f)) : null;

    if (typeof isRdItem === 'function' && isRdItem(it, typ) && polaExp && polaExp.rd) {
      const rd = polaExp.rd, rSt = rdStats(it), tpl = hasRdTemplate(it, typ);
      const plObj = plans.find(p => p.id === it.planId);
      const ozn = (rd.ozn || ('#' + num(it.nr, 0))).trim();
      rdRows.push([eu, it.nr, ozn, plObj ? plObj.name : '', resOf(it, typ) || rSt.verdict || '', rSt.ok, rSt.totalNok, rSt.nd, it.opis || '', tpl ? tpl.cardTitle : 'KARTA ODBIORU ROZDZIELNICY ELEKTRYCZNEJ', tpl ? tpl.norm : 'PN-EN 61439 / PN-HD 60364', rSt.total]);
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

    const polaTsv = polaExp ? (polaExp.rd ? { element: polaExp.element, wynik: polaExp.wynik, oznaczenie: polaExp.rd.ozn || '' } : polaExp) : null;
    itRows.push([eu, it.nr, it.planId || '', it.planId ? clamp01(it.x).toFixed(5) : '', it.planId ? clamp01(it.y).toFixed(5) : '', it.inst, katOut, it.opis, f,
      f2, st, isV ? fmtPlDate(it.statusDate) : '', isV ? (it.note || '') : '', fp, org, polaTsv ? JSON.stringify(polaTsv) : '']);
    jsonItems.push({ pola: polaExp, uid: eu, nr: it.nr, rzut: it.planId, x: it.x, y: it.y, instalacja: it.inst, kategoria: katOut, opis: it.opis, zdjecie: f,
      zdjecie2: f2, status: isV ? (it.status || '') : '', statusData: it.statusDate || 0, notatka: it.note || '', zdjecie_po: fp, pochodzenie: org, photoAuto: !!it.photoAuto });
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
  const dane = Object.assign({}, inspDane(), proj.dane || {});
  if (!dane.dNazwa && typ !== 'usterki') dane.dNazwa = modeOf(typ).title;
  zip.file('dane.tsv', tsvFile([['klucz', 'wartosc']].concat(Object.entries(dane).filter(([k, v]) => /^d[A-Z]/.test(k) && String(v || '').trim()).map(([k, v]) => [k, v]))));
  const fo = await addPh(proj.photoObj, 'obiekt', '.jpg');
  const cloudId = proj.cloudId || proj.id;
  const folderName = typeof folderNameById === 'function' ? folderNameById(proj.folderId) : '';
  zip.file('przeglad.json', JSON.stringify({
    format: 'przeglad-1', wersja: APP_VER, cloudId, folderName,
    nazwa: proj.name, dane, obiekt: fo, typ, rew: proj.rew || 0, bazowa: proj.baseName || '',
    utworzono: proj.created, zaktualizowano: proj.updated, eksport: Date.now(),
    rzuty: jsonPlans, uwagi: jsonItems
  }, null, 1));

  if (onProg) onProg(0.75, 'Kompresja paczki ZIP…');
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType: 'application/zip' });
  const prefix = isD ? 'Dokumentacja_' : isO ? 'Odbior_koncowy_' : 'Przeglad_';
  const fileName = prefix + safeName(proj.name) + '.zip';
  return { proj, blob, fileName, cloudId, folderName, itemsCount: items.length, plansCount: plans.length };
}

// ====================================================================== Import pobranego z chmury ZIP (tworzenie lub aktualizacja w miejscu)
async function importCloudZip(blob, entry, existingLocal) {
  const zip = await JSZip.loadAsync(blob);
  const jf = zip.file('przeglad.json');
  if (!jf) throw new Error('Plik w chmurze nie zawiera przeglad.json');
  const j = JSON.parse(await jf.async('string'));
  const rz = Array.isArray(j.rzuty) ? j.rzuty : [], uw = Array.isArray(j.uwagi) ? j.uwagi : [];
  for (const r of rz) if (!r.plik || !zip.file(String(r.plik))) throw new Error('W paczce brakuje rzutu ' + r.plik);

  const ptype = (j.typ === 'weryfikacja' || ALT.includes(j.typ)) ? j.typ : 'usterki';
  const cloudId = String(j.cloudId || entry.cloudId || ('drv_' + entry.fileId));
  const fName = String(j.folderName || entry.folderName || '').trim();
  let folderId = existingLocal ? (existingLocal.folderId || '') : '';
  if (fName && !folderId && typeof getFolders === 'function') {
    let fo = getFolders().find(x => x.name.toLowerCase() === fName.toLowerCase());
    if (!fo) { fo = { id: 'f_' + uid(), name: fName }; getFolders().push(fo); saveSet(); }
    folderId = fo.id;
  }

  // jeśli aktualizujemy istniejący lokalny projekt -> najpierw usuwamy jego stare plany i pozycje (zachowując ID projektu)
  const pid = existingLocal ? existingLocal.id : uid();
  if (existingLocal) {
    for (const it of await byProj('items', pid)) {
      for (const fk of ITEM_BLOBS) await delBlob(it[fk]);
      if (typeof rdBlobIds === 'function') for (const bid of rdBlobIds(it)) await delBlob(bid);
      await del('items', it.id);
    }
    for (const pl of await byProj('plans', pid)) {
      await delBlob(pl.blobId); if (pl.prevBlobId) await delBlob(pl.prevBlobId); await del('plans', pl.id);
    }
    if (existingLocal.photoObj) await delBlob(existingLocal.photoObj);
  }

  const syncTs = num(entry.updated, 0) || num(j.zaktualizowano, 0) || Date.now();
  const pObj = {
    id: pid,
    cloudId,
    cloudFileId: entry.fileId,
    cloudSyncAt: syncTs,
    name: String(j.nazwa || entry.name || 'Przegląd'),
    type: ptype,
    folderId,
    rew: num(j.rew, 0),
    baseName: String(j.bazowa || ''),
    created: num(j.utworzono, Date.now()),
    updated: syncTs,
    lastExport: syncTs,
    dane: j.dane && typeof j.dane === 'object' ? Object.assign({}, j.dane) : {}
  };
  if (j.obiekt && zip.file(String(j.obiekt))) {
    pObj.photoObj = await putBlob(new Blob([await zip.file(String(j.obiekt)).async('blob')], { type: 'image/jpeg' }));
  }
  await put('projects', pObj);

  const map = {};
  for (let k = 0; k < rz.length; k++) {
    const r = rz[k];
    const b = await zip.file(String(r.plik)).async('blob');
    let prevBlobId = null;
    if (r.plik_prev && zip.file(String(r.plik_prev))) {
      prevBlobId = await putBlob(new Blob([await zip.file(String(r.plik_prev)).async('blob')], { type: 'image/jpeg' }));
    }
    const pl = { id: uid(), projectId: pid, name: String(r.nazwa || 'Rzut ' + (k + 1)), blobId: await putBlob(new Blob([b], { type: 'image/jpeg' })), prevBlobId, w: num(r.w, 1000), h: num(r.h, 1000), order: k + 1 };
    await put('plans', pl); map[r.id] = pl.id;
  }

  const validStats = verStats(ptype);
  for (let n = 0; n < uw.length; n++) {
    const u = uw[n];
    const ld = async fn => { if (!fn) return null; const zf = zip.file(String(fn)); if (!zf) return null; return putBlob(new Blob([await zf.async('blob')], { type: 'image/jpeg' })); };
    const ph = await ld(u.zdjecie), ph2 = await ld(u.zdjecie2), phPo = await ld(u.zdjecie_po);
    let fImp = ALT.includes(ptype) && u.pola && typeof u.pola === 'object' && !Array.isArray(u.pola) ? JSON.parse(JSON.stringify(u.pola)) : undefined;
    if (fImp && fImp.rd) {
      if (Array.isArray(fImp.rd.photos)) for (const x of fImp.rd.photos) { x.photo = await ld(x.photo); x.photoOrig = null; }
      if (fImp.rd.pkt && typeof fImp.rd.pkt === 'object') for (const k of Object.keys(fImp.rd.pkt)) { if (fImp.rd.pkt[k].photo) fImp.rd.pkt[k].photo = await ld(fImp.rd.pkt[k].photo); fImp.rd.pkt[k].photoOrig = null; }
      if (Array.isArray(fImp.rd.extra)) for (const ex of fImp.rd.extra) { if (ex.photo) ex.photo = await ld(ex.photo); ex.photoOrig = null; }
    }
    await put('items', {
      id: uid(), exportUid: String(u.uid || uid()), projectId: pid, nr: num(u.nr, n + 1),
      planId: u.rzut ? map[u.rzut] || null : null,
      x: clamp01(u.x), y: clamp01(u.y), inst: String(u.instalacja || ''),
      kat: KATS.includes(u.kategoria) ? u.kategoria : String(u.kategoria || ''),
      opis: String(u.opis || ''),
      photo: ph, photoOrig: null, photoThumb: null, photo2: ph2, photoPo: phPo, photoPoThumb: null, photoAuto: !!u.photoAuto,
      origin: isAnyVer(ptype) ? (u.pochodzenie === 'nowa' ? 'nowa' : 'baza') : undefined,
      status: validStats.includes(u.status) ? u.status : '',
      statusDate: num(u.statusData, 0),
      note: String(u.notatka || ''),
      f: fImp, created: Date.now(), updated: Date.now()
    });
  }
  const bf = zip.file('biblioteka.tsv');
  if (bf) mergeLib(parseTsv(await bf.async('string')).slice(1));
  return pObj;
}

// ====================================================================== Akcje chmurowe (test, lista, wysyłka, pobranie, usunięcie)
async function cloudTestConnection() {
  const st = $('#cloudStat');
  if (st) { st.textContent = 'Łączenie z Google Apps Script…'; st.style.color = 'var(--mut)'; }
  try {
    const r = await cloudGet('ping');
    const msg = `Połączono ✓ Folder: „${r.folderName}” (raportów w chmurze: ${r.count})`;
    if (st) { st.textContent = msg; st.style.color = 'var(--ok)'; }
    toast(msg, 3500);
    await cloudRefreshList(true);
  } catch (err) {
    if (st) { st.textContent = 'Błąd: ' + err.message; st.style.color = 'var(--kr)'; }
    toast('Błąd połączenia z Dyskiem Google', 3500);
  }
}

async function cloudRefreshList(silent = false) {
  if (!cloudConfigured()) return null;
  const btn = $('#bCloudRefresh');
  if (btn) { btn.disabled = true; btn.textContent = 'Odświeżanie…'; }
  try {
    const r = await cloudGet('list');
    // jeśli na Dysku Google pojawiły się nowe fizyczne podfoldery -> dopisz je od razu jako katalogi w aplikacji
    if (Array.isArray(r.subfolders) && typeof getFolders === 'function') {
      let addedF = false;
      for (const nm of r.subfolders) {
        const clean = String(nm || '').trim();
        if (clean && !getFolders().some(x => x.name.toLowerCase() === clean.toLowerCase())) {
          getFolders().push({ id: 'f_' + uid(), name: clean });
          addedF = true;
        }
      }
      if (addedF) saveSet();
    }
    const cache = { folderName: r.folderName || 'Dysk Google', subfolders: r.subfolders || [], projects: r.projects || [], fetchedAt: Date.now() };
    saveCloudCache(cache);
    if (activeViewId() === 'vHome') await renderHome();
    if (!silent) toast(`Dysk Google: wczytano ${cache.projects.length} raportów`);
    return cache;
  } catch (err) {
    if (!silent) await info('Nie udało się odświeżyć Dysku Google', err.message);
    return null;
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔄 Odśwież'; }
  }
}

async function cloudUploadProject(pid, quiet = false) {
  if (!cloudConfigured()) {
    await info('Brak konfiguracji Dysku Google', 'Wejdź w ⚙️ Ustawienia → „Dysk Google – synchronizacja” i wklej adres Web App oraz tajny token z Twojego skryptu Code.gs.');
    return false;
  }
  if (!quiet) dlg('<h3>Wysyłanie na Dysk Google…</h3><div class="prog"><i id="pg" style="width:10%"></i></div><p class="muted" id="pgT">Przygotowanie paczki…</p>');
  const setP = (f, t) => { const a = $('#pg'), b = $('#pgT'); if (a) a.style.width = Math.round(f * 100) + '%'; if (b) b.textContent = t; };
  try {
    const built = await buildProjectZipBlobById(pid, setP);
    if (built.blob.size > 24 * 1024 * 1024) {
      throw new Error(`Paczka ma ${(built.blob.size / 1048576).toFixed(1)} MB (limit Google Apps Script to ok. 24 MB). Zmniejsz rozdzielczość zdjęć w Ustawieniach albo wyeksportuj paczkę ZIP ręcznie.`);
    }
    setP(0.82, `Wysyłanie (${(built.blob.size / 1048576).toFixed(1)} MB) na Dysk Google…`);
    const b64 = await blobToBase64(built.blob);
    const res = await cloudPost('upload', {
      fileId: built.proj.cloudFileId || '',
      fileName: built.fileName,
      dataBase64: b64,
      meta: {
        cloudId: built.cloudId,
        name: built.proj.name,
        type: built.proj.type || 'usterki',
        folderName: built.folderName,
        itemsCount: built.itemsCount,
        plansCount: built.plansCount,
        updated: built.proj.updated || Date.now()
      }
    });
    const entry = res.entry || {};
    const upTs = built.proj.updated || Date.now();
    built.proj.cloudId = built.cloudId;
    built.proj.cloudFileId = entry.fileId || built.proj.cloudFileId;
    built.proj.cloudSyncAt = upTs;
    built.proj.updated = upTs;
    built.proj.lastExport = upTs;
    await put('projects', built.proj);
    if (P && P.id === built.proj.id) Object.assign(P, built.proj);
    if (Array.isArray(res.projects)) {
      const old = readCloudCache();
      saveCloudCache({ folderName: (old && old.folderName) || 'Dysk Google', subfolders: res.subfolders || (old && old.subfolders) || [], projects: res.projects, fetchedAt: Date.now() });
    }
    if (!quiet) {
      dlgClose();
      if (activeViewId() === 'vHome') await renderHome();
      toast(`Wysłano na Dysk Google: ${built.proj.name} ✓`, 3200);
    }
    return true;
  } catch (err) {
    if (!quiet) { dlgClose(); await info('Wysyłanie na Dysk Google nie powiodło się', err.message || String(err)); }
    else throw err;
    return false;
  }
}

async function cloudDownloadProject(entry) {
  const locals = await all('projects');
  const existing = locals.find(p => (p.cloudId && p.cloudId === entry.cloudId) || (p.cloudFileId && p.cloudFileId === entry.fileId));
  if (existing && isLocalDirty(existing)) {
    const ok = await confirmDlg(
      'Niewysłane zmiany na tym urządzeniu!',
      `Raport „${existing.name}” był edytowany na tym urządzeniu i nie został jeszcze wysłany. Czy na pewno nadpisać go wersją z Dysku Google?`,
      'Nadpisz z chmury'
    );
    if (!ok) return;
  }
  dlg('<h3>Pobieranie z Dysku Google…</h3><div class="prog"><i id="pg" style="width:30%"></i></div><p class="muted" id="pgT">' + esc(entry.name) + '</p>');
  try {
    const res = await cloudGet('download', { fileId: entry.fileId });
    if ($('#pg')) $('#pg').style.width = '65%';
    if ($('#pgT')) $('#pgT').textContent = 'Zapisywanie rzutów i zdjęć na urządzeniu…';
    const blob = base64ToBlob(res.dataBase64, 'application/zip');
    await importCloudZip(blob, entry, existing || null);
    dlgClose();
    await askPersist();
    await renderHome();
    toast((existing ? 'Zaktualizowano z Dysku: ' : 'Pobrano z Dysku: ') + entry.name, 3200);
  } catch (err) {
    dlgClose();
    await info('Pobieranie z Dysku Google nie powiodło się', err.message || String(err));
  }
}

async function cloudUploadAllDirty() {
  const ps = (await all('projects')).sort((a, b) => b.updated - a.updated);
  const pending = ps.filter(p => !p.cloudSyncAt || p.updated > p.cloudSyncAt);
  if (!pending.length) { toast('Wszystkie raporty z tego urządzenia są już zsynchronizowane'); return; }
  const dirtyOnly = pending.filter(p => !!p.cloudFileId);
  const newOnly = pending.filter(p => !p.cloudFileId);
  let toPush = pending;
  // jeśli są nowe lokalne raporty jeszcze nie wysłane na Dysk, pozwól 1 kliknięciem odhaczyć ewentualne brudnopisy
  if (newOnly.length && pending.length > 1) {
    toPush = await new Promise(res => {
      dlg(`<h3>Wyślij zmiany na Dysk Google (${pending.length})</h3>
        <p class="muted small">Zaznacz raporty do wysłania (zapiszą się w odpowiednich podfolderach na Dysku Google):</p>
        <div class="checks" style="max-height:46vh;overflow:auto">
          ${pending.map(p => {
            const fn = typeof folderNameById === 'function' ? folderNameById(p.folderId) : '';
            const tag = p.cloudFileId ? 'aktualizacja' : 'nowy na Dysku';
            return `<label><input type="checkbox" data-cpid="${esc(p.id)}" checked> <span><b>${esc(p.name)}</b> <span class="muted small">(${tag}${fn ? ' · 📁 ' + esc(fn) : ''})</span></span></label>`;
          }).join('')}
        </div>
        <div class="row" style="margin-top:12px"><button class="grow soft" id="dClose">Anuluj</button><button class="pri grow" id="cpGo">⬆️ Wyślij zaznaczone</button></div>`);
      $('#dClose').onclick = () => { dlgClose(); res(null); };
      $('#cpGo').onclick = () => {
        const ids = new Set([...document.querySelectorAll('[data-cpid]:checked')].map(x => x.dataset.cpid));
        dlgClose();
        res(pending.filter(p => ids.has(p.id)));
      };
    });
    if (!toPush || !toPush.length) return;
  } else if (dirtyOnly.length === 0 && newOnly.length === 1) {
    toPush = newOnly;
  }
  dlg(`<h3>Wysyłanie na Dysk Google (${toPush.length})…</h3><div class="prog"><i id="pg" style="width:5%"></i></div><p class="muted" id="pgT">Wysyłanie…</p>`);
  let okN = 0;
  try {
    for (let i = 0; i < toPush.length; i++) {
      if ($('#pg')) $('#pg').style.width = Math.round((i + 1) / toPush.length * 95) + '%';
      if ($('#pgT')) $('#pgT').textContent = `Wysyłanie ${i + 1} z ${toPush.length}: ${toPush[i].name}`;
      await cloudUploadProject(toPush[i].id, true);
      okN++;
    }
    dlgClose();
    await renderHome();
    toast(`Wysłano ${okN} ${okN === 1 ? 'raport' : okN < 5 ? 'raporty' : 'raportów'} na Dysk Google ✓`, 3500);
  } catch (err) {
    dlgClose();
    await renderHome();
    await info('Przerwano synchronizację', `Wysłano ${okN} z ${toPush.length}. Błąd: ` + err.message);
  }
}

async function cloudDeleteRemote(entry) {
  const ok = await confirmDlg(
    'Usunąć raport z Dysku Google?',
    `Plik „${entry.fileName}” trafi do Kosza na Twoim Dysku Google (lokalna kopia na tym urządzeniu — jeśli istnieje — pozostanie nietknięta).`,
    'Usuń z chmury'
  );
  if (!ok) return;
  dlg('<h3>Usuwanie z chmury…</h3><div class="prog"><i style="width:60%"></i></div><p class="muted">' + esc(entry.name) + '</p>');
  try {
    const res = await cloudPost('delete', { fileId: entry.fileId, cloudId: entry.cloudId });
    const old = readCloudCache();
    saveCloudCache({ folderName: (old && old.folderName) || 'Dysk Google', projects: res.projects || [], fetchedAt: Date.now() });
    // odepnij cloudFileId z lokalnego projektu jeśli istniał
    const locals = await all('projects');
    for (const p of locals) {
      if (p.cloudFileId === entry.fileId || (entry.cloudId && p.cloudId === entry.cloudId)) {
        p.cloudFileId = ''; p.cloudSyncAt = 0; await put('projects', p);
      }
    }
    dlgClose();
    await renderHome();
    toast('Przeniesiono do Kosza na Dysku Google');
  } catch (err) {
    dlgClose();
    await info('Nie udało się usunąć z chmury', err.message);
  }
}

// Jednolita, odporna na różnice zegarów ocena stanu synchronizacji (po fileId + lokalnej edycji!)
function isLocalDirty(p) {
  if (!p) return false;
  if (!p.cloudFileId || !p.cloudSyncAt) return true;
  return (p.updated || 0) > (p.cloudSyncAt || 0);
}
function findCloudEntryForLocal(p, cloudProjects) {
  if (!p || !Array.isArray(cloudProjects)) return null;
  return cloudProjects.find(e => (p.cloudId && e.cloudId === p.cloudId) || (p.cloudFileId && e.fileId === p.cloudFileId)) || null;
}
// Zwraca: 'ok' (zielony: Aktualny) | 'pull' (czerwony: Nieaktualny – pobierz) | 'push' (czerwony: Nieaktualny – wyślij)
function cloudSyncState(loc, entry) {
  if (!loc) return 'pull';
  if (!entry) return isLocalDirty(loc) ? 'push' : 'pull';
  if (loc.cloudFileId !== entry.fileId) return 'pull';
  if (isLocalDirty(loc)) return 'push';
  return 'ok';
}
function localCloudBadgeHtml(p) {
  const cache = readCloudCache();
  const list = (cache && Array.isArray(cache.projects)) ? cache.projects : [];
  const entry = findCloudEntryForLocal(p, list);
  const st = entry ? cloudSyncState(p, entry) : (isLocalDirty(p) ? 'push' : 'ok');
  return st === 'ok'
    ? '<span class="badge sync-ok">✓ Aktualny</span>'
    : '<span class="badge sync-bad">● Nieaktualny</span>';
}

// ====================================================================== Renderowanie 2. sekcji na ekranie głównym („Dysk Google (chmura)”)
function renderCloudSection(localProjects) {
  const sec = $('#cloudSection');
  const locHead = $('#localHead');
  if (!sec) return;
  if (!cloudConfigured()) {
    sec.hidden = true;
    sec.innerHTML = '';
    if (locHead) locHead.hidden = true;
    return;
  }
  sec.hidden = false;
  if (locHead) locHead.hidden = false;

  const cache = readCloudCache();
  const listAll = (cache && Array.isArray(cache.projects)) ? cache.projects : [];
  // filtruj listę chmury również według wybranego katalogu, żeby obie sekcje miały spójną hierarchię!
  const actName = (typeof activeFolder !== 'undefined' && activeFolder && activeFolder !== '__none__' && typeof folderNameById === 'function')
    ? folderNameById(activeFolder).toLowerCase() : '';
  const list = (typeof activeFolder !== 'undefined' && activeFolder === '__none__')
    ? listAll.filter(e => !e.folderName)
    : actName
      ? listAll.filter(e => String(e.folderName || '').toLowerCase() === actName)
      : listAll;
  const dirtyCnt = localProjects.filter(p => isLocalDirty(p)).length;
  const subTxt = cache && cache.fetchedAt
    ? `${cache.folderName || 'Dysk Google'} · odświeżono ${fmtDate(cache.fetchedAt)}`
    : 'Kliknij „Odśwież”, aby pobrać listę aktywnych raportów z Twojego folderu na Dysku Google';

  const cardsHtml = !list.length
    ? `<div class="card empty" style="grid-column:1/-1">Brak raportów w folderze na Dysku Google (albo kliknij <b>🔄 Odśwież</b>).<br><span class="small">Aby wysłać raport z tego urządzenia do chmury, kliknij przy nim <b>⋯ → ☁️ Wyślij na Dysk Google</b>.</span></div>`
    : list.map(entry => {
        const loc = localProjects.find(p => (p.cloudId && p.cloudId === entry.cloudId) || (p.cloudFileId && p.cloudFileId === entry.fileId));
        const md = modeOf(entry.type);
        const stripe = PROJ_STRIPE[entry.type] || '#0284C7';
        const mb = entry.size ? (entry.size / 1048576).toFixed(1).replace('.', ',') + ' MB' : '';
        const st = cloudSyncState(loc, entry);
        const stBadge = st === 'ok'
          ? '<span class="badge sync-ok">✓ Aktualny</span>'
          : '<span class="badge sync-bad">● Nieaktualny</span>';
        const actBtn = st === 'ok'
          ? `<button class="sm soft" data-copen="${esc(loc.id)}">Otwórz</button>`
          : st === 'push'
            ? `<button class="sm pri" data-cup="${esc(loc.id)}">⬆️ Wyślij</button>`
            : `<button class="sm pri" data-cdl="${esc(entry.fileId)}">⬇️ Pobierz</button>`;
        const fBadge = entry.folderName ? `<span class="badge fold">📁 ${esc(entry.folderName)}</span>` : '';
        const metaInfo = [
          entry.itemsCount != null ? `${entry.itemsCount} ${md.items}` : '',
          mb,
          fmtDate(entry.updated)
        ].filter(Boolean).join(' · ');
        return `<div class="card proj" style="--stripe:${stripe}">
          <div class="grow">
            <b>${esc(entry.name)}</b>
            <span class="muted">${esc(metaInfo)}</span>
            <div class="proj-meta">${stBadge}${fBadge}</div>
          </div>
          <div class="row" style="gap:5px;flex:none">
            ${actBtn}
            <button class="sm soft" data-cdel="${esc(entry.fileId)}" title="Usuń z Dysku Google (kosz)">🗑️</button>
          </div>
        </div>`;
      }).join('');

  sec.innerHTML = `<div class="cloud-sec">
    <div class="cloud-head">
      <div>
        <b>☁️ Dysk Google (raporty globalne)</b>
        <div class="muted small">${esc(subTxt)}</div>
      </div>
      <div class="row" style="gap:6px">
        ${dirtyCnt ? `<button class="sm pri" id="bCloudPushAll">⬆️ Wyślij zmiany (${dirtyCnt})</button>` : ''}
        <button class="sm soft" id="bCloudMirror" title="Usuń z urządzenia zarchiwizowane raporty i pobierz aktualny stan z Dysku (1:1)">🧹 Dopasuj 1:1</button>
        <button class="sm soft" id="bCloudSyncLibHome" title="Synchronizuj bibliotekę opisów, katalogi i listę instalacji">📚 Biblioteka</button>
        <button class="sm soft" id="bCloudRefresh">🔄 Odśwież</button>
      </div>
    </div>
    <div class="proj-grid">${cardsHtml}</div>
  </div>`;

  if ($('#bCloudRefresh')) $('#bCloudRefresh').onclick = () => cloudRefreshList(false);
  if ($('#bCloudPushAll')) $('#bCloudPushAll').onclick = () => cloudUploadAllDirty();
  if ($('#bCloudMirror')) $('#bCloudMirror').onclick = () => cloudMirrorSync();
  if ($('#bCloudSyncLibHome')) $('#bCloudSyncLibHome').onclick = () => cloudSyncLibraryAndFolders();
  sec.onclick = e => {
    const dl = e.target.closest('[data-cdl]');
    if (dl) { const en = list.find(x => x.fileId === dl.dataset.cdl); if (en) cloudDownloadProject(en); return; }
    const up = e.target.closest('[data-cup]');
    if (up) { cloudUploadProject(up.dataset.cup, false); return; }
    const op = e.target.closest('[data-copen]');
    if (op) { openProject(op.dataset.copen); return; }
    const rm = e.target.closest('[data-cdel]');
    if (rm) { const en = list.find(x => x.fileId === rm.dataset.cdel); if (en) cloudDeleteRemote(en); }
  };
}

function mergeProfileIntoSet(remote) {
  let addBibl = 0, addFold = 0, addInst = 0;
  if (!remote || typeof remote !== 'object') return { addBibl, addFold, addInst };
  if (Array.isArray(remote.bibl)) {
    if (!Array.isArray(SET.bibl)) SET.bibl = [];
    for (const b of remote.bibl) {
      if (!b || !b.skrot || !b.opis) continue;
      const ex = SET.bibl.find(x => x.skrot.toLowerCase() === String(b.skrot).toLowerCase());
      if (!ex) {
        SET.bibl.push({ skrot: String(b.skrot), inst: String(b.inst || ''), kat: String(b.kat || ''), opis: String(b.opis) });
        addBibl++;
      } else if (String(b.opis).length > String(ex.opis || '').length && !ex.opis) {
        ex.opis = String(b.opis);
      }
    }
  }
  if (Array.isArray(remote.folders)) {
    if (!Array.isArray(SET.folders)) SET.folders = [];
    for (const f of remote.folders) {
      if (!f || !f.id || !f.name) continue;
      const nm = String(f.name).trim();
      if (!nm) continue;
      if (!SET.folders.some(x => x.id === f.id || x.name.toLowerCase() === nm.toLowerCase())) {
        SET.folders.push({ id: String(f.id), name: nm });
        addFold++;
      }
    }
  }
  if (Array.isArray(remote.inst)) {
    if (!Array.isArray(SET.inst)) SET.inst = [];
    for (const ins of remote.inst) {
      const s = String(ins || '').trim();
      if (s && !SET.inst.includes(s)) { SET.inst.push(s); addInst++; }
    }
  }
  saveSet();
  return { addBibl, addFold, addInst };
}

async function cloudSyncLibraryAndFolders() {
  if (!cloudConfigured()) {
    await info('Brak konfiguracji Dysku Google', 'Najpierw wpisz adres Web App i token w ⚙️ Ustawienia → „Dysk Google – synchronizacja”.');
    return;
  }
  dlg('<h3>Synchronizacja biblioteki i katalogów…</h3><div class="prog"><i id="pg" style="width:35%"></i></div><p class="muted" id="pgT">Pobieranie z Dysku Google…</p>');
  try {
    const r = await cloudGet('getProfile');
    const diff = mergeProfileIntoSet(r.profile);
    if ($('#pg')) $('#pg').style.width = '75%';
    if ($('#pgT')) $('#pgT').textContent = 'Zapisywanie scalonej biblioteki i katalogów na Dysku Google…';
    const payload = {
      bibl: Array.isArray(SET.bibl) ? SET.bibl : [],
      folders: Array.isArray(SET.folders) ? SET.folders : [],
      inst: Array.isArray(SET.inst) ? SET.inst : []
    };
    await cloudPost('saveProfile', { profile: payload });
    dlgClose();
    if ($('#biblCnt')) $('#biblCnt').textContent = payload.bibl.length;
    if ($('#sInst')) $('#sInst').value = payload.inst.join('\n');
    if (activeViewId() === 'vHome') await renderHome();
    const addedTxt = [
      diff.addBibl ? `+${diff.addBibl} haseł` : '',
      diff.addFold ? `+${diff.addFold} katalogów` : '',
      diff.addInst ? `+${diff.addInst} instalacji` : ''
    ].filter(Boolean).join(', ');
    toast(`Zsynchronizowano ✓ (hasła: ${payload.bibl.length}, katalogi: ${payload.folders.length}${addedTxt ? ' · pobrano: ' + addedTxt : ''})`, 4000);
  } catch (err) {
    dlgClose();
    await info('Nie udało się zsynchronizować biblioteki', err.message + '\n\nJeśli aktualizowałeś kod Code.gs – pamiętaj w script.google.com kliknąć: Wdróż → Zarządzaj wdrożeniami → Edytuj (ołówek) → Nowa wersja → Wdróż.');
  }
}

// ====================================================================== Bezpieczne „Dopasuj do Dysku (1:1)” – sprząta zarchiwizowane i synchronizuje
function computeMirrorPlan(localProjects, localFolders, cloudProjects, cloudSubfolders) {
  const cloudByCid = new Map(), cloudByFid = new Map();
  for (const e of cloudProjects) {
    if (e.cloudId) cloudByCid.set(e.cloudId, e);
    if (e.fileId) cloudByFid.set(e.fileId, e);
  }
  const findCloud = p => (p.cloudId && cloudByCid.get(p.cloudId)) || (p.cloudFileId && cloudByFid.get(p.cloudFileId)) || null;
  const findLocal = e => localProjects.find(p => (p.cloudId && p.cloudId === e.cloudId) || (p.cloudFileId && p.cloudFileId === e.fileId)) || null;

  const toRemoveSafe = [];
  const protectedLocal = [];
  for (const p of localProjects) {
    const inCloud = findCloud(p);
    if (inCloud) continue;
    const syncedClean = !!(p.cloudFileId && !isLocalDirty(p));
    if (syncedClean) toRemoveSafe.push(p);
    else protectedLocal.push(p);
  }

  const toDownload = [];
  for (const e of cloudProjects) {
    const loc = findLocal(e);
    if (!loc) toDownload.push({ entry: e, existing: null, kind: 'new' });
    else if (loc.cloudFileId !== e.fileId) {
      toDownload.push({ entry: e, existing: loc, kind: 'update' });
    }
  }

  const cloudFolderNamesLow = new Set();
  const cloudFolderNames = [];
  const addCfn = nm => {
    const c = String(nm || '').trim();
    if (!c) return;
    const low = c.toLowerCase();
    if (!cloudFolderNamesLow.has(low)) { cloudFolderNamesLow.add(low); cloudFolderNames.push(c); }
  };
  for (const s of (cloudSubfolders || [])) addCfn(s);
  for (const e of cloudProjects) addCfn(e.folderName);

  const localNamesLow = new Set((localFolders || []).map(f => String(f.name || '').toLowerCase()));
  const foldersToAdd = cloudFolderNames.filter(nm => !localNamesLow.has(nm.toLowerCase()));

  const remIds = new Set(toRemoveSafe.map(p => p.id));
  const remainingProjs = localProjects.filter(p => !remIds.has(p.id));
  const usedFolderIdsSafe = new Set(remainingProjs.map(p => p.folderId).filter(Boolean));
  const foldersToRemoveSafe = (localFolders || []).filter(f => !cloudFolderNamesLow.has(String(f.name || '').toLowerCase()) && !usedFolderIdsSafe.has(f.id));
  const foldersToRemoveForce = (localFolders || []).filter(f => !cloudFolderNamesLow.has(String(f.name || '').toLowerCase()));

  return { toRemoveSafe, protectedLocal, toDownload, foldersToAdd, foldersToRemoveSafe, foldersToRemoveForce };
}

async function cloudMirrorSync() {
  if (!cloudConfigured()) {
    await info('Brak konfiguracji Dysku Google', 'Najpierw skonfiguruj adres Web App i token w ⚙️ Ustawieniach.');
    return;
  }
  dlg('<h3>Sprawdzanie Dysku Google…</h3><div class="prog"><i style="width:45%"></i></div><p class="muted">Porównuję zawartość folderu na Dysku z tym urządzeniem…</p>');
  let r;
  try {
    r = await cloudGet('list');
  } catch (err) {
    dlgClose();
    await info('Nie udało się odczytać Dysku Google', err.message);
    return;
  }
  const cloudProjects = r.projects || [];
  const cloudSubfolders = r.subfolders || [];
  saveCloudCache({ folderName: r.folderName || 'Dysk Google', subfolders: cloudSubfolders, projects: cloudProjects, fetchedAt: Date.now() });

  const localProjects = await all('projects');
  const localFolders = typeof getFolders === 'function' ? getFolders().slice() : [];
  const plan = computeMirrorPlan(localProjects, localFolders, cloudProjects, cloudSubfolders);
  dlgClose();

  const nothingSafe = !plan.toRemoveSafe.length && !plan.toDownload.length && !plan.foldersToAdd.length && !plan.foldersToRemoveSafe.length;
  if (nothingSafe && !plan.protectedLocal.length) {
    await renderHome();
    toast('Urządzenie jest już idealnie 1:1 z Dyskiem Google ✓', 3200);
    return;
  }

  const listNames = (arr, fn) => arr.slice(0, 6).map(x => `• ${esc(fn(x))}`).join('<br>') + (arr.length > 6 ? `<br><i>…i jeszcze ${arr.length - 6}</i>` : '');
  const choice = await new Promise(res => {
    dlg(`<h3>🧹 Dopasuj do Dysku Google (1:1)</h3>
      <p class="muted small">Folder: <b>${esc(r.folderName || 'Dysk Google')}</b> (podfoldery archiwum <code>xARCHIWUM</code> i <code>_…</code> są automatycznie pomijane).</p>
      ${plan.toRemoveSafe.length || plan.foldersToRemoveSafe.length ? `
        <div class="card" style="background:rgba(220,38,38,.05);border-color:rgba(220,38,38,.3);margin-bottom:8px;padding:10px">
          <b class="small" style="color:var(--kr)">Usunę z urządzenia (zarchiwizowane na Dysku): ${plan.toRemoveSafe.length} rap.${plan.foldersToRemoveSafe.length ? `, ${plan.foldersToRemoveSafe.length} pustych kat.` : ''}</b>
          <div class="small muted" style="margin-top:4px">
            ${plan.toRemoveSafe.length ? listNames(plan.toRemoveSafe, p => p.name) : ''}
            ${plan.foldersToRemoveSafe.length ? (plan.toRemoveSafe.length ? '<br>' : '') + listNames(plan.foldersToRemoveSafe, f => '📁 ' + f.name) : ''}
          </div>
        </div>` : ''}
      ${plan.toDownload.length || plan.foldersToAdd.length ? `
        <div class="card" style="background:rgba(29,78,216,.05);border-color:rgba(29,78,216,.3);margin-bottom:8px;padding:10px">
          <label class="row" style="gap:8px;margin:0;cursor:pointer"><input type="checkbox" id="mirDl" checked style="width:18px;height:18px;margin:0"> <b class="small" style="color:var(--pri)">Pobierz / zaktualizuj z Dysku: ${plan.toDownload.length} rap.${plan.foldersToAdd.length ? `, +${plan.foldersToAdd.length} kat.` : ''}</b></label>
          <div class="small muted" style="margin-top:4px">
            ${plan.toDownload.length ? listNames(plan.toDownload, x => (x.kind === 'update' ? '↻ ' : '⬇️ ') + x.entry.name + (x.entry.folderName ? ' (📁 ' + x.entry.folderName + ')' : '')) : ''}
            ${plan.foldersToAdd.length ? (plan.toDownload.length ? '<br>' : '') + listNames(plan.foldersToAdd, nm => '📁 nowy katalog: ' + nm) : ''}
          </div>
        </div>` : ''}
      ${plan.protectedLocal.length ? `
        <div class="card" style="background:rgba(217,119,6,.06);border-color:rgba(217,119,6,.35);margin-bottom:8px;padding:10px">
          <b class="small" style="color:#B45309">🛡️ Chronione (niewysłane lokalne zmiany – pozostaną): ${plan.protectedLocal.length}</b>
          <div class="small muted" style="margin-top:4px">${listNames(plan.protectedLocal, p => p.name)}</div>
          <label class="row" style="gap:8px;margin-top:8px;cursor:pointer;font-weight:500"><input type="checkbox" id="mirForce" style="width:18px;height:18px;margin:0"><span class="small" style="color:var(--kr)">Pełne lustro 1:1 — usuń także te niewysłane lokalne raporty</span></label>
        </div>` : ''}
      <div class="row" style="margin-top:12px"><button class="grow soft" id="dClose">Anuluj</button><button class="pri grow" id="mirGo">Wykonaj dopasowanie</button></div>`);
    $('#dClose').onclick = () => { dlgClose(); res(null); };
    $('#mirGo').onclick = () => {
      const doDl = $('#mirDl') ? !!$('#mirDl').checked : false;
      const force = $('#mirForce') ? !!$('#mirForce').checked : false;
      dlgClose();
      res({ doDl, force });
    };
  });
  if (!choice) return;

  const delProjs = choice.force ? plan.toRemoveSafe.concat(plan.protectedLocal) : plan.toRemoveSafe;
  const delFolds = choice.force ? plan.foldersToRemoveForce : plan.foldersToRemoveSafe;
  const dlList = choice.doDl ? plan.toDownload : [];
  const totalSteps = Math.max(1, delProjs.length + dlList.length + 1);
  let step = 0;

  dlg('<h3>Dopasowywanie 1:1…</h3><div class="prog"><i id="pg" style="width:5%"></i></div><p class="muted" id="pgT">Sprzątanie…</p>');
  try {
    // 1) usuń zarchiwizowane (i opcjonalnie niewysłane przy force)
    for (const p of delProjs) {
      step++;
      if ($('#pg')) $('#pg').style.width = Math.round(step / totalSteps * 100) + '%';
      if ($('#pgT')) $('#pgT').textContent = 'Usuwanie z urządzenia: ' + p.name;
      await deleteProject(p.id);
    }
    // 2) zsynchronizuj katalogi
    if (typeof getFolders === 'function') {
      const delFoldIds = new Set(delFolds.map(f => f.id));
      SET.folders = getFolders().filter(f => !delFoldIds.has(f.id));
      for (const nm of plan.foldersToAdd) {
        if (!SET.folders.some(x => x.name.toLowerCase() === nm.toLowerCase())) {
          SET.folders.push({ id: 'f_' + uid(), name: nm });
        }
      }
      if (typeof activeFolder !== 'undefined' && delFoldIds.has(activeFolder)) activeFolder = '';
      saveSet();
    }
    // 3) pobierz / zaktualizuj z Dysku
    for (const item of dlList) {
      step++;
      if ($('#pg')) $('#pg').style.width = Math.round(step / totalSteps * 100) + '%';
      if ($('#pgT')) $('#pgT').textContent = 'Pobieranie: ' + item.entry.name;
      const dl = await cloudGet('download', { fileId: item.entry.fileId });
      const blob = base64ToBlob(dl.dataBase64, 'application/zip');
      await importCloudZip(blob, item.entry, item.existing || null);
    }
    dlgClose();
    await askPersist();
    await renderHome();
    const parts = [];
    if (delProjs.length) parts.push(`usunięto z telefonu: ${delProjs.length}`);
    if (dlList.length) parts.push(`pobrano/zaktualizowano: ${dlList.length}`);
    if (delFolds.length || plan.foldersToAdd.length) parts.push(`katalogi: +${plan.foldersToAdd.length}/-${delFolds.length}`);
    toast('Dopasowano 1:1 ✓' + (parts.length ? ' (' + parts.join(', ') + ')' : ''), 4000);
  } catch (err) {
    dlgClose();
    await renderHome();
    await info('Błąd podczas dopasowywania 1:1', err.message || String(err));
  }
}

function showCloudHelpDialog() {
  dlg(`<h3>Wdrożenie mostka Google Apps Script (2 min)</h3>
    <ol class="info-list" style="padding-left:18px">
      <li>Na Dysku Google utwórz folder (np. <b>PRZEGLAD_SYNC</b>) i skopiuj jego <b>ID</b> z adresu URL po <code>/folders/</code>.</li>
      <li>Wejdź na <b>script.google.com</b> → <i>Nowy projekt</i> → wklej gotowy kod z pliku <code>GoogleDriveSync_Code.gs</code>.</li>
      <li>Wpisz swoje <code>FOLDER_ID</code> oraz własne hasło <code>SECRET_TOKEN</code>.</li>
      <li>Kliknij <b>Wdróż → Nowe wdrożenie → Aplikacja internetowa</b>:<br>
        • Wykonaj jako: <b>Ja</b><br>
        • Kto ma dostęp: <b>Każdy</b> (dostęp chroni Twój tajny token!).</li>
      <li>Skopiuj link kończący się na <code>/exec</code> i wklej go z tokenem w Ustawieniach na iPhonie, iPadzie i PC.</li>
    </ol>
    <p class="muted small">Pliki w tym folderze to zwykłe paczki <code>.zip</code> zgodne z Excelem V4 — możesz je też otwierać bezpośrednio na komputerze.</p>
    <div class="row" style="margin-top:12px"><button class="pri grow" id="dClose">Zamknij</button></div>`);
  $('#dClose').onclick = dlgClose;
}
