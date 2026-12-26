'use strict';
// ======================================================================
//  V7: Checklista odbioru rozdzielnicy elektrycznej (PN-EN 61439 + PN-HD 60364)
//  – 24 punkty w 4 sekcjach, stany Spełnione (OK) / Niespełnione (NOK) / N/D
//  – przycisk „Sekcja OK”, auto-werdykt, wielokrotne zdjęcia + rysowanie
//  – uwagi spoza listy, klonowanie konfiguracji dla rozdzielnic piętrowych
// ======================================================================

const RD_SECTIONS = [
  {
    id: 'A',
    title: 'A. Dokumentacja i oznakowanie',
    items: [
      { id: 'A1', waga: 'Istotna', t: 'Deklaracja zgodności UE (CE) i protokół weryfikacji wyrobu (PN-EN 61439-1)' },
      { id: 'A2', waga: 'Istotna', t: 'Tabliczka znamionowa na obudowie (producent, typ, Un, InA, Icc/Icw, IP, rok, norma)' },
      { id: 'A3', waga: 'Istotna', t: 'Aktualny schemat jednokreskowy i tabela obwodów w kieszeni drzwi (zalaminowane)' },
      { id: 'A4', waga: 'Drobna', t: 'Trwałe i czytelne opisy aparatów, listew zaciskowych oraz kabli (zgodne ze schematem)' },
      { id: 'A5', waga: 'Istotna', t: 'Zgodność obudowy i aparatury z zatwierdzonym wnioskiem materiałowym (KZM)' },
      { id: 'A6', waga: 'Krytyczna', t: 'Kompletność protokołów pomiarów elektrycznych (ciągłość PE, Riso, Zs, RCD)' }
    ]
  },
  {
    id: 'B',
    title: 'B. Obudowa i montaż mechaniczny',
    items: [
      { id: 'B1', waga: 'Istotna', t: 'Zgodność obudowy z projektem (wymiary, klasa ochronności I/II, IK, stopień IP)' },
      { id: 'B2', waga: 'Istotna', t: 'Montaż i dostęp eksploatacyjny (poziom, kotwienie, wysokość, wolna przestrzeń, drzwi)' },
      { id: 'B3', waga: 'Istotna', t: 'Wprowadzenie kabli – dławnice / przepusty membranowe (zachowanie IP, odciążenie)' },
      { id: 'B4', waga: 'Krytyczna', t: 'Uszczelnienia ppoż. przejść kablowych (klasa EI, etykieta, klasa obudowy na drodze ewak.)' },
      { id: 'B5', waga: 'Drobna', t: 'Rezerwa miejsca na szynach DIN/listwach (min. 15–20%) i porządek wewnątrz (brak pyłu/opiłków)' },
      { id: 'B6', waga: 'Krytyczna', t: 'Uziemienie / połączenia wyrównawcze korpusu, płyty montażowej i drzwi (linka Cu, bolec PE)' }
    ]
  },
  {
    id: 'C',
    title: 'C. Aparatura i oprzewodowanie',
    items: [
      { id: 'C1', waga: 'Krytyczna', t: 'Zgodność aparatury ze schematem (In, charakterystyki B/C/D, Icn/Icu, typ RCD, selektywność)' },
      { id: 'C2', waga: 'Krytyczna', t: 'Przekroje przewodów oprzewodowania wewnętrznego (obciążalność, brak niechronionej redukcji)' },
      { id: 'C3', waga: 'Istotna', t: 'Zakończenie żył wielodrutowych (tulejki zaciskowe / oczkowe, brak luźnych drutów, max 1 żyła / 2×)' },
      { id: 'C4', waga: 'Istotna', t: 'Kolorystyka przewodów wg PN-EN 60445 (PE wyłącznie ż-z, N niebieski, spójne L1/L2/L3)' },
      { id: 'C5', waga: 'Krytyczna', t: 'Rozdział i separacja szyn PE i N (punkt PEN→PE+N, izolowana szyna N, osobne N za RCD)' },
      { id: 'C6', waga: 'Istotna', t: 'Szyny łączeniowe (grzebieniowe) i kanały kablowe (zaślepki, pokrywy, brak naprężeń)' },
      { id: 'C7', waga: 'Istotna', t: 'Kontrola dokręcenia połączeń i znaczniki momentu (plomby lakierowe na torach głównych)' }
    ]
  },
  {
    id: 'D',
    title: 'D. Ochrona i bezpieczeństwo',
    items: [
      { id: 'D1', waga: 'Krytyczna', t: 'Osłony przed dotykiem bezpośrednim (maskownice, zaślepki wolnych modułów, IP2X po otwarciu)' },
      { id: 'D2', waga: 'Istotna', t: 'Znaki ostrzegawcze i tablice informacyjne (napięcie, zasilanie dwustronne PV/UPS/agregat/PWP)' },
      { id: 'D3', waga: 'Krytyczna', t: 'Ogranicznik przepięć SPD (typ T1+T2/T2, dobezpieczenie, przewody ≤ 0,5 m, przekrój PE, wskaźnik)' },
      { id: 'D4', waga: 'Krytyczna', t: 'Wyłącznik główny / rozłącznik izolacyjny i współpraca z PWP (oznaczenie O/I, test zadziałania)' },
      { id: 'D5', waga: 'Istotna', t: 'Test funkcjonalny aparatury (przycisk TEST na RCD, sygnalizacja faz, styki pomocnicze/BMS)' }
    ]
  }
];

