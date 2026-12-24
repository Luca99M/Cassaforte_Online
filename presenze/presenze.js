'use strict';
const $ = s => document.querySelector(s), V = $('#vista'), db = Medei.db;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const num = n => (+n || 0).toLocaleString('it-IT', { maximumFractionDigits: 2 });
const euro = n => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const data = s => { const [a, m, g] = s.split('-').map(Number); return new Date(a, m - 1, g); };
const sposta = (s, g) => { const d = data(s); d.setDate(d.getDate() + g); return iso(d); };
const spostaMese = (s, n) => { const d = data(s); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
const nomeMese = (s, anno = true) => data(s).toLocaleDateString('it-IT', anno ? { month: 'long', year: 'numeric' } : { month: 'short' });
const fineMese = s => iso(new Date(data(s).getFullYear(), data(s).getMonth() + 1, 0));
const oggi = () => iso(new Date());
const S = { giorno: oggi(), mese: oggi().slice(0, 8) + '01', anno: +oggi().slice(0, 4), tutti: false, operai: [] };
let giro = 0, inCorso = 0;

function stato(t, male) { $('#stato').textContent = t; $('#stato').className = male ? 'male' : ''; }
async function salva(f) {
  inCorso++; stato('Salvo…');
  try { await f(); if (!--inCorso) stato('Salvato ✓'); return true; }
  catch (e) { inCorso--; stato('Non salvato: ' + (e.message === 'Failed to fetch' ? 'manca la connessione' : e.message), true); return false; }
}
/* '' = cancella, NaN = sbagliato */
function ore(t) { t = t.trim().replace(',', '.'); if (!t || +t === 0) return 0; const n = +t; return n > 0 && n <= 24 ? Math.round(n * 100) / 100 : NaN; }
function salvaOre(id, g, n) {
  return salva(() => n ? db('ore_giornate?on_conflict=operaio_id,data', { metodo: 'POST', corpo: { operaio_id: id, data: g, ore: n }, prefer: 'resolution=merge-duplicates' })
    : db(`ore_giornate?operaio_id=eq.${id}&data=eq.${g}`, { metodo: 'DELETE' }));
}
/* Salva un campo ore: se non riesce rimette il valore di prima */
async function campoOre(i, id, g, dopo) {
  const n = ore(i.value), prima = +i.dataset.v || 0;
  if (Number.isNaN(n)) { stato('Scrivi un numero di ore tra 0 e 24', true); i.value = prima ? num(prima) : ''; return; }
  i.value = n ? num(n) : ''; if (n === prima) return;
  i.dataset.v = n; if (dopo) dopo();
  if (!await salvaOre(id, g, n) && +i.dataset.v === n) { i.dataset.v = prima; i.value = prima ? num(prima) : ''; if (dopo) dopo(); }
}
async function caricaOperai() { S.operai = await Medei.dbTutto('ore_operai?select=*', 'attivo.desc,ordine,nome'); }
const periodo = (da, a) => Medei.dbTutto(`ore_giornate?select=operaio_id,data,ore&data=gte.${da}&data=lte.${a}`, 'data,operaio_id');
function scarica(nome, righe) {
  const c = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + righe.map(r => r.map(c).join(';')).join('\r\n')], { type: 'text/csv' }));
  a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const vuoto = () => `<div class="blocco"><p>Non c'è ancora nessun operaio. Importa il file PRESENZE oppure aggiungili a mano.</p><button class="tasto pieno" data-vai="importa">Importa da Excel</button><button class="tasto" data-vai="operai">Aggiungi a mano</button></div>`;

