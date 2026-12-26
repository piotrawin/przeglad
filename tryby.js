'use strict';
// ======================================================================
//  Tryby (rodzaje przeglądów) + kalkulator kryteriów pomiarowych (V6)
// ======================================================================
const ZAN_RES = [['Odebrano', '#2E7D32'], ['Odebrano z uwagami', '#ED7D31'], ['Nie odebrano', '#C00000']];
const ODB_RES = [['Odebrano', '#2E7D32'], ['Odebrano z uwagami', '#ED7D31'], ['Nie odebrano', '#C00000']];
const ODB_WERDYKTY = ['Odebrano bez uwag', 'Odebrano warunkowo (z uwagami)', 'Odmowa odbioru – do usunięcia wad i ponownego zgłoszenia'];
const ODB_EL = [
  'Rozdzielnica elektryczna',
  'Centrala SSP',
  'Szafa DSO',
  'Szafa monitoringu opraw AW',
  'Szafa RACK',
  'Wyłącznik PWP',
  'Szafa oddymiania grawitacyjnego',
  'Oświetlenie podstawowe', 'Oświetlenie awaryjne i ewakuacyjne', 'Oświetlenie zewnętrzne / terenu',
  'Gniazda i łączniki', 'Zasilanie urządzeń / instalacja siłowa', 'WLZ i linie zasilające', 'Trasy kablowe',
  'Instalacja odgromowa', 'Uziemienia i połączenia wyrównawcze', 'Przepusty i uszczelnienia ppoż.',
  'CCTV / KD / SSWiN / BMS', 'Instalacja fotowoltaiczna (PV) / EV', 'Oznakowanie, opisy i schematy',
  'Dokumentacja powykonawcza i protokoły pomiarów', 'Inne'
];
const POM_RES = [['Pozytywny', '#2E7D32'], ['Negatywny', '#C00000']];
const WIZ_RES = [['Dobry', '#2E7D32'], ['Do naprawy', '#ED7D31'], ['Do wymiany', '#C00000'], ['Do sprawdzenia', '#2F75B5']];
const DOC_RES = [['Niezgodność (do poprawy)', '#C00000'], ['Brak / do uzupełnienia', '#ED7D31'], ['Do wyjaśnienia', '#2F75B5'], ['Zalecenie', '#6B7280']];
const DOC_VER_STATS = ['Nieuwzględniono', 'Częściowo', 'Uwzględniono'];
const DOC_VER_COL = { 'Nieuwzględniono': ['#C00000', '#fff'], 'Częściowo': ['#ED7D31', '#fff'], 'Uwzględniono': ['#2E7D32', '#fff'], 'Nowa': ['#7030A0', '#fff'] };
const DOC_EL = ['Opis techniczny', 'Rzut instalacji', 'Schemat jednokreskowy rozdzielnicy', 'Obliczenia / bilans mocy / spadki napięć',
  'Dobór zabezpieczeń / selektywność / SPD', 'Ochrona przeciwporażeniowa / uziemienia / odgromowa', 'Ochrona ppoż. / PWP / scenariusz pożarowy',
  'Koordynacja międzybranżowa (kolizja)', 'Karta materiałowa (KZM) / dobór urządzeń', 'Zestawienie materiałów / przedmiar / kosztorys',
  'Brakujący rysunek / dokument / uzgodnienie', 'Inne'];
