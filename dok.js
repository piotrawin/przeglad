'use strict';
// ======================================================================
//  V6: Weryfikacja dokumentacji projektowej + Info V6 + Redaktor AI API
//  – chmurki rewizyjne i prostokąty (z 2-palcowym pinch-zoom w trakcie rysowania!)
//  – automatyczne wycinki (crop) PRZED i PO + miniaturki + auto-kolor przy zmianie klasyf.
//  – podmiana podkładu na nową rewizję + przełącznik Stara ↔ Nowa
//  – Redaktor AI: nagłówek x-goog-api-key, opcja sessionStorage, paczkowanie (batching)
// ======================================================================

let docTool = 'cloud';        // 'pin' | 'rect' | 'cloud'
let docShapeTarget = null;    // id uwagi, do której dopisujemy kolejny kształt
let showOldRev = false;       // przełącznik podglądu: stara vs nowa rewizja arkusza
let replPlanId = null;

function docAddHint() {
  if (docShapeTarget) {
    const it = ITEMS.find(i => i.id === docShapeTarget);
    return 'Uwaga ' + (it ? num(it.nr, 0) : '') + ': przeciągnij, aby dodać ' + (docTool === 'rect' ? 'prostokąt' : 'chmurkę') + ' (2 palce = zoom/przesuw)';
  }
  return docTool === 'pin'
    ? 'Stuknij w arkusz (pinezka)'
    : ('Przeciągnij (' + (docTool === 'rect' ? 'prostokąt' : 'chmurka') + ') · 2 palce = zoom');
}

if ($('#addTools')) {
  $('#addTools').addEventListener('click', e => {
    const b = e.target.closest('[data-dt]'); if (!b) return;
    if (docShapeTarget && b.dataset.dt === 'pin') { toast('Do kolejnego zaznaczenia wybierz Prostokąt lub Chmurkę'); return; }
    docTool = b.dataset.dt;
    document.querySelectorAll('#addTools button').forEach(x => x.classList.toggle('on', x === b));
    $('#board').classList.toggle('drawing', !!(addMode && isDoc() && docTool !== 'pin'));
    if (addMode) hint(docAddHint());
  });
}

// ====================================================================== render warstwy SVG na arkuszu
let annDraft = null;

function renderAnn() {
  const svg = $('#annSvg');
  if (!svg) return;
  if (!curPlan || !isDoc()) { svg.innerHTML = ''; return; }
  const W = curPlan.w || 1000, H = curPlan.h || 1000;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const sw = Math.max(2.5, Math.max(W, H) / 360);
  const br = Math.max(13, Math.max(W, H) / 85);
  const parts = [];
  for (const it of ITEMS.filter(i => i.planId === curPlan.id)) {
    const shapes = it.f && Array.isArray(it.f.shapes) ? it.f.shapes : [];
    if (!shapes.length) continue;
    const col = resCol(it) || ['#1F3864', '#fff'];
    const isSel = it.id === selPin;
    const nr = String(num(it.nr, 0));
    for (const s of shapes) {
      const x1 = clamp01(s.x1) * W, y1 = clamp01(s.y1) * H, x2 = clamp01(s.x2) * W, y2 = clamp01(s.y2) * H;
      const rw = Math.max(4, x2 - x1), rh = Math.max(4, y2 - y1);
      const fill = col[0] + '22';
      const extra = isSel ? ` filter="drop-shadow(0 0 ${sw * 2}px #00b0f0)"` : '';
      if (s.t === 'cloud') {
        const d = cloudSvgPath(x1, y1, x2, y2, Math.max(14, Math.min(rw, rh) * 0.28, Math.max(W, H) / 60));
        parts.push(`<path class="ann-hit" data-id="${esc(it.id)}" d="${d}" fill="${fill}" stroke="${col[0]}" stroke-width="${sw}" stroke-linejoin="round"${extra}/>`);
      } else {
        parts.push(`<rect class="ann-hit" data-id="${esc(it.id)}" x="${x1.toFixed(1)}" y="${y1.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" fill="${fill}" stroke="${col[0]}" stroke-width="${sw}"${extra}/>`);
      }
      parts.push(`<g class="ann-hit" data-id="${esc(it.id)}"><circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="${br.toFixed(1)}" fill="${col[0]}" stroke="#fff" stroke-width="${(br / 6).toFixed(1)}"/>` +
        `<text x="${x1.toFixed(1)}" y="${(y1 + br * 0.35).toFixed(1)}" text-anchor="middle" fill="${col[1] || '#fff'}" font-size="${(br * 1.05).toFixed(1)}" font-weight="700" font-family="system-ui,Arial,sans-serif">${esc(nr)}</text></g>`);
    }
  }
  if (annDraft) {
    const x1 = annDraft.x1 * W, y1 = annDraft.y1 * H, x2 = annDraft.x2 * W, y2 = annDraft.y2 * H;
    const rw = Math.max(2, x2 - x1), rh = Math.max(2, y2 - y1);
    if (annDraft.t === 'cloud') {
      const d = cloudSvgPath(x1, y1, x2, y2, Math.max(14, Math.min(rw, rh) * 0.28, Math.max(W, H) / 60));
      parts.push(`<path d="${d}" fill="rgba(192,0,0,0.12)" stroke="#C00000" stroke-width="${sw}" stroke-dasharray="${sw * 2} ${sw * 1.5}"/>`);
    } else {
      parts.push(`<rect x="${x1.toFixed(1)}" y="${y1.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" fill="rgba(192,0,0,0.12)" stroke="#C00000" stroke-width="${sw}" stroke-dasharray="${sw * 2} ${sw * 1.5}"/>`);
    }
  }
  svg.innerHTML = parts.join('');
}

