'use strict';
// ======================================================================
//  Tryby (rodzaje przeglądów). Tryb usterek zostaje bez zmian – nowe tryby
//  mają własne pola w arkuszu (kontener #shAlt) i własne kolory pinezek.
// ======================================================================
const ZAN_RES = [['Odebrano', '#2E7D32'], ['Odebrano z uwagami', '#ED7D31'], ['Nie odebrano', '#C00000']];
const POM_RES = [['Pozytywny', '#2E7D32'], ['Negatywny', '#C00000']];
const WIZ_RES = [['Dobry', '#2E7D32'], ['Do naprawy', '#ED7D31'], ['Do wymiany', '#C00000'], ['Do sprawdzenia', '#2F75B5']];
const ZAN_EL = ['Uziom fundamentowy / otokowy', 'Połączenia wyrównawcze (przed zakryciem)', 'Przewody i kable pod tynkiem', 'Rury osłonowe / peszle w stropie lub posadzce',
  'Puszki instalacyjne i rozgałęźne', 'Trasy kablowe nad sufitem podwieszanym', 'Kable w ziemi (głębokość, piasek, folia, rury)', 'Przepusty i uszczelnienia ppoż.',
  'Przewody odprowadzające instalacji odgromowej (pod elewacją)', 'Okablowanie teletechniczne w ścianach / stropach', 'Kanały i koryta podposadzkowe', 'Inne roboty zanikające'];
const WIZ_EL = ['Rozdzielnica', 'Oprawa oświetleniowa', 'Oprawa awaryjna / ewakuacyjna', 'Gniazdo wtyczkowe', 'Łącznik', 'Przewód / trasa kablowa', 'Kabel zasilający / WLZ',
  'Uziemienie / połączenie wyrównawcze', 'Instalacja odgromowa', 'Urządzenie / odbiornik', 'Szafa rack / punkt dystrybucyjny', 'Czujka / ROP SSP', 'Głośnik DSO', 'Kamera CCTV', 'Inne'];
const PTYPES = [
  { n: 'Impedancja pętli zwarcia Zs', s: 'Zs', j: 'Ω', kier: 'max', zab: true, h: 'Pomiar w temperaturze otoczenia: Zs(m) ≤ 2/3 · U0 / Ia (PN-HD 60364-6, załącznik informacyjny – uwzględnia nagrzanie przewodów). Wpisz zabezpieczenie (np. B16, C20, D10) – granica policzy się sama (Ia = 5 / 10 / 20 × In dla B / C / D). Współczynnik (2/3, 0,8 albo 1) zmienisz w „Dane raportu”. Dla bezpieczników gG wpisz granicę ręcznie.' },
  { n: 'Rezystancja izolacji', s: 'Riso', j: 'MΩ', kier: 'min', lim: 1, h: 'Obwody do 500 V: napięcie probiercze 500 V DC, min. 1,0 MΩ. SELV / PELV: 250 V DC, min. 0,5 MΩ (PN-HD 60364-6).' },
  { n: 'RCD – czas zadziałania', s: 'tA', j: 'ms', kier: 'max', lim: 300, h: 'Wyłącznik ogólnego typu przy IΔn: ≤ 300 ms. Dla typu S wpisz własne kryterium.' },
  { n: 'RCD – prąd zadziałania', s: 'IA', j: 'mA', kier: 'range', idn: true, h: 'Zakres zależy od prądu probierczego: AC (sinusoidalny) 0,5 – 1,0 IΔn; A (pulsujący) 0,35 – 1,4 IΔn; B (stały) 0,5 – 2,0 IΔn (PN-EN 61008-1 / 62423). Wybierz typ testu poniżej.' },
  { n: 'Rezystancja uziemienia', s: 'Ru', j: 'Ω', kier: 'max', lim: 10, h: 'Wpisz wymaganie z projektu lub warunków przyłączenia.' },
  { n: 'Ciągłość przewodów ochronnych i wyrównawczych', s: 'R', j: 'Ω', kier: 'max', h: 'Wpisz kryterium przyjęte w protokole (np. z projektu).' },
  { n: 'Oświetlenie awaryjne – droga ewakuacyjna', s: 'E', j: 'lx', kier: 'min', lim: 1, h: 'PN-EN 1838: min. 1 lx w osi drogi ewakuacyjnej.' },
  { n: 'Oświetlenie awaryjne – strefa otwarta', s: 'E', j: 'lx', kier: 'min', lim: 0.5, h: 'PN-EN 1838: min. 0,5 lx na podłodze strefy otwartej (antypanicznej).' },
  { n: 'Natężenie oświetlenia', s: 'Em', j: 'lx', kier: 'min', h: 'Wpisz wymaganie z projektu (PN-EN 12464-1).' },
  { n: 'Inny pomiar', s: '', j: '', kier: 'max', h: 'Dowolny pomiar – wpisz jednostkę i kryterium.' }];