const DOC_STADIA = ['Projekt budowlany (PB)', 'Projekt techniczny (PT)', 'Projekt wykonawczy (PW)', 'Dokumentacja powykonawcza', 'Karty materiałowe (KZM)', 'Inne'];
const DOC_WERDYKTY = ['Zaopiniowano pozytywnie', 'Zaopiniowano z uwagami', 'Zwrócono do poprawy i ponownego przedłożenia'];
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
  odbior: { typ: 'odbior', nazwa: 'Odbiór końcowy instalacji', item: 'Odbiór', items: 'pozycji', add: '+ Odbiór', opisL: 'Uwagi / ustalenia odbiorowe',
    title: 'PROTOKÓŁ Z PRZEGLĄDU INSTALACJI – ODBIÓR KOŃCOWY', res: ODB_RES, resKey: 'wynik', resL: 'Wynik odbioru', badge: ['Odbiór końcowy', '#dcfce7', '#166534'],
    opis: 'odbiór wykonanych instalacji (rozdzielnice, oprawy, ppoż., dokumentacja) – wynik OK / z uwagami, waga uwagi, zdjęcia, protokół PDF' },
  pomiary: { typ: 'pomiary', nazwa: 'Mapa pomiarów', item: 'Pomiar', items: 'pomiarów', add: '+ Pomiar', opisL: 'Uwagi',
    title: 'PROTOKÓŁ Z POMIARÓW ELEKTRYCZNYCH', res: POM_RES, resKey: 'wynik', resL: 'Ocena', badge: ['Pomiary', '#e0ecf8', '#1F3864'],
    opis: 'punkty pomiarowe na rzucie: Zs, izolacja, RCD, uziemienie, oświetlenie awaryjne – ocena automatyczna' },
  wizja: { typ: 'wizja', nazwa: 'Wizja lokalna / inwentaryzacja', item: 'Element', items: 'elementów', add: '+ Element', opisL: 'Opis stanu, ustalenia',
    title: 'NOTATKA Z WIZJI LOKALNEJ – INWENTARYZACJA STANU ISTNIEJĄCEGO', res: WIZ_RES, resKey: 'stan', resL: 'Stan', badge: ['Wizja lokalna', '#fdf0e0', '#8a4b00'],
    opis: 'stan istniejący przed remontem lub przejęciem: elementy, ilości, stan, zdjęcia, zestawienie' },
  dokumentacja: { typ: 'dokumentacja', nazwa: 'Weryfikacja dokumentacji projektowej', item: 'Uwaga', items: 'uwag', add: '+ Uwaga', opisL: 'Treść uwagi do dokumentacji',
    title: 'KARTA WERYFIKACJI DOKUMENTACJI PROJEKTOWEJ', res: DOC_RES, resKey: 'klasyf', resL: 'Klasyfikacja', badge: ['Dokumentacja', '#e3f3ec', '#0f5132'],
    opis: 'rzuty, schematy i opisy PDF: pinezki, chmurki, prostokąty, wycinki, rewizje projektu' },
  dokumentacja_ver: { typ: 'dokumentacja_ver', nazwa: 'Weryfikacja rewizji dokumentacji', item: 'Uwaga', items: 'uwag', add: '+ Uwaga', opisL: 'Treść uwagi do dokumentacji',
    title: 'KARTA WERYFIKACJI REWIZJI DOKUMENTACJI PROJEKTOWEJ', res: DOC_RES, resKey: 'klasyf', resL: 'Klasyfikacja', badge: ['Weryfikacja projektu', '#e9dcf5', '#5a2390'],
    opis: 'sprawdzenie wprowadzenia uwag w nowej rewizji dokumentacji projektowej' } };

const ALT = ['zanikajace', 'odbior', 'pomiary', 'wizja', 'dokumentacja', 'dokumentacja_ver'];
const ALT_OTHER = ['odbior', 'zanikajace', 'pomiary', 'wizja'];
const isOdb = (t = P && P.type) => t === 'odbior';
const isDoc = (t = P && P.type) => t === 'dokumentacja' || t === 'dokumentacja_ver';
const isDocVer = (t = P && P.type) => t === 'dokumentacja_ver';
const isAnyVer = (t = P && P.type) => t === 'weryfikacja' || t === 'dokumentacja_ver';
const modeOf = t => MODES[t] || MODES.usterki;
const mode = () => modeOf(P && P.type);
const isAlt = () => !!(P && ALT.includes(P.type));
const pnum = v => { const n = parseFloat(String(v ?? '').replace(',', '.').replace(/\s/g, '')); return Number.isFinite(n) ? n : NaN; };
const fnum = v => { const n = pnum(v); if (!Number.isFinite(n)) return String(v ?? ''); return String(Math.round(n * 1000) / 1000).replace('.', ','); };
const itF = it => (it.f || (it.f = {}));