if ($('#annSvg')) {
  $('#annSvg').addEventListener('click', e => {
    const g = e.target.closest('[data-id]'); if (!g) return;
    e.stopPropagation();
    if (moveItem || (addMode && docTool !== 'pin') || Date.now() - lastPinch < 350) return;
    openItem(g.dataset.id);
  });
}

// ====================================================================== rysowanie chmurek/prostokątów + 2-palcowy pinch-zoom i pan
let annPtr = null, annStart = null;
const drawPtrs = new Map();
let drawPinch = null;

function boardRelPt(e) {
  const r = $('#board').getBoundingClientRect();
  return [clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height)];
}
if ($('#board')) {
  $('#board').addEventListener('pointerdown', e => {
    if (!addMode || !isDoc() || docTool === 'pin' || !curPlan || moveItem) return;
    e.preventDefault();
    try { $('#board').setPointerCapture(e.pointerId); } catch (x) {}
    drawPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // drugi palec na ekranie → anuluj rysowaną chmurkę i przełącz w locie na 2-palcowy zoom + przesuw
    if (drawPtrs.size >= 2) {
      annPtr = null; annStart = null; annDraft = null; renderAnn();
      const [a, b] = [...drawPtrs.values()];
      drawPinch = {
        d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        mx: (a.x + b.x) / 2,
        my: (a.y + b.y) / 2
      };
      return;
    }
    if (annPtr !== null) return;
    annPtr = e.pointerId;
    annStart = boardRelPt(e);
    annDraft = { t: docTool, x1: annStart[0], y1: annStart[1], x2: annStart[0], y2: annStart[1] };
    renderAnn();
  });

  $('#board').addEventListener('pointermove', e => {
    if (!drawPtrs.has(e.pointerId)) return;
    drawPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (drawPtrs.size >= 2 && drawPinch) {
      const [a, b] = [...drawPtrs.values()];
      const d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const st = $('#stage');
      st.scrollLeft -= (mx - drawPinch.mx);
      st.scrollTop -= (my - drawPinch.my);
      zoomAt(zoom * (d / drawPinch.d), mx, my);
      drawPinch.d = d; drawPinch.mx = mx; drawPinch.my = my;
      lastPinch = Date.now();
      return;
    }

    if (annPtr === null || e.pointerId !== annPtr || !annStart) return;
    const pt = boardRelPt(e);
    const rc = normRect(annStart[0], annStart[1], pt[0], pt[1]);
    annDraft = Object.assign({ t: docTool }, rc);
    renderAnn();
  });

  async function finishAnnDraw(e) {
    drawPtrs.delete(e.pointerId);
    if (drawPtrs.size < 2) {
      if (drawPinch) { lastPinch = Date.now(); drawPinch = null; }
    }
    if (annPtr === null || e.pointerId !== annPtr) return;
    const draft = annDraft;
    annPtr = null; annStart = null; annDraft = null;
    if (!draft || !curPlan) { renderAnn(); return; }
    const minSz = 0.012;
    if (draft.x2 - draft.x1 < minSz && draft.y2 - draft.y1 < minSz) {
      renderAnn(); toast('Przeciągnij, aby zaznaczyć większy obszar (lub przełącz na „Pinezka”)');
      return;
    }
    const cx = (draft.x1 + draft.x2) / 2, cy = (draft.y1 + draft.y2) / 2;
    if (docShapeTarget) {
      const it = ITEMS.find(i => i.id === docShapeTarget);
      docShapeTarget = null; setAdd(false);
      if (it) {
        it.planId = curPlan.id;
        const f = itF(it); if (!Array.isArray(f.shapes)) f.shapes = [];
        f.shapes.push(draft);
        it.x = cx; it.y = cy;
        await autoCropItem(it, curPlan);
        await saveItem(it);
        renderPins(); openItem(it.id);
        toast('Dodano zaznaczenie (' + f.shapes.length + ')');
      }
      return;
    }
    const it = await newItem(curPlan.id, cx, cy);
    const f = itF(it); f.shapes = [draft];
    await autoCropItem(it, curPlan);
    await saveItem(it);
    renderPins(); openItem(it.id);
  }
  $('#board').addEventListener('pointerup', finishAnnDraw);
  $('#board').addEventListener('pointercancel', e => {
    drawPtrs.delete(e.pointerId);
    if (drawPtrs.size < 2) drawPinch = null;
    if (e.pointerId === annPtr) { annPtr = null; annStart = null; annDraft = null; renderAnn(); }
  });
}

