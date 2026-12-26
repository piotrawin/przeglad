'use strict';
// ======================================================================
//  Przegląd instalacji V8 – wspólne narzędzia (czyste funkcje + geometria)
// ======================================================================
const APP_VER = 'V8';
const APP_VER_LABEL = 'Wersja V8 · 7 kart normowych + przełącznik';

const $ = s => (typeof document !== 'undefined' ? document.querySelector(s) : null);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const clamp01 = v => Math.min(1, Math.max(0, num(v, 0)));
const BOM = '\uFEFF';

const KATS = ['Krytyczna', 'Istotna', 'Drobna'];
const KCOL = { Krytyczna: ['#C00000', '#fff'], Istotna: ['#F4B084', '#111'], Drobna: ['#FFE699', '#111'] };
const katCls = k => { const i = KATS.indexOf(k); return i < 0 ? '' : 'k' + (i + 1); };

const STATS = ['Otwarta', 'Częściowo', 'Usunięta'];
const SCOL = { 'Otwarta': ['#C00000', '#fff'], 'Częściowo': ['#ED7D31', '#fff'], 'Usunięta': ['#2E7D32', '#fff'], 'Nowa': ['#7030A0', '#fff'] };

const ITEM_BLOBS = ['photo', 'photoOrig', 'photoThumb', 'photo2', 'photoPo', 'photoPoThumb'];

const DEF_INST = [
  'Instalacja oświetlenia',
  'Instalacja oświetlenia awaryjnego i ewakuacyjnego',
  'Instalacja oświetlenia zewnętrznego / terenu',
  'Gniazda i łączniki',
  'Instalacja siłowa i zasilanie urządzeń',
  'Rozdzielnice elektryczne',
  'WLZ i linie zasilające',
  'Stacja transformatorowa i sieci SN/nn',
  'Agregat prądotwórczy / zasilanie gwarantowane UPS',
  'Trasy kablowe',
  'Instalacja odgromowa',
  'Uziemienia i połączenia wyrównawcze',
  'Instalacja fotowoltaiczna (PV)',
  'Stacje ładowania pojazdów (EV)',
  'Instalacja LAN (okablowanie strukturalne / światłowody)',
  'Instalacja SSP (sygnalizacja pożaru)',
  'Instalacja DSO (dźwiękowy system ostrzegawczy)',
  'System oddymiania i PWP (wyłącznik ppoż.)',
  'Instalacja CCTV (monitoring)',
  'Instalacja KD / SSWiN (kontrola dostępu / alarm)',
  'System BMS / AKPiA / automatyka',
  'Instalacja RTV-SAT / domofonowa / wideodomofonowa',
  'Instalacje AV / nagłośnienie',
  'Przejścia i przepusty pożarowe',
  'Oznakowanie i opisy',
  'Inne'
];

// ---- daty (zawsze w lokalnej strefie czasowej urządzenia – bez błędu UTC o północy)
const p2 = n => String(n).padStart(2, '0');
function today() {
  const d = new Date();
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
}
function fmtPlDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear();
}
function fmtDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
}
const isoToPl = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); return m ? m[3] + '.' + m[2] + '.' + m[1] : String(v || ''); };
const plToIso = v => { const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(v || '').trim()); return m ? m[3] + '-' + p2(m[2]) + '-' + p2(m[1]) : String(v || ''); };

// ---- TSV / nazwy plików / debounce
const tsvEsc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\r?\n/g, '\\n').replace(/\r/g, '');
const tsvUn = s => String(s ?? '').replace(/\\(.)/g, (m, c) => c === 'n' ? '\n' : c === 't' ? '\t' : c);
const parseTsv = text => String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.length).map(l => l.split('\t').map(tsvUn));
const tsvFile = rows => BOM + rows.map(r => r.map(tsvEsc).join('\t')).join('\r\n') + '\r\n';
const safeName = s => String(s || 'przeglad').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^A-Za-z0-9._ -]+/g, '_').trim().slice(0, 60) || 'przeglad';

function debounce(fn, ms) {
  let t = null;
  return function (...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), ms);
  };
}

// ---- zakresy stron PDF ("1-3, 5, 10-8")
function parsePageRanges(str) {
  const out = new Set();
  for (const part of String(str || '').split(/[,;]+/)) {
    const p = part.trim(); if (!p) continue;
    const m = /^(\d+)\s*[-–]\s*(\d+)$/.exec(p);
    if (m) {
      const a = Math.min(+m[1], +m[2]), b = Math.max(+m[1], +m[2]);
      for (let i = a; i <= b; i++) out.add(i);
    } else if (/^\d+$/.test(p)) {
      out.add(+p);
    }
  }
  return [...out].sort((a, b) => a - b);
}

// ---- obrazy i miniaturki
const toBlob = (c, type, q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('za mało pamięci na przetworzenie obrazu')), type, q));
function loadImg(blob) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(blob);
    const im = new Image();
    im.onload = () => res({ im, u });
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('nieobsługiwany format obrazu')); };
    im.src = u;
  });
}
async function shrink(file, max, q) {
  const { im, u } = await loadImg(file);
  const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const w = Math.max(1, Math.round(im.naturalWidth * s)), h = Math.max(1, Math.round(im.naturalHeight * s));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(im, 0, 0, w, h);
  URL.revokeObjectURL(u);
  try { return { blob: await toBlob(c, 'image/jpeg', q), w, h }; }
  finally { c.width = c.height = 1; }
}
async function makeThumb(blob, max = 320, q = 0.72) {
  const { blob: tb } = await shrink(blob, max, q);
  return tb;
}