const PT = n => PTYPES.find(t => t.n === n) || PTYPES[PTYPES.length - 1];

const MODES = {
  usterki: { typ: 'usterki', nazwa: 'Przegląd usterek', item: 'Usterka', items: 'usterek', add: '+ Usterka', opisL: 'Opis usterki',
    title: 'RAPORT Z PRZEGLĄDU INSTALACJI ELEKTRYCZNYCH' },
  weryfikacja: { typ: 'weryfikacja', nazwa: 'Weryfikacja poprawek', item: 'Usterka', items: 'usterek', add: '+ Usterka', opisL: 'Opis usterki',
    title: 'RAPORT Z WERYFIKACJI USUNIĘCIA USTEREK' },
  zanikajace: { typ: 'zanikajace', nazwa: 'Odbiór robót zanikających', item: 'Odbiór', items: 'pozycji', add: '+ Odbiór', opisL: 'Zakres odebranych robót, uwagi',
    title: 'PROTOKÓŁ ODBIORU ROBÓT ZANIKAJĄCYCH I ULEGAJĄCYCH ZAKRYCIU', res: ZAN_RES, resKey: 'wynik', resL: 'Wynik odbioru', badge: ['Roboty zanikające', '#e3f1e4', '#1b5e20'],
    opis: 'uziomy, wyrównania, rury i przewody przed zakryciem – wynik odbioru, zdjęcia, protokół PDF' },
  pomiary: { typ: 'pomiary', nazwa: 'Mapa pomiarów', item: 'Pomiar', items: 'pomiarów', add: '+ Pomiar', opisL: 'Uwagi',
    title: 'PROTOKÓŁ Z POMIARÓW ELEKTRYCZNYCH', res: POM_RES, resKey: 'wynik', resL: 'Ocena', badge: ['Pomiary', '#e0ecf8', '#1F3864'],
    opis: 'punkty pomiarowe na rzucie: Zs, izolacja, RCD, uziemienie, oświetlenie awaryjne – ocena automatyczna' },
  wizja: { typ: 'wizja', nazwa: 'Wizja lokalna / inwentaryzacja', item: 'Element', items: 'elementów', add: '+ Element', opisL: 'Opis stanu, ustalenia',
    title: 'NOTATKA Z WIZJI LOKALNEJ – INWENTARYZACJA STANU ISTNIEJĄCEGO', res: WIZ_RES, resKey: 'stan', resL: 'Stan', badge: ['Wizja lokalna', '#fdf0e0', '#8a4b00'],
    opis: 'stan istniejący przed remontem lub przejęciem: elementy, ilości, stan, zdjęcia, zestawienie' } };
