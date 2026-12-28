'use strict';
// ======================================================================
//  Przegląd instalacji V6 – IndexedDB, bloby, miniaturki i kopia całej bazy
// ======================================================================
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
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function tx(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then(v => out = v);
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const put = (st, v) => tx(st, 'readwrite', s => req(s.put(v)));
const get = (st, k) => tx(st, 'readonly', s => req(s.get(k)));
const del = (st, k) => tx(st, 'readwrite', s => req(s.delete(k)));
const all = st => tx(st, 'readonly', s => req(s.getAll()));
const byProj = (st, pid) => tx(st, 'readonly', s => req(s.index('p').getAll(pid)));

async function putBlob(blob) {
  if (!blob || !blob.size) throw new Error('pusty plik obrazu');
  const id = uid();
  await put('blobs', { id, blob });
  return id;
}
async function getBlob(id) {
  if (!id) return null;
  const r = await get('blobs', id);
  return r ? r.blob : null;
}
async function delBlob(id) {
  if (!id) return;
  revokeUrl(id);
  await del('blobs', id);
}
async function kopiujBlob(id) {
  if (!id) return null;
  const b = await getBlob(id);
  return b ? putBlob(b) : null;
}
async function askPersist() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
}

// ---- zarządzanie adresami ObjectURL (zwalnianymi przy zmianie widoku / usunięciu)
const urls = new Map();
async function blobUrl(id) {
  if (!id) return '';
  if (urls.has(id)) return urls.get(id);
  const b = await getBlob(id);
  if (!b) return '';
  const u = URL.createObjectURL(b);
  urls.set(id, u);
  return u;
}
function revokeUrl(id) {
  const u = urls.get(id);
  if (u) { URL.revokeObjectURL(u); urls.delete(id); }
}
function revokeAll() {
  for (const u of urls.values()) URL.revokeObjectURL(u);
  urls.clear();
}

// ---- lekkie miniaturki (~320px JPEG) dla listy usterek – 15x mniej RAM w Safari
async function putThumbFromBlob(blob) {
  try {
    const tb = await makeThumb(blob, 320, 0.72);
    return await putBlob(tb);
  } catch (e) {
    return null;
  }
}
const thumbBusy = new Map();
async function getThumbUrl(it, usePo) {
  const srcKey = usePo ? 'photoPo' : 'photo';
  const thKey = usePo ? 'photoPoThumb' : 'photoThumb';
  const srcId = it[srcKey];
  if (!srcId) return '';
  if (it[thKey]) {
    const u = await blobUrl(it[thKey]);
    if (u) return u;
  }
  // leniwe dogenerowanie miniaturki dla starszych projektów z V5
  const lockKey = it.id + ':' + thKey;
  if (thumbBusy.has(lockKey)) return thumbBusy.get(lockKey);
  const p = (async () => {
    try {
      const b = await getBlob(srcId);
      if (!b) return '';
      const tid = await putThumbFromBlob(b);
      if (!tid) return await blobUrl(srcId);
      if (ITEMS.includes(it)) {
        it[thKey] = tid;
        await put('items', it);
        return await blobUrl(tid);
      } else {
        await delBlob(tid);
        return '';
      }
    } catch (e) {
      return await blobUrl(srcId);
    } finally {
      thumbBusy.delete(lockKey);
    }
  })();
  thumbBusy.set(lockKey, p);
  return p;
}

