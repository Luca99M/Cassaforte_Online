/* Accesso con link personale: .../pannello/#chiave=XXXX
   Si apre una volta e il dispositivo se lo ricorda. La chiave non va mai scritta in questo codice:
   il database ne conserva solo l'impronta (tabella accessi_link) e senza non mostra nulla. */
(function () {
  const URL_DB = 'https://dwjoqezrywszsqzdzxge.supabase.co';
  const PUBBLICA = 'sb_publishable_QzpQjzzCGrkukTI81VkPWQ_tOQHs0wA';
  const DOVE = 'medei_chiave';
  let chiave = null;
  try { chiave = localStorage.getItem(DOVE); } catch {}
  const tieni = k => { chiave = k; try { k ? localStorage.setItem(DOVE, k) : localStorage.removeItem(DOVE); } catch {} };
  const trova = t => (/(?:^|chiave=)([\w-]{20,})\s*$/.exec(t.trim()) || [])[1];

  async function db(percorso, { metodo = 'GET', corpo, prefer } = {}) {
    const r = await fetch(URL_DB + '/rest/v1/' + percorso, { method: metodo,
      headers: { apikey: PUBBLICA, 'x-chiave': chiave || '', 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || 'Errore ' + r.status);
    const t = await r.text(); return t ? JSON.parse(t) : null;
  }
  /* Legge anche oltre il limite di 1000 righe. "ordine" serve a non saltarne. */
  async function dbTutto(percorso, ordine) {
    const out = [];
    for (let da = 0; ; da += 1000) {
      const p = await db(`${percorso}${percorso.includes('?') ? '&' : '?'}order=${ordine}&limit=1000&offset=${da}`);
      out.push(...p); if (p.length < 1000) return out;
    }
  }
  const valida = async () => (await db('pannello_app?select=id&limit=1')).length > 0;

  function chiedi(dove, pronto, testo) {
    dove.innerHTML = `<form class="accesso"><h1>Azienda Medei</h1><p>Apri questa pagina dal tuo link personale, oppure incollalo qui. Serve una volta sola.</p>
      <label for="ac-l">Link personale</label><input id="ac-l" autocomplete="off" autocapitalize="off" spellcheck="false" required><button>Apri</button><p class="errore" role="alert"></p></form>`;
    const f = dove.querySelector('form'), err = f.querySelector('.errore'), b = f.querySelector('button');
    err.textContent = testo || '';
    f.onsubmit = e => { e.preventDefault(); const k = trova(f.querySelector('input').value);
      if (!k) { err.textContent = 'Questo link non è completo.'; return; } b.disabled = true; tieni(k); entra(dove, pronto); };
  }
  async function entra(dove, pronto) {
    const h = /^#chiave=([\w-]{20,})$/.exec(location.hash);
    if (h) { tieni(h[1]); history.replaceState(null, '', location.pathname); }   // toglie la chiave dall'indirizzo
    if (!chiave) return chiedi(dove, pronto);
    try { if (!await valida()) { tieni(null); return chiedi(dove, pronto, 'Questo link non è valido o è stato cambiato.'); } }
    catch { /* senza connessione: la pagina mostra il suo avviso */ }
    dove.innerHTML = ''; pronto();
  }
  window.Medei = { db, dbTutto, entra };
})();
