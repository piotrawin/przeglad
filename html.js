'use strict';
// ======================================================================
//  Raport interaktywny – jeden plik HTML (zdjęcia i rzuty w środku) – V6
// ======================================================================
const blobToData = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

async function makeHtml() {
  dlg('<h3>Tworzenie raportu interaktywnego…</h3><div class="prog"><i id="pg"></i></div><p class="muted" id="pgT">Przygotowanie…</p>');
  const prog = (t, f) => { const a = $('#pgT'), b = $('#pg'); if (a) a.textContent = t; if (b && f != null) b.style.width = Math.round(f * 100) + '%'; };
  try {
    const typ = P.type || 'usterki', M = mode(), D = Object.assign({}, inspDane(), P.dane || {});
    const items = ITEMS.slice().sort((a, b) => num(a.nr, 0) - num(b.nr, 0));
    const pls = PLANS.filter(pl => items.some(i => i.planId === pl.id));
    const jak = (SET.pdf && SET.pdf.jak) === 'max' ? 'max' : 'std';
    const rzutMax = isDoc(typ) ? ((SET.pdf && SET.pdf.rzutJak === 'low') ? 1600 : (SET.pdf && SET.pdf.rzutJak === 'max') ? 2800 : 2200) : 2600;
    const img = async (id, max) => { if (!id) return ''; let b = await getBlob(id); if (!b) return ''; if (jak !== 'max' || max > 2000) b = (await shrink(b, jak === 'max' ? Math.max(max, 2000) : max, 0.8)).blob; return blobToData(b); };
    const plans = [];
    for (let k = 0; k < pls.length; k++) { prog((isDoc(typ) ? 'Arkusz ' : 'Rzut ') + (k + 1) + ' z ' + pls.length, 0.05 + 0.2 * k / Math.max(1, pls.length)); plans.push({ id: pls[k].id, n: pls[k].name, src: await img(pls[k].blobId, rzutMax) }); }
    const resTxt = it => typ === 'usterki' ? (it.kat || '') : (typ === 'weryfikacja' || typ === 'dokumentacja_ver') ? statOf(it) : resOf(it);
    const legend = typ === 'usterki' ? KATS.map(k => [k, KCOL[k][0], KCOL[k][1]])
      : typ === 'weryfikacja' ? ['Otwarta', 'Częściowo', 'Usunięta', 'Nowa'].map(k => [k, SCOL[k][0], SCOL[k][1]])
      : typ === 'dokumentacja_ver' ? ['Nieuwzględniono', 'Częściowo', 'Uwzględniono', 'Nowa'].map(k => [k, DOC_VER_COL[k][0], DOC_VER_COL[k][1]])
      : M.res.map(r => [r[0], r[1], '#fff']);
    const out = [];
    for (let k = 0; k < items.length; k++) {
      const it = items[k], f = it.f || {}, col = resCol(it) || ['#1F3864', '#fff'];
      prog('Pozycja ' + (k + 1) + ' z ' + items.length, 0.25 + 0.7 * k / Math.max(1, items.length));
      let head = '', lines = [];
      if (typ === 'usterki' || typ === 'weryfikacja') { head = it.inst || 'instalacja – nie wybrano'; lines.push(['Opis', it.opis || '(brak opisu)']); }
      if (typ === 'weryfikacja') lines.push(['Weryfikacja', it.origin === 'nowa' ? 'nowa – stwierdzona podczas weryfikacji' + (it.note ? ': ' + it.note : '') : [fmtPlDate(it.statusDate), it.note].filter(Boolean).join(' – ') || 'nie sprawdzono']);
      if (typ === 'dokumentacja' || typ === 'dokumentacja_ver') {
        head = [f.element, it.inst].filter(Boolean).join(' · ') || 'uwaga do dokumentacji';
        if (f.ref) lines.push(['Odniesienie', f.ref]);
        lines.push(['Treść uwagi', it.opis || '(brak opisu)']);
        if (typ === 'dokumentacja_ver') lines.push(['Weryfikacja rewizji', it.origin === 'nowa' ? 'nowa uwaga z tej rewizji' + (it.note ? ': ' + it.note : '') : [fmtPlDate(it.statusDate), it.note].filter(Boolean).join(' – ') || 'nie sprawdzono']);
      }
      if (typ === 'zanikajace') { head = f.element || 'roboty'; if (it.inst) lines.push(['Instalacja', it.inst]); lines.push(['Zakres, uwagi', it.opis || '—']); if (f.resData) lines.push(['Data odbioru', fmtPlDate(f.resData)]); }
      if (typ === 'odbior') {
        const isRd = typeof isRdItem === 'function' && isRdItem(it, typ);
        head = isRd ? rdTitle(it) : (f.element || it.inst || 'odbiór');
        if (it.inst) lines.push(['Instalacja', it.inst]);
        if (isRd) {
          const st = rdStats(it);
          lines.push(['Checklista PN-EN 61439', `Spełnione: ${st.ok}/${st.total} · Niespełnione/uwagi: ${st.totalNok} · N/D: ${st.nd}`]);
          const rd = ensureRd(it), tpl = hasRdTemplate(it, typ) || RD_TEMPLATES[0];
          const noks = [];
          for (const p of tpl.allItems) { const v = rd.pkt[p.id]; if (v && v.s === 'nok') noks.push(`${p.id} [${v.waga || p.waga}]: ${v.opis || p.t}`); }
          rd.extra.forEach((ex, idx) => noks.push(`X${idx + 1} [${ex.waga || 'Istotna'}]: ${ex.opis || ''}`));
          if (noks.length) lines.push(['Punkty niespełnione (' + tpl.norm + ')', noks.join('\n')]);
        }
        if (resOf(it, typ) !== 'Odebrano' && it.kat) lines.push(['Waga uwagi', it.kat]);
        lines.push(['Uwagi / ustalenia', it.opis || (resOf(it, typ) === 'Odebrano' ? 'Odebrano bez uwag' : '—')]);
        if (f.resData) lines.push(['Data odbioru', fmtPlDate(f.resData)]);
      }
      if (typ === 'pomiary') { head = f.typ || 'pomiar'; lines.push(['Obwód / miejsce', [f.obwod, f.zab ? 'zab. ' + f.zab : ''].filter(Boolean).join(', ') || '—'], ['Wynik', pomVal(f) || '—'], ['Kryterium', kryterium(f) || '—']); if (it.opis) lines.push(['Uwagi', it.opis]); }
      if (typ === 'wizja') { head = f.element || 'element'; lines.push(['Ilość', f.ilosc ? fnum(f.ilosc) + ' ' + (f.jm || 'szt.') : '—']); if (it.inst) lines.push(['Instalacja', it.inst]); lines.push(['Opis stanu', it.opis || '—']); }
      out.push({ n: num(it.nr, 0), plan: it.planId && pls.some(p => p.id === it.planId) ? it.planId : '', x: clamp01(it.x), y: clamp01(it.y),
        shapes: isDoc(typ) && Array.isArray(f.shapes) ? f.shapes : [],
        bg: col[0], fg: col[1], res: resTxt(it), inst: it.inst || '', head, lines,
        ph: await img(it.photo, 1400), ctx: await img(it.photo2, 1000), po: isVer() ? await img(it.photoPo, 1400) : '' });
    }
    prog('Składanie pliku…', 0.97);
    const data = { typ, doc: isDoc(typ), ver: isVer(), doneStat: verDoneStat(typ), openStat: verOpenStat(typ),
      title: D.dNazwa || M.title, obiekt: D.dObiekt || P.name, adres: D.dAdres || '', nr: D.dNr || '',
      rew: isVer() ? p2(num(D.dRew || P.rew, 1)) : '', data: D.dDataPrz || fmtPlDate(P.created), insp: D.dInspektor || '', upr: D.dUpr || '', firma: D.dFirma || '',
      werdykt: (isDoc(typ) || isOdb(typ)) ? (D.dWerdykt || '') : '', uwagiOg: (isDoc(typ) || isOdb(typ)) ? (D.dUwagiOgolne || '') : '',
      item: M.item, items: M.items, resL: typ === 'usterki' ? 'Kategoria' : isVer() ? 'Status' : M.resL, legend, plans, list: out, gen: fmtPlDate(Date.now()) };
    const html = htmlTemplate(data);
    const blob = new Blob([html], { type: 'text/html' });
    const name = safeName((typ === 'dokumentacja' ? 'Weryfikacja_projektu_' : typ === 'dokumentacja_ver' ? 'Weryfikacja_rewizji_' : isVer() ? 'Weryfikacja_' : typ === 'pomiary' ? 'Pomiary_' : typ === 'odbior' ? 'Odbior_koncowy_' : typ === 'zanikajace' ? 'Odbior_' : typ === 'wizja' ? 'Wizja_' : 'Raport_') + (D.dObiekt || P.name)) + '_' + today() + '.html';
    await offerFile(blob, name, 'text/html', `<b>${esc(name)}</b><br><span class="muted">${items.length} ${esc(M.items)} · ${(blob.size / 1048576).toFixed(1).replace('.', ',')} MB</span><span class="muted small">Otwórz w przeglądarce (Safari, Chrome, Edge). Jeśli w podglądzie maila widać tylko tekst – zapisz plik i otwórz go w przeglądarce.</span>`, null);
  } catch (err) { console.error(err); dlgClose(); await info('Nie udało się utworzyć raportu', err.message || String(err)); }
}