const ALT = ['zanikajace', 'pomiary', 'wizja'];
const modeOf = t => MODES[t] || MODES.usterki;
const mode = () => modeOf(P && P.type);
const isAlt = () => !!(P && ALT.includes(P.type));
const pnum = v => { const n = parseFloat(String(v ?? '').replace(',', '.').replace(/\s/g, '')); return Number.isFinite(n) ? n : NaN; };
const fnum = v => { const n = pnum(v); if (!Number.isFinite(n)) return String(v ?? ''); return String(Math.round(n * 1000) / 1000).replace('.', ','); };
const itF = it => (it.f || (it.f = {}));
// wynik / stan pozycji w trybach dodatkowych
function resOf(it, typ = P && P.type) { const m = modeOf(typ); return m.res ? ((it.f || {})[m.resKey] || '') : ''; }
function resCol(it, typ = P && P.type) {
  if (typ === 'weryfikacja') return SCOL[statOf(it)] || null;
  if (!ALT.includes(typ)) return KCOL[it.kat] || null;
  const r = resOf(it, typ), e = modeOf(typ).res.find(x => x[0] === r);
  return e ? [e[1], '#fff'] : null;
}
// pomiary: granice i ocena
function zsLimit(zab) {
  const m = /^\s*([BCD])\s*(\d+(?:[.,]\d+)?)/i.exec(String(zab || '')); if (!m) return NaN;
  const k = { B: 5, C: 10, D: 20 }[m[1].toUpperCase()], In = pnum(m[2]);
  const U0 = pnum((P && P.dane && P.dane.dU0) || 230) || 230;
  return Math.round(zsWsp() * U0 / (k * In) * 100) / 100;
}
function zsWsp() {
  const v = String((P && P.dane && P.dane.dZsK) || '2/3').trim().replace(',', '.');
  const m = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(v);
  const k = m ? pnum(m[1]) / pnum(m[2]) : pnum(v);
  return Number.isFinite(k) && k > 0 && k <= 1 ? k : 2 / 3;
}
const RCD_K = { AC: [0.5, 1], A: [0.35, 1.4], B: [0.5, 2] };
function rcdLim(f) { const n = pnum(f.idn || 30), k = RCD_K[f.rcdTyp] || RCD_K.AC; return Number.isFinite(n) ? [fnum(n * k[0]), fnum(n * k[1])] : ['', '']; }
function pomEval(f) {
  const v = pnum(f.wart), a = pnum(f.limit), b = pnum(f.limit2), k = f.kier || PT(f.typ).kier;
  if (!Number.isFinite(v)) return '';
  if (k === 'range') { if (!Number.isFinite(a) || !Number.isFinite(b)) return ''; return v >= a && v <= b ? 'Pozytywny' : 'Negatywny'; }
  if (!Number.isFinite(a)) return '';
  return (k === 'max' ? v <= a : v >= a) ? 'Pozytywny' : 'Negatywny';
}
function kryterium(f) {
  const k = f.kier || PT(f.typ).kier, j = f.jedn || '';
  if (k === 'range') return (f.limit !== '' && f.limit != null && f.limit2 !== '' && f.limit2 != null) ? fnum(f.limit) + ' – ' + fnum(f.limit2) + ' ' + j : '';
  if (f.limit === '' || f.limit == null) return '';
  return (k === 'max' ? '≤ ' : '≥ ') + fnum(f.limit) + ' ' + j;
}
const pomVal = f => (f.wart !== '' && f.wart != null) ? fnum(f.wart) + ' ' + (f.jedn || '') : '';
// teksty na liście i w raporcie
function altHead(it) {
  const f = it.f || {};
  if (P.type === 'pomiary') return f.typ || 'Pomiar – wybierz rodzaj';
  return f.element || (P.type === 'wizja' ? 'Element – nie wybrano' : 'Roboty – nie wybrano');
}
function altSub(it) {
  const f = it.f || {}, r = resOf(it), pl = PLANS.find(p => p.id === it.planId), c = resCol(it);
  const parts = [r ? `<b style="color:${c ? c[0] : '#333'}">${esc(r)}</b>` : '<span>bez oceny</span>'];
  if (P.type === 'pomiary') { if (f.obwod) parts.push(esc(f.obwod)); }
  else if (P.type === 'wizja') { if (f.ilosc) parts.push(esc(fnum(f.ilosc) + ' ' + (f.jm || 'szt.'))); if (it.inst) parts.push(esc(it.inst)); }
  else if (it.inst) parts.push(esc(it.inst));
  parts.push(esc(pl ? pl.name : 'bez rzutu'));
  return parts.join(' · ');
}
function altText(it) {
  const f = it.f || {};
  if (P.type === 'pomiary') { const v = pomVal(f), k = kryterium(f); return (v ? (PT(f.typ).s ? PT(f.typ).s + ' = ' : '') + v : 'brak wartości') + (k ? '  (kryterium ' + k + ')' : '') + (it.opis ? ' – ' + it.opis : ''); }
  return it.opis || '(brak opisu)';
}