// przyciski w arkuszu uwagi dokumentacyjnej
if ($('#shAddShape')) {
  $('#shAddShape').onclick = async () => {
    const it = editItem; if (!it || !PLANS.length) return;
    await closeSheet();
    const pl = PLANS.find(p => p.id === it.planId); if (pl) curPlan = pl;
    if (docTool === 'pin') docTool = 'cloud';
    document.querySelectorAll('#addTools button').forEach(x => x.classList.toggle('on', x.dataset.dt === docTool));
    docShapeTarget = it.id;
    await showPlan();
    setAdd(true);
  };
}
if ($('#shDelShape')) {
  $('#shDelShape').onclick = async () => {
    const it = editItem; if (!it || !it.f || !Array.isArray(it.f.shapes) || !it.f.shapes.length) return;
    it.f.shapes.pop();
    // zaktualizuj współrzędne środka do ostatniego pozostałego kształtu
    if (it.f.shapes.length) {
      const lastS = it.f.shapes[it.f.shapes.length - 1];
      it.x = (clamp01(lastS.x1) + clamp01(lastS.x2)) / 2;
      it.y = (clamp01(lastS.y1) + clamp01(lastS.y2)) / 2;
    }
    const pl = PLANS.find(p => p.id === it.planId);
    if (pl) await autoCropItem(it, pl);
    await saveItem(it);
    openItem(it.id);
    toast('Usunięto ostatnie zaznaczenie');
  };
}
if ($('#shRecrop')) {
  $('#shRecrop').onclick = async () => {
    const it = editItem; if (!it) return;
    const pl = PLANS.find(p => p.id === it.planId); if (!pl) { toast('Uwaga nie ma przypisanego arkusza'); return; }
    await autoCropItem(it, pl, 'photo');
    await saveItem(it);
    await showPhoto(it);
    toast('Odświeżono wycinek z aktualnego arkusza');
  };
}
if ($('#shCropPo')) {
  $('#shCropPo').onclick = async () => {
    const it = editItem; if (!it) return;
    const pl = PLANS.find(p => p.id === it.planId); if (!pl) { toast('Uwaga nie ma przypisanego arkusza'); return; }
    await autoCropItem(it, pl, 'photoPo');
    if ((it.status || verOpenStat()) === verOpenStat()) {
      it.status = verDoneStat(); it.statusDate = Date.now();
      document.querySelectorAll('#shStat button').forEach(b => b.classList.toggle('on', b.dataset.s === it.status));
      $('#shStatDate').textContent = 'Status ustawiony: ' + fmtDate(it.statusDate) + ' (po wycięciu podglądu PO)';
      setVerTitle(it);
    }
    await saveItem(it);
    await showPhoto(it);
    toast('Zapisano wycinek PO z aktualnego arkusza');
  };
}