const viste = {
  async giorno(ok) {
    const da = S.giorno.slice(0, 8) + '01', righe = await periodo(da, fineMese(S.giorno)); if (!ok()) return;
    if (!S.operai.length) { V.innerHTML = vuoto(); return; }
    const tot = {}, qui = {};
    righe.forEach(r => { tot[r.operaio_id] = (tot[r.operaio_id] || 0) + +r.ore; if (r.data === S.giorno) qui[r.operaio_id] = +r.ore; });
    const lista = S.operai.filter(o => o.attivo || qui[o.id] || S.tutti);
    V.innerHTML = `<div class="barra"><button class="tasto" data-g="-1" aria-label="Giorno prima">‹</button><h2>${data(S.giorno).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><button class="tasto" data-g="1" aria-label="Giorno dopo">›</button><input class="tasto" type="date" value="${S.giorno}" aria-label="Scegli il giorno">${S.giorno === oggi() ? '' : '<button class="tasto" data-g="0">Oggi</button>'}</div>
      <ul class="giorno">${lista.map(o => `<li><b>${esc(o.nome)}<small>Mese: <span data-t="${o.id}"></span> ore</small></b><button data-p="-0.5" aria-label="Mezz'ora in meno, ${esc(o.nome)}">−</button><input inputmode="decimal" autocomplete="off" data-id="${o.id}" data-v="${qui[o.id] || 0}" value="${qui[o.id] ? num(qui[o.id]) : ''}" placeholder="0" aria-label="Ore di ${esc(o.nome)}"><button data-p="0.5" aria-label="Mezz'ora in più, ${esc(o.nome)}">+</button></li>`).join('')}</ul>
      <p class="totale">Totale del giorno: <span id="td"></span> ore</p>${S.operai.some(o => !o.attivo) ? `<button class="tasto" id="tutti">${S.tutti ? 'Mostra solo chi lavora ora' : 'Mostra anche gli altri'}</button>` : ''}`;
    const g = S.giorno, conta = () => { let t = 0; V.querySelectorAll('input[data-id]').forEach(i => { t += +i.dataset.v; V.querySelector(`[data-t="${i.dataset.id}"]`).textContent = num((tot[i.dataset.id] || 0) - (qui[i.dataset.id] || 0) + +i.dataset.v); }); $('#td').textContent = num(t); };
    conta();
    V.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { S.giorno = b.dataset.g === '0' ? oggi() : sposta(S.giorno, +b.dataset.g); mostra(); });
    V.querySelector('[type=date]').onchange = e => { if (e.target.value) { S.giorno = e.target.value; mostra(); } };
    if ($('#tutti')) $('#tutti').onclick = () => { S.tutti = !S.tutti; mostra(); };
    V.querySelectorAll('input[data-id]').forEach(i => { i.onchange = () => campoOre(i, i.dataset.id, g, conta); i.onfocus = () => i.select(); });
    V.querySelectorAll('[data-p]').forEach(b => { let t; b.onclick = () => {
      const i = b.parentNode.querySelector('input'), n = Math.min(24, Math.max(0, (ore(i.value) || 0) + +b.dataset.p)); i.value = n ? num(n) : '';
      clearTimeout(i.t); i.t = setTimeout(() => campoOre(i, i.dataset.id, g, conta), 500); }; });
  },

  async mese(ok) {
    const m = S.mese, fine = fineMese(m), n = +fine.slice(8);
    const [righe, saldi] = await Promise.all([periodo(m, fine), db(`ore_mesi?mese=eq.${m}&select=*`)]); if (!ok()) return;
    if (!S.operai.length) { V.innerHTML = vuoto(); return; }
    const H = {}, M = {}; righe.forEach(r => (H[r.operaio_id] ||= {})[+r.data.slice(8)] = +r.ore); saldi.forEach(r => M[r.operaio_id] = r);
    const lista = S.operai.filter(o => H[o.id] || M[o.id] || (o.attivo && m >= oggi().slice(0, 8) + '01') || S.tutti), G = Array.from({ length: n }, (_, i) => i + 1);
    const dg = g => m.slice(0, 8) + String(g).padStart(2, '0'), cl = g => dg(g) === oggi() ? 'oggi' : data(dg(g)).getDay() === 0 ? 'festa' : '';
    V.innerHTML = `<div class="barra"><button class="tasto" data-m="-1" aria-label="Mese prima">‹</button><h2>${nomeMese(m)}</h2><button class="tasto" data-m="1" aria-label="Mese dopo">›</button><span class="spazio"></span><button class="tasto" id="tutti">${S.tutti ? 'Solo chi ha lavorato' : 'Tutti gli operai'}</button><button class="tasto" id="csv">Scarica per Excel</button></div>
      <div class="scorri"><table class="mese"><thead><tr><th>Operaio</th>${G.map(g => `<th class="${cl(g)}">${data(dg(g)).toLocaleDateString('it-IT', { weekday: 'narrow' })}<br>${g}</th>`).join('')}<th>Totale</th><th>Saldato</th><th>Note</th></tr></thead>
      <tbody>${lista.map(o => { const x = M[o.id] || {}; return `<tr data-id="${o.id}" data-extra="${+x.ore_extra || 0}"><th>${esc(o.nome)}</th>${G.map(g => { const v = (H[o.id] || {})[g] || 0; return `<td class="g ${cl(g)}"><input inputmode="decimal" autocomplete="off" data-gg="${g}" data-v="${v}" value="${v ? num(v) : ''}" aria-label="${esc(o.nome)}, ${g}"></td>`; }).join('')}<td class="tot"></td><td class="g"><input class="t" data-c="saldato" maxlength="200" value="${esc(x.saldato)}" aria-label="Saldato, ${esc(o.nome)}"></td><td class="g"><input class="t n" data-c="note" maxlength="2000" value="${esc(x.note)}" title="${esc(x.note)}" aria-label="Note, ${esc(o.nome)}"></td></tr>`; }).join('')}</tbody>
      <tfoot><tr><th>Totale</th>${G.map(g => `<td data-tg="${g}"></td>`).join('')}<td id="tm"></td><td></td><td></td></tr></tfoot></table></div><p class="nota" style="margin-top:10px">In rosso i giorni con più di 14 ore. ${saldi.some(x => +x.ore_extra) ? 'I totali con * comprendono ore senza un giorno preciso.' : ''}</p>`;
    const conta = () => { const tg = {}; let tm = 0;
      V.querySelectorAll('tbody tr').forEach(r => { const ex = +r.dataset.extra; let t = ex; r.querySelectorAll('[data-gg]').forEach(i => { const v = +i.dataset.v; t += v; tg[i.dataset.gg] = (tg[i.dataset.gg] || 0) + v; i.parentNode.classList.toggle('alto', v > 14); }); r.querySelector('.tot').textContent = num(t) + (ex ? ' *' : ''); tm += t; });
      G.forEach(g => V.querySelector(`[data-tg="${g}"]`).textContent = tg[g] ? num(tg[g]) : ''); $('#tm').textContent = num(tm); };
    conta();
    V.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { S.mese = spostaMese(m, +b.dataset.m); mostra(); });
    $('#tutti').onclick = () => { S.tutti = !S.tutti; mostra(); };
    V.querySelectorAll('tbody tr').forEach(r => {
      const id = +r.dataset.id;
      r.querySelectorAll('[data-gg]').forEach(i => { i.onchange = () => campoOre(i, id, dg(+i.dataset.gg), conta); i.onfocus = () => i.select();
        i.onkeydown = e => { const giu = e.key === 'ArrowDown' || e.key === 'Enter', su = e.key === 'ArrowUp'; if (!giu && !su) return; e.preventDefault(); const t = giu ? r.nextElementSibling : r.previousElementSibling; if (t) t.querySelector(`[data-gg="${i.dataset.gg}"]`).focus(); else i.blur(); }; });
      r.querySelectorAll('[data-c]').forEach(i => i.onchange = () => { i.title = i.value; salva(() => db('ore_mesi?on_conflict=operaio_id,mese', { metodo: 'POST', corpo: { operaio_id: id, mese: m, [i.dataset.c]: i.value.trim() || null }, prefer: 'resolution=merge-duplicates' })); });
    });
    $('#csv').onclick = () => scarica(`ore-${m.slice(0, 7)}.csv`, [['Operaio', ...G, 'Totale', 'Saldato', 'Note'], ...[...V.querySelectorAll('tbody tr')].map(r => [r.querySelector('th').textContent, ...[...r.querySelectorAll('[data-gg]')].map(i => i.value), r.querySelector('.tot').textContent.replace(' *', ''), ...[...r.querySelectorAll('[data-c]')].map(i => i.value)])]);
    if (dg(1).slice(0, 7) === oggi().slice(0, 7) && innerWidth < 1200) { const t = V.querySelector('thead .oggi'), s = V.querySelector('.scorri'); if (t) s.scrollLeft = Math.max(0, t.offsetLeft - 200); }
  },

  async anno(ok) {
    const a = S.anno;
    const [tot, sal] = await Promise.all([Medei.dbTutto(`ore_totali?mese=gte.${a}-01-01&mese=lte.${a}-12-31`, 'mese,operaio_id'), Medei.dbTutto(`ore_mesi?select=operaio_id,mese,saldato&mese=gte.${a}-01-01&mese=lte.${a}-12-31`, 'mese,operaio_id')]); if (!ok()) return;
    if (!S.operai.length) { V.innerHTML = vuoto(); return; }
    const T = {}, P = {}; tot.forEach(r => (T[r.operaio_id] ||= {})[+r.mese.slice(5, 7)] = +r.ore); sal.forEach(r => { if (r.saldato) P[r.operaio_id + '|' + +r.mese.slice(5, 7)] = 1; });
    const MM = Array.from({ length: 12 }, (_, i) => i + 1), mk = k => `${a}-${String(k).padStart(2, '0')}-01`, lista = S.operai.filter(o => T[o.id]), soldi = lista.some(o => o.tariffa);
    const somma = o => MM.reduce((s, k) => s + (T[o.id][k] || 0), 0);
    V.innerHTML = `<div class="barra"><button class="tasto" data-a="-1" aria-label="Anno prima">‹</button><h2>Anno ${a}</h2><button class="tasto" data-a="1" aria-label="Anno dopo">›</button><span class="spazio"></span><button class="tasto" id="csv">Scarica per Excel</button></div>
      ${lista.length ? `<div class="scorri"><table class="anno"><thead><tr><th>Operaio</th>${MM.map(k => `<th>${nomeMese(mk(k), false)}</th>`).join('')}<th>Totale ore</th>${soldi ? '<th>€/ora</th><th>Costo</th>' : ''}</tr></thead><tbody>
      ${lista.map(o => `<tr><th>${esc(o.nome)}</th>${MM.map(k => { const v = T[o.id][k], no = v && !P[o.id + '|' + k] && mk(k) < oggi().slice(0, 8) + '01'; return `<td>${v ? `<button class="${no ? 'manca' : ''}" data-k="${mk(k)}" ${no ? 'title="Saldo non segnato"' : ''}>${num(v)}${no ? ' !' : ''}</button>` : ''}</td>`; }).join('')}<td class="tot">${num(somma(o))}</td>${soldi ? `<td>${o.tariffa ? num(o.tariffa) : ''}</td><td>${o.tariffa ? euro(somma(o) * o.tariffa) : ''}</td>` : ''}</tr>`).join('')}</tbody>
      <tfoot><tr><th>Totale</th>${MM.map(k => { const s = lista.reduce((x, o) => x + (T[o.id][k] || 0), 0); return `<td>${s ? num(s) : ''}</td>`; }).join('')}<td>${num(lista.reduce((x, o) => x + somma(o), 0))}</td>${soldi ? `<td></td><td>${euro(lista.reduce((x, o) => x + somma(o) * (o.tariffa || 0), 0))}</td>` : ''}</tr></tfoot></table></div>
      <p class="nota" style="margin-top:10px">In rosso con “!” i mesi passati dove “Saldato” è vuoto. Tocca un numero per aprire il mese. ${soldi ? 'Il costo è ore × tariffa di oggi, senza contributi né acconti.' : 'Per vedere anche i costi, scrivi la paga oraria nella sezione Operai.'}</p>` : '<p>Nessuna ora segnata in questo anno.</p>'}`;
    V.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { S.anno += +b.dataset.a; mostra(); });
    V.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { S.mese = b.dataset.k; vai('mese'); });
    $('#csv').onclick = () => scarica(`ore-${a}.csv`, [['Operaio', ...MM.map(k => nomeMese(mk(k), false)), 'Totale'], ...lista.map(o => [o.nome, ...MM.map(k => T[o.id][k] ? num(T[o.id][k]) : ''), num(somma(o))])]);
  },

  async operai() {
    V.innerHTML = `<div class="barra"><form id="nuovo" class="barra" style="margin:0"><input class="tasto" name="nome" placeholder="Nome" aria-label="Nome del nuovo operaio" maxlength="60" required><button class="tasto pieno">Aggiungi operaio</button></form></div>
      <div class="semplice largo" style="max-width:640px"><table style="width:100%"><thead><tr><th>Nome</th><th>Paga €/ora</th><th>Lavora ora</th></tr></thead><tbody>${S.operai.map(o => `<tr data-id="${o.id}"><td><input type="text" data-c="nome" maxlength="60" value="${esc(o.nome)}" aria-label="Nome"></td><td><input type="text" class="s" inputmode="decimal" data-c="tariffa" value="${o.tariffa ? num(o.tariffa) : ''}" aria-label="Paga oraria di ${esc(o.nome)}"></td><td><input type="checkbox" data-c="attivo" ${o.attivo ? 'checked' : ''} aria-label="${esc(o.nome)} lavora ora"></td></tr>`).join('')}</tbody></table></div>
      <p class="nota" style="margin-top:10px">Chi non lavora più: togli la spunta. Le sue ore restano salvate.</p>`;
    $('#nuovo').onsubmit = async e => { e.preventDefault(); const nome = e.target.nome.value.trim(); if (!nome) return;
      if (S.operai.some(o => o.nome.toLowerCase() === nome.toLowerCase())) return stato(nome + ' c\'è già', true);
      if (await salva(() => db('ore_operai', { metodo: 'POST', corpo: { nome } }))) { await caricaOperai(); mostra(); } };
    V.querySelectorAll('[data-c]').forEach(i => i.onchange = async () => {
      const o = S.operai.find(x => x.id === +i.closest('tr').dataset.id), c = i.dataset.c; let v = i.type === 'checkbox' ? i.checked : i.value.trim();
      if (c === 'tariffa') { v = v ? +v.replace(',', '.') : null; if (v !== null && !(v >= 0 && v < 1000)) { i.value = o.tariffa ? num(o.tariffa) : ''; return stato('Paga oraria non valida', true); } }
      if (c === 'nome' && (!v || S.operai.some(x => x !== o && x.nome.toLowerCase() === v.toLowerCase()))) { i.value = o.nome; return stato('Nome vuoto o già usato', true); }
      if (await salva(() => db('ore_operai?id=eq.' + o.id, { metodo: 'PATCH', corpo: { [c]: v } }))) o[c] = v; else if (i.type === 'checkbox') i.checked = o.attivo; else i.value = c === 'nome' ? o.nome : o.tariffa ? num(o.tariffa) : '';
    });
  },

  async modifiche(ok) {
    const r = await db('ore_storico?order=quando.desc,id.desc&limit=200'); if (!ok()) return;
    const N = Object.fromEntries(S.operai.map(o => [o.id, o.nome]));
    V.innerHTML = `<p class="nota" style="margin-bottom:12px">Le ultime 200 ore corrette o cancellate dopo essere state segnate.</p>` + (r.length ? `<div class="semplice largo" style="max-width:820px"><table style="width:100%"><thead><tr><th>Quando</th><th>Chi</th><th>Operaio</th><th>Giorno</th><th>Prima</th><th>Dopo</th></tr></thead><tbody>${r.map(x => `<tr><td>${new Date(x.quando).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${esc(x.chi)}</td><td>${esc(N[x.operaio_id])}</td><td>${data(x.data).toLocaleDateString('it-IT')}</td><td>${num(x.ore_prima)}</td><td>${x.ore_dopo === null ? 'cancellate' : num(x.ore_dopo)}</td></tr>`).join('')}</tbody></table></div>` : '<p>Nessuna correzione finora.</p>');
  },

  async importa() {
    V.innerHTML = `<div class="blocco"><h2 style="font-size:20px">Importa da PRESENZE.xlsx</h2><p>Scegli il file: prima ti mostro cosa cambia, poi decidi tu. Il file Excel non viene modificato.</p><input type="file" accept=".xlsx" aria-label="File PRESENZE.xlsx"><div id="esito" style="width:100%;display:grid;gap:12px;justify-items:start"></div></div>`;
    V.querySelector('[type=file]').onchange = async e => {
      const f = e.target.files[0], E = $('#esito'); if (!f) return;
      E.innerHTML = '<p>Leggo il file…</p>';
      try {
        const alias = Object.fromEntries((await db('ore_alias')).map(x => [x.scritto, x.nome]));
        const P = await leggiPresenze(await f.arrayBuffer(), alias);
        await caricaOperai();
        const idDi = Object.fromEntries(S.operai.map(o => [o.nome.toLowerCase(), o.id]));
        const gia = new Map((await Medei.dbTutto('ore_giornate?select=operaio_id,data,ore', 'data,operaio_id')).map(r => [r.operaio_id + '|' + r.data, +r.ore]));
        const giaM = new Map((await Medei.dbTutto('ore_mesi?select=*', 'mese,operaio_id')).map(r => [r.operaio_id + '|' + r.mese, r]));
        const nuove = [], diverse = [], nomi = new Set(), mesi = []; let uguali = 0;
        for (const [k, v] of P.giorni) { const [n, d] = k.split('|'), id = idDi[n.toLowerCase()], x = id && gia.get(id + '|' + d); if (!x) nuove.push([n, d, v]); else if (x !== v) diverse.push([n, d, v, x]); else uguali++; }
        for (const [k, v] of P.mesi) { const [n, d] = k.split('|'), id = idDi[n.toLowerCase()], x = id && giaM.get(id + '|' + d) || {};
          const u = { saldato: x.saldato || v.saldato, note: x.note || v.note, ore_extra: +x.ore_extra || v.ore_extra };
          if (u.saldato !== (x.saldato || null) || u.note !== (x.note || null) || u.ore_extra !== (+x.ore_extra || 0)) mesi.push([n, d, u]); }
        for (const n of P.ordine.keys()) if (!idDi[n.toLowerCase()]) nomi.add(n);
        E.innerHTML = `<ul><li><b>${num(nuove.length)}</b> giornate nuove</li><li><b>${num(diverse.length)}</b> giornate con ore diverse da quelle salvate</li><li>${num(uguali)} già uguali</li><li>${num(mesi.length)} saldi e note da aggiungere</li>${nomi.size ? `<li>Operai nuovi: ${[...nomi].map(esc).join(', ')}</li>` : ''}</ul>
          ${diverse.length ? `<label><input type="checkbox" id="sovra"> Sostituisci anche le ${num(diverse.length)} ore diverse con quelle di Excel</label><details class="lista-lunga"><summary>Vedi le differenze</summary><ul>${diverse.slice(0, 300).map(x => `<li>${esc(x[0])}, ${data(x[1]).toLocaleDateString('it-IT')}: qui ${num(x[3])}, Excel ${num(x[2])}</li>`).join('')}</ul></details>` : ''}
          ${P.avvisi.length ? `<details class="lista-lunga"><summary>${P.avvisi.length} cose da controllare nel file</summary><ul>${P.avvisi.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
          <button class="tasto pieno" id="ok" ${nuove.length + diverse.length + mesi.length ? '' : 'disabled'}>Importa</button><p id="avanza" role="status"></p>`;
        $('#ok').onclick = async () => {
          $('#ok').disabled = true; const A = t => $('#avanza').textContent = t;
          try {
            if (nomi.size) {
              const ora = spostaMese(oggi(), -1).slice(0, 7);
              await db('ore_operai', { metodo: 'POST', corpo: [...nomi].map(n => { const o = P.ordine.get(n); return { nome: n, attivo: o.ultimo >= ora, ordine: o.pos }; }) });
              await caricaOperai(); S.operai.forEach(o => idDi[o.nome.toLowerCase()] = o.id);
            }
            const G = [...nuove, ...($('#sovra')?.checked ? diverse : [])].map(([n, d, v]) => ({ operaio_id: idDi[n.toLowerCase()], data: d, ore: v }));
            for (let i = 0; i < G.length; i += 500) { A(`Importo ${num(i)} di ${num(G.length)}…`); await db('ore_giornate?on_conflict=operaio_id,data', { metodo: 'POST', corpo: G.slice(i, i + 500), prefer: 'resolution=merge-duplicates' }); }
            const Q = mesi.map(([n, d, u]) => ({ operaio_id: idDi[n.toLowerCase()], mese: d, ...u }));
            if (Q.length) await db('ore_mesi?on_conflict=operaio_id,mese', { metodo: 'POST', corpo: Q, prefer: 'resolution=merge-duplicates' });
            A(`Fatto: ${num(G.length)} giornate e ${num(Q.length)} saldi e note importati.`);
          } catch (x) { A('Mi sono fermato: ' + x.message + '. Scegli di nuovo il file per riprendere: quello già importato non si duplica.'); }
        };
      } catch (x) { E.innerHTML = `<p class="errore">Non riesco a leggere il file: ${esc(x.message)}</p>`; }
    };
  }
};
function vai(v) { if (location.hash === '#' + v) mostra(); else location.hash = v; }
async function mostra() {
  const v = viste[location.hash.slice(1)] ? location.hash.slice(1) : 'giorno', mio = ++giro;
  document.querySelectorAll('#schede button').forEach(b => { b.dataset.v === v ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); });
  if (!inCorso) stato('');
  try { await viste[v](() => mio === giro); }
  catch (e) { if (mio === giro) V.innerHTML = `<div class="blocco"><p class="errore">Non riesco a caricare i dati. ${esc(e.message === 'Failed to fetch' ? 'Controlla la connessione.' : e.message)}</p><button class="tasto" onclick="mostra()">Riprova</button></div>`; }
}
$('#schede').onclick = e => { const b = e.target.closest('button'); if (b) vai(b.dataset.v); };
V.addEventListener('click', e => { const b = e.target.closest('[data-vai]'); if (b) vai(b.dataset.vai); });
if ($('#esci')) $('#esci').onclick = Medei.esci;
addEventListener('hashchange', mostra);
addEventListener('beforeunload', e => { if (inCorso) e.preventDefault(); });
Medei.entra($('#ingresso'), async () => { $('#app').hidden = false; try { await caricaOperai(); } catch {} mostra(); });