const RD_ALL_ITEMS = RD_SECTIONS.reduce((acc, s) => acc.concat(s.items.map(p => Object.assign({ secId: s.id, secTitle: s.title }, p))), []);
const RD_PHOTO_PRESETS = ['Widok z zewnątrz', 'Wnętrze (bez maskownic)', 'Tabliczka znamionowa', 'Szyny PE / N i dławnice', 'Schemat w drzwiach'];

function isRdItem(it, typ = P && P.type) {
  return typ === 'odbior' && !!(it && it.f && it.f.element === 'Rozdzielnica elektryczna');
}

function ensureRd(it) {
  const f = itF(it);
  if (!f.rd || typeof f.rd !== 'object') f.rd = { ozn: '', pkt: {}, extra: [], photos: [] };
  if (!f.rd.pkt || typeof f.rd.pkt !== 'object') f.rd.pkt = {};
  if (!Array.isArray(f.rd.extra)) f.rd.extra = [];
  if (!Array.isArray(f.rd.photos)) f.rd.photos = [];
  return f.rd;
}

function rdStatusLabel(s) {
  if (s === 'ok') return 'Spełnione';
  if (s === 'nok') return 'Niespełnione';
  if (s === 'nd') return 'Nie dotyczy';
  return 'Nie sprawdzono';
}

function rdStatusColor(s) {
  if (s === 'ok') return ['#2E7D32', '#fff'];
  if (s === 'nok') return ['#C00000', '#fff'];
  if (s === 'nd') return ['#6B7280', '#fff'];
  return ['#E2E8F0', '#475569'];
}

function rdStats(it) {
  const rd = (it && it.f && it.f.rd) || null;
  const pkt = (rd && rd.pkt) || {};
  const extra = (rd && Array.isArray(rd.extra)) ? rd.extra : [];
  let ok = 0, nok = 0, nd = 0, unset = 0, crit = 0, ist = 0, dr = 0;
  for (const p of RD_ALL_ITEMS) {
    const v = pkt[p.id];
    const s = v && v.s ? v.s : '';
    if (s === 'ok') ok++;
    else if (s === 'nok') {
      nok++;
      const w = (v && v.waga) || p.waga;
      if (w === 'Krytyczna') crit++;
      else if (w === 'Istotna') ist++;
      else dr++;
    } else if (s === 'nd') nd++;
    else unset++;
  }
  for (const ex of extra) {
    if (ex.waga === 'Krytyczna') crit++;
    else if (ex.waga === 'Istotna') ist++;
    else dr++;
  }
  const extraNok = extra.length;
  const totalNok = nok + extraNok;
  const verdict = crit > 0 ? 'Nie odebrano' : totalNok > 0 ? 'Odebrano z uwagami' : (ok > 0 && unset === 0 ? 'Odebrano' : '');
  const topWaga = crit > 0 ? 'Krytyczna' : ist > 0 ? 'Istotna' : dr > 0 ? 'Drobna' : '';
  return { total: RD_ALL_ITEMS.length, ok, nok, nd, unset, extraNok, totalNok, crit, ist, dr, verdict, topWaga };
}