// ====================================================================== automatyczny wycinek (crop) z arkusza PDF
async function autoCropItem(it, pl, field = 'photo') {
  if (!it || !pl) return;
  try {
    const srcBlob = await getBlob(pl.blobId); if (!srcBlob) return;
    const { im, u } = await loadImg(srcBlob);
    const W = im.naturalWidth, H = im.naturalHeight;
    const shapes = it.f && Array.isArray(it.f.shapes) ? it.f.shapes : [];
    let x1, y1, x2, y2;
    if (shapes.length) {
      x1 = Math.min(...shapes.map(s => clamp01(s.x1)));
      y1 = Math.min(...shapes.map(s => clamp01(s.y1)));
      x2 = Math.max(...shapes.map(s => clamp01(s.x2)));
      y2 = Math.max(...shapes.map(s => clamp01(s.y2)));
      const padX = Math.max(0.05, (x2 - x1) * 0.35), padY = Math.max(0.05, (y2 - y1) * 0.35);
      x1 = clamp01(x1 - padX); y1 = clamp01(y1 - padY); x2 = clamp01(x2 + padX); y2 = clamp01(y2 + padY);
    } else {
      const halfW = 0.14, halfH = 0.14 * (W / Math.max(1, H));
      x1 = clamp01(clamp01(it.x) - halfW); y1 = clamp01(clamp01(it.y) - halfH);
      x2 = clamp01(clamp01(it.x) + halfW); y2 = clamp01(clamp01(it.y) + halfH);
    }
    const sx = Math.floor(x1 * W), sy = Math.floor(y1 * H);
    const sw = Math.max(60, Math.floor((x2 - x1) * W)), sh = Math.max(60, Math.floor((y2 - y1) * H));
    const maxOut = Math.min(1400, SET.px || 1600);
    const scale = Math.min(1.5, maxOut / Math.max(sw, sh));
    const cw = Math.max(100, Math.round(sw * scale)), ch = Math.max(100, Math.round(sh * scale));
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(im, sx, sy, sw, sh, 0, 0, cw, ch);
    URL.revokeObjectURL(u);

    const col = resCol(it) || ['#C00000', '#fff'];
    const lw = Math.max(2.5, cw / 240);
    ctx.save();
    ctx.strokeStyle = field === 'photoPo' ? '#2E7D32' : col[0];
    ctx.lineWidth = lw;
    if (field === 'photoPo') ctx.setLineDash([lw * 3, lw * 2]);
    if (shapes.length) {
      for (const s of shapes) {
        const rx1 = (clamp01(s.x1) * W - sx) * scale, ry1 = (clamp01(s.y1) * H - sy) * scale;
        const rx2 = (clamp01(s.x2) * W - sx) * scale, ry2 = (clamp01(s.y2) * H - sy) * scale;
        if (s.t === 'cloud' && field !== 'photoPo') {
          drawCloudCanvas(ctx, rx1, ry1, rx2, ry2, Math.max(12, Math.min(rx2 - rx1, ry2 - ry1) * 0.28));
          ctx.stroke();
        } else {
          ctx.strokeRect(rx1, ry1, Math.max(4, rx2 - rx1), Math.max(4, ry2 - ry1));
        }
      }
    } else {
      const px = (clamp01(it.x) * W - sx) * scale, py = (clamp01(it.y) * H - sy) * scale;
      const r = Math.max(12, Math.min(cw, ch) * 0.055);
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    const blob = await toBlob(c, 'image/jpeg', 0.86);
    c.width = c.height = 1;
    const newId = await putBlob(blob);
    const thId = await putThumbFromBlob(blob);
    if (!ITEMS.includes(it)) { await delBlob(newId); if (thId) await delBlob(thId); return; }
    const old = it[field];
    const thField = field === 'photoPo' ? 'photoPoThumb' : 'photoThumb';
    const oldTh = it[thField];
    it[field] = newId;
    it[thField] = thId;
    if (field === 'photo') {
      it.photoAuto = true;
      if (it.photoOrig) await delBlob(it.photoOrig);
      it.photoOrig = null;
    }
    if (old) await delBlob(old);
    if (oldTh) await delBlob(oldTh);
  } catch (e) { console.warn('autoCropItem:', e); }
}

// ====================================================================== podmiana podkładu na nową rewizję + przełącznik Stara ↔ Nowa
function syncRevBar() {
  const bar = $('#revBar'); if (!bar) return;
  const hasPrev = !!(curPlan && curPlan.prevBlobId);
  bar.hidden = !hasPrev;
  if (!hasPrev) { showOldRev = false; return; }
  $('#bRevNew').classList.toggle('on', !showOldRev);
  $('#bRevOld').classList.toggle('on', showOldRev);
}
if ($('#bRevNew')) $('#bRevNew').onclick = () => { showOldRev = false; renderPlan(); };
if ($('#bRevOld')) $('#bRevOld').onclick = () => { showOldRev = true; renderPlan(); };

function startReplacePlan(planId) {
  replPlanId = planId;
  dlgClose();
  $('#fPlanRepl').click();
}
if ($('#fPlanRepl')) {
  $('#fPlanRepl').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    const pl = PLANS.find(p => p.id === replPlanId); replPlanId = null;
    if (!f || !pl) return;
    try {
      let blob, w, h;
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
        const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
        let pageNo = 1;
        if (pdf.numPages > 1) {
          const v = await ask('Którą stronę PDF podstawić?', { msg: 'Plik „' + f.name + '” ma ' + pdf.numPages + ' stron. Wpisz numer strony do podmiany arkusza „' + pl.name + '”:', value: '1' });
          if (!v) { await pdf.destroy(); return; }
          pageNo = Math.min(pdf.numPages, Math.max(1, parseInt(v, 10) || 1));
        }
        dlg('<h3>Podmiana arkusza…</h3><div class="prog"><i id="pg" style="width:55%"></i></div><p class="muted">Renderowanie strony ' + pageNo + '…</p>');
        const page = await pdf.getPage(pageNo);
        const v1 = page.getViewport({ scale: 1 });
        const s = Math.min(3600 / Math.max(v1.width, v1.height), Math.sqrt(15e6 / (v1.width * v1.height)));
        const vp = page.getViewport({ scale: s });
        const c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        blob = await toBlob(c, 'image/jpeg', 0.86); w = c.width; h = c.height; c.width = c.height = 1;
        page.cleanup(); await pdf.destroy();
      } else {
        const res = await shrink(f, 3600, 0.88); blob = res.blob; w = res.w; h = res.h;
      }
      const newBlobId = await putBlob(blob);
      const oldPrev = pl.prevBlobId;
      pl.prevBlobId = pl.blobId;
      pl.blobId = newBlobId;
      pl.w = w; pl.h = h;
      await put('plans', pl);
      if (oldPrev) await delBlob(oldPrev);
      await touch(); dlgClose();
      curPlan = pl; showOldRev = false;
      await showPlan();
      toast('Podmieniono arkusz – przycisk „Stara / Nowa rewizja” w lewym dolnym rogu', 4000);
    } catch (err) { dlgClose(); await info('Nie udało się podmienić arkusza', err.message); }
  };
}