function resOf(it, typ = P && P.type) {
  if (typ === 'dokumentacja_ver') return statOf(it, typ);
  const m = modeOf(typ); return m.res ? ((it.f || {})[m.resKey] || '') : '';
}
function resCol(it, typ = P && P.type) {
  if (typ === 'weryfikacja') return SCOL[statOf(it, typ)] || null;
  if (typ === 'dokumentacja_ver') return DOC_VER_COL[statOf(it, typ)] || null;
  if (!ALT.includes(typ)) return KCOL[it.kat] || null;
  const r = resOf(it, typ), e = modeOf(typ).res.find(x => x[0] === r);
  return e ? [e[1], '#fff'] : null;
}

// pomiary: granice i ocena (czyste funkcje z opcjonalnym nadpisaniem danych do testów)
function zsWsp(dane = P && P.dane) {
  const v = String((dane && dane.dZsK) || '2/3').trim().replace(',', '.');
  const m = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(v);
  const k = m ? pnum(m[1]) / pnum(m[2]) : pnum(v);
  return Number.isFinite(k) && k > 0 && k <= 1 ? k : 2 / 3;
}
function zsLimit(zab, dane = P && P.dane) {
  const m = /^\s*([BCD])\s*(\d+(?:[.,]\d+)?)/i.exec(String(zab || '')); if (!m) return NaN;
  const k = { B: 5, C: 10, D: 20 }[m[1].toUpperCase()], In = pnum(m[2]);
  if (!Number.isFinite(In) || In <= 0) return NaN;
  const U0 = pnum((dane && dane.dU0) || 230) || 230;
  return Math.round(zsWsp(dane) * U0 / (k * In) * 100) / 100;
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
  if (isDoc()) return f.element || it.inst || 'Uwaga do dokumentacji';
  if (isOdb()) {
    if (typeof isRdItem === 'function' && isRdItem(it)) return rdTitle(it);
    return f.element || it.inst || 'Element – nie wybrano';
  }
  return f.element || (P.type === 'wizja' ? 'Element – nie wybrano' : 'Roboty – nie wybrano');
}
function altSub(it) {
  const f = it.f || {}, r = resOf(it), pl = PLANS.find(p => p.id === it.planId), c = resCol(it);
  const parts = [r ? `<b style="color:${c ? c[0] : '#333'}">${esc(r)}</b>` : '<span>bez oceny</span>'];
  if (P.type === 'pomiary') { if (f.obwod) parts.push(esc(f.obwod)); }
  else if (isDoc()) {
    if (isDocVer() && f.klasyf) parts.push(esc(f.klasyf));
    if (it.inst) parts.push(esc(it.inst));
    if (f.ref) parts.push(esc(f.ref));
    else parts.push(esc(pl ? pl.name : 'uwaga ogólna'));
    if (Array.isArray(f.shapes) && f.shapes.length) parts.push(f.shapes.length + ' zazn.');
    return parts.join(' · ');
  }
  else if (isOdb()) {
    if (typeof isRdItem === 'function' && isRdItem(it)) parts.push(esc(rdSummaryLine(it)));
    if (it.kat && r !== 'Odebrano') {
      const kc = KCOL[it.kat];
      parts.push(`<b style="color:${kc ? (kc[0] === '#FFE699' ? '#a16207' : kc[0]) : '#333'}">${esc(it.kat)}</b>`);
    }
    if (it.inst) parts.push(esc(it.inst));
  }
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
function syncOdbKatBox(it) {
  if (!isOdb()) return;
  const w = (it && it.f && it.f.wynik) || '';
  const hasUwagi = w === 'Odebrano z uwagami' || w === 'Nie odebrano';
  $('#shKatBox').hidden = !hasUwagi;
  $('#shLibBox').hidden = !hasUwagi;
  const lbl = $('#shKatBox label');
  if (lbl) lbl.textContent = 'Waga uwagi';
}
function renderAlt(it) {
  const box = $('#shAlt'); const alt = isAlt();
  const anchor = P.type === 'pomiary' ? ($('#shMediaRow') || $('#shPhoto')) : ($('#rdBox') || $('#shKatBox')); if (box.nextElementSibling !== anchor) anchor.parentNode.insertBefore(box, anchor);
  box.hidden = !alt;
  $('#shKatBox').hidden = alt;
  $('#shLibBox').hidden = alt;
  const katLbl = $('#shKatBox label');
  if (katLbl) katLbl.textContent = isOdb() ? 'Waga uwagi' : 'Kategoria';
  $('#shInstBox').hidden = P.type === 'pomiary';
  $('#shOpisL').textContent = mode().opisL;
  $('#shOpis').placeholder = alt ? (P.type === 'pomiary' ? 'np. pomiar przy gnieździe najdalej od rozdzielnicy' : isOdb() ? 'Opisz stan lub uwagi (przy „Odebrano” pole może zostać puste)…' : 'Opisz… (możesz dyktować – mikrofon na klawiaturze)') : 'Opisz usterkę… (na iPhonie możesz dyktować – mikrofon na klawiaturze)';
  if (!alt) { box.innerHTML = ''; if ($('#rdBox')) { $('#rdBox').innerHTML = ''; $('#rdBox').hidden = true; } return; }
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
  } else if (isDoc()) {
    box.innerHTML = `<label>Część opracowania / element</label><div class="row">${elSelect(DOC_EL, f.element)}<button class="sm" id="aElAdd" style="flex:none">Inny…</button></div>
      <label for="aRef">Odniesienie (nr rysunku / strona / rozdział / obwód)</label>
      <input id="aRef" value="${esc(f.ref || '')}" placeholder="np. Rys. E-04, schemat RG-1 / Opis techn. pkt 4.2">
      <label>${esc(m.resL)}</label>${segRes(m, f.klasyf)}`;
  } else {
    const list = P.type === 'wizja' ? WIZ_EL : isOdb() ? ODB_EL : ZAN_EL;
    box.innerHTML = `<label>${P.type === 'wizja' ? 'Element' : isOdb() ? 'Etap / odbierany element instalacji' : 'Rodzaj robót / element'}</label><div class="row">${elSelect(list, f.element)}<button class="sm" id="aElAdd" style="flex:none">Inny…</button></div>
      ${P.type === 'wizja' ? `<label for="aIl">Ilość</label><div class="row"><input id="aIl" class="grow" inputmode="decimal" value="${esc(f.ilosc ?? '')}" placeholder="1"><select id="aJm" style="width:90px;flex:none">${['szt.', 'm', 'kpl.', 'mb'].map(x => `<option${x === (f.jm || 'szt.') ? ' selected' : ''}>${x}</option>`).join('')}</select></div>` : ''}
      <label>${esc(m.resL)}</label>${segRes(m, f[m.resKey])}<p class="muted small" id="aResD">${f.resData ? 'Ustawiono: ' + esc(fmtDate(f.resData)) : ''}</p>`;
    if (isOdb()) syncOdbKatBox(it);
  }
  if (typeof renderRdBox === 'function') renderRdBox(it);
}