function rdTitle(it) {
  const ozn = (it && it.f && it.f.rd && it.f.rd.ozn || '').trim();
  return ozn ? 'Rozdzielnica ' + ozn : 'Rozdzielnica elektryczna #' + num(it && it.nr, 0);
}

function rdSummaryLine(it) {
  const st = rdStats(it);
  const parts = [`${st.ok}/${st.total} spełnione`];
  if (st.totalNok) parts.push(`${st.totalNok} ${st.totalNok === 1 ? 'uwaga' : st.totalNok < 5 ? 'uwagi' : 'uwag'}`);
  if (st.nd) parts.push(`${st.nd} N/D`);
  const phCnt = ((it.f && it.f.rd && it.f.rd.photos) || []).length;
  if (phCnt) parts.push(`${phCnt} zdj.`);
  return parts.join(' · ');
}

function rdBlobIds(it) {
  const out = [];
  const rd = it && it.f && it.f.rd;
  if (!rd) return out;
  if (rd.pkt && typeof rd.pkt === 'object') {
    for (const k of Object.keys(rd.pkt)) {
      if (rd.pkt[k] && rd.pkt[k].photo) out.push(rd.pkt[k].photo);
      if (rd.pkt[k] && rd.pkt[k].photoOrig) out.push(rd.pkt[k].photoOrig);
    }
  }
  if (Array.isArray(rd.extra)) {
    for (const ex of rd.extra) {
      if (ex && ex.photo) out.push(ex.photo);
      if (ex && ex.photoOrig) out.push(ex.photoOrig);
    }
  }
  if (Array.isArray(rd.photos)) {
    for (const ph of rd.photos) {
      if (ph && ph.photo) out.push(ph.photo);
      if (ph && ph.photoOrig) out.push(ph.photoOrig);
    }
  }
  return out;
}

// ====================================================================== UI checklisty w karcie pozycji
let rdOpenSec = { A: true, B: false, C: false, D: false };
let rdPhotoTarget = null; // { kind: 'gallery'|'pkt'|'extra', key: string|null }

function syncRdAutoVerdict(it) {
  if (!isRdItem(it)) return;
  const st = rdStats(it);
  if (st.verdict) {
    altRes(it, st.verdict, false);
    if (st.verdict !== 'Odebrano' && st.topWaga) {
      it.kat = st.topWaga;
      document.querySelectorAll('#shKat button').forEach(x => x.classList.toggle('on', x.dataset.k === it.kat));
    }
  }
}

function suggestNextRdOzn(ozn) {
  const s = String(ozn || '').trim();
  const m = /^(.*?)(\d+)\s*$/.exec(s);
  if (m) return m[1] + (parseInt(m[2], 10) + 1);
  return s ? s + '-2' : 'RP-1';
}

async function cloneRdItem(srcIt) {
  if (!isRdItem(srcIt)) return;
  const srcRd = ensureRd(srcIt);
  const nextOzn = await ask('Powiel konfigurację rozdzielnicy', {
    msg: 'Skopiuję strukturę oraz zaznaczone punkty „Nie dotyczy” (N/D). Oceny OK/NOK i zdjęcia zostaną wyzerowane dla nowej rozdzielnicy.',
    value: suggestNextRdOzn(srcRd.ozn)
  });
  if (!nextOzn) return;
  const nr = ITEMS.reduce((m, i) => Math.max(m, num(i.nr, 0)), 0) + 1;
  const newPkt = {};
  for (const p of RD_ALL_ITEMS) {
    if (srcRd.pkt[p.id] && srcRd.pkt[p.id].s === 'nd') newPkt[p.id] = { s: 'nd' };
  }
  const nit = {
    id: uid(), projectId: P.id, nr, planId: srcIt.planId || (curPlan ? curPlan.id : null),
    x: clamp01((srcIt.x || 0.5) + 0.03), y: clamp01((srcIt.y || 0.5) + 0.03),
    inst: srcIt.inst || 'Rozdzielnice elektryczne', kat: '', opis: '',
    photo: null, photoOrig: null, photoThumb: null, photo2: null, photoPo: null, photoPoThumb: null, photoAuto: false,
    origin: undefined, status: '', statusDate: 0, note: '',
    f: { element: 'Rozdzielnica elektryczna', wynik: '', rd: { ozn: nextOzn.trim(), pkt: newPkt, extra: [], photos: [] } },
    created: Date.now(), updated: Date.now()
  };
  ITEMS.push(nit);
  await put('items', nit);
  await touch();
  syncLayoutPlanControls();
  renderPins();
  openItem(nit.id);
  toast('Utworzono kartę rozdzielnicy ' + nextOzn.trim() + ' (skopiowano N/D)', 3000);
}