// ====================================================================== opcje importu PDF (jakość + zakres stron)
function pickPdfImportOpts(files) {
  return new Promise(res => {
    const single = files.length === 1;
    dlg(`<h3>Wczytywanie PDF (${files.length} ${files.length === 1 ? 'plik' : 'pliki'})</h3>
      <p class="muted small">Możesz wgrać wszystkie arkusze i opisy naraz. Raport PDF wydrukuje wyłącznie strony, na których dodasz uwagi.</p>
      <label>Jakość podkładu w aplikacji</label>
      <div class="seg wrap" id="impQ">
        <button data-m="3600" data-q="0.86" class="on">Wysoka (schematy / rzuty)</button>
        <button data-m="2200" data-q="0.82">Standard (szybsza)</button>
        <button data-m="1500" data-q="0.78">Lekka (opis 50+ str.)</button>
      </div>
      ${single ? `<label for="impPages">Zakres stron (zostaw puste = wszystkie strony)</label><input id="impPages" placeholder="np. 1-5, 12 (puste = cały PDF)">` : ''}
      <div class="row" style="margin-top:14px"><button class="grow" id="dClose">Anuluj</button><button class="pri grow" id="impGo">Wczytaj</button></div>`);
    $('#dClose').onclick = () => { dlgClose(); res(null); };
    $('#dlgIn').onclick = e => { const b = e.target.closest('#impQ button'); if (b) { document.querySelectorAll('#impQ button').forEach(x => x.classList.toggle('on', x === b)); } };
    $('#impGo').onclick = () => {
      const b = document.querySelector('#impQ .on');
      const pages = single && $('#impPages') ? parsePageRanges($('#impPages').value) : null;
      dlgClose();
      res({ maxSide: b ? +b.dataset.m : 3600, q: b ? +b.dataset.q : 0.86, pages: pages && pages.length ? pages : null });
    };
  });
}