function altSave(it, now) { scheduleSave(it, !!now); }

async function altRes(it, v, manual) {
  const m = mode(), f = itF(it);
  const prev = f[m.resKey];
  f[m.resKey] = v; f.resData = v ? Date.now() : 0; if (P.type === 'pomiary') f.wynikR = !!manual && !!v;
  if (isDoc()) it.kat = v;
  if (isOdb()) {
    if (v === 'Odebrano' || !v) {
      it.kat = '';
      document.querySelectorAll('#shKat button').forEach(x => x.classList.remove('on'));
    }
    syncOdbKatBox(it);
  }
  document.querySelectorAll('#aRes button').forEach(b => { const on = b.dataset.r === v, c = m.res.find(r => r[0] === b.dataset.r)[1]; b.classList.toggle('on', on); b.style.background = on ? c : ''; b.style.color = on ? '#fff' : ''; });
  const d = $('#aResD'); if (d) d.textContent = P.type === 'pomiary' ? (v ? (manual ? 'Ocena wpisana ręcznie.' : 'Ocena automatyczna (z kryterium).') : 'Ocena pojawi się sama po wpisaniu wyniku i kryterium.') : (v ? 'Ustawiono: ' + fmtDate(f.resData) : '');
  setAltTitle(it);
  // w trybie dokumentacji: jeśli użytkownik zmienił klasyfikację, odśwież automatyczny wycinek z nowym kolorem chmurki
  if (isDoc() && manual && prev !== v && it.photoAuto && it.planId) {
    const pl = PLANS.find(p => p.id === it.planId);
    if (pl) {
      await autoCropItem(it, pl, 'photo');
      if (editItem === it) await showPhoto(it);
    }
  }
}

