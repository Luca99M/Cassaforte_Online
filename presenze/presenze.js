'use strict';
const $ = s => document.querySelector(s), V = $('#vista'), db = Medei.db;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const num = n => (+n || 0).toLocaleString('it-IT', { maximumFractionDigits: 2 });
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const data = s => { const [a, m, g] = s.split('-').map(Number); return new Date(a, m - 1, g); };
const spostaMese = (s, n) => { const d = data(s); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
const nomeMese = (s, anno = true) => data(s).toLocaleDateString('it-IT', anno ? { month: 'long', year: 'numeric' } : { month: 'short' });
const fineMese = s => iso(new Date(data(s).getFullYear(), data(s).getMonth() + 1, 0));
const oggi = () => iso(new Date());
const S = { mese: oggi().slice(0, 8) + '01', anno: +oggi().slice(0, 4), operai: [] };
let giro = 0;

async function caricaOperai() { S.operai = await Medei.dbTutto('ore_operai?select=*', 'attivo.desc,ordine,nome'); }
const periodo = (da, a) => Medei.dbTutto(`ore_giornate?select=operaio_id,data,ore&data=gte.${da}&data=lte.${a}`, 'data,operaio_id');
function scarica(nome, righe) {
  const c = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + righe.map(r => r.map(c).join(';')).join('\r\n')], { type: 'text/csv' }));
  a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const vuoto = () => '<p>Non ci sono ancora ore. Controlla la sezione Excel.</p>';