// ====================================================================== okno INFO V8
if ($('#bInfo')) {
  $('#bInfo').onclick = () => {
    dlg(`<h3>Przegląd instalacji – wersja V8</h3>
      <p class="muted small"><b>Zalecany szablon Excel:</b> <code>Raport przeglądu instalacji elektrycznych_V4.xlsm</code> (zakładka <b>KARTY ODBIORU</b> dla wszystkich 7 urządzeń + 4 tryby).</p>
      <ul class="info-list">
        <li><b>Nowość V8 – Synchronizacja z Dyskiem Google (identyczna hierarchia podfolderów + 1 klik „Wyślij zmiany” + „Dopasuj 1:1”):</b> prywatny skrypt <code>GoogleDriveSync_Code.gs</code> tworzy na Dysku Google fizyczne podfoldery odpowiadające katalogom z aplikacji, odczytuje podfoldery utworzone na PC i automatycznie <b>pomija foldery archiwum (<code>xARCHIWUM</code>, <code>_ARCHIWUM</code>, <code>_…</code>)</b>. Przycisk <b>🧹 Dopasuj 1:1</b> bezpiecznie usuwa z telefonu raporty zarchiwizowane na PC (zwalniając pamięć) i pobiera nowe, jednocześnie chroniąc świeże, niewysłane raporty z budowy.</li>
        <li><b>Nowość V8 – Katalogi na ekranie głównym:</b> segreguj przeglądy w katalogach (np. wg inwestycji/budowy lub „Archiwum”), twórz/zmieniaj nazwy/usuwaj katalogi bez utraty raportów i przenoś projekty przez menu <b>⋯ → Przenieś do katalogu</b>. Katalogi zapisują się w kopii zapasowej ZIP i w chmurze.</li>
        <li><b>Nowość V8 – Rozdzielone i rozszerzone Ustawienia ⚙️ + szybki obchód:</b> osobna sekcja <i>Zdjęcia, pinezki i zachowanie w terenie</i> (w tym <b>auto-otwieranie aparatu po postawieniu pinezki</b>, <b>1-klikowe „Powiel z poprzedniej / Powiel jako nową”</b> dla powtarzalnych usterek, domyślna kategoria nowej usterki oraz domyślny stan checkboxa „Sprawdzenie wg normy”), osobna sekcja <i>Lista rodzajów instalacji</i> oraz konfiguracja <i>Dysku Google</i>.</li>
        <li><b>Nowość V8 – Spójna data raportu we wszystkich podpisach PDF:</b> data wpisana w „Dane raportu” jest automatycznie powielana na stronie tytułowej, w nagłówkach, w metryczkach kart urządzeń oraz nad wszystkimi liniami podpisów.</li>
        <li><b>Nowość V8 – Przełącznik „Sprawdzenie wg normy” przy 7 kluczowych urządzeniach (103 punkty):</b>
          Rozdzielnica elektryczna (<i>PN-EN 61439</i> · 24 pkt),
          Centrala SSP (<i>PN-EN 54 / CNBOP</i> · 16 pkt),
          Szafa DSO (<i>PN-EN 54-16/-24 / CNBOP</i> · 15 pkt),
          Szafa monitoringu opraw AW (<i>PN-EN 1838 / 50172 / 62034 / CNBOP</i> · 12 pkt),
          Szafa RACK (<i>PN-EN 50173 / 50174-2 / 50310</i> · 14 pkt),
          Wyłącznik PWP (<i>MSWiA ppoż. / N SEP-E-005</i> · 10 pkt),
          Szafa oddymiania grawitacyjnego (<i>PN-EN 12101-10 / CNBOP</i> · 12 pkt).</li>
        <li><b>Zmiany z V7 i V6:</b> „Sekcja OK”, auto-werdykt, wielokrotne zdjęcia + rysowanie, „Powiel…”, 1-klikowy osobny PDF kart, wygląd Swiss Pro + Dark CAD z logo SAMPEL, 3 układy (A/B/C), obracanie PDF/rzutów 90°, kopia zapasowa ZIP i Redaktor AI.</li>
      </ul>
      <div class="row" style="margin-top:14px"><button class="pri grow" id="dClose">Zamknij</button></div>`);
    $('#dClose').onclick = dlgClose;
  };
}

