'use strict';
// ======================================================================
//  Raport PDF prosto z aplikacji, dane raportu, dane inspektora, opisy z AI (V6)
// ======================================================================
const loadScript = src => new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('brak pliku ' + src + ' – otwórz aplikację raz z internetem')); document.head.appendChild(s); });
async function loadPdfLibs() { if (!window.PDFLib) await loadScript('vendor/pdf-lib.min.js'); if (!window.fontkit) await loadScript('vendor/fontkit.umd.min.js'); }

// ---------------------------------------------------------------- dane inspektora (wspólne dla wszystkich raportów)
SET.insp = SET.insp || {};
function inspDane() { const i = SET.insp || {}; const d = {}; for (const k of ['dInspektor', 'dUpr', 'dFirma', 'dMiejsc']) if (i[k]) d[k] = i[k]; return d; }
if ($('#bInsp')) $('#bInsp').onclick = () => inspDialog();
async function inspDialog() {
  const i = SET.insp; const lu = await blobUrl(SET.logo);
  dlg(`<h3>Dane inspektora i logo</h3><p class="muted small">Trafiają na każdy raport PDF i do Excela (jeśli tam puste).</p>
    <label>Imię i nazwisko</label><input id="iIm" value="${esc(i.dInspektor || '')}">
    <label>Nr uprawnień budowlanych</label><input id="iUpr" value="${esc(i.dUpr || '')}">
    <label>Firma / jednostka</label><textarea id="iFi" style="min-height:60px">${esc(i.dFirma || '')}</textarea>
    <label>Miejscowość (do dat)</label><input id="iMi" value="${esc(i.dMiejsc || '')}">
    <label>Logo (lewy górny róg strony tytułowej)</label>
    <div class="row"><div class="photo tiny" id="iLogo" style="width:120px;height:60px;${lu ? `background-image:url('${lu}')` : ''}">${lu ? '' : 'brak'}</div>
      <button class="sm" id="iLogoAdd">Wybierz…</button>${SET.logo ? '<button class="sm dang" id="iLogoDel">Usuń</button>' : ''}</div>
    <div class="row" style="margin-top:14px"><button class="grow" id="dClose">Anuluj</button><button class="pri grow" id="iOk">Zapisz</button></div>`);
  const read = () => { SET.insp = { dInspektor: $('#iIm').value.trim(), dUpr: $('#iUpr').value.trim(), dFirma: $('#iFi').value.trim(), dMiejsc: $('#iMi').value.trim() }; };
  $('#dClose').onclick = dlgClose;
  $('#iOk').onclick = () => { read(); saveSet(); dlgClose(); toast('Zapisano dane inspektora'); };
  $('#iLogoAdd').onclick = () => { read(); pickImage(async f => { const { blob } = await shrink(f, 800, 0.9); const old = SET.logo; SET.logo = await putBlob(blob); saveSet(); await delBlob(old); inspDialog(); }); };
  if ($('#iLogoDel')) $('#iLogoDel').onclick = async () => { read(); const old = SET.logo; SET.logo = null; saveSet(); await delBlob(old); inspDialog(); };
}
let pickCb = null;
function pickImage(cb) { pickCb = cb; $('#fImg1').click(); }
if ($('#fImg1')) $('#fImg1').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; const cb = pickCb; pickCb = null; if (f && cb) { try { await cb(f); } catch (err) { info('Nie udało się wczytać obrazu', err.message); } } };

// ---------------------------------------------------------------- dane raportu (per przegląd)
const DANE_POLA = [
  ['dNazwa', 'Tytuł raportu', 'text'], ['dNr', 'Numer raportu / protokołu', 'text'], ['dRew', 'Rewizja', 'text', ['usterki', 'weryfikacja', 'odbior', 'dokumentacja', 'dokumentacja_ver']],
  ['dDataPrz', 'Data przeglądu / weryfikacji / odbioru', 'date'], ['dObiekt', 'Obiekt / inwestycja (nazwa)', 'text'], ['dAdres', 'Adres obiektu', 'text'],
  ['dInwestor', 'Inwestor / Zamawiający', 'text'], ['dProjektant', 'Jednostka projektowa / projektant', 'text', ['dokumentacja', 'dokumentacja_ver']],
  ['dStadium', 'Stadium dokumentacji', 'sel', ['dokumentacja', 'dokumentacja_ver']], ['dRewProj', 'Nr / rewizja weryfikowanego projektu', 'text', ['dokumentacja', 'dokumentacja_ver']],
  ['dDataWpl', 'Data wpływu dokumentacji', 'date', ['dokumentacja', 'dokumentacja_ver']],
  ['dWerdykt', 'Werdykt ogólny inspektora', 'sel', ['odbior', 'dokumentacja', 'dokumentacja_ver']],
  ['dUwagiOgolne', 'Uwagi ogólne / podsumowanie (drukowane w raporcie)', 'area', ['odbior', 'dokumentacja', 'dokumentacja_ver']],
  ['dGW', 'Generalny wykonawca', 'text'], ['dWyk', 'Wykonawca robót elektrycznych', 'text', ['usterki', 'weryfikacja', 'odbior', 'zanikajace', 'pomiary', 'wizja']],
  ['dUmowa', 'Nr umowy / zlecenia', 'text'], ['dZakres', 'Zakres', 'area'], ['dUczestnicy', 'Uczestnicy', 'area', ['usterki', 'weryfikacja', 'odbior', 'zanikajace', 'pomiary', 'wizja']],
  ['dCel', 'Cel wizji lokalnej', 'area', ['wizja']], ['dKierownik', 'Kierownik robót / przedstawiciel wykonawcy (podpis)', 'text', ['odbior', 'zanikajace', 'pomiary']],
  ['dMiernik', 'Miernik (typ)', 'text', ['pomiary']], ['dMiernikNr', 'Nr fabryczny miernika', 'text', ['pomiary']], ['dWzorc', 'Świadectwo wzorcowania (nr, data)', 'text', ['pomiary']],
  ['dUklad', 'Układ sieci', 'text', ['pomiary']], ['dU0', 'Napięcie U0 [V] (do kryterium Zs)', 'num', ['pomiary']],
  ['dZsK', 'Kryterium Zs – współczynnik (2/3 domyślnie, 0,8 albo 1)', 'text', ['pomiary']]];