function pickRdPhoto(target, capture) {
  rdPhotoTarget = target;
  const inp = capture ? $('#fRdCam') : $('#fRdGal');
  if (inp) inp.click();
}

async function handleRdPhotoFile(file) {
  const it = editItem, tgt = rdPhotoTarget;
  rdPhotoTarget = null;
  if (!file || !it || !tgt || !isRdItem(it)) return;
  const rd = ensureRd(it);
  toast('Zapisywanie zdjęcia…', 1500);
  try {
    const { blob } = await shrink(file, SET.px, 0.85);
    const newId = await putBlob(blob);
    if (!ITEMS.includes(it)) { await delBlob(newId); return; }
    if (tgt.kind === 'gallery') {
      const defCap = RD_PHOTO_PRESETS[rd.photos.length] || ('Zdjęcie ' + (rd.photos.length + 1));
      rd.photos.push({ id: uid(), caption: defCap, photo: newId, photoOrig: null });
    } else if (tgt.kind === 'pkt') {
      const entry = rd.pkt[tgt.key] || (rd.pkt[tgt.key] = { s: 'nok' });
      const old = [entry.photo, entry.photoOrig];
      entry.photo = newId; entry.photoOrig = null;
      for (const o of old) if (o) await delBlob(o);
    } else if (tgt.kind === 'extra') {
      const ex = rd.extra.find(x => x.id === tgt.key);
      if (ex) {
        const old = [ex.photo, ex.photoOrig];
        ex.photo = newId; ex.photoOrig = null;
        for (const o of old) if (o) await delBlob(o);
      } else { await delBlob(newId); return; }
    }
    await saveItem(it);
    if (editItem === it) await renderRdBox(it);
    toast('Zdjęcie zapisane');
  } catch (err) {
    toast('Błąd zapisu zdjęcia: ' + err.message, 4000);
  }
}

if ($('#fRdCam')) $('#fRdCam').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) handleRdPhotoFile(f); };
if ($('#fRdGal')) $('#fRdGal').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) handleRdPhotoFile(f); };