// ====================================================================== Redaktor AI – klucz API (localStorage lub tylko na sesję) + paczkowanie
const AI_SESS_KEY = 'przeglad.ai.sessionKey';
SET.ai = SET.ai || { provider: '', key: '', model: '', sessionOnly: false };

function getAiKey() {
  if (!SET.ai) return '';
  if (SET.ai.sessionOnly) {
    try { return (sessionStorage.getItem(AI_SESS_KEY) || '').trim(); } catch (e) { return ''; }
  }
  return (SET.ai.key || '').trim();
}
function hasAiKey() { return !!(SET.ai && SET.ai.provider && getAiKey()); }
function aiDefaultModel(prov) { return prov === 'claude' ? 'claude-sonnet-4-20250514' : 'gemini-2.5-flash'; }

if ($('#bAiSet')) $('#bAiSet').onclick = () => aiSettingsDialog();

function aiSettingsDialog() {
  const a = SET.ai || {};
  const curKey = getAiKey();
  dlg(`<h3>Redaktor AI – ustawienia API</h3>
    <p class="muted small">Domyślnie Redaktor AI działa <b>bez żadnego klucza</b> (kopiuj–wklej). Jeśli wpiszesz własny klucz API, redakcja zadziała jednym kliknięciem prosto z aplikacji.</p>
    <label for="aiProv">Dostawca API</label>
    <select id="aiProv">
      <option value=""${!a.provider ? ' selected' : ''}>Brak – tryb ręczny (kopiuj–wklej)</option>
      <option value="gemini"${a.provider === 'gemini' ? ' selected' : ''}>Google Gemini (klucz API)</option>
      <option value="claude"${a.provider === 'claude' ? ' selected' : ''}>Anthropic Claude (klucz API)</option>
    </select>
    <label for="aiKey">Klucz API</label>
    <input id="aiKey" type="password" autocomplete="off" value="${esc(curKey)}" placeholder="wklej klucz API…">
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="aiSess" ${a.sessionOnly ? 'checked' : ''}> Pamiętaj klucz tylko do zamknięcia karty (zalecane na współdzielonym komputerze)</label>
    <label for="aiMod">Model (opcjonalnie – puste = domyślny)</label>
    <input id="aiMod" value="${esc(a.model || '')}" placeholder="np. gemini-2.5-flash lub claude-sonnet-4-20250514">
    <p class="muted small">Klucz <b>nigdy</b> nie trafia do paczki ZIP, pełnej kopii zapasowej, raportu PDF ani HTML. Klucz Gemini wysyłany jest bezpiecznie w nagłówku HTTP.</p>
    <div class="row" style="margin-top:14px">
      ${curKey ? '<button class="dang" id="aiClr">Usuń klucz</button>' : ''}
      <button class="grow" id="dClose">Anuluj</button>
      <button class="pri grow" id="aiSave">Zapisz</button>
    </div>`);
  $('#dClose').onclick = dlgClose;
  if ($('#aiClr')) $('#aiClr').onclick = () => {
    SET.ai = { provider: '', key: '', model: '', sessionOnly: false };
    try { sessionStorage.removeItem(AI_SESS_KEY); } catch (e) {}
    saveSet(); dlgClose(); toast('Usunięto klucz API');
  };
  $('#aiSave').onclick = () => {
    const prov = $('#aiProv').value;
    const key = $('#aiKey').value.trim();
    const model = $('#aiMod').value.trim();
    const sessionOnly = $('#aiSess').checked;
    if (sessionOnly) {
      SET.ai = { provider: prov, key: '', model, sessionOnly: true };
      try { if (key) sessionStorage.setItem(AI_SESS_KEY, key); else sessionStorage.removeItem(AI_SESS_KEY); } catch (e) {}
    } else {
      SET.ai = { provider: prov, key, model, sessionOnly: false };
      try { sessionStorage.removeItem(AI_SESS_KEY); } catch (e) {}
    }
    saveSet(); dlgClose();
    toast(hasAiKey() ? 'Zapisano klucz API (' + SET.ai.provider + (sessionOnly ? ', tylko sesja' : '') + ')' : 'Zapisano tryb bez klucza');
  };
}