// ---- pełna kopia zapasowa całej bazy (wszystkie projekty + biblioteka + ustawienia + logo, BEZ kluczy API)
async function exportFullBackup() {
  const projs = await all('projects');
  const plans = await all('plans');
  const items = await all('items');
  if (!projs.length && !SET.bibl.length && !SET.logo) {
    toast('Brak danych do utworzenia kopii');
    return;
  }
  dlg('<h3>Pełna kopia zapasowa…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">Zbieranie danych…</p>');
  try {
    const zip = new JSZip();
    const blobIds = new Set();
    if (SET.logo) blobIds.add(SET.logo);
    for (const p of projs) if (p.photoObj) blobIds.add(p.photoObj);
    for (const pl of plans) { if (pl.blobId) blobIds.add(pl.blobId); if (pl.prevBlobId) blobIds.add(pl.prevBlobId); }
    for (const it of items) {
      // nie pakujemy miniaturek – przy odtworzeniu wygenerują się same (mniejsza paczka!)
      for (const k of ['photo', 'photoOrig', 'photo2', 'photoPo']) if (it[k]) blobIds.add(it[k]);
      if (typeof rdBlobIds === 'function') for (const bid of rdBlobIds(it)) blobIds.add(bid);
    }
    const cleanItems = items.map(it => {
      const c = Object.assign({}, it);
      delete c.photoThumb; delete c.photoPoThumb;
      return c;
    });
    // ustawienia BEZ klucza API i tokenu chmury!
    const safeSet = Object.assign({}, SET);
    delete safeSet.ai;
    delete safeSet.cloud;
    const blobList = [...blobIds];
    let n = 0;
    for (const bid of blobList) {
      n++;
      const b = await getBlob(bid);
      if (b) zip.file('blobs/' + bid + '.bin', b);
      if (n % 5 === 0 || n === blobList.length) {
        $('#pg').style.width = (n / Math.max(1, blobList.length) * 80) + '%';
        $('#pgT').textContent = 'Pliki: ' + n + ' z ' + blobList.length;
      }
    }
    zip.file('backup.json', JSON.stringify({
      format: 'przeglad-backup-v6',
      version: APP_VER,
      exportedAt: Date.now(),
      settings: safeSet,
      projects: projs,
      plans,
      items: cleanItems
    }, null, 1));
    $('#pgT').textContent = 'Pakowanie archiwum…';
    const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', mimeType: 'application/zip' }, m => {
      $('#pg').style.width = (80 + m.percent * 0.2) + '%';
    });
    const name = 'Kopia_calosci_Przeglad_' + today() + '.zip';
    await offerFile(blob, name, 'application/zip',
      `<b>${esc(name)}</b><br><span class="muted">${projs.length} projektów · ${items.length} pozycji · ${SET.bibl.length} haseł w bibliotece</span><br><span class="muted small">Zawiera wszystkie przeglądy, rzuty, zdjęcia, dane inspektora, logo i bibliotekę (bez kluczy API). Przywrócisz ją przyciskiem „Przywróć kopię całości”.</span>`, null);
  } catch (err) {
    dlgClose();
    await info('Kopia zapasowa nie powiodła się', err.message || String(err));
  }
}