const danePola = typ => DANE_POLA.filter(p => !p[3] || p[3].includes(typ));
if ($('#bDane')) $('#bDane').onclick = () => daneDialog();
async function daneDialog() {
  const d = P.dane || (P.dane = {}); const pu = await blobUrl(P.photoObj);
  const selOpts = k => k === 'dStadium' ? DOC_STADIA : k === 'dWerdykt' ? (isOdb() ? ODB_WERDYKTY : DOC_WERDYKTY) : [];
  dlg(`<h3>Dane raportu</h3><p class="muted small">Strona tytułowa PDF (i Excela – wypełnia puste pola przy wczytaniu paczki). Puste pola pomijam.</p>
    ${danePola(P.type).map(([k, l, t]) => `<label for="dd_${k}">${esc(l)}</label>${t === 'area' ? `<textarea id="dd_${k}" style="min-height:64px">${esc(d[k] || '')}</textarea>`
      : t === 'sel' ? `<select id="dd_${k}"><option value="">— wybierz —</option>${selOpts(k).map(o => `<option${o === d[k] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : `<input id="dd_${k}" ${t === 'date' ? 'type="date"' : t === 'num' ? 'inputmode="decimal"' : ''} value="${esc(t === 'date' ? plToIso(d[k] || '') : (d[k] || ''))}" placeholder="${esc(k === 'dNazwa' ? mode().title : k === 'dU0' ? '230' : '')}">`}`).join('')}
    <label>Zdjęcie obiektu (strona tytułowa)</label>
    <div class="row"><div class="photo tiny" style="width:120px;height:80px;${pu ? `background-image:url('${pu}')` : ''}">${pu ? '' : 'brak'}</div><button class="sm" id="ddFoto">Wybierz…</button>${P.photoObj ? '<button class="sm dang" id="ddFotoDel">Usuń</button>' : ''}</div>
    <div class="row" style="margin-top:14px"><button class="grow" id="dClose">Anuluj</button><button class="pri grow" id="ddOk">Zapisz</button></div>`);
  const read = () => { for (const [k, , t] of danePola(P.type)) { const v = $('#dd_' + k).value.trim(); if (v) d[k] = t === 'date' ? isoToPl(v) : v; else delete d[k]; } };
  $('#dClose').onclick = dlgClose;
  $('#ddOk').onclick = async () => { read(); await touch(); dlgClose(); toast('Zapisano dane raportu'); };
  $('#ddFoto').onclick = () => { read(); pickImage(async f => { const { blob } = await shrink(f, 2000, 0.85); const old = P.photoObj; P.photoObj = await putBlob(blob); await touch(); await delBlob(old); daneDialog(); }); };
  if ($('#ddFotoDel')) $('#ddFotoDel').onclick = async () => { read(); const old = P.photoObj; P.photoObj = null; await touch(); await delBlob(old); daneDialog(); };
}

// ---------------------------------------------------------------- menu eksportu
async function exportMenu() {
  if (!ITEMS.length && !PLANS.length) { toast('Nic do eksportu'); return; }
  const rdList = typeof isRdItem === 'function' ? ITEMS.filter(i => isRdItem(i)) : [];
  const opts = [
    ['pdf', 'Raport PDF', 'gotowy raport z telefonu / iPada: strona tytułowa, zestawienie, rzuty z pinezkami, zdjęcia' + (rdList.length ? ' + karty odbioru urządzeń' : '')],
  ];
  if (rdList.length) {
    opts.push(['rdpdf', `Osobny raport: Karty odbioru urządzeń PDF (${rdList.length})`, 'tylko mini-raporty sprawdzenia wg normy (rozdzielnice, SSP, DSO, AW, RACK, PWP, oddymianie + zdjęcia) jako osobny PDF']);
  }
  if (typeof cloudConfigured === 'function' && cloudConfigured()) {
    opts.push(['cloud', '☁️ Wyślij na Dysk Google (chmura)', 'zapisz aktualną paczkę tego raportu w Twoim folderze na Dysku Google (widoczna na wszystkich urządzeniach)']);
  }
  opts.push(['zip', 'Paczka ZIP', (P.type === 'pomiary' || P.type === 'wizja') ? 'kopia zapasowa / przeniesienie na inne urządzenie' : 'do Excela V4 (w tym zakładka KARTY ODBIORU) lub przeniesienia na inne urządzenie']);
  const a = await choose('Eksport', P.name, opts);
  if (a === 'pdf') pdfDialog();
  else if (a === 'rdpdf') makeSwitchboardsPdf(rdList);
  else if (a === 'cloud') cloudUploadProject(P.id, false);
  else if (a === 'zip') exportZip(false);
}
function pdfDialog() {
  const o = Object.assign({ tyt: true, zest: true, rzuty: true, foto: true, rdKarty: true, kol: 2, jak: 'std', rzutJak: 'std', html: false }, SET.pdf || {});
  const verOrPom = isVer() || P.type === 'pomiary';
  const doc = isDoc();
  const hasRd = typeof isRdItem === 'function' && ITEMS.some(i => isRdItem(i));
  dlg(`<h3>Raport PDF</h3>
    <div class="checks">
      <label><input type="checkbox" id="pT" ${o.tyt ? 'checked' : ''}> Strona tytułowa</label>
      <label><input type="checkbox" id="pZ" ${o.zest ? 'checked' : ''}> Zestawienie (tabela)</label>
      <label><input type="checkbox" id="pR" ${o.rzuty ? 'checked' : ''}> ${doc ? 'Arkusze z uwagami (tylko strony z uwagami)' : 'Rzuty z pinezkami'}</label>
      <label><input type="checkbox" id="pF" ${o.foto ? 'checked' : ''}> ${doc ? 'Wycinki z dokumentacji i zdjęcia' : 'Dokumentacja fotograficzna'}${P.type === 'pomiary' ? ' (tylko pomiary ze zdjęciem)' : ''}</label>
      ${hasRd ? `<label><input type="checkbox" id="pRD" ${o.rdKarty !== false ? 'checked' : ''}> Karty odbioru urządzeń wg normy (załączniki + zdjęcia)</label>` : ''}
      <label><input type="checkbox" id="pH" ${o.html ? 'checked' : ''}> Utwórz też plik HTML (nawigacyjny: arkusze z zaznaczeniami, podgląd po kliknięciu)</label>
    </div>
    ${verOrPom ? '' : `<label>Układ zdjęć / wycinków</label><div class="seg" id="pK"><button data-k="2" class="${o.kol == 2 ? 'on' : ''}">2 w wierszu (6 na stronę)</button><button data-k="1" class="${o.kol == 1 ? 'on' : ''}">1 w wierszu – duże</button></div>`}
    <label>Jakość zdjęć / wycinków</label><div class="seg" id="pJ"><button data-j="std" class="${o.jak === 'std' ? 'on' : ''}">Standard (mniejszy plik)</button><button data-j="max" class="${o.jak === 'max' ? 'on' : ''}">Wysoka</button></div>
    ${doc ? `<label>Jakość arkuszy PDF w raporcie</label><div class="seg" id="pRJ"><button data-rj="low" class="${o.rzutJak === 'low' ? 'on' : ''}">Lekka (mały plik)</button><button data-rj="std" class="${o.rzutJak !== 'low' && o.rzutJak !== 'max' ? 'on' : ''}">Standard</button><button data-rj="max" class="${o.rzutJak === 'max' ? 'on' : ''}">Wysoka</button></div>` : ''}
    <p class="muted small">Dane na stronę tytułową: przycisk „Dane raportu…” na liście, a imię, uprawnienia i logo – na ekranie głównym.</p>
    <div class="row" style="margin-top:14px"><button class="grow" id="dClose">Anuluj</button><button class="pri grow" id="pGo">Utwórz PDF</button></div>`);
  $('#dClose').onclick = dlgClose;
  $('#dlgIn').onclick = e => { const b = e.target.closest('#pK button, #pJ button, #pRJ button'); if (!b) return; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  $('#pGo').onclick = () => {
    const k = document.querySelector('#pK .on'), j = document.querySelector('#pJ .on'), rj = document.querySelector('#pRJ .on');
    SET.pdf = { tyt: $('#pT').checked, zest: $('#pZ').checked, rzuty: $('#pR').checked, foto: $('#pF').checked, rdKarty: $('#pRD') ? $('#pRD').checked : true, html: $('#pH').checked, kol: k ? +k.dataset.k : 2, jak: j ? j.dataset.j : 'std', rzutJak: rj ? rj.dataset.rj : 'std' }; saveSet();
    makePdf(SET.pdf);
  };
}

// ---------------------------------------------------------------- generator PDF
const A4 = [595.28, 841.89], MG = 34;
const hexRgb = h => { let x = String(h).replace('#', ''); if (x.length === 3) x = x.split('').map(c => c + c).join(''); const n = parseInt(x, 16); return PDFLib.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };
const NAVY = '#1F3864', GRAY = '#7F7F7F', LINE = '#BFBFBF';

class PB {
  constructor(doc, fr, fb) {
    this.doc = doc; this.fr = fr; this.fb = fb; this.pages = []; this.y = 0;
    // zbiór obsługiwanych punktów kodowych czcionek Carlito – gwarantuje brak crashy na emoji / nietypowych znakach
    try {
      const a = new Set(fr.getCharacterSet()), b = new Set(fb.getCharacterSet());
      this.charSet = new Set([...a].filter(cp => b.has(cp)));
    } catch (e) { this.charSet = null; }
  }
  clean(t) { return sanitizePdfText(t, this.charSet); }
  add(land) { const sz = land ? [A4[1], A4[0]] : A4; this.page = this.doc.addPage(sz); this.pw = sz[0]; this.ph = sz[1]; this.cw = this.pw - 2 * MG; this.y = MG + 20; this.pages.push(this.page); return this.page; }
  get bottom() { return this.ph - MG - 16; }
  fits(h) { return this.y + h <= this.bottom; }
  need(h) { if (!this.fits(h)) { this.add(); return true; } return false; }
  font(b) { return b ? this.fb : this.fr; }
  w(t, s, b) { return this.font(b).widthOfTextAtSize(this.clean(t), s); }
  wrap(t, s, maxW, b) {
    const out = [];
    for (const para of this.clean(t).split('\n')) {
      let line = '';
      for (let word of para.split(' ')) {
        while (this.w(word, s, b) > maxW && word.length > 1) {
          let k = word.length; while (k > 1 && this.w(word.slice(0, k), s, b) > maxW) k--;
          if (line) { out.push(line); line = ''; } out.push(word.slice(0, k)); word = word.slice(k);
        }
        const tryL = line ? line + ' ' + word : word;
        if (this.w(tryL, s, b) <= maxW) line = tryL; else { out.push(line); line = word; }
      }
      out.push(line);
    }
    return out;
  }
  text(t, x, y, { s = 10, b = false, c = '#000', al = 'l', w = 0 } = {}) {
    t = this.clean(t); if (!t) return;
    let xx = x; if (al !== 'l') { const tw = this.w(t, s, b); xx = al === 'c' ? x + (w - tw) / 2 : x + w - tw; }
    this.page.drawText(t, { x: xx, y: this.ph - y - s * 0.8, size: s, font: this.font(b), color: hexRgb(c) });
  }
  para(t, x, y, w, o = {}) { const s = o.s || 10, lh = s * (o.lh || 1.2), ls = this.wrap(t, s, w, o.b); const lim = o.max ? Math.max(1, Math.floor(o.max / lh + 0.01)) : ls.length;
    ls.slice(0, lim).forEach((l, i) => this.text(i === lim - 1 && ls.length > lim ? l.replace(/.{0,2}$/, '…') : l, x, y + i * lh, Object.assign({}, o, { s }))); return Math.min(ls.length, lim) * lh; }
  paraH(t, w, o = {}) { const s = o.s || 10; return this.wrap(t, s, w, o.b).length * s * (o.lh || 1.2); }
  rect(x, y, w, h, { f = null, st = null, lw = 0.6, opacity = 1 } = {}) {
    this.page.drawRectangle({ x, y: this.ph - y - h, width: w, height: h, color: f ? hexRgb(f) : undefined, opacity: f ? opacity : undefined, borderColor: st ? hexRgb(st) : undefined, borderWidth: st ? lw : 0 });
  }
  line(x1, y1, x2, y2, c = LINE, lw = 0.6) { this.page.drawLine({ start: { x: x1, y: this.ph - y1 }, end: { x: x2, y: this.ph - y2 }, thickness: lw, color: hexRgb(c) }); }
  img(im, x, y, w, h) { if (!im) return; const k = Math.min(w / im.width, h / im.height), iw = im.width * k, ih = im.height * k; this.page.drawImage(im, { x: x + (w - iw) / 2, y: this.ph - y - (h + ih) / 2, width: iw, height: ih }); return { x: x + (w - iw) / 2, y: y + (h - ih) / 2, w: iw, h: ih }; }
  dot(x, y, r, col, label) {
    this.page.drawCircle({ x, y: this.ph - y, size: r, color: hexRgb(col[0]), borderColor: hexRgb('#FFFFFF'), borderWidth: Math.max(0.6, r / 7) });
    if (label) { const s = r * (String(label).length > 2 ? 0.95 : 1.15); this.text(label, x - r, y - s * 0.42, { s, b: true, c: col[1] || '#fff', al: 'c', w: 2 * r }); }
  }
  h1(t) { this.need(34); this.rect(MG, this.y, this.cw, 22, { f: NAVY }); this.text(t, MG + 8, this.y + 5.5, { s: 12, b: true, c: '#fff' }); this.y += 30; }
}
function colTxt(col) { return col ? col : [NAVY, '#fff']; }

async function makePdf(o) {
  dlg('<h3>Tworzenie raportu PDF…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">Ładowanie…</p>');
  const prog = (t, f) => { const a = $('#pgT'), b = $('#pg'); if (a) a.textContent = t; if (b && f != null) b.style.width = Math.round(f * 100) + '%'; };
  try {
    await loadPdfLibs();
    const fetchBuf = async u => { const r = await fetch(u); if (!r.ok) throw new Error('brak czcionki ' + u + ' – otwórz aplikację raz z internetem'); return r.arrayBuffer(); };
    const doc = await PDFLib.PDFDocument.create(); doc.registerFontkit(window.fontkit);
    const fr = await doc.embedFont(await fetchBuf('fonts/Carlito-Regular.ttf'), { subset: true });
    const fb = await doc.embedFont(await fetchBuf('fonts/Carlito-Bold.ttf'), { subset: true });
    const R = new PB(doc, fr, fb);
    const D = Object.assign({}, inspDane(), P.dane || {}), M = mode(), typ = P.type || 'usterki';
    const title = D.dNazwa || M.title;
    doc.setTitle(R.clean(title + (D.dObiekt ? ' – ' + D.dObiekt : ''))); doc.setAuthor(R.clean(D.dInspektor || '')); doc.setCreator('Przegląd ' + APP_VER + ' – aplikacja inspektora'); doc.setProducer('pdf-lib');
    const cache = new Map();
    const emb = async (id, max) => {
      if (!id) return null; const key = id + '|' + max; if (cache.has(key)) return cache.get(key);
      let b = await getBlob(id); if (!b) return null; let im = null;
      if (max && o.jak !== 'max') b = (await shrink(b, max, 0.8)).blob;
      try { im = await doc.embedJpg(new Uint8Array(await b.arrayBuffer())); } catch (e) { const s2 = await shrink(b, 3000, 0.85); im = await doc.embedJpg(new Uint8Array(await s2.blob.arrayBuffer())); }
      cache.set(key, im); return im;
    };
    const items = ITEMS.slice().sort((a, b) => num(a.nr, 0) - num(b.nr, 0));
    const plName = it => { const p = PLANS.find(x => x.id === it.planId); return p ? p.name : '—'; };
    const dPrz = D.dDataPrz || fmtPlDate(P.created);
    const legend = typ === 'usterki' ? KATS.map(k => [k, KCOL[k]])
      : typ === 'weryfikacja' ? ['Otwarta', 'Częściowo', 'Usunięta', 'Nowa'].map(k => [k, SCOL[k]])
      : typ === 'dokumentacja_ver' ? ['Nieuwzględniono', 'Częściowo', 'Uwzględniono', 'Nowa'].map(k => [k, DOC_VER_COL[k]])
      : M.res.map(r => [r[0], [r[1], '#fff']]);
    const resTxt = it => typ === 'usterki' ? (it.kat || '') : (typ === 'weryfikacja' || typ === 'dokumentacja_ver') ? statOf(it) : resOf(it);
    const counts = () => { const c = {}; for (const it of items) { const r = resTxt(it) || (typ === 'usterki' ? 'bez kategorii' : 'bez oceny'); c[r] = (c[r] || 0) + 1; } return c; };

    // ---------- strona tytułowa
    if (o.tyt) {
      prog('Strona tytułowa', 0.02); R.add(); let y = MG;
      const logo = await emb(SET.logo, 800);
      if (logo) R.img(logo, MG, y, 150, 58);
      if (D.dFirma) { const ls = R.wrap(D.dFirma, 9.5, 230); ls.forEach((l, i) => R.text(l, MG + R.cw - 230, y + i * 11.5, { s: 9.5, c: '#404040', al: 'r', w: 230 })); }
      y += 78;
      const tl = R.wrap(title, 20, R.cw - 40, true);
      tl.forEach((l, i) => R.text(l, MG, y + i * 23, { s: 20, b: true, c: NAVY, al: 'c', w: R.cw }));
      y += tl.length * 23 + 6;
      const sub = [D.dNr ? (typ === 'zanikajace' || typ === 'odbior' || typ === 'pomiary' ? 'Protokół nr ' : 'Raport nr ') + D.dNr : '', isVer() ? 'rewizja ' + p2(num(D.dRew || P.rew, 1)) : D.dRew && D.dRew !== '00' ? 'rew. ' + D.dRew : '', 'data: ' + dPrz].filter(Boolean).join('   ·   ');
      R.text(sub, MG, y, { s: 11, c: '#404040', al: 'c', w: R.cw }); y += 24;
      const ph = await emb(P.photoObj, 1600);
      if (ph) { const r = R.img(ph, MG, y, R.cw, 235); R.rect(r.x, r.y, r.w, r.h, { st: LINE }); y += 245; }
      const rows = danePola(typ).filter(([k]) => !['dNazwa', 'dNr', 'dRew', 'dU0', 'dWerdykt', 'dUwagiOgolne'].includes(k) && D[k]).map(([k, l]) => [l, D[k]]);
      if (D.dInspektor) rows.push(['Inspektor nadzoru', D.dInspektor + (D.dUpr ? ', upr. bud. nr ' + D.dUpr : '')]);
      const lw = 165, vw = R.cw - lw;
      for (const [l, v] of rows) {
        const h = Math.max(18, R.paraH(v, vw - 12, { s: 10 }) + 7, R.paraH(l, lw - 10, { s: 9.5, b: true }) + 7);
        if (y + h > R.bottom - 20) { R.add(); y = R.y; }
        R.rect(MG, y, lw, h, { f: '#F2F2F2', st: LINE }); R.rect(MG + lw, y, vw, h, { st: LINE });
        R.para(l, MG + 6, y + 4, lw - 10, { s: 9.5, b: true, c: '#404040' }); R.para(v, MG + lw + 6, y + 4, vw - 12, { s: 10 }); y += h;
      }
      if (D.dWerdykt && (isDoc(typ) || isOdb(typ))) {
        const wc = D.dWerdykt.includes('pozytywnie') || D.dWerdykt.includes('bez uwag') ? '#2E7D32' : D.dWerdykt.includes('Zwrócono') || D.dWerdykt.includes('Odmowa') ? '#C00000' : '#ED7D31';
        if (y + 34 > R.bottom - 70) { R.add(); y = R.y; }
        y += 8; R.rect(MG, y, R.cw, 24, { f: wc });
        R.text('WERDYKT: ' + D.dWerdykt.toUpperCase(), MG + 8, y + 6.5, { s: 10.5, b: true, c: '#fff', al: 'c', w: R.cw - 16 });
        y += 30;
      }
      if (y + 150 > R.bottom - 70) { R.add(); y = R.y; }
      y += 12; R.text('PODSUMOWANIE', MG, y, { s: 10.5, b: true, c: NAVY }); y += 16;
      const c = counts(); let x = MG;
      const chips = legend.map(([k, col]) => [k, col, c[k] || 0]).concat(Object.keys(c).filter(k => !legend.find(l => l[0] === k)).map(k => [k, ['#D9D9D9', '#000'], c[k]]));
      for (const [k, col, n] of chips) { const t = k + ': ' + n, w = R.w(t, 10, true) + 16; if (x + w > MG + R.cw) { x = MG; y += 22; } R.rect(x, y, w, 17, { f: col[0] }); R.text(t, x + 8, y + 3.5, { s: 10, b: true, c: col[1] }); x += w + 6; }
      const usedPls = PLANS.filter(pl => items.some(i => i.planId === pl.id)).length;
      y += 24; R.text('Razem: ' + items.length + ' ' + M.items + (PLANS.length ? (isDoc(typ) ? '  ·  arkuszy z uwagami: ' + usedPls + ' z ' + PLANS.length : '  ·  rzutów: ' + PLANS.length) : ''), MG, y, { s: 10, c: '#404040' }); y += 14;
      if (isVer()) {
        const base = items.filter(i => i.origin !== 'nowa'), doneS = verDoneStat(typ), openS = verOpenStat(typ);
        const us = base.filter(i => statOf(i) === doneS).length;
        const txt = isDocVer(typ)
          ? 'Uwzględniono ' + us + ' z ' + base.length + ' uwag' + (base.length ? ' (' + Math.round(us / base.length * 100) + ' %)' : '') + '. Częściowo: ' + (c['Częściowo'] || 0) + ', nieuwzględnione: ' + (c[openS] || 0) + ', nowe uwagi z tej rewizji: ' + (c['Nowa'] || 0) + '.'
          : 'Usunięto ' + us + ' z ' + base.length + ' usterek' + (base.length ? ' (' + Math.round(us / base.length * 100) + ' %)' : '') + '. Częściowo: ' + (c['Częściowo'] || 0) + ', nieusunięte: ' + (c[openS] || 0) + ', nowe stwierdzone podczas weryfikacji: ' + (c['Nowa'] || 0) + '.';
        R.para(txt, MG, y, R.cw, { s: 10, b: true, c: '#2E7D32' });
      }
      if (isOdb(typ)) {
        const kc = { Krytyczna: 0, Istotna: 0, Drobna: 0 };
        for (const it of items) if (resOf(it, typ) !== 'Odebrano' && kc[it.kat] != null) kc[it.kat]++;
        const totK = kc.Krytyczna + kc.Istotna + kc.Drobna;
        if (totK) { R.para('Wagi zgłoszonych uwag: Krytyczna: ' + kc.Krytyczna + ', Istotna: ' + kc.Istotna + ', Drobna: ' + kc.Drobna + '.', MG, y, R.cw, { s: 9.5, b: true, c: kc.Krytyczna ? '#C00000' : '#404040' }); y += 14; }
      }
      if (typ === 'pomiary') { const neg = c['Negatywny'] || 0; R.para(neg ? 'Wynik negatywny: ' + neg + ' – szczegóły w zestawieniu.' : (c['Pozytywny'] ? 'Wszystkie ocenione pomiary z wynikiem pozytywnym.' : ''), MG, y, R.cw, { s: 10, b: true, c: neg ? '#C00000' : '#2E7D32' }); }
      const sy = R.bottom - 62, sig = (sx, w, lab, name) => { R.line(sx, sy + 34, sx + w, sy + 34, '#808080', 0.6); R.text(lab, sx, sy + 38, { s: 8.5, c: GRAY }); if (name) R.text(name, sx, sy + 48, { s: 9.5 }); };
      R.text((D.dMiejsc ? D.dMiejsc + ', ' : '') + 'dnia ' + dPrz, MG, sy, { s: 9.5, c: '#404040' });
      if (typ === 'zanikajace' || typ === 'odbior' || typ === 'pomiary') { const w = (R.cw - 40) / 2; sig(MG, w, 'Inspektor nadzoru (podpis)', D.dInspektor); sig(MG + w + 40, w, typ === 'pomiary' ? 'Wykonujący pomiary / kierownik robót (podpis)' : 'Kierownik robót / przedstawiciel wykonawcy (podpis)', D.dKierownik); }
      else sig(MG + R.cw - 230, 230, 'Inspektor nadzoru (podpis)', D.dInspektor);
    }

    // ---------- zestawienie
    if (o.zest && (items.length || ((isDoc(typ) || isOdb(typ)) && D.dUwagiOgolne))) {
      prog('Zestawienie', 0.06); R.add();
      R.h1({ usterki: 'ZESTAWIENIE UWAG', weryfikacja: 'ZESTAWIENIE USTEREK – STAN PO WERYFIKACJI', zanikajace: 'WYKAZ ODBIERANYCH ROBÓT', odbior: 'WYKAZ ODBIERANYCH INSTALACJI – ODBIÓR KOŃCOWY', pomiary: 'WYNIKI POMIARÓW', wizja: 'ZESTAWIENIE ELEMENTÓW', dokumentacja: 'ZESTAWIENIE UWAG DO DOKUMENTACJI PROJEKTOWEJ', dokumentacja_ver: 'ZESTAWIENIE UWAG – WERYFIKACJA REWIZJI PROJEKTU' }[typ]);
      if ((isDoc(typ) || isOdb(typ)) && D.dUwagiOgolne) {
        const bh = R.paraH(D.dUwagiOgolne, R.cw - 14, { s: 9.5 }) + 22;
        R.need(bh + 6);
        R.rect(MG, R.y, R.cw, bh, { f: '#F7F9FC', st: LINE });
        R.text('UWAGI OGÓLNE / PODSUMOWANIE', MG + 7, R.y + 5, { s: 9, b: true, c: NAVY });
        R.para(D.dUwagiOgolne, MG + 7, R.y + 18, R.cw - 14, { s: 9.5 });
        R.y += bh + 10;
      }
      if (typ === 'pomiary') {
        const inf = [D.dMiernik ? 'Miernik: ' + D.dMiernik + (D.dMiernikNr ? ', nr ' + D.dMiernikNr : '') : '', D.dWzorc ? 'Świadectwo wzorcowania: ' + D.dWzorc : '', D.dUklad ? 'Układ sieci: ' + D.dUklad : '', 'U0 = ' + (D.dU0 || '230') + ' V'].filter(Boolean).join('   ·   ');
        R.y += R.para(inf, MG, R.y, R.cw, { s: 9.5, c: '#404040' }) + 6;
      }
      if (typ === 'wizja') {
        const g = new Map();
        for (const it of items) { const f = it.f || {}; const k = (f.element || '—') + '\u0001' + (f.stan || 'bez oceny') + '\u0001' + (f.jm || 'szt.'); g.set(k, (g.get(k) || 0) + (Number.isFinite(pnum(f.ilosc)) ? pnum(f.ilosc) : 1)); }
        const rows = [...g.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pl')).map(([k, n]) => { const [el, st, jm] = k.split('\u0001'); const e = WIZ_RES.find(r => r[0] === st); return { c: [el, st, fnum(n) + ' ' + jm], fill: [null, e ? e[1] : null, null], col: [null, e ? '#fff' : null, null] }; });
        R.text('Podsumowanie ilościowe', MG, R.y, { s: 10.5, b: true, c: NAVY }); R.y += 15;
        pdfTable(R, [{ h: 'Element', w: 0.55 }, { h: 'Stan', w: 0.25, al: 'c' }, { h: 'Ilość', w: 0.2, al: 'c' }], rows);
        R.y += 12; R.need(60); R.text('Wykaz szczegółowy', MG, R.y, { s: 10.5, b: true, c: NAVY }); R.y += 15;
      }
      if (items.length) {
        const C = {
          usterki: [{ h: 'Nr', w: 0.06, al: 'c' }, { h: 'Rodzaj instalacji', w: 0.2 }, { h: 'Opis usterki', w: 0.5 }, { h: 'Kategoria', w: 0.11, al: 'c' }, { h: 'Rzut', w: 0.13 }],
          weryfikacja: [{ h: 'Nr', w: 0.06, al: 'c' }, { h: 'Instalacja', w: 0.16 }, { h: 'Opis usterki', w: 0.38 }, { h: 'Status', w: 0.11, al: 'c' }, { h: 'Weryfikacja – data, notatka', w: 0.29 }],
          zanikajace: [{ h: 'Lp.', w: 0.06, al: 'c' }, { h: 'Roboty / element', w: 0.24 }, { h: 'Zakres, uwagi', w: 0.38 }, { h: 'Lokalizacja', w: 0.15 }, { h: 'Wynik', w: 0.17, al: 'c' }],
          odbior: [{ h: 'Lp.', w: 0.05, al: 'c' }, { h: 'Element / Instalacja', w: 0.22 }, { h: 'Uwagi / ustalenia', w: 0.33 }, { h: 'Lokalizacja', w: 0.13 }, { h: 'Waga', w: 0.11, al: 'c' }, { h: 'Wynik', w: 0.16, al: 'c' }],
          pomiary: [{ h: 'Nr', w: 0.05, al: 'c' }, { h: 'Rodzaj pomiaru', w: 0.22 }, { h: 'Obwód / miejsce', w: 0.25 }, { h: 'Wynik', w: 0.12, al: 'c' }, { h: 'Kryterium', w: 0.14, al: 'c' }, { h: 'Ocena', w: 0.11, al: 'c' }, { h: 'Rzut', w: 0.11 }],
          wizja: [{ h: 'Nr', w: 0.06, al: 'c' }, { h: 'Element', w: 0.2 }, { h: 'Ilość', w: 0.09, al: 'c' }, { h: 'Stan', w: 0.13, al: 'c' }, { h: 'Opis stanu, ustalenia', w: 0.38 }, { h: 'Rzut', w: 0.14 }],
          dokumentacja: [{ h: 'Nr', w: 0.05, al: 'c' }, { h: 'Część / Instalacja', w: 0.21 }, { h: 'Odniesienie / Arkusz', w: 0.16 }, { h: 'Treść uwagi', w: 0.42 }, { h: 'Klasyfikacja', w: 0.16, al: 'c' }],
          dokumentacja_ver: [{ h: 'Nr', w: 0.05, al: 'c' }, { h: 'Część / Odniesienie', w: 0.2 }, { h: 'Treść uwagi', w: 0.36 }, { h: 'Status', w: 0.13, al: 'c' }, { h: 'Odpowiedź / Weryfikacja', w: 0.26 }] }[typ];
        const rows = items.map(it => {
          const f = it.f || {}, col = colTxt(resCol(it)), r = resTxt(it), fill = r ? col[0] : null, fc = r ? col[1] : null;
          if (typ === 'usterki') return { c: [it.nr, it.inst, it.opis, it.kat, plName(it)], fill: [null, null, null, fill, null], col: [null, null, null, fc, null] };
          if (typ === 'weryfikacja') { const sd = fmtPlDate(it.statusDate); return { c: [it.nr, it.inst, it.opis, r, it.origin === 'nowa' ? 'stwierdzona podczas weryfikacji' : [sd, it.note].filter(Boolean).join(' – ')], fill: [fill, null, null, fill, null], col: [fc, null, null, fc, null] }; }
          if (typ === 'zanikajace') return { c: [it.nr, [f.element, it.inst].filter(Boolean).join('\n'), it.opis, plName(it), r], fill: [null, null, null, null, fill], col: [null, null, null, null, fc] };
          if (typ === 'odbior') {
            const kw = r !== 'Odebrano' ? (it.kat || '') : '';
            const kc = kw && KCOL[kw] ? KCOL[kw] : null;
            const isRd = typeof isRdItem === 'function' && isRdItem(it, typ);
            const elCol = isRd ? (rdTitle(it) + (it.inst ? '\n' + it.inst : '')) : [f.element, it.inst].filter(Boolean).join('\n');
            const opCol = isRd ? (rdSummaryLine(it) + (it.opis ? '\n' + it.opis : '')) : (it.opis || (r === 'Odebrano' ? 'Bez uwag' : ''));
            return { c: [it.nr, elCol, opCol, plName(it), kw || '—', r], fill: [null, null, null, null, kc ? kc[0] : null, fill], col: [null, null, null, null, kc ? kc[1] : null, fc] };
          }
          if (typ === 'pomiary') return { c: [it.nr, f.typ || '', [f.obwod, f.zab ? 'zab. ' + f.zab : ''].filter(Boolean).join(', ') + (it.opis ? '\n' + it.opis : ''), pomVal(f), kryterium(f), r, plName(it)], fill: [null, null, null, null, null, fill, null], col: [null, null, null, null, null, fc, null] };
          if (typ === 'dokumentacja') return { c: [it.nr, [f.element, it.inst].filter(Boolean).join('\n'), f.ref || (it.planId ? plName(it) : 'Uwaga ogólna'), it.opis, r], fill: [null, null, null, null, fill], col: [null, null, null, null, fc] };
          if (typ === 'dokumentacja_ver') { const sd = fmtPlDate(it.statusDate); return { c: [it.nr, [f.element, it.inst, f.ref || (it.planId ? plName(it) : 'Uwaga ogólna')].filter(Boolean).join('\n'), it.opis, r, it.origin === 'nowa' ? 'nowa uwaga z tej rewizji' : [sd, it.note].filter(Boolean).join(' – ')], fill: [fill, null, null, fill, null], col: [fc, null, null, fc, null] }; }
          return { c: [it.nr, f.element || '', f.ilosc ? fnum(f.ilosc) + ' ' + (f.jm || 'szt.') : '', r, it.opis, plName(it)], fill: [null, null, null, fill, null, null], col: [null, null, null, fc, null, null] };
        });
        pdfTable(R, C, rows);
      }
    }

    // ---------- rzuty / arkusze z pinezkami i chmurkami (tylko strony z uwagami!)
    if (o.rzuty) {
      const pls = PLANS.filter(pl => items.some(i => i.planId === pl.id));
      const rzutMax = isDoc(typ) ? (o.rzutJak === 'low' ? 1400 : o.rzutJak === 'max' ? 3000 : 2100) : 3000;
      let k = 0;
      for (const pl of pls) {
        k++; prog((isDoc(typ) ? 'Arkusz ' : 'Rzut ') + k + ' z ' + pls.length, 0.1 + 0.2 * k / pls.length);
        const im = await emb(pl.blobId, rzutMax); if (!im) continue;
        R.add(pl.w > pl.h * 1.1);
        R.h1((isDoc(typ) ? 'ARKUSZ: ' : 'RZUT: ') + pl.name);
        // sprawdź ile wierszy zajmie legenda
        let lx = MG, legRows = 1;
        for (const [l] of legend) { const iw = R.w(l, 8.5) + 24; if (lx + iw > MG + R.cw) { lx = MG; legRows++; } lx += iw; }
        const legH = legRows * 14 + 6;
        const top = R.y, avH = R.bottom - top - legH;
        const r = R.img(im, MG, top, R.cw, avH); R.rect(r.x, r.y, r.w, r.h, { st: LINE });
        const rad = Math.max(5.5, Math.min(9, r.w / 70));
        for (const it of items.filter(i => i.planId === pl.id)) {
          const col = colTxt(resCol(it)), shapes = isDoc(typ) && it.f && Array.isArray(it.f.shapes) ? it.f.shapes : [];
          if (shapes.length) {
            for (const s of shapes) {
              const x1 = r.x + clamp01(s.x1) * r.w, y1 = r.y + clamp01(s.y1) * r.h;
              const x2 = r.x + clamp01(s.x2) * r.w, y2 = r.y + clamp01(s.y2) * r.h;
              const sw = Math.max(4, x2 - x1), sh = Math.max(4, y2 - y1);
              if (s.t === 'cloud') {
                const d = cloudSvgPath(0, 0, sw, sh, Math.max(6, Math.min(sw, sh) * 0.28, r.w / 55));
                R.page.drawSvgPath(d, { x: x1, y: R.ph - y1, color: hexRgb(col[0]), opacity: 0.12 });
                R.page.drawSvgPath(d, { x: x1, y: R.ph - y1, borderColor: hexRgb(col[0]), borderWidth: 1.5 });
              } else {
                R.rect(x1, y1, sw, sh, { f: col[0], opacity: 0.12 });
                R.rect(x1, y1, sw, sh, { st: col[0], lw: 1.4 });
              }
              R.dot(x1, y1, rad * 0.9, col, String(num(it.nr, 0)));
            }
          } else {
            R.dot(r.x + clamp01(it.x) * r.w, r.y + clamp01(it.y) * r.h, rad, col, String(num(it.nr, 0)));
          }
        }
        let x = MG, ly = R.bottom - legH + 4;
        for (const [l, col] of legend) {
          const iw = R.w(l, 8.5) + 24;
          if (x + iw > MG + R.cw && x > MG) { x = MG; ly += 14; }
          R.dot(x + 5, ly + 5, 5, col, '');
          R.text(l, x + 14, ly + 0.5, { s: 8.5 });
          x += iw;
        }
      }
    }

    // ---------- dokumentacja fotograficzna / wycinki
    if (o.foto && items.length) {
      const list = typ === 'pomiary' ? items.filter(i => i.photo || i.photo2) : items;
      if (list.length) {
        R.add(); R.h1(isDoc(typ) ? 'WYCINKI Z DOKUMENTACJI I ZDJĘCIA' : 'DOKUMENTACJA FOTOGRAFICZNA');
        const ver = isVer(), cols = ver ? 1 : typ === 'pomiary' ? 2 : (o.kol || 2), gap = 12;
        const cw = (R.cw - gap * (cols - 1)) / cols, phH = ver ? (cw / 2 - 4) * 0.75 : cols === 1 ? Math.min(330, cw * 0.62) : cw * 0.72;
        const card = it => {
          const f = it.f || {}, col = colTxt(resCol(it)), r = resTxt(it);
          let head = num(it.nr, 0) + '  ·  ', lines = [];
          if (typ === 'usterki') { head += it.inst || 'instalacja – nie wybrano'; lines = [[it.opis || '(brak opisu)', false]]; }
          else if (typ === 'weryfikacja') { head += it.inst || ''; lines = [[it.opis || '(brak opisu)', false], [(it.origin === 'nowa' ? 'Nowa – stwierdzona podczas weryfikacji' : 'Weryfikacja' + (it.statusDate ? ' ' + fmtPlDate(it.statusDate) : '') + ': ' + r.toLowerCase()) + (it.note ? ' – ' + it.note : ''), true]]; }
          else if (typ === 'dokumentacja') { head += [f.element, it.inst].filter(Boolean).join(' · ') || 'uwaga do dokumentacji'; lines = [[it.opis || '(brak opisu)', false]]; if (f.ref) lines.push(['Odniesienie: ' + f.ref, false, 8.5, GRAY]); }
          else if (typ === 'dokumentacja_ver') { head += [f.element, it.inst].filter(Boolean).join(' · ') || 'uwaga do dokumentacji'; lines = [[it.opis || '(brak opisu)', false], [(it.origin === 'nowa' ? 'Nowa uwaga z tej rewizji' : 'Weryfikacja' + (it.statusDate ? ' ' + fmtPlDate(it.statusDate) : '') + ': ' + r.toLowerCase()) + (it.note ? ' – ' + it.note : ''), true]]; if (f.ref) lines.push(['Odniesienie: ' + f.ref, false, 8.5, GRAY]); }
          else if (typ === 'zanikajace') { head += f.element || 'roboty'; lines = [[it.opis || '', false], [(it.inst ? it.inst + '  ·  ' : '') + 'Wynik: ' + (r || '—') + (f.resData ? ' (' + fmtPlDate(f.resData) + ')' : ''), true]]; }
          else if (typ === 'odbior') { const kw = r !== 'Odebrano' && it.kat ? '  ·  Waga: ' + it.kat : ''; head += f.element || it.inst || 'odbiór'; lines = [[it.opis || (r === 'Odebrano' ? 'Odebrano bez uwag.' : ''), false], [(it.inst ? it.inst + '  ·  ' : '') + 'Wynik: ' + (r || '—') + kw + (f.resData ? ' (' + fmtPlDate(f.resData) + ')' : ''), true]]; }
          else if (typ === 'pomiary') { head += f.typ || 'pomiar'; lines = [[(f.obwod || '') + (f.zab ? ', zab. ' + f.zab : ''), false], [(pomVal(f) || 'brak wartości') + (kryterium(f) ? '  (kryterium ' + kryterium(f) + ')' : '') + (r ? '  –  ' + r : ''), true], [it.opis || '', false]]; }
          else { head += (f.element || 'element') + (f.ilosc ? ' – ' + fnum(f.ilosc) + ' ' + (f.jm || 'szt.') : ''); lines = [[(r ? 'Stan: ' + r : 'Stan: nie oceniono') + (it.inst ? '  ·  ' + it.inst : ''), true], [it.opis || '', false]]; }
          lines.push([(isDoc(typ) ? 'Arkusz: ' : 'Rzut: ') + (it.planId ? plName(it) : (isDoc(typ) ? 'Uwaga ogólna' : '—')), false, 8.5, GRAY]);
          const photos = ver ? [[it.photo, 'PRZED', 1], [it.photoPo, 'PO', 1]] : [[it.photo, '', it.photo2 ? 0.62 : 1]].concat(it.photo2 ? [[it.photo2, 'kontekst', 0.38]] : []);
          const tw = cw - 8, th = lines.filter(l => l[0]).reduce((s, l) => s + R.paraH(l[0], tw, { s: l[2] || 9.5, b: l[1] }) + 2, 0);
          return { it, head, col, r, lines, photos, h: 16 + 4 + (it.photo || it.photo2 || it.photoPo || ver ? phH + 6 : 0) + th + 6 };
        };
        const drawCard = async (cd, x, y) => {
          R.rect(x, y, cw, cd.h, { st: LINE }); R.rect(x, y, cw, 16, { f: cd.col[0] });
          const rt = cd.r || ''; const rw = rt ? R.w(rt, 9, true) + 8 : 0;
          const hl = R.wrap(cd.head, 9.5, cw - 18 - rw, true); R.text(hl[0] + (hl.length > 1 ? '…' : ''), x + 5, y + 3.2, { s: 9.5, b: true, c: cd.col[1] }); if (rt) R.text(rt, x, y + 3.5, { s: 9, b: true, c: cd.col[1], al: 'r', w: cw - 5 });
          let yy = y + 20;
          if (cd.it.photo || cd.it.photo2 || cd.it.photoPo || ver) {
            let xx = x + 4; const aw = cw - 8 - 4 * (cd.photos.length - 1);
            for (const [id, lab, wt] of cd.photos) {
              const pw = aw * wt / cd.photos.reduce((s, p) => s + p[2], 0), im = await emb(id, 1400);
              let ir = { x: xx, y: yy };
              if (im) ir = R.img(im, xx, yy, pw, phH); else { R.rect(xx, yy, pw, phH, { f: '#F2F2F2' }); R.text(id ? 'brak pliku' : (lab === 'PO' ? 'brak zdjęcia PO' : 'brak zdjęcia'), xx, yy + phH / 2 - 5, { s: 9, c: GRAY, al: 'c', w: pw }); }
              if (lab) { const lw2 = R.w(lab, 8, true) + 8; R.rect(ir.x, ir.y, lw2, 12, { f: lab === 'PO' ? '#2E7D32' : '#404040' }); R.text(lab, ir.x + 4, ir.y + 2, { s: 8, b: true, c: '#fff' }); }
              xx += pw + 4;
            }
            yy += phH + 6;
          }
          for (const [t, b, s, c] of cd.lines) if (t) yy += R.para(t, x + 4, yy, cw - 8, { s: s || 9.5, b, c: c || '#000', max: y + cd.h - yy - 3 }) + 2;
        };
        let k = 0;
        for (let i = 0; i < list.length; i += cols) {
          const row = list.slice(i, i + cols).map(card);
          const maxH = R.bottom - (MG + 20);
          for (const cd of row) cd.h = Math.min(cd.h, maxH);
          const h = Math.max(...row.map(c => c.h));
          if (!R.fits(h)) R.add();
          for (let j = 0; j < row.length; j++) { k++; prog('Zdjęcia ' + k + ' z ' + list.length, 0.3 + 0.65 * k / list.length); await drawCard(row[j], MG + j * (cw + gap), R.y); }
          R.y += h + gap;
        }
      }
    }

    // ---------- karty odbioru rozdzielnic elektrycznych (załączniki / mini-raporty 24 pkt)
    if (o.rdKarty !== false && typeof isRdItem === 'function') {
      const rdItems = items.filter(i => isRdItem(i, typ));
      for (let ri = 0; ri < rdItems.length; ri++) {
        prog('Karta rozdzielnicy ' + (ri + 1) + ' z ' + rdItems.length, 0.92 + 0.05 * ri / Math.max(1, rdItems.length));
        await drawSwitchboardPages(R, emb, rdItems[ri], plName, D, true);
      }
    }

    // ---------- nagłówki i stopki
    const n = R.pages.length, hdr = title + (D.dObiekt ? '  –  ' + D.dObiekt : '');
    R.pages.forEach((pg, i) => {
      R.page = pg; R.pw = pg.getWidth(); R.ph = pg.getHeight(); const cw = R.pw - 2 * MG;
      if (!(o.tyt && i === 0)) { R.text(R.wrap(hdr, 8.5, cw - 120)[0], MG, MG - 14, { s: 8.5, c: GRAY }); R.text((D.dNr ? 'nr ' + D.dNr + '  ·  ' : '') + dPrz, MG, MG - 14, { s: 8.5, c: GRAY, al: 'r', w: cw }); R.line(MG, MG - 3, MG + cw, MG - 3); }
      R.line(MG, R.ph - MG - 8, MG + cw, R.ph - MG - 8);
      R.text(D.dInspektor ? 'Sporządził: ' + D.dInspektor : '', MG, R.ph - MG - 4, { s: 8, c: GRAY });
      R.text('Strona ' + (i + 1) + ' z ' + n, MG, R.ph - MG - 4, { s: 8, c: GRAY, al: 'r', w: cw });
    });
    prog('Zapisywanie pliku…', 0.98);
    const bytes = await doc.save();
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const name = safeName((typ === 'zanikajace' ? 'Protokol_odbioru_' : typ === 'odbior' ? 'Odbior_koncowy_' : typ === 'pomiary' ? 'Pomiary_' : typ === 'wizja' ? 'Wizja_lokalna_' : typ === 'dokumentacja' ? 'Weryfikacja_projektu_' : typ === 'dokumentacja_ver' ? 'Weryfikacja_rewizji_' : isVer() ? 'Weryfikacja_' : 'Raport_') + (D.dObiekt || P.name)) + '_' + today() + '.pdf';
    await offerFile(blob, name, 'application/pdf', `<b>${esc(name)}</b><br><span class="muted">${n} stron · ${items.length} ${esc(M.items)}</span>${o.html ? '<br><span class="muted small">Po zamknięciu tego okna przygotuję plik HTML.</span>' : ''}`, null);
    if (o.html) { await waitDlgClosed(); await makeHtml(); }
  } catch (err) { console.error(err); dlgClose(); await info('Nie udało się utworzyć PDF', err.message || String(err)); }
}

// tabela z zawijaniem tekstu i powtarzanym nagłówkiem
function pdfTable(R, cols, rows, onRow) {
  const W = cols.map(c => c.w * R.cw), s = 9, pad = 3.5, lh = s * 1.18;
  const head = () => { const h = Math.max(...cols.map((c, i) => R.wrap(c.h, 9, W[i] - 2 * pad, true).length)) * lh + 2 * pad; let x = MG;
    cols.forEach((c, i) => { R.rect(x, R.y, W[i], h, { f: NAVY, st: NAVY }); R.wrap(c.h, 9, W[i] - 2 * pad, true).forEach((l, k) => R.text(l, x + pad, R.y + pad + k * lh, { s: 9, b: true, c: '#fff', al: c.al === 'c' ? 'c' : 'l', w: W[i] - 2 * pad })); x += W[i]; }); R.y += h; };
  if (!R.fits(40)) R.add(); head();
  rows.forEach((r, ri) => {
    const cells = r.c.map((v, i) => R.wrap(String(v ?? ''), s, W[i] - 2 * pad, false));
    let h = Math.max(...cells.map(l => l.length)) * lh + 2 * pad;
    const maxH = R.bottom - (MG + 20) - 40; if (h > maxH) h = maxH;
    if (!R.fits(h)) { R.add(); head(); }
    let x = MG;
    cells.forEach((ls, i) => {
      const f = r.fill && r.fill[i]; R.rect(x, R.y, W[i], h, { f: f || (ri % 2 ? '#F7F9FC' : null), st: LINE, lw: 0.5 });
      const max = Math.floor((h - 2 * pad) / lh + 0.01);
      ls.slice(0, max).forEach((l, k) => R.text(l, x + pad, R.y + pad + k * lh, { s, b: !!f, c: (r.col && r.col[i]) || '#000', al: cols[i].al === 'c' ? 'c' : 'l', w: W[i] - 2 * pad }));
      x += W[i];
    });
    if (onRow) onRow(ri, R.y, h);
    R.y += h;
  });
}

// ---------------------------------------------------------------- opisy z AI (Redaktor AI: kopiuj–wklej LUB opcjonalne API z paczkowaniem)
if ($('#bAi')) $('#bAi').onclick = () => aiDialog();
function aiLines() {
  return ITEMS.filter(it => (it.opis || '').trim()).sort((a, b) => num(a.nr, 0) - num(b.nr, 0)).map(it => {
    const ctx = isDoc() ? [(it.f || {}).element, it.inst, (it.f || {}).ref, (it.f || {}).klasyf] : isOdb() ? [(it.f || {}).element, it.inst, (it.f || {}).wynik, it.kat] : isAlt() ? [(it.f || {}).element, it.inst] : [it.inst, it.kat];
    return '#' + num(it.nr, 0) + ' [' + ctx.filter(Boolean).join('; ') + ']: ' + it.opis.trim().replace(/\s*\n\s*/g, ' / ');
  });
}
function aiPrompt(lines) {
  const co = {
    usterki: 'opisy usterek z przeglądu',
    weryfikacja: 'opisy usterek z przeglądu',
    zanikajace: 'opisy odbieranych robót zanikających',
    odbior: 'uwagi i ustalenia z odbioru końcowego instalacji',
    wizja: 'opisy stanu istniejącego z wizji lokalnej',
    dokumentacja: 'uwagi inspektora nadzoru do weryfikowanej dokumentacji projektowej',
    dokumentacja_ver: 'uwagi inspektora nadzoru do dokumentacji projektowej'
  }[P.type] || 'opisy';
  const extraDoc = isDoc()
    ? '\nDodatkowo (weryfikacja projektu): formułuj uwagi precyzyjnym językiem formalnej karty weryfikacji projektu kierowanej do projektanta (np. „Należy uzupełnić schemat rozdzielnicy RG-1 o…”, „Wskazana niezgodność doboru zabezpieczenia z przekrojem przewodu – do korekty.”).'
    : '';
  return `Jesteś redaktorem raportów inspektora nadzoru inwestorskiego (instalacje elektryczne i teletechniczne). Popraw poniższe ${co}.

Zasady:
1. Popraw literówki, interpunkcję, wielkie litery i styl: rzeczowo, technicznie, bezosobowo. Tekst dyktowany zamień na poprawne zdania.${extraDoc}
2. Nie zmieniaj znaczenia i NIE dodawaj faktów, których nie ma w opisie (lokalizacji, ilości, oznaczeń, przyczyn).
3. Zachowaj bez zmian wszystkie oznaczenia: rozdzielnice, obwody, numery rysunków, numery pomieszczeń, typy kabli i przekroje.
4. Możesz dopisać krótkie zalecenie („Do uzupełnienia.”, „Do korekty.”, „Należy …”), tylko jeśli wynika wprost z opisu.
5. NIE podawaj numerów paragrafów, punktów ani tabel norm i przepisów. Numer normy (np. PN-HD 60364-5-52) wolno dodać tylko wtedy, gdy masz pewność, że dotyczy tematu. Jeżeli autor sam podał powołanie – zostaw je dokładnie tak, jak jest.
6. Jeden opis = jedna linia. Kontekst w nawiasie kwadratowym [...] jest tylko pomocą – nie przepisuj go.
7. Odpowiedz WYŁĄCZNIE listą w formacie „#numer: poprawiony opis”, w tej samej kolejności, bez komentarzy i bez bloków kodu.

${lines.join('\n')}`;
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {} ta.remove(); return ok;
  }
}
function parseAiResponse(raw, itemList = ITEMS) {
  const ch = [];
  const seen = new Set();
  for (const l of String(raw || '').split(/\r?\n/)) {
    const m = /^\s*[*\-•]*\s*#?\s*(\d+)\s*[:.)–—\-]\s*(.+?)\s*$/.exec(l); if (!m) continue;
    const nr = +m[1];
    if (seen.has(nr)) continue;
    const it = itemList.find(i => num(i.nr, 0) === nr); if (!it) continue;
    const nv = m[2].replace(/\s+\/\s+/g, '\n').replace(/^\*\*|\*\*$/g, '').trim();
    if (nv) { seen.add(nr); ch.push({ it, nv, same: nv === (it.opis || '').trim() }); }
  }
  return ch;
}
function showAiCompare(ch, expectedCount = 0) {
  if (!ch.length) { toast('Nie znalazłem pozycji w odpowiedzi – wymagany format „#nr: opis”', 3500); return; }
  const missingWarn = expectedCount > ch.length
    ? `<p class="muted small" style="color:#8a5a00;background:#fff3cd;padding:8px 10px;border-radius:8px;margin-top:0">Uwaga: AI zwróciło ${ch.length} z ${expectedCount} wysłanych pozycji – pozostałe pozostaną bez zmian.</p>`
    : '';
  dlg(`<h3>Redaktor AI – porównanie i edycja (${ch.length})</h3>
    ${missingWarn}
    <p class="muted small">Po lewej Twoja uwaga, po prawej propozycja redaktora (możesz ją dowolnie edytować). Zaznacz dla każdej pozycji, którą wersję przyjąć.</p>
    <div class="ai-cmp">${ch.map((c, i) => `<div class="ai-row${c.same ? ' keep-orig' : ''}" data-row="${i}">
      <div class="ai-row-h">
        <b>#${esc(num(c.it.nr, 0))}${c.same ? ' <span class="muted small">(bez zmian)</span>' : ''}</b>
        <div class="seg" style="flex:none;width:auto">
          <button class="sm${c.same ? ' on' : ''}" data-pick="orig" data-i="${i}">Zostaw moją</button>
          <button class="sm${c.same ? '' : ' on'}" data-pick="ai" data-i="${i}">Przyjmij redaktora</button>
        </div>
      </div>
      <div class="ai-cols">
        <div><div class="muted small" style="margin-bottom:4px">Twoja uwaga</div><div class="ai-orig">${esc(c.it.opis || '')}</div></div>
        <div class="ai-prop"><div class="muted small" style="margin-bottom:4px">Propozycja redaktora (edytowalna)</div><textarea data-ed="${i}">${esc(c.nv)}</textarea></div>
      </div>
    </div>`).join('')}</div>
    <div class="row" style="margin-top:12px"><button class="grow" id="dClose">Anuluj</button><button class="pri grow" id="aiOk">Zastosuj wybrane</button></div>`);
  $('#dlgIn').classList.add('wide');
  dlgOnClose = () => $('#dlgIn').classList.remove('wide');
  $('#dClose').onclick = dlgClose;
  $('#dlgIn').onclick = e => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const row = b.closest('[data-row]');
    const keepOrig = b.dataset.pick === 'orig';
    row.classList.toggle('keep-orig', keepOrig);
    row.querySelectorAll('[data-pick]').forEach(x => x.classList.toggle('on', x === b));
  };
  // oninput zamiast addEventListener (czyszczone w dlgClose – zero wycieku pamięci)
  $('#dlgIn').oninput = e => {
    const ta = e.target.closest('[data-ed]'); if (!ta) return;
    const row = ta.closest('[data-row]');
    if (row.classList.contains('keep-orig')) {
      row.classList.remove('keep-orig');
      row.querySelectorAll('[data-pick]').forEach(x => x.classList.toggle('on', x.dataset.pick === 'ai'));
    }
  };
  $('#aiOk').onclick = async () => {
    const chosen = [];
    document.querySelectorAll('#dlgIn [data-row]').forEach(row => {
      if (row.classList.contains('keep-orig')) return;
      const i = +row.dataset.row, ta = row.querySelector('[data-ed]');
      const nv = (ta ? ta.value : ch[i].nv).trim();
      if (nv && nv !== (ch[i].it.opis || '').trim()) chosen.push({ it: ch[i].it, nv });
    });
    if (!chosen.length) { dlgClose(); toast('Nie wprowadzono zmian'); return; }
    for (const it of ITEMS) delete it.opisPrev;
    for (const c of chosen) { c.it.opisPrev = c.it.opis || ''; c.it.opis = c.nv; c.it.updated = Date.now(); }
    for (const it of ITEMS) await put('items', it);
    await touch(); dlgClose(); renderList(); toast('Zmieniono ' + chosen.length + ' opisów (można cofnąć)', 3000);
  };
}

function aiDialog() {
  const lines = aiLines(); const undo = ITEMS.filter(it => it.opisPrev != null).length;
  if (!lines.length && !undo) { info('Brak opisów', 'Najpierw wpisz (albo podyktuj) opisy – potem możesz je zredagować przez AI.'); return; }
  const apiReady = hasAiKey();
  const provName = apiReady ? (SET.ai.provider === 'claude' ? 'Claude API' : 'Gemini API') : '';
  dlg(`<h3>Redaktor AI (${lines.length} ${lines.length === 1 ? 'opis' : 'opisów'})</h3>
    ${apiReady ? `<div class="card" style="background:#f0f7f4;border-color:#b7dfc9;margin-bottom:10px">
      <b>Tryb automatyczny (${esc(provName)})</b>
      <p class="muted small" style="margin:4px 0 8px">Wyśle wyłącznie teksty uwag (duże listy dzielone są automatycznie na paczki po 25 pozycji) i otworzy okno porównania.</p>
      <div class="row"><button class="doc-pri grow" id="aiAuto">Zredaguj automatycznie</button><button class="sm" id="aiCfg">Ustawienia API</button></div>
    </div>` : `<p class="muted small">Tryb bez klucza (kopiuj–wklej). Jeśli chcesz redagować jednym kliknięciem, możesz wpisać własny klucz API w <a href="#" id="aiCfg">Ustawieniach AI</a>.</p>`}
    <p class="small"><b>1.</b> Skopiuj polecenie z opisami (${lines.length}).<br><b>2.</b> Wklej w Claude / Gemini / ChatGPT i wyślij.<br><b>3.</b> Wklej odpowiedź poniżej i kliknij „Porównaj i edytuj”.</p>
    <div class="row"><button class="pri grow" id="aiCopy">1. Kopiuj polecenie</button><a class="grow" href="https://claude.ai/new" target="_blank" rel="noopener"><button class="grow" style="width:100%">2. Otwórz Claude</button></a></div>
    <label for="aiIn">3. Odpowiedź z AI</label><textarea id="aiIn" style="min-height:130px" placeholder="#1: …&#10;#2: …"></textarea>
    <p class="muted small">Nic nie zmieni się bez Twojej zgody – w kolejnym oknie zobaczysz swoją uwagę obok propozycji redaktora i będziesz mógł ją poprawić.</p>
    <div class="row" style="margin-top:10px">${undo ? `<button class="grow sm" id="aiUndo">Cofnij poprzednie poprawki (${undo})</button>` : ''}<button class="grow" id="dClose">Zamknij</button><button class="pri grow" id="aiChk">Porównaj i edytuj</button></div>`);
  $('#dClose').onclick = dlgClose;
  if ($('#aiCfg')) $('#aiCfg').onclick = e => { e.preventDefault(); aiSettingsDialog(); };
  if ($('#aiAuto')) $('#aiAuto').onclick = async () => {
    const btn = $('#aiAuto'); btn.disabled = true; btn.textContent = 'Redagowanie…';
    try {
      const resp = await callAiApiBatched(lines, aiPrompt, (cur, tot) => {
        btn.textContent = tot > 1 ? `Redagowanie (${cur}/${tot})…` : 'Redagowanie…';
      });
      showAiCompare(parseAiResponse(resp), lines.length);
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Zredaguj automatycznie';
      await info('Błąd wywołania AI', err.message || String(err));
    }
  };
  $('#aiCopy').onclick = async () => { toast(await copyText(aiPrompt(lines)) ? 'Skopiowano – wklej w AI' : 'Nie udało się skopiować – zaznacz tekst ręcznie', 3000); };
  if ($('#aiUndo')) $('#aiUndo').onclick = async () => {
    if (!await confirmDlg('Cofnąć poprawki AI?', 'Przywrócę opisy sprzed ostatniego „Zastosuj”.', 'Cofnij', false)) return;
    for (const it of ITEMS.filter(i => i.opisPrev != null)) { it.opis = it.opisPrev; delete it.opisPrev; await put('items', it); }
    await touch(); renderList(); toast('Przywrócono poprzednie opisy');
  };
  $('#aiChk').onclick = () => showAiCompare(parseAiResponse($('#aiIn').value), lines.length);
}

function waitDlgClosed() { return new Promise(res => { const t = setInterval(() => { if (!$('#dlg').classList.contains('on')) { clearInterval(t); res(); } }, 250); }); }

// ====================================================================== Karta odbioru urządzenia wg normy (mini-raport PDF)
async function drawSwitchboardPages(R, emb, it, plName, D, asAnnex = false) {
  const tpl = hasRdTemplate(it, 'odbior') || RD_TEMPLATES[0];
  const rd = ensureRd(it), st = rdStats(it);
  const res = resOf(it, 'odbior') || st.verdict || 'Nie oceniono';
  const rCol = (ODB_RES.find(x => x[0] === res) || [null, '#1F3864'])[1];
  R.add();
  R.h1((asAnnex ? 'ZAŁĄCZNIK – ' : '') + tpl.cardTitle + ': ' + (rd.ozn || ('#' + num(it.nr, 0))).toUpperCase());

  // pasek meta + werdykt
  const metaH = 44;
  R.rect(MG, R.y, R.cw, metaH, { f: '#F7F9FC', st: LINE });
  R.text('Urządzenie: ' + rdTitle(it) + (D.dObiekt ? '   ·   Obiekt: ' + D.dObiekt : ''), MG + 8, R.y + 6, { s: 10, b: true, c: NAVY });
  R.text('Lokalizacja / rzut: ' + plName(it) + '   ·   Pozycja nr ' + num(it.nr, 0) + '   ·   Data: ' + (D.dDataPrz || fmtPlDate(P.created)), MG + 8, R.y + 19, { s: 8.8, c: '#404040' });
  R.text(`Podsumowanie (${tpl.norm}): Spełnione: ${st.ok}/${st.total}   ·   Niespełnione / uwagi: ${st.totalNok}   ·   Nie dotyczy: ${st.nd}` + (st.unset ? `   ·   Nie sprawdzono: ${st.unset}` : ''), MG + 8, R.y + 31, { s: 8.6, b: true, c: st.totalNok ? '#C00000' : '#2E7D32' });
  const bw = Math.max(96, R.w(res, 9, true) + 18);
  R.rect(MG + R.cw - bw - 6, R.y + 6, bw, 18, { f: rCol });
  R.text(res, MG + R.cw - bw - 6, R.y + 9.5, { s: 9, b: true, c: '#fff', al: 'c', w: bw });
  R.y += metaH + 8;

  // tabela wszystkich punktów kontrolnych pogrupowana na sekcje
  const cols = [
    { h: 'Kod', w: 0.07, al: 'c' },
    { h: 'Punkt kontrolny (' + tpl.norm + ')', w: 0.51 },
    { h: 'Status', w: 0.16, al: 'c' },
    { h: 'Uwagi / waga', w: 0.26 }
  ];
  const rows = [];
  for (const sec of tpl.sections) {
    rows.push({
      c: ['', sec.title.toUpperCase(), '', ''],
      fill: ['#DDEBF7', '#DDEBF7', '#DDEBF7', '#DDEBF7'],
      col: [NAVY, NAVY, NAVY, NAVY]
    });
    for (const p of sec.items) {
      const v = rd.pkt[p.id] || {};
      const sc = rdStatusColor(v.s || '');
      const uwTxt = v.s === 'nok'
        ? ('[' + (v.waga || p.waga) + '] ' + (v.opis || 'Wymaga poprawy'))
        : (v.s === 'ok' ? 'OK' : v.s === 'nd' ? '—' : '');
      rows.push({
        c: [p.id, p.t, rdStatusLabel(v.s || ''), uwTxt],
        fill: [null, null, sc[0], null],
        col: [NAVY, '#000', sc[1], v.s === 'nok' ? '#991B1B' : '#404040']
      });
    }
  }
  if (rd.extra.length) {
    rows.push({
      c: ['', 'UWAGI DODATKOWE SPOZA CHECKLISTY', '', ''],
      fill: ['#FEE2E2', '#FEE2E2', '#FEE2E2', '#FEE2E2'],
      col: ['#991B1B', '#991B1B', '#991B1B', '#991B1B']
    });
    rd.extra.forEach((ex, i) => {
      rows.push({
        c: ['X' + (i + 1), ex.opis || '(brak opisu)', 'Niespełnione', '[' + (ex.waga || 'Istotna') + ']'],
        fill: [null, null, '#C00000', null],
        col: ['#991B1B', '#000', '#fff', '#991B1B']
      });
    });
  }
  pdfTable(R, cols, rows);

  // uwagi ogólne urządzenia
  if ((it.opis || '').trim()) {
    R.y += 6;
    const oh = R.paraH(it.opis, R.cw - 14, { s: 9 }) + 20;
    R.need(oh + 4);
    R.rect(MG, R.y, R.cw, oh, { f: '#F7F9FC', st: LINE });
    R.text('UWAGI OGÓLNE:', MG + 7, R.y + 4, { s: 8.5, b: true, c: NAVY });
    R.para(it.opis, MG + 7, R.y + 16, R.cw - 14, { s: 9 });
    R.y += oh + 6;
  }

  // galeria wszystkich zdjęć urządzenia (ogólne + zdjęcia przy NOK + zdjęcia spoza listy)
  const pics = [];
  if (it.photo) pics.push({ id: it.photo, cap: 'Zdjęcie główne – ' + rdTitle(it), badge: 'OGÓLNE', bg: NAVY });
  if (it.photo2) pics.push({ id: it.photo2, cap: 'Zdjęcie kontekstowe', badge: 'KONTEKST', bg: '#475569' });
  for (const ph of rd.photos) if (ph.photo) pics.push({ id: ph.photo, cap: ph.caption || ('Dokumentacja – ' + tpl.short), badge: tpl.short.toUpperCase(), bg: NAVY });
  for (const p of tpl.allItems) {
    const v = rd.pkt[p.id];
    if (v && v.s === 'nok' && v.photo) pics.push({ id: v.photo, cap: `${p.id} [${v.waga || p.waga}]: ${v.opis || p.t}`, badge: 'NOK ' + p.id, bg: '#C00000' });
  }
  rd.extra.forEach((ex, i) => {
    if (ex.photo) pics.push({ id: ex.photo, cap: `Uwaga X${i + 1} [${ex.waga || 'Istotna'}]: ${ex.opis || ''}`, badge: 'UWAGA X' + (i + 1), bg: '#C00000' });
  });

  if (pics.length) {
    R.y += 8;
    R.need(190);
    R.text(`DOKUMENTACJA FOTOGRAFICZNA – ${rdTitle(it).toUpperCase()} (${pics.length} zdj.)`, MG, R.y, { s: 10, b: true, c: NAVY });
    R.y += 14;
    const gap = 10, cw = (R.cw - gap) / 2, phH = cw * 0.7;
    for (let i = 0; i < pics.length; i += 2) {
      const pair = pics.slice(i, i + 2);
      const ths = pair.map(pc => Math.min(44, R.paraH(pc.cap, cw - 8, { s: 8.5 }) + 8));
      const h = 15 + phH + Math.max(...ths) + 6;
      if (!R.fits(h)) R.add();
      for (let j = 0; j < pair.length; j++) {
        const pc = pair[j], x = MG + j * (cw + gap), y = R.y;
        R.rect(x, y, cw, h, { st: LINE });
        R.rect(x, y, cw, 14, { f: pc.bg });
        R.text(pc.badge, x + 5, y + 3, { s: 8, b: true, c: '#fff' });
        const im = await emb(pc.id, 1400);
        if (im) R.img(im, x + 3, y + 16, cw - 6, phH);
        R.para(pc.cap, x + 4, y + 18 + phH, cw - 8, { s: 8.5, max: h - phH - 22 });
      }
      R.y += h + 8;
    }
  }
}

async function makeSwitchboardsPdf(rdItems) {
  const list = (rdItems && rdItems.length) ? rdItems : ITEMS.filter(i => isRdItem(i));
  if (!list.length) { toast('Brak urządzeń z włączonym sprawdzeniem wg normy'); return; }
  dlg('<h3>Tworzenie kart odbioru PDF…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">Ładowanie…</p>');
  const prog = (t, f) => { const a = $('#pgT'), b = $('#pg'); if (a) a.textContent = t; if (b && f != null) b.style.width = Math.round(f * 100) + '%'; };
  try {
    await loadPdfLibs();
    const fetchBuf = async u => { const r = await fetch(u); if (!r.ok) throw new Error('brak czcionki ' + u); return r.arrayBuffer(); };
    const doc = await PDFLib.PDFDocument.create(); doc.registerFontkit(window.fontkit);
    const fr = await doc.embedFont(await fetchBuf('fonts/Carlito-Regular.ttf'), { subset: true });
    const fb = await doc.embedFont(await fetchBuf('fonts/Carlito-Bold.ttf'), { subset: true });
    const R = new PB(doc, fr, fb);
    const D = Object.assign({}, inspDane(), P.dane || {});
    const dPrz = D.dDataPrz || fmtPlDate(P.created);
    const plName = it => { const p = PLANS.find(x => x.id === it.planId); return p ? p.name : '—'; };
    const cache = new Map();
    const emb = async (id, max) => {
      if (!id) return null; const key = id + '|' + max; if (cache.has(key)) return cache.get(key);
      let b = await getBlob(id); if (!b) return null;
      if (max) b = (await shrink(b, max, 0.82)).blob;
      let im = null;
      try { im = await doc.embedJpg(new Uint8Array(await b.arrayBuffer())); } catch (e) { const s2 = await shrink(b, 2000, 0.85); im = await doc.embedJpg(new Uint8Array(await s2.blob.arrayBuffer())); }
      cache.set(key, im); return im;
    };
    for (let i = 0; i < list.length; i++) {
      prog(`Karta ${i + 1} z ${list.length}: ${rdTitle(list[i])}`, 0.1 + 0.8 * i / list.length);
      await drawSwitchboardPages(R, emb, list[i], plName, D, false);
    }
    // podpisy na końcu ostatniej strony
    R.need(66);
    const sy = R.bottom - 58, sig = (sx, w, lab, name) => { R.line(sx, sy + 30, sx + w, sy + 30, '#808080', 0.6); R.text(lab, sx, sy + 34, { s: 8.5, c: GRAY }); if (name) R.text(name, sx, sy + 44, { s: 9 }); };
    R.text((D.dMiejsc ? D.dMiejsc + ', ' : '') + 'dnia ' + dPrz, MG, sy, { s: 9, c: '#404040' });
    const sw = (R.cw - 40) / 2;
    sig(MG, sw, 'Inspektor nadzoru (podpis)', D.dInspektor);
    sig(MG + sw + 40, sw, 'Kierownik robót / wykonawca (podpis)', D.dKierownik);

    // nagłówki i stopki
    const n = R.pages.length;
    const hdr = 'KARTY ODBIORU URZĄDZEŃ WG NORMY' + (D.dObiekt ? '  –  ' + D.dObiekt : '');
    R.pages.forEach((pg, i) => {
      R.page = pg; R.pw = pg.getWidth(); R.ph = pg.getHeight(); const cw = R.pw - 2 * MG;
      R.text(R.wrap(hdr, 8.5, cw - 120)[0], MG, MG - 14, { s: 8.5, c: GRAY });
      R.text((D.dNr ? 'protokół nr ' + D.dNr + '  ·  ' : '') + dPrz, MG, MG - 14, { s: 8.5, c: GRAY, al: 'r', w: cw });
      R.line(MG, MG - 3, MG + cw, MG - 3);
      R.line(MG, R.ph - MG - 8, MG + cw, R.ph - MG - 8);
      R.text(D.dInspektor ? 'Sporządził: ' + D.dInspektor : '', MG, R.ph - MG - 4, { s: 8, c: GRAY });
      R.text('Strona ' + (i + 1) + ' z ' + n, MG, R.ph - MG - 4, { s: 8, c: GRAY, al: 'r', w: cw });
    });
    prog('Zapisywanie PDF…', 0.96);
    const bytes = await doc.save();
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const base = list.length === 1 ? 'Karta_odbioru_' + rdTitle(list[0]) : 'Karty_odbioru_' + (D.dObiekt || P.name);
    const name = safeName(base) + '_' + today() + '.pdf';
    await offerFile(blob, name, 'application/pdf', `<b>${esc(name)}</b><br><span class="muted">${n} stron · ${list.length} ${list.length === 1 ? 'karta' : list.length < 5 ? 'karty' : 'kart'} odbioru wg normy</span>`, null);
  } catch (err) { console.error(err); dlgClose(); await info('Nie udało się utworzyć PDF', err.message || String(err)); }
}
