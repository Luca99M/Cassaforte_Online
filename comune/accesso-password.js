/* Accesso con email e password, condiviso da tutte le pagine del pannello.
   La chiave qui sotto e' quella pubblica: senza accesso non legge nulla di queste tabelle. */
(function () {
  const URL_DB = 'https://dwjoqezrywszsqzdzxge.supabase.co';
  const CHIAVE = 'sb_publishable_QzpQjzzCGrkukTI81VkPWQ_tOQHs0wA';
  const DOVE = 'medei_accesso';
  const leggi = () => { try { return JSON.parse(localStorage.getItem(DOVE)); } catch { return null; } };
  const scrivi = s => { try { s ? localStorage.setItem(DOVE, JSON.stringify(s)) : localStorage.removeItem(DOVE); } catch {} memoria = s; };
  let memoria = leggi();

  async function auth(percorso, corpo, token) {
    const r = await fetch(URL_DB + '/auth/v1/' + percorso, { method: 'POST',
      headers: { apikey: CHIAVE, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error_code || j.msg || 'errore'); e.stato = r.status; throw e; }
    return j;
  }
  const tieni = j => scrivi({ token: j.access_token, rinnovo: j.refresh_token, scade: Date.now() + j.expires_in * 1000, email: j.user.email });
  const conBlocco = f => navigator.locks ? navigator.locks.request('medei_rinnovo', f) : f();

  async function token(forza) {
    let s = leggi() || memoria;
    if (!s) throw new Error('fuori');
    if (!forza && s.scade - Date.now() > 60000) return s.token;
    const vecchio = s.token;
    return conBlocco(async () => {
      s = leggi() || memoria;
      if (s && s.token !== vecchio) return s.token;      // rinnovato da un'altra pagina
      try { tieni(await auth('token?grant_type=refresh_token', { refresh_token: s.rinnovo })); }
      catch (e) { if (e.stato >= 400 && e.stato < 500) { scrivi(null); location.reload(); } throw e; }
      return memoria.token;
    });
  }

  async function db(percorso, { metodo = 'GET', corpo, prefer } = {}, riprova = true) {
    const r = await fetch(URL_DB + '/rest/v1/' + percorso, { method: metodo,
      headers: { apikey: CHIAVE, Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    if (r.status === 401 && riprova) { await token(true); return db(percorso, { metodo, corpo, prefer }, false); }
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

  /* Chiama una funzione su Supabase */
  async function funzione(nome, corpo) {
    const r = await fetch(URL_DB + '/functions/v1/' + nome, { method: 'POST', headers: { apikey: CHIAVE, Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.errore || 'Errore ' + r.status);
    return j;
  }

  function chiedi(contenitore, pronto) {
    contenitore.innerHTML = `<form class="accesso"><h1>Azienda Medei</h1><p>Entra con la tua email e la tua password.</p>
      <label for="ac-e">Email</label><input id="ac-e" type="email" autocomplete="username" required>
      <label for="ac-p">Password</label><input id="ac-p" type="password" autocomplete="current-password" required>
      <button>Entra</button><p class="errore" role="alert"></p></form>`;
    const f = contenitore.querySelector('form'), err = f.querySelector('.errore'), b = f.querySelector('button');
    f.onsubmit = async e => {
      e.preventDefault(); err.textContent = ''; b.disabled = true;
      try {
        tieni(await auth('token?grant_type=password', { email: f.querySelector('#ac-e').value.trim(), password: f.querySelector('#ac-p').value }));
        contenitore.innerHTML = ''; pronto();
      } catch (x) {
        err.textContent = x.stato === 400 ? 'Email o password non corrette.' : x.stato === 429 ? 'Troppi tentativi: aspetta qualche minuto.' : 'Non riesco a collegarmi. Controlla la connessione e riprova.';
        b.disabled = false;
      }
    };
  }
  window.Medei = {
    db, dbTutto, funzione,
    email: () => (leggi() || memoria || {}).email,
    entra: (contenitore, pronto) => (leggi() || memoria) ? pronto() : chiedi(contenitore, pronto),
    esci: async () => { const s = leggi() || memoria; if (s) await auth('logout?scope=local', {}, s.token).catch(() => {}); scrivi(null); location.reload(); }
  };
})();