async function importFullBackup(file) {
  dlg('<h3>Przywracanie kopii całości…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">Sprawdzanie archiwum…</p>');
  const addedPids = [];
  try {
    const zip = await JSZip.loadAsync(file);
    const bf = zip.file('backup.json');
    if (!bf) throw new Error('To nie jest plik pełnej kopii zapasowej (brak backup.json). Pojedynczy przegląd wczytasz przyciskiem „Importuj paczkę”.');
    const data = JSON.parse(await bf.async('string'));
    const projs = Array.isArray(data.projects) ? data.projects : [];
    const plans = Array.isArray(data.plans) ? data.plans : [];
    const items = Array.isArray(data.items) ? data.items : [];
    const existing = new Set((await all('projects')).map(p => p.id));
    const dupCnt = projs.filter(p => existing.has(p.id)).length;
    dlgClose();
    const ok = await confirmDlg(
      'Przywrócić pełną kopię?',
      `W pliku: ${projs.length} projektów, ${items.length} pozycji` +
      (dupCnt ? ` (${dupCnt} już istnieje na tym urządzeniu – zostaną pominięte bez nadpisywania)` : '') +
      '. Ustawienia i biblioteka zostaną połączone z bieżącymi.',
      'Przywróć',
      false
    );
    if (!ok) return;
    dlg('<h3>Przywracanie kopii całości…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">Zapisywanie…</p>');
    const loadBlob = async oldId => {
      if (!oldId) return null;
      const zf = zip.file('blobs/' + oldId + '.bin');
      if (!zf) return null;
      const ab = await zf.async('blob');
      return putBlob(new Blob([ab], { type: 'image/jpeg' }));
    };
    const toImport = projs.filter(p => !existing.has(p.id));
    let done = 0;
    const total = Math.max(1, toImport.length);
    for (const srcP of toImport) {
      done++;
      $('#pgT').textContent = 'Projekt ' + done + ' z ' + toImport.length + ': ' + (srcP.name || '');
      $('#pg').style.width = (done / total * 90) + '%';
      const np = Object.assign({}, srcP, { photoObj: await loadBlob(srcP.photoObj) });
      await put('projects', np);
      addedPids.push(np.id);
      const pPlans = plans.filter(pl => pl.projectId === srcP.id);
      for (const pl of pPlans) {
        await put('plans', Object.assign({}, pl, {
          blobId: await loadBlob(pl.blobId),
          prevBlobId: await loadBlob(pl.prevBlobId)
        }));
      }
      const pItems = items.filter(it => it.projectId === srcP.id);
      for (const it of pItems) {
        const nf = it.f ? JSON.parse(JSON.stringify(it.f)) : undefined;
        if (nf && nf.rd) {
          const remapPkt = async obj => {
            if (!obj || typeof obj !== 'object') return;
            for (const k of Object.keys(obj)) {
              if (obj[k] && obj[k].photo) obj[k].photo = await loadBlob(obj[k].photo);
              if (obj[k] && obj[k].photoOrig) obj[k].photoOrig = await loadBlob(obj[k].photoOrig);
            }
          };
          await remapPkt(nf.rd.pkt);
          if (nf.rd.byTpl && typeof nf.rd.byTpl === 'object') {
            for (const tk of Object.keys(nf.rd.byTpl)) await remapPkt(nf.rd.byTpl[tk]);
          }
          if (Array.isArray(nf.rd.extra)) for (const ex of nf.rd.extra) {
            if (ex.photo) ex.photo = await loadBlob(ex.photo);
            if (ex.photoOrig) ex.photoOrig = await loadBlob(ex.photoOrig);
          }
          if (Array.isArray(nf.rd.photos)) for (const ph of nf.rd.photos) {
            if (ph.photo) ph.photo = await loadBlob(ph.photo);
            if (ph.photoOrig) ph.photoOrig = await loadBlob(ph.photoOrig);
          }
        }
        const ni = Object.assign({}, it, {
          photo: await loadBlob(it.photo),
          photoOrig: await loadBlob(it.photoOrig),
          photo2: await loadBlob(it.photo2),
          photoPo: await loadBlob(it.photoPo),
          photoThumb: null,
          photoPoThumb: null,
          f: nf
        });
        await put('items', ni);
      }
    }
    // ustawienia + biblioteka + logo (bez nadpisywania klucza API!)
    if (data.settings && typeof data.settings === 'object') {
      const s = data.settings;
      if (Array.isArray(s.folders)) {
        if (!Array.isArray(SET.folders)) SET.folders = [];
        for (const f of s.folders) {
          if (!f || !f.id || !f.name) continue;
          if (!SET.folders.some(x => x.id === f.id)) SET.folders.push({ id: f.id, name: f.name });
        }
      }
      if (Array.isArray(s.inst) && s.inst.length) SET.inst = [...new Set(SET.inst.concat(s.inst))];
      if (Array.isArray(s.bibl)) {
        for (const b of s.bibl) {
          if (!b || !b.skrot || !b.opis) continue;
          if (!SET.bibl.some(x => x.skrot.toLowerCase() === b.skrot.toLowerCase())) SET.bibl.push(b);
        }
      }
      if (s.insp && typeof s.insp === 'object') {
        SET.insp = Object.assign({}, s.insp, SET.insp || {});
      }
      if (!SET.logo && s.logo) SET.logo = await loadBlob(s.logo);
      saveSet();
    }
    dlgClose();
    await askPersist();
    await renderHome();
    toast(`Przywrócono ${toImport.length} projektów` + (dupCnt ? ` (pominięto ${dupCnt} istniejących)` : ''), 4000);
  } catch (err) {
    for (const pid of addedPids) { try { await deleteProject(pid); } catch (e2) {} }
    dlgClose();
    await info('Przywracanie nie powiodło się', err.message || String(err));
  }
}