function setAltTitle(it) {
  if (isDocVer()) {
    const st = statOf(it), c = DOC_VER_COL[st] || ['#1F3864', '#fff'];
    $('#shTitle').innerHTML = esc(mode().item) + ' ' + esc(num(it.nr, 0)) + ` <span class="vstat" style="background:${c[0]}">${esc(st === 'Nowa' ? 'nowa – z rewizji' : st)}</span>`;
    return;
  }
  const r = resOf(it), c = resCol(it); $('#shTitle').innerHTML = esc(mode().item) + ' ' + esc(num(it.nr, 0)) + (r ? ` <span class="vstat" style="background:${c[0]}">${esc(r)}</span>` : '');
}
function pomRecalc(it) {
  const f = itF(it); const a = pomEval(f);
  if (a) altRes(it, a, false); else if (!f.wynikR) altRes(it, '', false);
}

if ($('#shAlt')) {
  $('#shAlt').addEventListener('input', e => {
    const it = editItem; if (!it || !isAlt()) return; const f = itF(it), id = e.target.id, v = e.target.value;
    if (id === 'aObw') f.obwod = v;
    else if (id === 'aRef') f.ref = v;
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
    if (id === 'aEl') { f.element = v; setAltTitle(it); if (typeof renderRdBox === 'function') renderRdBox(it); }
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
    if (b) { const m = mode(); const v = itF(it)[m.resKey] === b.dataset.r ? '' : b.dataset.r; await altRes(it, v, true); altSave(it, true); return; }
    if (e.target.id === 'aElAdd') {
      const v = await ask(isDoc() ? 'Część opracowania / element' : isOdb() ? 'Etap / element odbioru' : P.type === 'wizja' ? 'Element' : 'Rodzaj robót', { value: itF(it).element || '' }); if (!v) return;
      itF(it).element = v; renderAlt(it); setAltTitle(it); altSave(it, true);
    }
  });
}

// nowa pozycja w trybie dodatkowym – podpowiedzi z poprzedniej
function altDefaults(last, planId) {
  const f = {}, l = (last && last.f) || {};
  if (P.type === 'pomiary' && l.typ) Object.assign(f, { typ: l.typ, jedn: l.jedn, kier: l.kier, limit: l.limit, limit2: l.limit2, zab: l.zab, idn: l.idn, rcdTyp: l.rcdTyp });
  if ((P.type === 'zanikajace' || P.type === 'odbior') && l.element) f.element = l.element;
  if (P.type === 'wizja') { f.ilosc = '1'; f.jm = 'szt.'; }
  if (isDoc()) {
    f.klasyf = l.klasyf || DOC_RES[0][0];
    if (l.element) f.element = l.element;
    const pl = planId ? PLANS.find(p => p.id === planId) : null;
    if (pl) f.ref = pl.name;
  }
  return f;
}
