/* VERSIONE DI PROVA: nessun accesso. I dati restano solo in questo browser, niente va online.
   Per passare a Supabase con email e password basta rimettere accesso-password.js al posto di questo file. */
(function () {
  const DOVE = 'medei_prova_ore', GH = 'https://luca99m.github.io/';
  const app = (id, gruppo, icona, nome, testo, url) => ({ id, gruppo, icona, nome, testo, url: GH + url });
  const APP = [
    app('presenze', 'Ogni giorno', '👷', 'Ore operai', 'Segna le ore, vedi mesi, totali e saldi', 'Cassaforte_Online/presenze/'),
    app('formaggio', 'Ogni giorno', '🧀', 'Formaggio e negozio', 'Forme in cella frigo, vendite, magazzino', 'azienda2/'),
    app('cassaforte', 'Ogni giorno', '💶', 'Contanti in cassaforte', 'Registra depositi e prelievi, vedi il totale', 'Cassaforte/'),
    app('andamento', 'Ogni giorno', '📈', 'Andamento contanti', 'Come si muovono i contanti nel tempo', 'Cassaforte_Online/'),
    app('conti', 'Ogni giorno', '🏦', 'Conti correnti', 'Saldi e movimenti delle banche', 'Cassaforte_Online/conti.html'),
    app('sito', 'Sito e clienti', '🌐', 'Sito nuovo', 'Versione 6, quella attuale', 'sito-azienda-medei/'),
    app('sito-giugno', 'Sito e clienti', '🕰️', 'Sito di giugno 2026', 'Versione precedente, per confronto', 'website/'),
    app('pecora', 'Sito e clienti', '🐑', 'Pecora Saltellona', 'Il gioco dell\'azienda', 'Pecora-Saltellona---Az.-Medei/')];
  const ALIAS = [['ayoub', 'Aiub'], ['brahim', 'Braim'], ['mjk', 'Lek'], ['brixilda', 'Brixhilda']].map(([scritto, nome]) => ({ scritto, nome }));

  /* o: operai, g: "id|data" -> ore, m: "id|mese" -> saldo e note, s: modifiche */
  const leggi = () => ({ o: [], g: {}, m: {}, s: [], ...JSON.parse(localStorage.getItem(DOVE) || '{}') });
  const scrivi = d => { try { localStorage.setItem(DOVE, JSON.stringify(d)); } catch { throw new Error('il browser non riesce a salvare su questo dispositivo'); } };
  const spezza = k => { const [a, b] = k.split('|'); return [+a, b]; };

  function righe(d, t) {
    if (t === 'pannello_app') return APP;
    if (t === 'ore_alias') return ALIAS;
    if (t === 'ore_operai') return d.o.slice().sort((a, b) => b.attivo - a.attivo || a.ordine - b.ordine || a.nome.localeCompare(b.nome));
    if (t === 'ore_giornate') return Object.entries(d.g).map(([k, ore]) => { const [operaio_id, data] = spezza(k); return { operaio_id, data, ore }; });
    if (t === 'ore_mesi') return Object.entries(d.m).map(([k, v]) => { const [operaio_id, mese] = spezza(k); return { operaio_id, mese, ore_extra: 0, ...v }; });
    if (t === 'ore_storico') return d.s.slice(-200).reverse();
    if (t === 'ore_totali') {
      const T = {}, su = (id, mese, ore) => { const k = id + '|' + mese; (T[k] ||= { operaio_id: id, mese, ore: 0 }).ore += ore; };
      for (const k in d.g) { const [id, g] = spezza(k); su(id, g.slice(0, 8) + '01', d.g[k]); }
      for (const k in d.m) if (d.m[k].ore_extra) su(...spezza(k), d.m[k].ore_extra);
      return Object.values(T);
    }
    throw new Error('tabella sconosciuta: ' + t);
  }
  const nota = (d, operaio_id, data, prima, dopo) => { d.s.push({ operaio_id, data, ore_prima: prima, ore_dopo: dopo, chi: 'Questo dispositivo', quando: new Date().toISOString() }); d.s = d.s.slice(-1000); };

  async function db(percorso, { metodo = 'GET', corpo } = {}) {
    const [t, q = ''] = percorso.split('?'), d = leggi(), filtri = [];
    for (const [c, v] of new URLSearchParams(q)) { const m = /^(eq|gte|lte)\.(.*)$/.exec(v); if (m) filtri.push([c, m[1], m[2]]); }
    const va = r => filtri.every(([c, o, v]) => { const x = String(r[c]); return o === 'eq' ? x === v : o === 'gte' ? x >= v : x <= v; });
    if (metodo === 'GET') return righe(d, t).filter(va);
    const lista = [].concat(corpo ?? []);
    if (t === 'ore_operai' && metodo === 'POST') { let id = Math.max(0, ...d.o.map(o => o.id)); lista.forEach(x => d.o.push({ id: ++id, tariffa: null, attivo: true, ordine: 100, ...x })); }
    else if (t === 'ore_operai') d.o.filter(va).forEach(o => Object.assign(o, corpo));
    else if (t === 'ore_giornate' && metodo === 'POST') lista.forEach(x => { const k = x.operaio_id + '|' + x.data; if (d.g[k] && d.g[k] !== x.ore) nota(d, x.operaio_id, x.data, d.g[k], x.ore); d.g[k] = x.ore; });
    else if (t === 'ore_giornate') righe(d, t).filter(va).forEach(r => { nota(d, r.operaio_id, r.data, r.ore, null); delete d.g[r.operaio_id + '|' + r.data]; });
    else if (t === 'ore_mesi') lista.forEach(({ operaio_id, mese, ...v }) => { const k = operaio_id + '|' + mese; d.m[k] = { ...d.m[k], ...v }; });
    scrivi(d); return null;
  }
  window.Medei = { prova: true, db, dbTutto: p => db(p), entra: (_, pronto) => pronto(), esci() {} };
})();