async function renderRdBox(it) {
  const host = $('#rdBox');
  if (!host) return;
  if (!isRdItem(it)) { host.innerHTML = ''; host.hidden = true; return; }
  host.hidden = false;
  const rd = ensureRd(it);
  const st = rdStats(it);
  const pct = Math.round((st.ok + st.nd) / st.total * 100);

  // zdjęcia ogólne rozdzielnicy
  const galHtml = rd.photos.length
    ? `<div class="rd-gal">${rd.photos.map(ph => `
        <div class="rd-gitem" data-gid="${esc(ph.id)}">
          <div class="rd-gthumb" data-rdview="${esc(ph.photo)}" id="rdth_${esc(ph.id)}">…</div>
          <input class="rd-gcap" data-gcap="${esc(ph.id)}" value="${esc(ph.caption || '')}" placeholder="podpis zdjęcia…">
          <div class="row" style="gap:4px">
            <button class="sm soft grow" data-rddraw-gal="${esc(ph.id)}" title="Zaznacz strzałką/okręgiem">✏️ Zaznacz</button>
            <button class="sm dang" data-gdel="${esc(ph.id)}" title="Usuń zdjęcie">×</button>
          </div>
        </div>`).join('')}</div>`
    : `<p class="muted small" style="margin:6px 0">Dodaj kilka zdjęć rozdzielnicy (np. z zewnątrz, wnętrze bez maskownic, tabliczka, szyny PE/N) — trafią do osobnej karty rozdzielnicy w PDF.</p>`;

  // 4 sekcje checklisty
  const secsHtml = RD_SECTIONS.map(sec => {
    let sOk = 0, sNok = 0, sNd = 0;
    for (const p of sec.items) {
      const s = rd.pkt[p.id] && rd.pkt[p.id].s;
      if (s === 'ok') sOk++; else if (s === 'nok') sNok++; else if (s === 'nd') sNd++;
    }
    const open = !!rdOpenSec[sec.id];
    const rowsHtml = open ? sec.items.map(p => {
      const v = rd.pkt[p.id] || {};
      const s = v.s || '';
      const waga = v.waga || p.waga;
      const nokPanel = s === 'nok' ? `
        <div class="rd-nok-box">
          <div class="row" style="gap:5px;margin-bottom:6px">
            ${KATS.map(k => `<button class="sm rd-wbtn ${k === waga ? 'on ' + katCls(k) : 'soft'}" data-pwaga="${esc(p.id)}" data-w="${esc(k)}">${esc(k)}</button>`).join('')}
          </div>
          <textarea class="rd-nopis" data-popis="${esc(p.id)}" placeholder="Opisz niezgodność dla pkt ${esc(p.id)}…">${esc(v.opis || '')}</textarea>
          <div class="row" style="gap:6px;margin-top:6px;align-items:center">
            ${v.photo ? `<div class="rd-pth" data-rdview="${esc(v.photo)}" id="rdpth_${esc(p.id)}"></div>
              <button class="sm soft" data-rddraw-pkt="${esc(p.id)}">✏️ Zaznacz</button>
              <button class="sm dang" data-pdelph="${esc(p.id)}">Usuń</button>`
            : `<button class="sm pri" data-pcam="${esc(p.id)}">📷 Aparat</button>
              <button class="sm soft" data-pgal="${esc(p.id)}">🖼️ Galeria</button>`}
          </div>
        </div>` : '';
      return `<div class="rd-row${s === 'nok' ? ' is-nok' : s === 'ok' ? ' is-ok' : ''}">
        <div class="rd-row-top">
          <div class="rd-ptxt"><b>${esc(p.id)}</b> ${esc(p.t)}</div>
          <div class="rd-st3">
            <button class="${s === 'ok' ? 'on ok' : ''}" data-ps="${esc(p.id)}" data-v="ok">OK</button>
            <button class="${s === 'nok' ? 'on nok' : ''}" data-ps="${esc(p.id)}" data-v="nok">NOK</button>
            <button class="${s === 'nd' ? 'on nd' : ''}" data-ps="${esc(p.id)}" data-v="nd">N/D</button>
          </div>
        </div>
        ${nokPanel}
      </div>`;
    }).join('') : '';
    return `<div class="rd-sec">
      <div class="rd-sec-h" data-sec="${esc(sec.id)}">
        <span class="grow"><b>${esc(sec.title)}</b> <span class="muted small">(${sOk}/${sec.items.length} OK${sNok ? ` · <b style="color:var(--kr)">${sNok} NOK</b>` : ''}${sNd ? ` · ${sNd} N/D` : ''})</span></span>
        <button class="sm soft" data-secok="${esc(sec.id)}" title="Oznacz nieocenione punkty w tej sekcji jako Spełnione">Sekcja OK</button>
        <span class="rd-chev">${open ? '▾' : '▸'}</span>
      </div>
      ${open ? `<div class="rd-sec-b">${rowsHtml}</div>` : ''}
    </div>`;
  }).join('');

  // uwagi spoza listy
  const extraHtml = rd.extra.map((ex, idx) => `
    <div class="rd-nok-box" style="margin-bottom:8px">
      <div class="row" style="gap:5px;margin-bottom:6px;justify-content:space-between">
        <div class="row" style="gap:4px">
          <b class="small">Uwaga #${idx + 1}</b>
          ${KATS.map(k => `<button class="sm rd-wbtn ${k === (ex.waga || 'Istotna') ? 'on ' + katCls(k) : 'soft'}" data-ewaga="${esc(ex.id)}" data-w="${esc(k)}">${esc(k)}</button>`).join('')}
        </div>
        <button class="sm dang" data-edel="${esc(ex.id)}">Usuń</button>
      </div>
      <textarea class="rd-nopis" data-eopis="${esc(ex.id)}" placeholder="Opisz dodatkową uwagę spoza checklisty…">${esc(ex.opis || '')}</textarea>
      <div class="row" style="gap:6px;margin-top:6px;align-items:center">
        ${ex.photo ? `<div class="rd-pth" data-rdview="${esc(ex.photo)}" id="rdeth_${esc(ex.id)}"></div>
          <button class="sm soft" data-rddraw-ex="${esc(ex.id)}">✏️ Zaznacz</button>
          <button class="sm dang" data-edelph="${esc(ex.id)}">Usuń foto</button>`
        : `<button class="sm pri" data-ecam="${esc(ex.id)}">📷 Aparat</button>
          <button class="sm soft" data-egal="${esc(ex.id)}">🖼️ Galeria</button>`}
      </div>
    </div>`).join('');

  host.innerHTML = `<div class="rd-card">
    <div class="rd-head">
      <div class="row" style="gap:6px;align-items:center;margin-bottom:8px">
        <div class="grow">
          <label for="rdOzn" style="margin:0 0 4px">Oznaczenie rozdzielnicy (do karty odbioru)</label>
          <input id="rdOzn" value="${esc(rd.ozn || '')}" placeholder="np. RG-1, RP-2, R-Garaż">
        </div>
        <button class="sm soft" id="rdClone" style="margin-top:18px" title="Utwórz kolejną rozdzielnicę z tym samym szablonem N/D">Powiel…</button>
      </div>
      <div class="rd-statbar">
        <span><b>Checklista PN-EN 61439:</b> ${st.ok}/${st.total} spełnione${st.totalNok ? ` · <b style="color:var(--kr)">${st.totalNok} uwag</b>` : ''}${st.nd ? ` · ${st.nd} N/D` : ''}</span>
        <span class="muted small">${pct}%</span>
      </div>
      <div class="pbar" style="margin:5px 0 8px"><i style="width:${pct}%;background:${st.crit ? '#C00000' : st.totalNok ? '#ED7D31' : '#2E7D32'}"></i></div>
    </div>

    <div class="rd-sub">
      <div class="row" style="justify-content:space-between;align-items:center">
        <b class="small">Zdjęcia rozdzielnicy (${rd.photos.length})</b>
        <div class="row" style="gap:6px">
          <button class="sm pri" id="rdGalCam">📷 Aparat</button>
          <button class="sm soft" id="rdGalPick">🖼️ Galeria</button>
        </div>
      </div>
      ${galHtml}
    </div>

    <div class="rd-secs">${secsHtml}</div>

    <div class="rd-sub" style="margin-top:10px">
      <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:6px">
        <b class="small">Uwagi spoza listy (${rd.extra.length})</b>
        <button class="sm soft" id="rdAddExtra">+ Inna uwaga</button>
      </div>
      ${extraHtml || '<p class="muted small" style="margin:0">Brak dodatkowych uwag spoza standardowej checklisty.</p>'}
    </div>

    <div class="row" style="margin-top:10px">
      <button class="pri sm grow" id="rdPdfOne">📄 Mini-raport PDF tej rozdzielnicy</button>
    </div>
  </div>`;

  // asynchroniczne doładowanie miniaturek zdjęć
  for (const ph of rd.photos) {
    blobUrl(ph.photo).then(u => { const el = $('#rdth_' + ph.id); if (el && u) { el.style.backgroundImage = `url('${u}')`; el.textContent = ''; } });
  }
  for (const p of RD_ALL_ITEMS) {
    const v = rd.pkt[p.id];
    if (v && v.s === 'nok' && v.photo) {
      blobUrl(v.photo).then(u => { const el = $('#rdpth_' + p.id); if (el && u) el.style.backgroundImage = `url('${u}')`; });
    }
  }
  for (const ex of rd.extra) {
    if (ex.photo) {
      blobUrl(ex.photo).then(u => { const el = $('#rdeth_' + ex.id); if (el && u) el.style.backgroundImage = `url('${u}')`; });
    }
  }
}