// ======================================================================
//  Arkusz pozycji – pola trybów dodatkowych
// ======================================================================
const segRes = (m, v) => `<div class="seg wrap" id="aRes">${m.res.map(r => `<button data-r="${esc(r[0])}" class="${r[0] === v ? 'on' : ''}" style="${r[0] === v ? `background:${r[1]};color:#fff` : ''}">${esc(r[0])}</button>`).join('')}</div>`;
const elSelect = (list, v) => { const o = list.slice(); if (v && !o.includes(v)) o.push(v); return `<select id="aEl" class="grow"><option value="">— wybierz —</option>${o.map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`; };
function renderAlt(it) {
  const box = $('#shAlt'); const alt = isAlt();
  const anchor = P.type === 'pomiary' ? $('#shPhoto') : $('#shKatBox'); if (box.nextElementSibling !== anchor) anchor.parentNode.insertBefore(box, anchor);
  box.hidden = !alt; $('#shKatBox').hidden = alt; $('#shLibBox').hidden = alt; $('#shInstBox').hidden = P.type === 'pomiary';
  $('#shOpisL').textContent = mode().opisL;
  $('#shOpis').placeholder = alt ? (P.type === 'pomiary' ? 'np. pomiar przy gnieździe najdalej od rozdzielnicy' : 'Opisz… (możesz dyktować – mikrofon na klawiaturze)') : 'Opisz usterkę… (na iPhonie możesz dyktować – mikrofon na klawiaturze)';
  if (!alt) { box.innerHTML = ''; return; }
  const f = itF(it), m = mode();
  if (P.type === 'pomiary') {
    const t = PT(f.typ);
    box.innerHTML = `<label>Rodzaj pomiaru</label><select id="aTyp"><option value="">— wybierz —</option>${PTYPES.map(x => `<option${x.n === f.typ ? ' selected' : ''}>${esc(x.n)}</option>`).join('')}</select>
      <p class="muted small" id="aHint">${esc(f.typ ? t.h : 'Wybierz rodzaj – jednostka i kryterium podstawią się same.')}</p>
      <label for="aObw">Obwód / miejsce pomiaru</label><input id="aObw" value="${esc(f.obwod || '')}" placeholder="np. RG-1 / obw. 12 – gniazdo pok. 1.05">
      <div id="aZabBox" ${t.zab ? '' : 'hidden'}><label for="aZab">Zabezpieczenie obwodu</label><input id="aZab" value="${esc(f.zab || '')}" placeholder="np. B16" autocapitalize="characters"></div>
      <div id="aIdnBox" ${t.idn ? '' : 'hidden'}><label for="aIdn">IΔn wyłącznika [mA] i rodzaj prądu probierczego</label><div class="row"><input id="aIdn" class="grow" inputmode="decimal" value="${esc(f.idn || '')}" placeholder="30"><select id="aRcd" style="width:150px;flex:none">${[['AC', 'AC – sinus'], ['A', 'A – pulsujący'], ['B', 'B – stały']].map(([v, l]) => `<option value="${v}"${(f.rcdTyp || 'AC') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
      <label for="aWart">Wartość zmierzona</label><div class="row"><input id="aWart" class="grow big" inputmode="decimal" value="${esc(f.wart ?? '')}" placeholder="wynik z miernika"><input id="aJedn" style="width:76px;flex:none" value="${esc(f.jedn || '')}" placeholder="jedn."></div>
      <label>Kryterium</label><div class="row"><select id="aKier" style="width:92px;flex:none"><option value="max"${(f.kier || t.kier) === 'max' ? ' selected' : ''}>≤ max</option><option value="min"${(f.kier || t.kier) === 'min' ? ' selected' : ''}>≥ min</option><option value="range"${(f.kier || t.kier) === 'range' ? ' selected' : ''}>od – do</option></select>
        <input id="aLim" class="grow" inputmode="decimal" value="${esc(f.limit ?? '')}" placeholder="granica"><input id="aLim2" class="grow" inputmode="decimal" value="${esc(f.limit2 ?? '')}" placeholder="do" ${(f.kier || t.kier) === 'range' ? '' : 'hidden'}></div>
      <label>${esc(m.resL)}</label>${segRes(m, f.wynik)}<p class="muted small" id="aResD">${f.wynik ? (f.wynikR ? 'Ocena wpisana ręcznie.' : 'Ocena automatyczna (z kryterium).') : 'Ocena pojawi się sama po wpisaniu wyniku i kryterium.'}</p>`;
  } else {
    const list = P.type === 'wizja' ? WIZ_EL : ZAN_EL;
    box.innerHTML = `<label>${P.type === 'wizja' ? 'Element' : 'Rodzaj robót / element'}</label><div class="row">${elSelect(list, f.element)}<button class="sm" id="aElAdd" style="flex:none">Inny…</button></div>
      ${P.type === 'wizja' ? `<label for="aIl">Ilość</label><div class="row"><input id="aIl" class="grow" inputmode="decimal" value="${esc(f.ilosc ?? '')}" placeholder="1"><select id="aJm" style="width:90px;flex:none">${['szt.', 'm', 'kpl.', 'mb'].map(x => `<option${x === (f.jm || 'szt.') ? ' selected' : ''}>${x}</option>`).join('')}</select></div>` : ''}
      <label>${esc(m.resL)}</label>${segRes(m, f[m.resKey])}<p class="muted small" id="aResD">${f.resData ? 'Ustawiono: ' + esc(fmtDate(f.resData)) : ''}</p>`;
  }
}
let altT;
function altSave(it, now) { clearTimeout(altT); if (now) saveItem(it); else altT = setTimeout(() => saveItem(it), 400); }
function altRes(it, v, manual) {
  const m = mode(), f = itF(it); f[m.resKey] = v; f.resData = v ? Date.now() : 0; if (P.type === 'pomiary') f.wynikR = !!manual && !!v;
  document.querySelectorAll('#aRes button').forEach(b => { const on = b.dataset.r === v, c = m.res.find(r => r[0] === b.dataset.r)[1]; b.classList.toggle('on', on); b.style.background = on ? c : ''; b.style.color = on ? '#fff' : ''; });
  const d = $('#aResD'); if (d) d.textContent = P.type === 'pomiary' ? (v ? (manual ? 'Ocena wpisana ręcznie.' : 'Ocena automatyczna (z kryterium).') : 'Ocena pojawi się sama po wpisaniu wyniku i kryterium.') : (v ? 'Ustawiono: ' + fmtDate(f.resData) : '');
  setAltTitle(it);
}
function setAltTitle(it) { const r = resOf(it), c = resCol(it); $('#shTitle').innerHTML = esc(mode().item) + ' ' + esc(num(it.nr, 0)) + (r ? ` <span class="vstat" style="background:${c[0]}">${esc(r)}</span>` : ''); }
function pomRecalc(it) {
  const f = itF(it); const a = pomEval(f);
  if (a) altRes(it, a, false); else if (!f.wynikR) altRes(it, '', false);
}
$('#shAlt').addEventListener('input', e => {
  const it = editItem; if (!it || !isAlt()) return; const f = itF(it), id = e.target.id, v = e.target.value;
  if (id === 'aObw') f.obwod = v;
  else if (id === 'aIl') f.ilosc = v;
  else if (id === 'aJedn') f.jedn = v;
  else if (id === 'aZab') { f.zab = v; const l = zsLimit(v); if (Number.isFinite(l)) { f.limit = String(l).replace('.', ','); $('#aLim').value = f.limit; } pomRecalc(it); }
  else if (id === 'aIdn') { f.idn = v; const n = pnum(v); if (Number.isFinite(n)) { [f.limit, f.limit2] = rcdLim(f); $('#aLim').value = f.limit; $('#aLim2').value = f.limit2; } pomRecalc(it); }
  else if (id === 'aWart' || id === 'aLim' || id === 'aLim2') { f[{ aWart: 'wart', aLim: 'limit', aLim2: 'limit2' }[id]] = v; pomRecalc(it); }
  else return;
  altSave(it);
});
$('#shAlt').addEventListener('change', e => {
  const it = editItem; if (!it || !isAlt()) return; const f = itF(it), id = e.target.id, v = e.target.value;
  if (id === 'aEl') { f.element = v; setAltTitle(it); }
  else if (id === 'aJm') f.jm = v;
  else if (id === 'aRcd') { f.rcdTyp = v; [f.limit, f.limit2] = rcdLim(f); $('#aLim').value = f.limit; $('#aLim2').value = f.limit2; pomRecalc(it); }
  else if (id === 'aKier') { f.kier = v; $('#aLim2').hidden = v !== 'range'; pomRecalc(it); }
  else if (id === 'aTyp') {
    const t = PT(v); f.typ = v; f.jedn = t.j; f.kier = t.kier; f.limit = t.lim != null ? fnum(t.lim) : ''; f.limit2 = '';
    if (t.zab && Number.isFinite(zsLimit(f.zab))) f.limit = fnum(zsLimit(f.zab));
    if (t.idn) { f.idn = f.idn || '30'; [f.limit, f.limit2] = rcdLim(f); }
    f.wynikR = false; renderAlt(it); pomRecalc(it);
  } else return;
  altSave(it, true);
});
$('#shAlt').addEventListener('click', async e => {
  const it = editItem; if (!it || !isAlt()) return;
  const b = e.target.closest('#aRes button');
  if (b) { const m = mode(); const v = itF(it)[m.resKey] === b.dataset.r ? '' : b.dataset.r; altRes(it, v, true); altSave(it, true); return; }
  if (e.target.id === 'aElAdd') {
    const v = await ask(P.type === 'wizja' ? 'Element' : 'Rodzaj robót', { value: itF(it).element || '' }); if (!v) return;
    itF(it).element = v; renderAlt(it); setAltTitle(it); altSave(it, true);
  }
});
// nowa pozycja w trybie dodatkowym – podpowiedzi z poprzedniej
function altDefaults(last) {
  const f = {}, l = (last && last.f) || {};
  if (P.type === 'pomiary' && l.typ) Object.assign(f, { typ: l.typ, jedn: l.jedn, kier: l.kier, limit: l.limit, limit2: l.limit2, zab: l.zab, idn: l.idn, rcdTyp: l.rcdTyp });
  if (P.type === 'zanikajace' && l.element) f.element = l.element;
  if (P.type === 'wizja') { f.ilosc = '1'; f.jm = 'szt.'; }
  return f;
}