async function callAiApi(promptText) {
  if (!hasAiKey()) throw new Error('Brak skonfigurowanego klucza API.');
  const prov = SET.ai.provider, key = getAiKey(), model = (SET.ai.model || '').trim() || aiDefaultModel(prov);
  if (prov === 'gemini') {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }], generationConfig: { temperature: 0.2 } })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((j.error && j.error.message) || ('Błąd Gemini HTTP ' + res.status));
    const txt = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts ? j.candidates[0].content.parts.map(p => p.text || '').join('') : '';
    if (!txt.trim()) throw new Error('Pusta odpowiedź z Gemini.');
    return txt;
  }
  if (prov === 'claude') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({ model, max_tokens: 4096, temperature: 0.2, messages: [{ role: 'user', content: promptText }] })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((j.error && j.error.message) || ('Błąd Claude HTTP ' + res.status));
    const txt = Array.isArray(j.content) ? j.content.filter(b => b.type === 'text').map(b => b.text).join('') : '';
    if (!txt.trim()) throw new Error('Pusta odpowiedź z Claude.');
    return txt;
  }
  throw new Error('Nieobsługiwany dostawca API: ' + prov);
}

// dzielenie długich list na paczki po 25 pozycji (ochrona przed ucinaniem odpowiedzi przez limit tokenów)
async function callAiApiBatched(lines, promptBuilder, onProgress, batchSize = 25) {
  if (lines.length <= batchSize) {
    if (onProgress) onProgress(1, 1);
    return callAiApi(promptBuilder(lines));
  }
  const total = Math.ceil(lines.length / batchSize);
  const parts = [];
  for (let i = 0; i < total; i++) {
    if (onProgress) onProgress(i + 1, total);
    const chunk = lines.slice(i * batchSize, (i + 1) * batchSize);
    parts.push(await callAiApi(promptBuilder(chunk)));
  }
  return parts.join('\n');
}