// delegacja zdarzeń dla #rdBox (podpinana raz przy starcie)
function initRdEvents() {
  const host = $('#rdBox');
  if (!host || host.dataset.bound) return;
  host.dataset.bound = '1';

  host.addEventListener('input', e => {
    const it = editItem; if (!it || !isRdItem(it)) return;
    const rd = ensureRd(it);
    if (e.target.id === 'rdOzn') { rd.ozn = e.target.value; scheduleSave(it); return; }
    if (e.target.dataset.gcap) {
      const ph = rd.photos.find(x => x.id === e.target.dataset.gcap);
      if (ph) { ph.caption = e.target.value; scheduleSave(it); }
      return;
    }
    if (e.target.dataset.popis) {
      const p = rd.pkt[e.target.dataset.popis] || (rd.pkt[e.target.dataset.popis] = { s: 'nok' });
      p.opis = e.target.value; scheduleSave(it); return;
    }
    if (e.target.dataset.eopis) {
      const ex = rd.extra.find(x => x.id === e.target.dataset.eopis);
      if (ex) { ex.opis = e.target.value; scheduleSave(it); }
    }
  });

  host.addEventListener('click', async e => {
    const it = editItem; if (!it || !isRdItem(it)) return;
    const rd = ensureRd(it);

    // podgląd zdjęcia
    const vw = e.target.closest('[data-rdview]');
    if (vw) { viewBlob(vw.dataset.rdview); return; }

    // przycisk „Sekcja OK”
    const secOk = e.target.closest('[data-secok]');
    if (secOk) {
      e.stopPropagation();
      const sec = RD_SECTIONS.find(s => s.id === secOk.dataset.secok);
      if (sec) {
        for (const p of sec.items) {
          if (!rd.pkt[p.id] || !rd.pkt[p.id].s) rd.pkt[p.id] = { s: 'ok' };
        }
        syncRdAutoVerdict(it);
        await saveItem(it);
        await renderRdBox(it);
        toast('Sekcja ' + sec.id + ' – nieocenione punkty ustawione jako Spełnione');
      }
      return;
    }

    // zwijanie/rozwijanie sekcji
    const secH = e.target.closest('[data-sec]');
    if (secH) {
      const sid = secH.dataset.sec;
      rdOpenSec[sid] = !rdOpenSec[sid];
      await renderRdBox(it);
      return;
    }

    // 3-stanowy przycisk punktu OK / NOK / N/D
    const ps = e.target.closest('[data-ps]');
    if (ps) {
      const pid = ps.dataset.ps, val = ps.dataset.v;
      const cur = rd.pkt[pid] || {};
      const next = cur.s === val ? '' : val;
      const meta = RD_ALL_ITEMS.find(x => x.id === pid);
      if (next === 'nok') {
        rd.pkt[pid] = Object.assign({ waga: meta ? meta.waga : 'Istotna', opis: '', photo: null, photoOrig: null }, cur, { s: 'nok' });
      } else {
        rd.pkt[pid] = Object.assign({}, cur, { s: next });
      }
      syncRdAutoVerdict(it);
      await saveItem(it);
      await renderRdBox(it);
      return;
    }

    // waga przy punkcie NOK
    const pw = e.target.closest('[data-pwaga]');
    if (pw) {
      const pid = pw.dataset.pwaga;
      const cur = rd.pkt[pid] || (rd.pkt[pid] = { s: 'nok' });
      cur.waga = pw.dataset.w;
      syncRdAutoVerdict(it);
      await saveItem(it);
      await renderRdBox(it);
      return;
    }

    // aparat / galeria przy punkcie NOK
    const pcam = e.target.closest('[data-pcam]');
    if (pcam) { pickRdPhoto({ kind: 'pkt', key: pcam.dataset.pcam }, true); return; }
    const pgal = e.target.closest('[data-pgal]');
    if (pgal) { pickRdPhoto({ kind: 'pkt', key: pgal.dataset.pgal }, false); return; }
    const pdel = e.target.closest('[data-pdelph]');
    if (pdel) {
      const cur = rd.pkt[pdel.dataset.pdelph];
      if (cur) { const old = [cur.photo, cur.photoOrig]; cur.photo = null; cur.photoOrig = null; await saveItem(it); for (const o of old) if (o) await delBlob(o); await renderRdBox(it); }
      return;
    }

    // rysowanie na zdjęciu (galeria / punkt / extra)
    const dGal = e.target.closest('[data-rddraw-gal]');
    if (dGal) {
      const ph = rd.photos.find(x => x.id === dGal.dataset.rddrawGal);
      if (ph && ph.photo) openDrawBlob(ph.photo, async newId => { if (!ph.photoOrig) ph.photoOrig = ph.photo; else await delBlob(ph.photo); ph.photo = newId; await saveItem(it); await renderRdBox(it); });
      return;
    }
    const dPkt = e.target.closest('[data-rddraw-pkt]');
    if (dPkt) {
      const cur = rd.pkt[dPkt.dataset.rddrawPkt];
      if (cur && cur.photo) openDrawBlob(cur.photo, async newId => { if (!cur.photoOrig) cur.photoOrig = cur.photo; else await delBlob(cur.photo); cur.photo = newId; await saveItem(it); await renderRdBox(it); });
      return;
    }
    const dEx = e.target.closest('[data-rddraw-ex]');
    if (dEx) {
      const ex = rd.extra.find(x => x.id === dEx.dataset.rddrawEx);
      if (ex && ex.photo) openDrawBlob(ex.photo, async newId => { if (!ex.photoOrig) ex.photoOrig = ex.photo; else await delBlob(ex.photo); ex.photo = newId; await saveItem(it); await renderRdBox(it); });
      return;
    }

    // galeria ogólna rozdzielnicy
    if (e.target.id === 'rdGalCam') { pickRdPhoto({ kind: 'gallery', key: null }, true); return; }
    if (e.target.id === 'rdGalPick') { pickRdPhoto({ kind: 'gallery', key: null }, false); return; }
    const gdel = e.target.closest('[data-gdel]');
    if (gdel) {
      const idx = rd.photos.findIndex(x => x.id === gdel.dataset.gdel);
      if (idx >= 0) {
        const ph = rd.photos.splice(idx, 1)[0];
        await saveItem(it);
        if (ph.photo) await delBlob(ph.photo);
        if (ph.photoOrig) await delBlob(ph.photoOrig);
        await renderRdBox(it);
      }
      return;
    }

    // uwagi spoza listy
    if (e.target.id === 'rdAddExtra') {
      rd.extra.push({ id: uid(), waga: 'Istotna', opis: '', photo: null, photoOrig: null });
      syncRdAutoVerdict(it);
      await saveItem(it);
      await renderRdBox(it);
      return;
    }
    const ew = e.target.closest('[data-ewaga]');
    if (ew) {
      const ex = rd.extra.find(x => x.id === ew.dataset.ewaga);
      if (ex) { ex.waga = ew.dataset.w; syncRdAutoVerdict(it); await saveItem(it); await renderRdBox(it); }
      return;
    }
    const edel = e.target.closest('[data-edel]');
    if (edel) {
      const idx = rd.extra.findIndex(x => x.id === edel.dataset.edel);
      if (idx >= 0) {
        const ex = rd.extra.splice(idx, 1)[0];
        syncRdAutoVerdict(it);
        await saveItem(it);
        if (ex.photo) await delBlob(ex.photo);
        if (ex.photoOrig) await delBlob(ex.photoOrig);
        await renderRdBox(it);
      }
      return;
    }
    const ecam = e.target.closest('[data-ecam]');
    if (ecam) { pickRdPhoto({ kind: 'extra', key: ecam.dataset.ecam }, true); return; }
    const egal = e.target.closest('[data-egal]');
    if (egal) { pickRdPhoto({ kind: 'extra', key: egal.dataset.egal }, false); return; }
    const edelph = e.target.closest('[data-edelph]');
    if (edelph) {
      const ex = rd.extra.find(x => x.id === edelph.dataset.edelph);
      if (ex) { const old = [ex.photo, ex.photoOrig]; ex.photo = null; ex.photoOrig = null; await saveItem(it); for (const o of old) if (o) await delBlob(o); await renderRdBox(it); }
      return;
    }

    // klonowanie rozdzielnicy
    if (e.target.id === 'rdClone') { await cloneRdItem(it); return; }

    // osobny mini-raport PDF tylko dla tej rozdzielnicy
    if (e.target.id === 'rdPdfOne') {
      await saveItem(it);
      await makeSwitchboardsPdf([it]);
      return;
    }
  });
}
initRdEvents();
