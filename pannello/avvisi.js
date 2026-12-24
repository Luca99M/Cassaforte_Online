/* Pagina "Avvisi": attiva le notifiche su questo telefono e sceglie quali ricevere. Il calcolo e l'invio li fa la funzione "avvisi" su Supabase. */
const Avvisi = (() => {
  const box = document.getElementById('avvisi'), CH = 'medei_avvisi', $ = s => box.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const chiama = (azione, altro = {}) => Medei.funzione('avvisi', { azione, ...altro });
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installata = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const puo = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const VOCI = [['cassaforte', 'Cassaforte', 'Versamenti, prelievi e controlli'], ['soldi', 'Soldi tolti dalla cassa del negozio', ''], ['consegne', 'Consegne ai clienti', 'Conad, Vescia, Ulivo e gli altri'],
    ['cella', 'Forme messe in cella frigo', ''], ['banca', 'Movimenti in banca', 'Arrivano tre volte al giorno, in un avviso solo']];
  let scelte = { riepilogo: true, ora: 21, vendite: 100, cassaforte: true, soldi: true, consegne: true, cella: true, banca: true };
  let attivo = false, reg = null, invito = null, disegnata = false, codaSalva = Promise.resolve();
  const memoria = v => { try { if (v === undefined) return JSON.parse(localStorage.getItem(CH)); v ? localStorage.setItem(CH, JSON.stringify(v)) : localStorage.removeItem(CH); } catch (e) { return null; } };
  const byte = s => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); invito = e; if (disegnata) disegna(); });
  addEventListener('appinstalled', () => { invito = null; if (disegnata) disegna(); });

  async function iscrivi() {
    const { chiave } = await chiama('chiave');
    let s = await reg.pushManager.getSubscription();
    if (s && s.options.applicationServerKey && String(new Uint8Array(s.options.applicationServerKey)) !== String(byte(chiave))) { await s.unsubscribe(); s = null; }
    return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: byte(chiave) });
  }
  async function salva() {
    const j = (await iscrivi()).toJSON();
    const r = await chiama('salva', { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, scelte });
    scelte = r.scelte; attivo = true; memoria(scelte);
  }
  /* All'apertura dell'app: se gli avvisi erano attivi ma il telefono ha perso il collegamento, lo rifà da solo */
  const avvio = (async () => {
    if (!puo) return;
    try {
      reg = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
      const ricordo = memoria(), s = await reg.pushManager.getSubscription();
      if (Notification.permission !== 'granted') return;
      const r = s ? await chiama('stato', { endpoint: s.endpoint }) : { attivo: false };
      if (r.attivo) { attivo = true; scelte = r.scelte; memoria(scelte); }
      else if (ricordo) { scelte = { ...scelte, ...ricordo }; await salva(); }
    } catch (e) { console.warn('avvisi', e); }
  })();

  const dire = (t, male) => { const p = $('#av-esito'); if (p) { p.textContent = t; p.className = male ? 'errore' : 'nota'; } };
  function installa() {
    if (installata()) return '';
    if (ios) return `<div class="riquadro"><h3>Prima installa l'app</h3><p>Su iPhone gli avvisi arrivano solo se l'app è nella schermata Home:</p><ol><li>Apri questa pagina con Safari.</li><li>Tocca Condividi, poi “Aggiungi alla schermata Home”.</li><li>Apri l'app dalla nuova icona, torna qui e tocca “Attiva gli avvisi”.</li></ol></div>`;
    return `<div class="riquadro"><h3>Installa l'app</h3>${invito ? '<p>Così la apri dalla sua icona, come le altre app.</p><button class="piano" id="av-installa">Installa l\'app</button>' : '<p>Dal menu del browser (⋮) scegli “Installa app” o “Aggiungi a schermata Home”. Se l\'hai già installata, aprila dalla sua icona.</p>'}</div>`;
  }
  function disegna() {
    disegnata = true;
    const negato = puo && Notification.permission === 'denied', riga = (id, nome, sotto, comando) => `<label class="riga" for="av-${id}"><span><b>${nome}</b>${sotto ? `<small>${sotto}</small>` : ''}</span>${comando}</label>`;
    const spunta = id => `<input type="checkbox" role="switch" id="av-${id}" data-k="${id}" ${scelte[id] ? 'checked' : ''}>`;
    const opz = (l, v) => l.map(([a, t]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${t}</option>`).join('');
    const soglie = [['no', 'Nessuna'], [200, 'Da 200 € in su'], [100, 'Da 100 € in su'], [50, 'Da 50 € in su'], [0, 'Tutte']];
    box.innerHTML = `<div class="dentro stretto"><h2>Avvisi</h2>
      <p class="nota">${attivo ? 'Attivi su questo dispositivo.' : 'Il riepilogo della giornata e le operazioni importanti, direttamente sul telefono.'}</p>
      ${installa()}
      ${attivo ? `
      <h3>A fine giornata</h3>
      <div class="riquadro righe">${riga('riepilogo', 'Riepilogo', 'Vendite del negozio, ore degli operai, cassaforte, banca', spunta('riepilogo'))}
      ${scelte.riepilogo ? riga('ora', 'A che ora', '', `<select id="av-ora">${opz([17, 18, 19, 20, 21, 22, 23].map(o => [o, o + ':00']), scelte.ora)}</select>`) : ''}</div>
      <h3>Durante la giornata</h3>
      <div class="riquadro righe">${riga('vendite', 'Vendite al negozio', '', `<select id="av-vendite">${opz(soglie, scelte.vendite === null ? 'no' : scelte.vendite)}</select>`)}
      ${VOCI.map(([k, n, s]) => riga(k, n, s, spunta(k))).join('')}</div>
      <p class="nota">Le operazioni del negozio arrivano con 10 o 15 minuti di ritardo: è il tempo con cui il PC del negozio invia i dati.</p>
      <div class="bottoni"><button class="piano" id="av-prova">Manda un avviso di prova</button><button class="vuoto" id="av-spegni">Disattiva gli avvisi</button></div>`
      : negato ? '<div class="riquadro"><h3>Notifiche bloccate</h3><p>Hai bloccato le notifiche per questo sito. Riattivale nelle impostazioni del telefono, alla voce notifiche di questa app o del browser, poi riapri questa pagina.</p></div>'
      : puo ? '<button class="piano grande" id="av-attiva">Attiva gli avvisi</button>' : ios && !installata() ? '' : '<div class="riquadro"><p>Questo browser non riceve notifiche. Apri la pagina con Chrome o, su iPhone, con Safari.</p></div>'}
      <p id="av-esito" class="nota" role="status"></p>
      <h3>Oggi, fino a adesso</h3><div class="riquadro" id="av-oggi"><p class="nota">Sto calcolando…</p></div></div>`;
    if (ultimoOggi) scriviOggi();
  }
  let ultimoOggi = null;
  function scriviOggi() { const o = $('#av-oggi'); if (o) o.innerHTML = `<b>${esc(ultimoOggi.titolo)}</b><ul>${ultimoOggi.righe.map(r => { const i = r.indexOf(':'); return `<li><b>${esc(r.slice(0, i))}</b>${esc(r.slice(i))}</li>`; }).join('')}</ul>`; }
  async function oggi() {
    try { ultimoOggi = await chiama('oggi'); scriviOggi(); }
    catch (e) { const o = $('#av-oggi'); if (o && !ultimoOggi) o.innerHTML = '<p class="errore">Non riesco a leggere i dati di oggi. Controlla la connessione e riapri la pagina.</p>'; }
  }
  box.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    b.disabled = true;
    try {
      if (b.id === 'av-installa') { invito.prompt(); await invito.userChoice; invito = null; disegna(); }
      if (b.id === 'av-attiva') {
        if (await Notification.requestPermission() !== 'granted') { disegna(); return Notification.permission === 'denied' || dire('Per ricevere gli avvisi devi toccare “Consenti”.', true); }
        dire('Sto attivando…'); await salva(); disegna(); dire('Avvisi attivi.');
      }
      if (b.id === 'av-spegni') {
        const s = await reg.pushManager.getSubscription(); if (s) { await chiama('togli', { endpoint: s.endpoint }); await s.unsubscribe(); }
        attivo = false; memoria(null); disegna(); dire('Avvisi disattivati su questo dispositivo.');
      }
      if (b.id === 'av-prova') {
        dire('Sto preparando il riepilogo…'); const s = await iscrivi(), r = await chiama('prova', { endpoint: s.endpoint });
        if (r.esito !== 'inviato') throw new Error(r.esito);
        dire('Inviato: arriva tra qualche secondo.');
      }
    } catch (x) { console.warn(x); dire('Non è riuscito. Controlla la connessione e riprova.', true); }
    finally { b.disabled = false; }
  });
  box.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.k) scelte[t.dataset.k] = t.checked; else if (t.id === 'av-ora') scelte.ora = +t.value; else if (t.id === 'av-vendite') scelte.vendite = t.value === 'no' ? null : +t.value;
    const mie = { ...scelte };
    if (t.id === 'av-riepilogo') { disegna(); $('#av-riepilogo').focus(); }
    codaSalva = codaSalva.then(async () => { scelte = mie; await salva(); dire('Salvato.'); }).catch(() => dire('Non salvato. Controlla la connessione e riprova.', true));
  });
  return { apri: async () => { disegna(); oggi(); await avvio; disegna(); } };
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && 'apri' in e.data) { const h = e.data.apri ? '#' + e.data.apri : ''; if (location.hash === h) dispatchEvent(new Event('hashchange')); else location.hash = h; } });