function htmlTemplate(d) {
  const json = JSON.stringify(d).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<!DOCTYPE html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(d.title)} – ${e(d.obiekt)}</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Calibri,Roboto,Arial,sans-serif;color:#1d1d1f;background:#f3f4f7;-webkit-text-size-adjust:100%}
header{background:#1F3864;color:#fff;padding:14px 18px}header h1{margin:0;font-size:20px;font-weight:700}header .s{opacity:.85;font-size:13px;margin-top:3px}
.wrap{max-width:1500px;margin:0 auto;padding:12px}
.stats{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}.st{background:#fff;border-radius:10px;padding:8px 12px;min-width:110px;border:1px solid #e3e6ec}.st b{display:block;font-size:20px}.st span{font-size:12px;color:#666}
.bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px}
.chip{border:1px solid #c9ced8;background:#fff;border-radius:16px;padding:6px 12px;font-size:14px;cursor:pointer;display:flex;align-items:center;gap:6px;color:#1d1d1f}.chip.on{border-color:#1F3864;box-shadow:inset 0 0 0 1px #1F3864;font-weight:600}
.chip i{width:11px;height:11px;border-radius:50%;display:inline-block}
select,button{font:inherit}select{padding:6px 8px;border-radius:8px;border:1px solid #c9ced8;background:#fff;max-width:100%}
.main{display:grid;grid-template-columns:minmax(0,1fr) 420px;gap:12px;align-items:start}
@media (max-width:900px){.main{grid-template-columns:1fr}}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px}.tab{border:1px solid #c9ced8;background:#fff;border-radius:8px;padding:6px 10px;cursor:pointer;font-size:14px}.tab.on{background:#1F3864;color:#fff;border-color:#1F3864}
.viewer{position:relative;background:#dfe3ea;border-radius:10px;overflow:hidden;height:min(70vh,760px);touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab}
.stage{position:absolute;left:0;top:0;transform-origin:0 0}.stage img{display:block;pointer-events:none;max-width:none}
#asvg .hit{pointer-events:auto;cursor:pointer}
.pin{position:absolute;width:28px;height:28px;border-radius:50%;border:2px solid #fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.pin.sel{box-shadow:0 0 0 3px #111,0 1px 4px rgba(0,0,0,.4);z-index:5}
.zoom{position:absolute;right:8px;bottom:8px;display:flex;flex-direction:column;gap:6px;z-index:10}.zoom button{width:40px;height:40px;border-radius:10px;border:0;background:#fff;font-size:20px;box-shadow:0 1px 4px rgba(0,0,0,.25);cursor:pointer}
.tip{position:absolute;z-index:20;background:#fff;border-radius:10px;padding:8px 10px;box-shadow:0 4px 18px rgba(0,0,0,.25);max-width:260px;font-size:13px;pointer-events:none}
.tip img{width:100%;border-radius:6px;display:block;margin-bottom:6px;max-height:150px;object-fit:cover}
.card{background:#fff;border-radius:12px;border:1px solid #e3e6ec;padding:12px;position:sticky;top:10px}
.card h2{font-size:17px;margin:0 0 8px;display:flex;justify-content:space-between;gap:8px;align-items:center}.badge{font-size:12px;padding:3px 9px;border-radius:12px;white-space:nowrap}
.cmp{position:relative;border-radius:8px;overflow:hidden;background:#eee;aspect-ratio:4/3}.cmp img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#222;cursor:zoom-in}
.cmp .po{clip-path:inset(0 0 0 50%)}.cmp .ln{position:absolute;top:0;bottom:0;left:50%;width:3px;background:#fff;box-shadow:0 0 3px rgba(0,0,0,.6)}
.lab{position:absolute;top:6px;font-size:12px;font-weight:700;color:#fff;padding:2px 7px;border-radius:5px;z-index:2}.lab.l{left:6px;background:#404040}.lab.r{right:6px;background:#2E7D32}
.one{width:100%;border-radius:8px;display:block;cursor:zoom-in;background:#222;max-height:420px;object-fit:contain}
input[type=range]{width:100%;margin:10px 0 2px}
.kv{font-size:14px;line-height:1.45;margin-top:8px}.kv b{color:#555;font-weight:600}
.thumbs{display:flex;gap:6px;margin-top:8px}.thumbs img{width:88px;height:66px;object-fit:cover;border-radius:6px;cursor:zoom-in}
.empty{color:#777;font-size:14px}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:10px;overflow:hidden;margin-top:12px;font-size:14px}
th{background:#1F3864;color:#fff;text-align:left;padding:7px 8px;font-weight:600}td{padding:7px 8px;border-top:1px solid #e8eaef;vertical-align:top}tr.r{cursor:pointer}tr.r:hover{background:#f4f7fc}tr.sel{background:#e8eefb}
.dot{display:inline-block;width:11px;height:11px;border-radius:50%;margin-right:6px;vertical-align:-1px}
.lb{position:fixed;inset:0;background:rgba(0,0,0,.9);display:none;align-items:center;justify-content:center;z-index:99;cursor:zoom-out}.lb img{max-width:96vw;max-height:94vh}
footer{font-size:12px;color:#777;padding:14px 4px}
table{table-layout:fixed}td{overflow-wrap:anywhere}
@media (max-width:640px){.viewer{height:56vh}th:nth-child(4),td:nth-child(4){display:none}th:nth-child(3){width:96px!important}.wrap{padding:8px}.st{min-width:0;flex:1 1 30%}}
.hint{font-size:12px;color:#666;margin:2px 0 8px}
@media print{.bar,.zoom,.tabs,.hint,.card input{display:none!important}.main{grid-template-columns:1fr}.viewer{height:auto;overflow:visible}body{background:#fff}.card{position:static}}
</style></head><body>
<header><h1>${e(d.title)}</h1><div class="s">${e([d.obiekt, d.adres].filter(Boolean).join(' · '))}<br>${e([d.nr ? 'nr ' + d.nr : '', d.rew ? 'rew. ' + d.rew : '', 'data: ' + d.data, d.insp ? 'inspektor: ' + d.insp + (d.upr ? ' (upr. ' + d.upr + ')' : '') : ''].filter(Boolean).join(' · '))}</div></header>
<noscript><p style="background:#fff3cd;padding:10px;margin:0">Ten podgląd nie uruchamia interaktywnej części raportu. Zapisz plik i otwórz go w przeglądarce (Safari, Chrome, Edge).</p></noscript>
<div class="wrap">
${d.werdykt ? `<div style="background:${d.werdykt.includes('pozytywnie') || d.werdykt.includes('bez uwag') ? '#2E7D32' : d.werdykt.includes('Zwrócono') || d.werdykt.includes('Odmowa') ? '#C00000' : '#ED7D31'};color:#fff;padding:9px 14px;border-radius:10px;font-weight:700;margin-bottom:10px">WERDYKT: ${e(d.werdykt)}</div>` : ''}
${d.uwagiOg ? `<div style="background:#fff;border:1px solid #d7dce5;border-left:4px solid #1F3864;border-radius:10px;padding:10px 14px;margin-bottom:10px;font-size:14px"><b>Uwagi ogólne / podsumowanie:</b><br>${e(d.uwagiOg).replace(/\n/g, '<br>')}</div>` : ''}
<div class="stats" id="stats"></div>
<div class="bar" id="chips"></div>
<div class="bar"><select id="fi"><option value="">Wszystkie instalacje</option></select><span class="hint" style="margin:0">Pinezki i chmurki: najedź lub stuknij · rzut: przesuwaj, przybliżaj palcami lub kółkiem myszy</span></div>
<div class="main">
<div><div class="tabs" id="tabs"></div>
<div class="viewer" id="vw"><div class="stage" id="stage"><img id="pimg" alt="rzut"><svg id="asvg" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible"></svg></div>
<div class="zoom"><button id="zi" aria-label="Przybliż">+</button><button id="zo" aria-label="Oddal">−</button><button id="zf" aria-label="Cały rzut" style="font-size:13px">cały</button></div></div></div>
<div class="card" id="card"><p class="empty">Wybierz pinezkę na rzucie albo pozycję z listy.</p></div>
</div>
<table><thead><tr><th style="width:52px">Nr</th><th>Pozycja</th><th style="width:130px" id="thR"></th><th style="width:140px">Rzut</th></tr></thead><tbody id="tb"></tbody></table>
<footer>Raport wygenerowany ${e(d.gen)} w aplikacji „Przegląd ${e(APP_VER)}”.${d.firma ? ' ' + e(d.firma).replace(/\n/g, ', ') : ''} Dokumentem formalnym jest raport PDF.</footer>
</div>
<div class="lb" id="lb"><img id="lbi" alt=""></div>
<script id="data" type="application/json">${json}</script>
<script>
(function(){'use strict';
var D=JSON.parse(document.getElementById('data').textContent),$=function(s){return document.querySelector(s)};
function e(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
var F={res:'',inst:''},cur=D.plans.length?D.plans[0].id:'',sel=null,sc=1,tx=0,ty=0,iw=1,ih=1;
var col={};D.legend.forEach(function(l){col[l[0]]=l});
function ok(it){if(F.res==='todo'){if(!(it.res===D.openStat||it.res==='Częściowo'||it.res==='Nowa'))return false}else if(F.res&&it.res!==F.res)return false;if(F.inst&&it.inst!==F.inst)return false;return true}
function stats(){var c={};D.list.forEach(function(i){var r=i.res||'bez oceny';c[r]=(c[r]||0)+1});var h='<div class="st"><b>'+D.list.length+'</b><span>'+e(D.items)+'</span></div>';
if(D.ver){var b=D.list.filter(function(i){return i.res!=='Nowa'}),u=b.filter(function(i){return i.res===D.doneStat}).length;h+='<div class="st"><b style="color:#2E7D32">'+u+' z '+b.length+(b.length?' · '+Math.round(u/b.length*100)+' %':'')+'</b><span>'+e(D.doneStat.toLowerCase())+'</span></div>'}
D.legend.forEach(function(l){h+='<div class="st"><b style="color:'+l[1]+'">'+(c[l[0]]||0)+'</b><span>'+e(l[0])+'</span></div>'});$('#stats').innerHTML=h;
var ch='<button class="chip on" data-r="">Wszystkie</button>'+(D.ver?'<button class="chip" data-r="todo">Do zrobienia</button>':'');D.legend.forEach(function(l){ch+='<button class="chip" data-r="'+e(l[0])+'"><i style="background:'+l[1]+'"></i>'+e(l[0])+'</button>'});$('#chips').innerHTML=ch;
var ins={};D.list.forEach(function(i){if(i.inst)ins[i.inst]=1});Object.keys(ins).sort().forEach(function(k){var o=document.createElement('option');o.textContent=k;$('#fi').appendChild(o)});if(!Object.keys(ins).length)$('#fi').style.display='none';
$('#thR').textContent=D.resL}
function tabs(){$('#tabs').innerHTML=D.plans.length>1?D.plans.map(function(p){return'<button class="tab'+(p.id===cur?' on':'')+'" data-p="'+e(p.id)+'">'+e(p.n)+'</button>'}).join(''):(D.plans[0]?'<b style="font-size:14px">'+e(D.plans[0].n)+'</b>':'');if(!D.plans.length)$('#vw').style.display='none'}
function plan(){var p=D.plans.filter(function(x){return x.id===cur})[0];if(!p)return;var im=$('#pimg');im.onload=function(){iw=im.naturalWidth;ih=im.naturalHeight;fit();pins()};if(im.getAttribute('src')!==p.src)im.src=p.src;else{fit();pins()}}
function apply(){$('#stage').style.transform='translate('+tx+'px,'+ty+'px) scale('+sc+')';document.querySelectorAll('.pin').forEach(function(b){b.style.transform='translate(-50%,-50%) scale('+(1/sc)+')'})}
function fit(){var v=$('#vw');sc=Math.min(v.clientWidth/iw,v.clientHeight/ih);tx=(v.clientWidth-iw*sc)/2;ty=(v.clientHeight-ih*sc)/2;apply()}
function zoomAt(f,cx,cy){var n=Math.max(0.05,Math.min(sc*f,8));tx=cx-(cx-tx)*n/sc;ty=cy-(cy-ty)*n/sc;sc=n;apply()}
function cloudD(x1,y1,x2,y2,step){var w=Math.max(4,x2-x1),h=Math.max(4,y2-y1),st=Math.max(8,step||Math.min(w,h)*0.28),nx=Math.max(2,Math.round(w/st)),ny=Math.max(2,Math.round(h/st)),sx=w/nx,sy=h/ny,f=function(v){return v.toFixed(1)},d='M '+f(x1)+' '+f(y1);
for(var i=0;i<nx;i++){var ax=x1+i*sx,bx=ax+sx;d+=' Q '+f((ax+bx)/2)+' '+f(y1-sx*0.42)+' '+f(bx)+' '+f(y1)}
for(var i=0;i<ny;i++){var ay=y1+i*sy,by=ay+sy;d+=' Q '+f(x2+sy*0.42)+' '+f((ay+by)/2)+' '+f(x2)+' '+f(by)}
for(var i=nx-1;i>=0;i--){var ax=x1+(i+1)*sx,bx=x1+i*sx;d+=' Q '+f((ax+bx)/2)+' '+f(y2+sx*0.42)+' '+f(bx)+' '+f(y2)}
for(var i=ny-1;i>=0;i--){var ay=y1+(i+1)*sy,by=y1+i*sy;d+=' Q '+f(x1-sy*0.42)+' '+f((ay+by)/2)+' '+f(x1)+' '+f(by)}
return d+' Z'}
function pins(){var st=$('#stage'),svg=$('#asvg');st.querySelectorAll('.pin').forEach(function(b){b.remove()});var sp=[];if(svg)svg.setAttribute('viewBox','0 0 '+iw+' '+ih);
var sw=Math.max(2.5,Math.max(iw,ih)/360);
D.list.forEach(function(it,i){if(it.plan!==cur||!ok(it))return;
if(it.shapes&&it.shapes.length){it.shapes.forEach(function(s){var x1=s.x1*iw,y1=s.y1*ih,x2=s.x2*iw,y2=s.y2*ih,rw=Math.max(4,x2-x1),rh=Math.max(4,y2-y1);
if(s.t==='cloud')sp.push('<path class="hit" data-i="'+i+'" d="'+cloudD(x1,y1,x2,y2,Math.max(14,Math.min(rw,rh)*0.28,Math.max(iw,ih)/60))+'" fill="'+it.bg+'22" stroke="'+it.bg+'" stroke-width="'+sw+'"/>');
else sp.push('<rect class="hit" data-i="'+i+'" x="'+x1.toFixed(1)+'" y="'+y1.toFixed(1)+'" width="'+rw.toFixed(1)+'" height="'+rh.toFixed(1)+'" fill="'+it.bg+'22" stroke="'+it.bg+'" stroke-width="'+sw+'"/>');
var b=document.createElement('button');b.className='pin'+(i===sel?' sel':'');b.style.left=x1+'px';b.style.top=y1+'px';b.style.background=it.bg;b.style.color=it.fg;b.textContent=it.n;b.dataset.i=i;st.appendChild(b)});return}
var b=document.createElement('button');b.className='pin'+(i===sel?' sel':'');b.style.left=it.x*iw+'px';b.style.top=it.y*ih+'px';b.style.background=it.bg;b.style.color=it.fg;b.textContent=it.n;b.dataset.i=i;st.appendChild(b)});
if(svg)svg.innerHTML=sp.join('');apply()}
function card(){var c=$('#card');if(sel==null){c.innerHTML='<p class="empty">Wybierz pinezkę na rzucie albo pozycję z listy.</p>';return}var it=D.list[sel],h='<h2><span>'+e(D.item)+' '+it.n+' · '+e(it.head)+'</span>'+(it.res?'<span class="badge" style="background:'+it.bg+';color:'+it.fg+'">'+e(it.res)+'</span>':'')+'</h2>';
if(D.ver){
  if(it.ph&&it.po){h+='<div class="cmp" id="cmp"><img src="'+it.ph+'" alt="przed"><img class="po" id="po" src="'+it.po+'" alt="po"><div class="ln" id="ln"></div><span class="lab l">PRZED</span><span class="lab r">PO</span></div><input type="range" id="sl" min="0" max="100" value="50" aria-label="Przed i po">'}
  else if(it.ph){h+='<div class="cmp"><img src="'+it.ph+'" alt="przed" data-z="1"><span class="lab l">PRZED</span><span class="lab r" style="background:#777">brak zdjęcia PO</span></div>'}
  else if(it.po){h+='<div class="cmp"><img src="'+it.po+'" alt="po" data-z="1"><span class="lab l" style="background:#777">brak zdjęcia PRZED</span><span class="lab r">PO</span></div>'}
  else{h+='<p class="empty">Brak zdjęć PRZED i PO.</p>'}
}
else if(it.ph)h+='<img class="one" src="'+it.ph+'" alt="zdjęcie" data-z="1">';else h+='<p class="empty">Brak zdjęcia.</p>';
var th=[];if(D.ver&&it.ph&&it.po)th.push(it.ph,it.po);if(it.ctx)th.push(it.ctx);if(th.length)h+='<div class="thumbs">'+th.map(function(s){return'<img src="'+s+'" data-z="1" alt="">'}).join('')+'</div>';
it.lines.forEach(function(l){h+='<div class="kv"><b>'+e(l[0])+':</b> '+e(l[1]).replace(/\\n/g,'<br>')+'</div>'});
var p=D.plans.filter(function(x){return x.id===it.plan})[0];h+='<div class="kv"><b>Rzut:</b> '+(p?e(p.n):'—')+'</div>';c.innerHTML=h;
var sl=$('#sl');if(sl)sl.oninput=function(){$('#po').style.clipPath='inset(0 0 0 '+sl.value+'%)';$('#ln').style.left=sl.value+'%'}}
function list(){$('#tb').innerHTML=D.list.map(function(it,i){if(!ok(it))return'';var p=D.plans.filter(function(x){return x.id===it.plan})[0];var o=(it.lines[0]||['',''])[1];
return'<tr class="r'+(i===sel?' sel':'')+'" data-i="'+i+'"><td><span class="dot" style="background:'+it.bg+'"></span>'+it.n+'</td><td><b>'+e(it.head)+'</b><br><span style="color:#555">'+e(o)+'</span></td><td>'+e(it.res||'—')+'</td><td>'+(p?e(p.n):'—')+'</td></tr>'}).join('')}
function pick(i,fromList){sel=i;var it=D.list[i];if(it.plan&&it.plan!==cur){cur=it.plan;tabs();plan()}else pins();card();list();if(fromList&&it.plan){var v=$('#vw');var cx=v.clientWidth/2,cy=v.clientHeight/2;if(sc<Math.min(v.clientWidth/iw,v.clientHeight/ih)*1.8){fit();zoomAt(2.2,tx+it.x*iw*sc,ty+it.y*ih*sc)}tx+=cx-(tx+it.x*iw*sc);ty+=cy-(ty+it.y*ih*sc);apply();v.scrollIntoView({behavior:'smooth',block:'center'})}else if(window.innerWidth<=900&&!fromList){$('#card').scrollIntoView({behavior:'smooth',block:'start'})}}
var tip=null;function showTip(b,ev){var it=D.list[+b.dataset.i];hideTip();tip=document.createElement('div');tip.className='tip';tip.innerHTML=(it.ph||it.po?'<img src="'+(it.ph||it.po)+'">':'')+'<b>'+it.n+' · '+e(it.head)+'</b>'+(it.res?' – '+e(it.res):'')+'<br>'+e((it.lines[0]||['',''])[1]).slice(0,160);var v=$('#vw'),r=v.getBoundingClientRect();tip.style.left=Math.max(4,Math.min(ev.clientX-r.left+14,r.width-270))+'px';tip.style.top=Math.max(4,Math.min(ev.clientY-r.top+14,r.height-230))+'px';v.appendChild(tip)}
function hideTip(){if(tip){tip.remove();tip=null}}
var pts={},moved=false,last=null,pd=0;
var vw=$('#vw');
vw.addEventListener('pointerdown',function(ev){pts[ev.pointerId]={x:ev.clientX,y:ev.clientY};moved=false;last={x:ev.clientX,y:ev.clientY};var k=Object.keys(pts);if(k.length===2){var a=pts[k[0]],b=pts[k[1]];pd=Math.hypot(a.x-b.x,a.y-b.y)}});
vw.addEventListener('pointermove',function(ev){if(ev.pointerType==='mouse'&&!Object.keys(pts).length){var b=ev.target.closest&&ev.target.closest('.pin,.hit');if(b)showTip(b,ev);else hideTip();return}if(!pts[ev.pointerId])return;pts[ev.pointerId]={x:ev.clientX,y:ev.clientY};var k=Object.keys(pts),r=vw.getBoundingClientRect();
if(k.length===2){var a=pts[k[0]],b2=pts[k[1]],d=Math.hypot(a.x-b2.x,a.y-b2.y);if(pd>0&&d>0)zoomAt(d/pd,(a.x+b2.x)/2-r.left,(a.y+b2.y)/2-r.top);pd=d;moved=true}
else if(k.length===1&&last){var dx=ev.clientX-last.x,dy=ev.clientY-last.y;if(Math.abs(dx)+Math.abs(dy)>3||moved){moved=true;tx+=dx;ty+=dy;apply();last={x:ev.clientX,y:ev.clientY}}}});
function up(ev){delete pts[ev.pointerId];if(Object.keys(pts).length<2)pd=0;var k=Object.keys(pts);last=k.length?pts[k[0]]:null}
vw.addEventListener('pointerup',function(ev){var wasMoved=moved;up(ev);if(!wasMoved){var b=ev.target.closest&&ev.target.closest('.pin,.hit');if(b)pick(+b.dataset.i,false)}});
vw.addEventListener('pointercancel',up);vw.addEventListener('pointerleave',function(ev){if(ev.pointerType==='mouse')hideTip()});
vw.addEventListener('wheel',function(ev){ev.preventDefault();var r=vw.getBoundingClientRect();zoomAt(ev.deltaY<0?1.15:1/1.15,ev.clientX-r.left,ev.clientY-r.top)},{passive:false});
$('#zi').onclick=function(ev){ev.stopPropagation();zoomAt(1.4,vw.clientWidth/2,vw.clientHeight/2)};$('#zo').onclick=function(ev){ev.stopPropagation();zoomAt(1/1.4,vw.clientWidth/2,vw.clientHeight/2)};$('#zf').onclick=function(ev){ev.stopPropagation();fit()};
['zi','zo','zf'].forEach(function(id){$('#'+id).addEventListener('pointerdown',function(ev){ev.stopPropagation()})});
$('#chips').onclick=function(ev){var b=ev.target.closest('.chip');if(!b)return;F.res=b.dataset.r;document.querySelectorAll('#chips .chip').forEach(function(x){x.classList.toggle('on',x===b)});if(sel!=null&&!ok(D.list[sel]))sel=null;pins();card();list()};
$('#fi').onchange=function(){F.inst=this.value;if(sel!=null&&!ok(D.list[sel]))sel=null;pins();card();list()};
$('#tabs').onclick=function(ev){var b=ev.target.closest('.tab');if(!b)return;cur=b.dataset.p;tabs();plan()};
$('#tb').onclick=function(ev){var r=ev.target.closest('tr.r');if(r)pick(+r.dataset.i,true)};
document.addEventListener('click',function(ev){var z=ev.target.closest&&ev.target.closest('[data-z]');if(z){$('#lbi').src=z.src;$('#lb').style.display='flex'}});
$('#lb').onclick=function(){this.style.display='none'};
window.addEventListener('resize',function(){if(D.plans.length)fit()});
stats();tabs();plan();list();
})();
</script></body></html>`;
}