// ---- oczyszczanie tekstu dla PDF (odporność na emoji i nieobsługiwane glify czcionki Carlito)
const PDF_SYM_MAP = {
  '\u2713': 'OK', '\u2714': 'OK', '\u2705': '[OK]',
  '\u2717': 'X', '\u2718': 'X', '\u274C': '[X]',
  '\u26A0': '[!]', '\u2192': '->', '\u2190': '<-', '\u2194': '<->',
  '\u2248': '~', '\u00A0': ' ', '\u2009': ' ', '\u202F': ' '
};
function sanitizePdfText(text, charSet) {
  let s = String(text ?? '')
    .replace(/\r/g, '')
    .replace(/\t/g, ' ')
    .replace(/[\u0000-\u0009\u000B-\u001F\u200B-\u200F\uFE0E\uFE0F\uFEFF]/g, '');
  let out = '';
  for (const ch of s) {
    if (ch === '\n') { out += ch; continue; }
    const cp = ch.codePointAt(0);
    if (charSet) {
      if (charSet.has(cp)) { out += ch; continue; }
      if (PDF_SYM_MAP[ch]) {
        for (const r of PDF_SYM_MAP[ch]) if (charSet.has(r.codePointAt(0))) out += r;
        continue;
      }
      // pomijamy emoji / nieobsługiwane znaki spoza BMP lub zestawu glifów
      continue;
    } else {
      if (PDF_SYM_MAP[ch]) { out += PDF_SYM_MAP[ch]; continue; }
      // bez podanego charSet: usuwamy co najmniej znaki spoza BMP (emoji U+10000+)
      if (cp > 0xFFFF) continue;
      out += ch;
    }
  }
  return out;
}

// ---- wspólna geometria chmurek rewizyjnych (1 źródło prawdy dla SVG, Canvas i PDF)
function normRect(x1, y1, x2, y2) {
  return { x1: clamp01(Math.min(x1, x2)), y1: clamp01(Math.min(y1, y2)), x2: clamp01(Math.max(x1, x2)), y2: clamp01(Math.max(y1, y2)) };
}
function cloudArcs(x1, y1, x2, y2, arcStep) {
  const w = Math.max(4, x2 - x1), h = Math.max(4, y2 - y1);
  const step = Math.max(8, arcStep || Math.min(w, h) * 0.28);
  const nx = Math.max(2, Math.round(w / step)), ny = Math.max(2, Math.round(h / step));
  const sx = w / nx, sy = h / ny;
  const segs = [];
  for (let i = 0; i < nx; i++) {
    const ax = x1 + i * sx, bx = ax + sx;
    segs.push([(ax + bx) / 2, y1 - sx * 0.42, bx, y1]);
  }
  for (let i = 0; i < ny; i++) {
    const ay = y1 + i * sy, by = ay + sy;
    segs.push([x2 + sy * 0.42, (ay + by) / 2, x2, by]);
  }
  for (let i = nx - 1; i >= 0; i--) {
    const ax = x1 + (i + 1) * sx, bx = x1 + i * sx;
    segs.push([(ax + bx) / 2, y2 + sx * 0.42, bx, y2]);
  }
  for (let i = ny - 1; i >= 0; i--) {
    const ay = y1 + (i + 1) * sy, by = y1 + i * sy;
    segs.push([x1 - sy * 0.42, (ay + by) / 2, x1, by]);
  }
  return segs;
}
function cloudSvgPath(x1, y1, x2, y2, arcStep) {
  const f = v => v.toFixed(1);
  let d = `M ${f(x1)} ${f(y1)}`;
  for (const [cx, cy, ex, ey] of cloudArcs(x1, y1, x2, y2, arcStep)) {
    d += ` Q ${f(cx)} ${f(cy)} ${f(ex)} ${f(ey)}`;
  }
  return d + ' Z';
}
function drawCloudCanvas(ctx, x1, y1, x2, y2, arcStep) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (const [cx, cy, ex, ey] of cloudArcs(x1, y1, x2, y2, Math.max(10, arcStep || 0))) {
    ctx.quadraticCurveTo(cx, cy, ex, ey);
  }
  ctx.closePath();
}
function drawItemShapesCanvas(ctx, W, H, shapes, col, label, badgeR) {
  const lw = Math.max(3, W / 320);
  const r = badgeR || Math.max(14, W / 85);
  ctx.save();
  ctx.strokeStyle = col[0];
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const s of shapes) {
    const x1 = clamp01(s.x1) * W, y1 = clamp01(s.y1) * H, x2 = clamp01(s.x2) * W, y2 = clamp01(s.y2) * H;
    const sw = Math.max(4, x2 - x1), sh = Math.max(4, y2 - y1);
    ctx.fillStyle = col[0] + '1f';
    if (s.t === 'cloud') {
      drawCloudCanvas(ctx, x1, y1, x2, y2, Math.max(16, Math.min(sw, sh) * 0.28, W / 55));
      ctx.fill(); ctx.stroke();
    } else {
      ctx.fillRect(x1, y1, sw, sh);
      ctx.strokeRect(x1, y1, sw, sh);
    }
    if (label) {
      ctx.beginPath(); ctx.arc(x1, y1, r, 0, Math.PI * 2);
      ctx.fillStyle = col[0]; ctx.fill();
      ctx.lineWidth = Math.max(2, r / 6); ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.fillStyle = col[1] || '#fff';
      ctx.font = `bold ${Math.round(r * 0.95)}px Arial`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, x1, y1 + r * 0.05);
      ctx.strokeStyle = col[0]; ctx.lineWidth = lw;
    }
  }
  ctx.restore();
}
