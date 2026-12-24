/* PROVA SENZA PASSWORD: chi ha l'indirizzo legge e modifica le ore.
   Per rimettere email e password: usare accesso-password.js al posto di questo file e, su Supabase,
   riportare privato.autorizzato() a "select privato.chi() is not null". */
(function () {
  const URL_DB = 'https://dwjoqezrywszsqzdzxge.supabase.co';
  const PUBBLICA = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR3am9xZXpyeXdzenNxemR6eGdlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAzNjA2NTQsImV4cCI6MjA5NTkzNjY1NH0.cRwNsJHZbZK_96Vg7qa5i2q5lRvnMIqite-LUt3zUlE';
  const testata = { apikey: PUBBLICA, Authorization: 'Bearer ' + PUBBLICA, 'Content-Type': 'application/json' };
  async function db(percorso, { metodo = 'GET', corpo, prefer } = {}) {
    const r = await fetch(URL_DB + '/rest/v1/' + percorso, { method: metodo, headers: { ...testata, ...(prefer ? { Prefer: prefer } : {}) },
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
  /* Chiama una funzione su Supabase */
  async function funzione(nome, corpo) {
    const r = await fetch(URL_DB + '/functions/v1/' + nome, { method: 'POST', headers: testata, body: JSON.stringify(corpo || {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.errore || 'Errore ' + r.status);
    return j;
  }
  /* Chiede a Supabase di rileggere PRESENZE.xlsx da Google Drive */
  async function leggiExcel() {
    const r = await fetch(URL_DB + '/functions/v1/ore-sync', { method: 'POST', headers: testata, body: '{}' });
    if (!r.ok) throw new Error('Errore ' + r.status);
    return r.json();
  }
  window.Medei = { db, dbTutto, leggiExcel, funzione, entra: (_, pronto) => pronto(), esci() {} };
})();
