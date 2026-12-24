'use strict';
/* Dashboard delle ore: sola lettura. I dati arrivano da Supabase, che li legge da PRESENZE.xlsx. */
const $ = s => document.querySelector(s), V = $('#vista'), db = Medei.db;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const num = (n, d = 1) => (+n || 0).toLocaleString('it-IT', { maximumFractionDigits: d, useGrouping: 'always' });
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const D = s => { const [a, m, g] = s.split('-').map(Number); return new Date(a, m - 1, g); };
const piu = (s, g) => { const d = D(s); d.setDate(d.getDate() + g); return iso(d); };
const mesePiu = (s, n) => { const d = D(s); return iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
const fineMese = s => piu(mesePiu(s, 1), -1), annoPrima = s => { const x = (+s.slice(0, 4) - 1) + s.slice(4); return x.endsWith('02-29') ? x.slice(0, 8) + '28' : x; };
const f = (s, o) => D(s).toLocaleDateString('it-IT', o), oggi = iso(new Date());
const COL = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
let O = [], R = [], M = [], sync = {}, nomi = {}, grafici = [];
const S = { p: 'anno', dal: oggi.slice(0, 4) + '-01-01', al: oggi, chi: null, passo: null, mese: oggi.slice(0, 8) + '01' };   // chi: null = tutti
try { Object.assign(S, JSON.parse(localStorage.getItem('medei_ore_filtri') || '{}'), { mese: S.mese }); } catch {}
const ricorda = () => { try { localStorage.setItem('medei_ore_filtri', JSON.stringify({ p: S.p, dal: S.dal, al: S.al, chi: S.chi, passo: S.passo })); } catch {} };

/* ---------- calcoli ---------- */
function intervallo() {
  const m = oggi.slice(0, 8) + '01', a = +oggi.slice(0, 4);
  return ({ mese: [m, oggi], mesep: [mesePiu(m, -1), piu(m, -1)], m3: [mesePiu(m, -2), oggi], m12: [mesePiu(m, -11), oggi], anno: [a + '-01-01', oggi], annop: [a - 1 + '-01-01', a - 1 + '-12-31'], tutto: [R.length ? R[0].d.slice(0, 8) + '01' : m, oggi] })[S.p] || (S.dal <= S.al ? [S.dal, S.al] : [S.al, S.dal]);
}
const scelto = id => !S.chi || S.chi.includes(id);
const prendi = (dal, al, tutti) => R.filter(r => r.d >= dal && r.d <= al && (tutti || scelto(r.id)));
const somma = l => l.reduce((t, r) => t + r.o, 0);
function perChi(l) { const x = new Map(); for (const r of l) { const v = x.get(r.id) || { ore: 0, giorni: 0, oreG: 0 }; v.ore += r.o; if (!r.x) { v.giorni++; v.oreG += r.o; } x.set(r.id, v); } return x; }
const lunedi = s => { const g = (D(s).getDay() + 6) % 7; return piu(s, -g); };
const chiave = { giorno: s => s, settimana: lunedi, mese: s => s.slice(0, 8) + '01' };
function assi(dal, al, passo) { const out = []; let k = chiave[passo](dal); while (k <= al) { out.push(k); k = passo === 'mese' ? mesePiu(k, 1) : piu(k, passo === 'giorno' ? 1 : 7); } return out; }
const giorniTra = (a, b) => Math.round((D(b) - D(a)) / 864e5) + 1;
const passoAuto = (a, b) => { const g = giorniTra(a, b); return g <= 45 ? 'giorno' : g <= 130 ? 'settimana' : 'mese'; };
const etichetta = (k, p) => p === 'mese' ? f(k, { month: 'short', year: '2-digit' }) : f(k, { day: 'numeric', month: 'short' });
const titolo = (k, p) => p === 'mese' ? f(k, { month: 'long', year: 'numeric' }) : p === 'settimana' ? 'Settimana dal ' + f(k, { day: 'numeric', month: 'long', year: 'numeric' }) : f(k, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
function serie(l, A, p) { const x = Object.fromEntries(A.map(k => [k, 0])); for (const r of l) if (!(r.x && p !== 'mese')) { const k = chiave[p](r.d); if (k in x) x[k] += r.o; } return A.map(k => Math.round(x[k] * 100) / 100); }
/* Il colore segue la persona: i primi 8 dell'elenco hanno il loro, gli altri prendono quelli liberi */
function colori(ids) { const c = {}, usati = new Set(); ids.forEach(id => { const i = O.findIndex(o => o.id === id); if (i < 8) { c[id] = COL[i]; usati.add(COL[i]); } }); const liberi = COL.filter(x => !usati.has(x)); ids.forEach(id => { if (!c[id]) c[id] = liberi.shift(); }); return c; }

/* ---------- grafici ---------- */
Chart.defaults.color = '#a3b1c6'; Chart.defaults.font.family = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"; Chart.defaults.font.size = 13; Chart.defaults.animation = false;
function disegna(id, tipo, labels, datasets, { titoli, oriz, legenda, clic, vuoti } = {}) {
  const val = { beginAtZero: true, grid: { color: 'rgba(148,163,184,.14)' }, border: { display: false }, ticks: { maxTicksLimit: 6, callback: v => num(v) } }, cat = { grid: { display: false }, ticks: { autoSkip: !oriz, maxRotation: 0, autoSkipPadding: 14 } };
  const g = new Chart($('#' + id), { type: tipo, data: { labels, datasets }, options: { maintainAspectRatio: false, indexAxis: oriz ? 'y' : 'x', interaction: { mode: oriz ? 'nearest' : 'index', intersect: false, axis: oriz ? 'y' : 'x' }, scales: oriz ? { x: val, y: cat } : { x: cat, y: val },
    onClick: clic && ((e, el) => el.length && clic(el[0].index)), onHover: clic && ((e, el) => { e.native.target.style.cursor = el.length ? 'pointer' : ''; }),
    plugins: { legend: { display: !!legenda, position: 'bottom', labels: { usePointStyle: true, pointStyle: 'circle', boxHeight: 8, padding: 14, color: '#e2e8f0' } },
      tooltip: { backgroundColor: '#0f172a', borderColor: '#475569', borderWidth: 1, padding: 12, usePointStyle: true, filter: i => vuoti || i.raw !== 0 && i.raw !== null, itemSort: (a, b) => (oriz ? b.parsed.x - a.parsed.x : b.parsed.y - a.parsed.y),
        callbacks: { title: i => i.length ? (titoli ? titoli[i[0].dataIndex] : i[0].label) : '', label: i => ` ${i.dataset.label}: ${num(i.raw, 2)} ore` } } } } });
  grafici.push(g);
}
const barra = (label, data, c = COL[0]) => ({ label, data, backgroundColor: c, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 34 });
const linea = (label, data, c, extra) => ({ label, data, borderColor: c, backgroundColor: c, borderWidth: 2, pointRadius: data.length > 45 ? 0 : 3, pointHoverRadius: 6, cubicInterpolationMode: 'monotone', ...extra });
const card = (t, sub, dentro) => `<section class="card"><h2>${t}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}${dentro}</section>`;
const tela = (id, alto, nome) => `<div class="grafico ${alto ? 'alto' : ''}"><canvas id="${id}" role="img" aria-label="${nome}"></canvas></div>`;
const variazione = (a, b) => b ? `${a >= b ? '▲ +' : '▼ −'}${num(Math.abs(a - b) / b * 100, 0)}%` : '–';

/* ---------- pagine ---------- */
const pagine = {
  riepilogo() {
    const [a, b] = intervallo(), l = prendi(a, b), prima = annoPrima(a) >= R[0].d.slice(0, 8) + '01' ? prendi(annoPrima(a), annoPrima(b)) : []; if (!l.length) return vuoto();
    const x = perChi(l), t = somma(l), tp = somma(prima), gg = [...x.values()].reduce((s, v) => s + v.giorni, 0), og = [...x.values()].reduce((s, v) => s + v.oreG, 0), p = passoAuto(a, b), A = assi(a, b, p), A0 = A.map(annoPrima);
    const conf = p === 'mese' && prima.length, ord = [...x].sort((m, n) => n[1].ore - m[1].ore);
    V.innerHTML = `<div class="numeri"><div class="stat"><b>${num(t)}</b><span>ore in totale</span></div><div class="stat"><b>${variazione(t, tp)}</b><span>${tp ? `rispetto a un anno prima (${num(tp)} ore)` : 'nessun dato un anno prima'}</span></div><div class="stat"><b>${x.size}</b><span>${x.size === 1 ? 'operaio' : 'operai'}</span></div><div class="stat"><b>${num(gg)}</b><span>giornate lavorate</span></div><div class="stat"><b>${gg ? num(og / gg) : '–'}</b><span>ore in media per giornata</span></div></div>
      <div class="due">${card('📈 Andamento delle ore', { giorno: 'Ore al giorno', settimana: 'Ore a settimana', mese: 'Ore al mese' }[p], tela('g1', 0, 'Andamento delle ore'))}${card('👥 Ore per operaio', 'Tocca una barra per vedere solo quella persona', `<div class="grafico" style="height:${Math.max(280, ord.length * 30 + 40)}px"><canvas id="g2" role="img" aria-label="Ore per operaio"></canvas></div>`)}</div>`;
    disegna('g1', 'bar', A.map(k => etichetta(k, p)), [barra(conf ? 'Periodo scelto' : 'Ore', serie(l, A, p)), ...(conf ? [linea('Un anno prima', serie(prima, A0, p), '#cbd5e1', { type: 'line', borderDash: [5, 4], order: -1 })] : [])], { titoli: A.map(k => titolo(k, p)), legenda: conf });
    disegna('g2', 'bar', ord.map(([id]) => nomi[id]), [barra('Ore', ord.map(([, v]) => v.ore))], { oriz: true, clic: i => solo(ord[i][0]) });
  },
  andamento() {
    const [a, b] = intervallo(), l = prendi(a, b); if (!l.length) return vuoto();
    let p = S.passo || passoAuto(a, b); if (p === 'giorno' && giorniTra(a, b) > 400) p = 'settimana';
    const A = assi(a, b, p), ord = [...perChi(l)].sort((m, n) => n[1].ore - m[1].ore).map(x => x[0]), max = S.chi ? 8 : 5, chi = ord.slice(0, max), c = colori(chi);
    const anni = [...new Set(R.filter(r => scelto(r.id)).map(r => r.d.slice(0, 4)))].sort().slice(-4), sett = [0, 0, 0, 0, 0, 0, 0], quanti = [0, 0, 0, 0, 0, 0, 0]; l.forEach(r => { if (!r.x) { const g = (D(r.d).getDay() + 6) % 7; sett[g] += r.o; quanti[g]++; } });
    V.innerHTML = card('📈 Ore di ogni operaio', ord.length > max ? `I primi ${max} per ore, su ${ord.length}. Scegli i nomi in alto per vedere gli altri.` : 'Tocca un nome nella legenda per nasconderlo', `<div class="seg" role="group" aria-label="Raggruppa per">${['giorno', 'settimana', 'mese'].map(k => `<button class="p" data-passo="${k}" aria-pressed="${k === p}" ${k === 'giorno' && giorniTra(a, b) > 400 ? 'disabled hidden' : ''}>${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>${tela('g1', 1, 'Ore di ogni operaio nel tempo')}`)
      + `<div class="due">${card('🗓️ Confronto tra gli anni', 'Ore al mese degli operai scelti', tela('g2', 0, 'Confronto tra gli anni'))}${card('📆 Media per giorno della settimana', 'Ore a persona, nei giorni in cui ha lavorato', tela('g3', 0, 'Media per giorno della settimana'))}</div>`;
    disegna('g1', 'line', A.map(k => etichetta(k, p)), chi.map(id => linea(nomi[id], serie(l.filter(r => r.id === id), A, p), c[id])), { titoli: A.map(k => titolo(k, p)), legenda: true });
    const MM = [...Array(12).keys()], mk = (y, m) => `${y}-${String(m + 1).padStart(2, '0')}-01`;
    disegna('g2', 'line', MM.map(m => f(mk(2026, m), { month: 'short' })), anni.slice().reverse().map((y, i) => { const s = serie(R.filter(r => scelto(r.id) && r.d.startsWith(y)), MM.map(m => mk(y, m)), 'mese'); return linea(y, s.map((v, m) => mk(y, m) > oggi ? null : v), COL[i], i ? {} : { borderWidth: 3 }); }), { legenda: true, titoli: MM.map(m => f(mk(2026, m), { month: 'long' })) });
    disegna('g3', 'bar', ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'], [barra('Media', sett.map((v, i) => quanti[i] ? v / quanti[i] : 0))]);
    V.querySelectorAll('[data-passo]').forEach(x => x.onclick = () => { S.passo = x.dataset.passo; ricorda(); mostra(); });
  },
  operai() {
    const [a, b] = intervallo(), l = prendi(a, b); if (!l.length) return vuoto();
    const x = perChi(l), x0 = perChi(annoPrima(a) >= R[0].d.slice(0, 8) + '01' ? prendi(annoPrima(a), annoPrima(b)) : []), t = somma(l), ord = [...x].sort((m, n) => n[1].ore - m[1].ore), max = {}; l.forEach(r => { if (!r.x && r.o > (max[r.id]?.o || 0)) max[r.id] = r; });
    V.innerHTML = card('👥 Confronto tra operai', `Dal ${f(a, { day: 'numeric', month: 'long', year: 'numeric' })} al ${f(b, { day: 'numeric', month: 'long', year: 'numeric' })}`, `<div class="scorri"><table><thead><tr><th>Operaio</th><th>Ore</th><th>% sul totale</th><th>Giornate</th><th>Media al giorno</th><th>Un anno prima</th><th>Variazione</th><th>Giorno più lungo</th></tr></thead><tbody>${ord.map(([id, v]) => { const p = x0.get(id)?.ore; return `<tr><th><button class="nome" data-solo="${id}">${esc(nomi[id])}</button></th><td class="tot">${num(v.ore)}</td><td>${num(v.ore / t * 100, 0)}%</td><td>${num(v.giorni)}</td><td>${v.giorni ? num(v.oreG / v.giorni) : ''}</td><td>${p ? num(p) : '–'}</td><td>${variazione(v.ore, p)}</td><td>${max[id] ? `${num(max[id].o)} ore, ${f(max[id].d, { day: 'numeric', month: 'short', year: '2-digit' })}` : ''}</td></tr>`; }).join('')}</tbody><tfoot><tr><th>Totale</th><td>${num(t)}</td><td></td><td>${num([...x.values()].reduce((s, v) => s + v.giorni, 0))}</td><td colspan="4"></td></tr></tfoot></table></div><div class="seg"><button class="tasto" id="csv">⬇ Scarica la tabella</button></div>`);
    V.querySelectorAll('[data-solo]').forEach(e => e.onclick = () => solo(+e.dataset.solo));
    $('#csv').onclick = () => scarica(`ore-${a}-${b}.csv`, [['Operaio', 'Ore', 'Giornate', 'Media al giorno', 'Ore un anno prima'], ...ord.map(([id, v]) => [nomi[id], num(v.ore), v.giorni, v.giorni ? num(v.oreG / v.giorni, 2) : '', x0.get(id) ? num(x0.get(id).ore) : ''])]);
  },
  calendario() {
    const m = S.mese, n = +fineMese(m).slice(8), G = [...Array(n).keys()].map(i => m.slice(0, 8) + String(i + 1).padStart(2, '0')), l = prendi(m, fineMese(m)), H = {}, E = {}; l.forEach(r => { if (r.x) E[r.id] = r.o; else (H[r.id] ||= {})[r.d] = r.o; });
    const righe = O.filter(o => H[o.id] || E[o.id]), tot = id => Object.values(H[id] || {}).reduce((s, v) => s + v, 0) + (E[id] || 0), tinta = v => v ? `background:rgba(51,140,237,${Math.min(.75, .12 + v / 14 * .6).toFixed(2)});color:#fff` : '';
    V.innerHTML = `<section class="card"><div class="barra"><button class="tasto" data-m="-1" aria-label="Mese prima">‹</button><h2>${f(m, { month: 'long', year: 'numeric' })}</h2><button class="tasto" data-m="1" aria-label="Mese dopo" ${mesePiu(m, 1) > oggi ? 'disabled style="opacity:.4"' : ''}>›</button></div><p class="sub">Più è blu, più ore. Qui conta il mese scelto sopra, non il periodo dei filtri.</p>${righe.length ? `<div class="scorri"><table class="cal"><thead><tr><th>Operaio</th><th>Totale</th>${G.map(g => `<th class="${D(g).getDay() ? '' : 'dom'}">${f(g, { weekday: 'narrow' })}<br>${+g.slice(8)}</th>`).join('')}</tr></thead><tbody>${righe.map(o => `<tr><th>${esc(o.nome)}</th><td>${num(tot(o.id))}${E[o.id] ? '*' : ''}</td>${G.map(g => { const v = (H[o.id] || {})[g]; return `<td class="g" style="${tinta(v)}">${v ? num(v, 2) : ''}</td>`; }).join('')}</tr>`).join('')}</tbody><tfoot><tr><th>Totale</th><td>${num(somma(l))}</td>${G.map(g => { const t = righe.reduce((s, o) => s + ((H[o.id] || {})[g] || 0), 0); return `<td>${t ? num(t) : ''}</td>`; }).join('')}</tr></tfoot></table></div>${Object.keys(E).length ? '<p class="aiuto">* comprende ore che nel foglio non hanno un giorno preciso.</p>' : ''}` : '<p class="vuoto">Nessuna ora in questo mese per gli operai scelti.</p>'}</section>`;
    V.querySelectorAll('[data-m]').forEach(e => e.onclick = () => { S.mese = mesePiu(m, +e.dataset.m); mostra(); });
    const s = V.querySelector('.scorri'); if (s && oggi.startsWith(m.slice(0, 7))) { const t = s.querySelectorAll('thead th')[+oggi.slice(8) + 1]; if (t && s.scrollWidth > s.clientWidth) s.scrollLeft = Math.max(0, t.offsetLeft - s.clientWidth + 60); }
  },
  saldi() {
    const [a, b] = intervallo(), da = a.slice(0, 8) + '01', Q = new Map(M.map(r => [r.operaio_id + '|' + r.mese, r])), T = {}; prendi(da, fineMese(b)).forEach(r => { const k = r.id + '|' + r.d.slice(0, 8) + '01'; T[k] = (T[k] || 0) + r.o; });
    const corr = oggi.slice(0, 8) + '01', voci = Object.entries(T).map(([k, o]) => { const [id, m] = k.split('|'); return { id: +id, m, o, s: Q.get(k)?.saldato }; }).sort((x, y) => y.m.localeCompare(x.m) || nomi[x.id].localeCompare(nomi[y.id])), manca = voci.filter(v => !v.s && v.m < corr);
    const note = M.filter(r => r.note && scelto(r.operaio_id) && r.mese >= da && r.mese <= b).sort((x, y) => y.mese.localeCompare(x.mese)), av = sync.avvisi || [], mm = m => f(m, { month: 'long', year: 'numeric' });
    V.innerHTML = `<div class="due"><div>${card('⚠️ Mesi senza saldo segnato', 'Mesi passati con ore, dove la colonna “Saldato” è vuota', manca.length ? `<ul class="righe">${manca.map(v => `<li><b>${esc(nomi[v.id])}</b>, ${mm(v.m)}: <span class="manca">${num(v.o)} ore</span></li>`).join('')}</ul>` : '<p class="vuoto">Tutto saldato nel periodo scelto ✓</p>')}${card('✅ Saldi segnati', '', `<details><summary>Vedi ${voci.filter(v => v.s).length} saldi</summary><ul class="righe">${voci.filter(v => v.s).map(v => `<li><b>${esc(nomi[v.id])}</b>, ${mm(v.m)}: ${num(v.o)} ore, saldato ${esc(v.s)}</li>`).join('')}</ul></details>`)}</div>
      <div>${card('📝 Note', '', note.length ? `<ul class="righe">${note.map(r => `<li><b>${esc(nomi[r.operaio_id])}</b>, ${mm(r.mese)}<br>${esc(r.note)}</li>`).join('')}</ul>` : '<p class="vuoto">Nessuna nota nel periodo scelto.</p>')}${av.length ? card('🔎 Da controllare in Excel', '', `<details><summary>Vedi ${av.length} segnalazioni</summary><ul class="righe">${av.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`) : ''}</div></div>`;
  }
};
const vuoto = () => { V.innerHTML = '<section class="card"><p class="vuoto">Nessuna ora per gli operai e il periodo scelti.</p></section>'; };
function scarica(nome, righe) {
  const c = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }, a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + righe.map(r => r.map(c).join(';')).join('\r\n')], { type: 'text/csv' })); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- filtri ---------- */
function solo(id) { S.chi = [id]; ricorda(); mostra(); scrollTo({ top: 0, behavior: 'smooth' }); }
function tocca(id) {
  if (!S.chi) S.chi = [id];                                   // da "tutti" si passa a uno solo
  else S.chi = S.chi.includes(id) ? S.chi.filter(x => x !== id) : [...S.chi, id];
  if (!S.chi.length) S.chi = null; ricorda(); mostra();
}
const inOpera = () => O.filter(o => o.attivo).map(o => o.id);
function filtri(v) {
  const [a, b] = v === 'calendario' ? [S.mese, fineMese(S.mese)] : intervallo(), ci = new Set(prendi(a, b, true).map(r => r.id)), att = inOpera();
  $('#periodo').value = S.p; $('.riga').hidden = v === 'calendario'; document.querySelectorAll('.d').forEach(e => e.hidden = S.p !== 'date'); $('#dal').value = S.dal; $('#al').value = S.al;
  const lista = O.filter(o => ci.has(o.id) || (S.chi && S.chi.includes(o.id))), pos = $('#chips').scrollLeft;
  $('#chips').innerHTML = lista.map(o => `<button data-id="${o.id}" aria-pressed="${!!S.chi && S.chi.includes(o.id)}">${esc(o.nome)}</button>`).join(''); $('#chips').scrollLeft = pos;
  const soloAtt = !!S.chi && S.chi.length === att.length && att.every(x => S.chi.includes(x));
  $('#tutti').className = $('#attivi').className = 'p'; $('#tutti').setAttribute('aria-pressed', !S.chi); $('#attivi').setAttribute('aria-pressed', soloAtt);
  $('#aiuto').textContent = !S.chi ? 'Tocca un nome per vedere solo lui, poi aggiungine altri per confrontarli.' : S.chi.length === 1 ? `Stai vedendo solo ${nomi[S.chi[0]]}. Tocca altri nomi per confrontare.` : `Stai vedendo ${S.chi.length} operai.`;
}
$('#chips').onclick = e => { const b = e.target.closest('button'); if (b) tocca(+b.dataset.id); };
$('#tutti').onclick = () => { S.chi = null; ricorda(); mostra(); };
$('#attivi').onclick = () => { S.chi = inOpera(); ricorda(); mostra(); };
$('#periodo').onchange = e => { if (e.target.value === 'date') [S.dal, S.al] = intervallo(); S.p = e.target.value; S.passo = null; ricorda(); mostra(); };
$('#dal').onchange = $('#al').onchange = e => { if (e.target.value) { S[e.target.id] = e.target.value; S.passo = null; ricorda(); mostra(); } };
$('#nav').onclick = e => { const b = e.target.closest('button'); if (b) { location.hash = b.dataset.v; scrollTo(0, 0); } };

/* ---------- avvio ---------- */
function mostra() {
  if (!O.length) return;
  const v = pagine[location.hash.slice(1)] ? location.hash.slice(1) : 'riepilogo';
  grafici.forEach(g => g.destroy()); grafici = [];
  document.querySelectorAll('#nav button').forEach(b => b.dataset.v === v ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
  filtri(v); pagine[v]();
}
async function carica() {
  const anno = +oggi.slice(0, 4), anni = Array.from({ length: anno - 2022 }, (_, i) => 2023 + i);
  const [o, m, [s], ...g] = await Promise.all([Medei.dbTutto('ore_operai?select=id,nome,attivo', 'attivo.desc,ordine,nome'), Medei.dbTutto('ore_mesi?select=operaio_id,mese,saldato,note,ore_extra', 'mese,operaio_id'), db('ore_sync?select=controllato,errore,avvisi'), ...anni.map(a => Medei.dbTutto(`ore_giornate?select=operaio_id,data,ore&data=gte.${a}-01-01&data=lte.${a}-12-31`, 'data,operaio_id'))]);
  O = o; M = m; sync = s || {}; nomi = Object.fromEntries(O.map(x => [x.id, x.nome]));
  R = g.flat().map(r => ({ id: r.operaio_id, d: r.data, o: +r.ore })); M.forEach(r => { if (+r.ore_extra) R.push({ id: r.operaio_id, d: r.mese, o: +r.ore_extra, x: 1 }); }); R.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  if (S.chi) { S.chi = S.chi.filter(id => nomi[id]); if (!S.chi.length) S.chi = null; }
  $('#letto').textContent = sync.errore ? '⚠️ Excel non letto: ' + sync.errore : 'Excel letto ' + (sync.controllato ? new Date(sync.controllato).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'mai');
  $('#aggiorna').hidden = false; $('#filtri').hidden = false;
  if (!O.length) V.innerHTML = '<section class="card"><p class="vuoto">Non ci sono ancora ore.</p></section>';
}
$('#aggiorna').onclick = async () => { const b = $('#aggiorna'); b.disabled = true; b.textContent = 'Leggo Excel…'; try { await Medei.leggiExcel(); await carica(); mostra(); } catch { $('#letto').textContent = 'Non riesco a collegarmi, riprova.'; } b.disabled = false; b.textContent = '↻ Aggiorna'; };
addEventListener('hashchange', mostra);
carica().then(mostra).catch(() => { $('#letto').textContent = ''; V.innerHTML = '<section class="card"><p class="vuoto">Non riesco a caricare le ore. Controlla la connessione.</p><div class="seg"><button class="tasto" onclick="location.reload()">Riprova</button></div></section>'; });