const viste = {
  async mese(ok) {
    const m = S.mese, fine = fineMese(m), n = +fine.slice(8);
    const [righe, saldi] = await Promise.all([periodo(m, fine), db(`ore_mesi?mese=eq.${m}&select=*`)]); if (!ok()) return;
    if (!S.operai.length) { V.innerHTML = vuoto(); return; }
    const H = {}, M = {}; righe.forEach(r => (H[r.operaio_id] ||= {})[+r.data.slice(8)] = +r.ore); saldi.forEach(r => M[r.operaio_id] = r);
    const lista = S.operai.filter(o => H[o.id] || +(M[o.id] || {}).ore_extra), G = Array.from({ length: n }, (_, i) => i + 1);
    const dg = g => m.slice(0, 8) + String(g).padStart(2, '0'), cl = g => dg(g) === oggi() ? 'oggi' : data(dg(g)).getDay() === 0 ? 'festa' : '';
    const ora = (o, g) => (H[o.id] || {})[g] || 0, extra = o => +(M[o.id] || {}).ore_extra || 0, tot = o => G.reduce((t, g) => t + ora(o, g), extra(o));
    const note = S.operai.filter(o => (M[o.id] || {}).note), passato = m < oggi().slice(0, 8) + '01';
    V.innerHTML = `<div class="barra"><button class="tasto" data-m="-1" aria-label="Mese prima">‹</button><h2>${nomeMese(m)}</h2><button class="tasto" data-m="1" aria-label="Mese dopo">›</button><span class="spazio"></span><button class="tasto" id="csv">Scarica</button></div>
      ${lista.length ? `<div class="scorri"><table class="mese"><thead><tr><th>Operaio</th><th>Totale</th>${G.map(g => `<th class="${cl(g)}">${data(dg(g)).toLocaleDateString('it-IT', { weekday: 'narrow' })}<br>${g}</th>`).join('')}<th>Saldato</th></tr></thead>
      <tbody>${lista.map(o => { const s = (M[o.id] || {}).saldato; return `<tr><th>${esc(o.nome)}</th><td class="tot">${num(tot(o))}${extra(o) ? ' *' : ''}</td>${G.map(g => `<td class="g ${cl(g)} ${ora(o, g) > 14 ? 'alto' : ''}">${ora(o, g) ? num(ora(o, g)) : ''}</td>`).join('')}<td class="sal">${s ? esc(s) : passato ? '<span class="manca">non segnato</span>' : ''}</td></tr>`; }).join('')}</tbody>
      <tfoot><tr><th>Totale</th><td>${num(lista.reduce((t, o) => t + tot(o), 0))}</td>${G.map(g => { const t = lista.reduce((x, o) => x + ora(o, g), 0); return `<td class="g">${t ? num(t) : ''}</td>`; }).join('')}<td></td></tr></tfoot></table></div>
      ${lista.some(extra) ? '<p class="nota sotto">* comprende ore senza un giorno preciso nel foglio.</p>' : ''}${lista.some(o => G.some(g => ora(o, g) > 14)) ? '<p class="nota sotto">In rosso i giorni con più di 14 ore.</p>' : ''}` : '<p>Nessuna ora in questo mese.</p>'}
      ${note.length ? `<h3>Note</h3><dl class="note">${note.map(o => `<dt>${esc(o.nome)}</dt><dd>${esc(M[o.id].note)}</dd>`).join('')}</dl>` : ''}`;
    V.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { S.mese = spostaMese(m, +b.dataset.m); mostra(); });
    $('#csv').onclick = () => scarica(`ore-${m.slice(0, 7)}.csv`, [['Operaio', ...G, 'Totale', 'Saldato', 'Note'], ...lista.map(o => [o.nome, ...G.map(g => ora(o, g) ? num(ora(o, g)) : ''), num(tot(o)), (M[o.id] || {}).saldato, (M[o.id] || {}).note])]);
    const t = V.querySelector('thead .oggi'), s = V.querySelector('.scorri'); if (t && s.scrollWidth > s.clientWidth) s.scrollLeft = Math.max(0, t.offsetLeft - s.clientWidth * .7);
  },

  async anno(ok) {
    const a = S.anno;
    const [tot, sal] = await Promise.all([Medei.dbTutto(`ore_totali?mese=gte.${a}-01-01&mese=lte.${a}-12-31`, 'mese,operaio_id'), Medei.dbTutto(`ore_mesi?select=operaio_id,mese,saldato&mese=gte.${a}-01-01&mese=lte.${a}-12-31`, 'mese,operaio_id')]); if (!ok()) return;
    if (!S.operai.length) { V.innerHTML = vuoto(); return; }
    const T = {}, P = {}; tot.forEach(r => (T[r.operaio_id] ||= {})[+r.mese.slice(5, 7)] = +r.ore); sal.forEach(r => { if (r.saldato) P[r.operaio_id + '|' + +r.mese.slice(5, 7)] = 1; });
    const MM = Array.from({ length: 12 }, (_, i) => i + 1), mk = k => `${a}-${String(k).padStart(2, '0')}-01`, lista = S.operai.filter(o => T[o.id]);
    const somma = o => MM.reduce((s, k) => s + (T[o.id][k] || 0), 0);
    V.innerHTML = `<div class="barra"><button class="tasto" data-a="-1" aria-label="Anno prima">‹</button><h2>Anno ${a}</h2><button class="tasto" data-a="1" aria-label="Anno dopo">›</button><span class="spazio"></span><button class="tasto" id="csv">Scarica</button></div>
      ${lista.length ? `<div class="scorri"><table class="anno"><thead><tr><th>Operaio</th>${MM.map(k => `<th>${nomeMese(mk(k), false)}</th>`).join('')}<th>Totale ore</th></tr></thead><tbody>
      ${lista.map(o => `<tr><th>${esc(o.nome)}</th>${MM.map(k => { const v = T[o.id][k], no = v && !P[o.id + '|' + k] && mk(k) < oggi().slice(0, 8) + '01'; return `<td>${v ? `<button class="${no ? 'manca' : ''}" data-k="${mk(k)}" ${no ? 'title="Saldo non segnato"' : ''}>${num(v)}${no ? ' !' : ''}</button>` : ''}</td>`; }).join('')}<td class="tot">${num(somma(o))}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th>Totale</th>${MM.map(k => { const s = lista.reduce((x, o) => x + (T[o.id][k] || 0), 0); return `<td>${s ? num(s) : ''}</td>`; }).join('')}<td>${num(lista.reduce((x, o) => x + somma(o), 0))}</td></tr></tfoot></table></div>
      <p class="nota" style="margin-top:10px">In rosso con “!” i mesi passati dove “Saldato” è vuoto. Tocca un numero per aprire il mese.</p>` : '<p>Nessuna ora segnata in questo anno.</p>'}`;
    V.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { S.anno += +b.dataset.a; mostra(); });
    V.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { S.mese = b.dataset.k; vai('mese'); });
    $('#csv').onclick = () => scarica(`ore-${a}.csv`, [['Operaio', ...MM.map(k => nomeMese(mk(k), false)), 'Totale'], ...lista.map(o => [o.nome, ...MM.map(k => T[o.id][k] ? num(T[o.id][k]) : ''), num(somma(o))])]);
  },

  async excel(ok) {
    const [x] = await db('ore_sync?id=eq.1'); if (!ok()) return;
    const q = t => t ? new Date(t).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }) : 'mai', A = x.avvisi || [];
    V.innerHTML = `<div class="blocco"><h2 style="font-size:20px">Collegamento con PRESENZE.xlsx</h2><p>Ogni 15 minuti il file viene riletto da Google Drive. Le ore si scrivono solo in Excel: questa pagina le mostra.</p>
      ${x.errore ? `<p class="errore"><b>L'ultima lettura non è riuscita.</b> ${esc(x.errore)}</p>` : ''}
      <ul><li>Ultimo controllo: <b>${q(x.controllato)}</b></li><li>Ultima volta che il file era cambiato: ${q(x.aggiornato)}${x.aggiornato ? ` (${num(x.nuove)} ore nuove, ${num(x.cambiate)} cambiate, ${num(x.tolte)} tolte)` : ''}</li><li>Giornate nel file: ${num(x.giornate)}</li></ul>
      <button class="tasto pieno" id="ora">Aggiorna adesso</button><p id="avanza" role="status"></p>
      ${A.length ? `<details class="lista-lunga"><summary>${A.length} cose da controllare nel file</summary><ul>${A.map(y => `<li>${esc(y)}</li>`).join('')}</ul></details>` : ''}</div>`;
    $('#ora').onclick = async () => { $('#ora').disabled = true; $('#avanza').textContent = 'Leggo il file…';
      try { const r = await Medei.leggiExcel(); await caricaOperai(); if (ok()) { await mostra(); if ($('#avanza') && r.stato !== 'errore') $('#avanza').textContent = r.stato === 'aggiornato' ? 'Aggiornato ✓' : 'Controllato: ' + r.stato; } }
      catch { if ($('#ora')) { $('#ora').disabled = false; $('#avanza').textContent = 'Non riesco a collegarmi. Riprova tra poco.'; } } };
  }
};
function vai(v) { if (location.hash === '#' + v) mostra(); else location.hash = v; }
async function mostra() {
  const v = viste[location.hash.slice(1)] ? location.hash.slice(1) : 'mese', mio = ++giro;
  document.querySelectorAll('#schede button').forEach(b => { b.dataset.v === v ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); });
  try { await viste[v](() => mio === giro); }
  catch (e) { if (mio === giro) V.innerHTML = `<div class="blocco"><p class="errore">Non riesco a caricare i dati. ${esc(e.message === 'Failed to fetch' ? 'Controlla la connessione.' : e.message)}</p><button class="tasto" onclick="mostra()">Riprova</button></div>`; }
}
$('#schede').onclick = e => { const b = e.target.closest('button'); if (b) vai(b.dataset.v); };
addEventListener('hashchange', mostra);
Medei.entra($('#ingresso'), async () => { $('#app').hidden = false; try { await caricaOperai(); } catch {} mostra(); });
