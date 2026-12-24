/* Legge PRESENZE.xlsx nel browser: il file non viene caricato da nessuna parte. */
(function () {
  const MESI = ['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];

  async function apriZip(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), td = new TextDecoder();
    let i = buf.byteLength - 22;
    while (i >= 0 && v.getUint32(i, true) !== 0x06054b50) i--;
    if (i < 0) throw new Error('Il file non è un Excel .xlsx valido.');
    const n = v.getUint16(i + 10, true); let p = v.getUint32(i + 16, true); const voci = {};
    for (let k = 0; k < n; k++) {
      const m = v.getUint16(p + 10, true), c = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true), o = v.getUint32(p + 42, true);
      voci[td.decode(u.subarray(p + 46, p + 46 + ln))] = { m, c, o }; p += 46 + ln + le + lc;
    }
    return async nome => {
      const e = voci[nome]; if (!e) return null;
      const da = e.o + 30 + v.getUint16(e.o + 26, true) + v.getUint16(e.o + 28, true), dati = u.subarray(da, da + e.c);
      if (e.m === 0) return td.decode(dati);
      return new Response(new Blob([dati]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    };
  }
  const xml = t => new DOMParser().parseFromString(t, 'application/xml');
  const tag = (n, t) => [...n.getElementsByTagNameNS('*', t)];
  const col = r => { let n = 0; for (const c of r.match(/^[A-Z]+/)[0]) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };

  async function fogli(buf) {
    const leggi = await apriZip(buf);
    const wb = xml(await leggi('xl/workbook.xml')), rel = {};
    tag(xml(await leggi('xl/_rels/workbook.xml.rels')), 'Relationship').forEach(r => rel[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/'));
    const st = await leggi('xl/sharedStrings.xml');
    const testi = st ? tag(xml(st), 'si').map(s => tag(s, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('')) : [];
    const out = {};
    for (const s of tag(wb, 'sheet')) {
      const nome = s.getAttribute('name').trim();
      if (!/^20\d\d$/.test(nome)) continue;
      const d = xml(await leggi(rel[s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')]));
      out[nome] = tag(d, 'row').map(r => {
        const riga = []; riga.n = +r.getAttribute('r');
        tag(r, 'c').forEach(c => {
          const v = tag(c, 'v')[0], t = c.getAttribute('t'); let x = null;
          if (t === 'inlineStr') x = tag(c, 't').map(y => y.textContent).join('');
          else if (v) x = t === 's' ? testi[+v.textContent] : (t === 'str' || t === 'e' || t === 'd') ? v.textContent : +v.textContent;
          riga[col(c.getAttribute('r'))] = x;
        });
        return riga;
      });
    }
    return out;
  }
  const testo = v => {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return v > 40000 && v < 60000 ? new Date(Math.round((v - 25569) * 864e5)).toLocaleDateString('it-IT', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }) : String(v).replace('.', ',');
    return String(v).replace(/\s+/g, ' ').trim() || null;
  };

  /* Trasforma i fogli 2023, 2024... in giornate, mesi e avvisi. alias: {scritto: nome giusto} */
  window.leggiPresenze = async function (buf, alias) {
    const F = await fogli(buf), giorni = new Map(), mesi = new Map(), avvisi = [], ordine = new Map();
    if (!Object.keys(F).length) throw new Error('Non trovo i fogli con l\'anno (2023, 2024, ...).');
    for (const anno of Object.keys(F).sort()) {
      let m = 0, visti = new Set(), salta = false, pos = 0;
      for (const r of F[anno]) {
        const a = testo(r[0]), k = (a || '').toLowerCase();
        if (MESI.includes(k)) {
          m = MESI.indexOf(k) + 1; pos = 0;
          salta = m === 1 && visti.has(12);            // gennaio dell'anno dopo: c'e' nel suo foglio
          if (visti.has(m) && !salta) avvisi.push(`${k} ${anno} compare due volte: uso l'ultimo blocco`);
          visti.add(m); continue;
        }
        if (!a || !m || salta || k.startsWith('anno')) continue;
        const nome = alias[k] || k[0].toUpperCase() + k.slice(1), mm = String(m).padStart(2, '0'), fine = new Date(Date.UTC(+anno, m, 0)).getUTCDate();
        const qui = `${nome}, ${k === nome.toLowerCase() ? '' : 'scritto "' + a + '", '}${MESI[m - 1]} ${anno}`;
        let somma = 0, extra = 0, n = 0;
        for (let g = 1; g <= 31; g++) {
          const v = r[g];
          if (v === null || v === undefined || v === 0 || (typeof v === 'string' && !v.trim())) continue;
          if (typeof v !== 'number') { if (!/^[x,.]$/i.test(v.trim())) avvisi.push(`${qui}, giorno ${g}: c'è il testo "${v.trim()}", non importato`); continue; }
          if (g > fine || v > 24 || v < 0) { extra += v; avvisi.push(`${qui}: ${testo(v)} ore ${g > fine ? 'al giorno ' + g + ', che non esiste' : 'in un solo giorno'}, tenute come ore senza giorno`); continue; }
          if (v > 14) avvisi.push(`${qui}, giorno ${g}: ${testo(v)} ore, da controllare`);
          giorni.set(`${nome}|${anno}-${mm}-${String(g).padStart(2, '0')}`, v); somma += v; n++;
        }
        const t = r[32];
        if (typeof t === 'number' && Math.abs(t - somma - extra) > 0.01) {
          if (!n && !extra) { extra = t; avvisi.push(`${qui}: solo il totale (${testo(t)} ore), tenuto come ore senza giorno`); }
          else avvisi.push(`${qui}: nel foglio il totale è ${testo(t)}, ma i giorni sommano ${testo(somma + extra)}`);
        }
        const km = `${nome}|${anno}-${mm}-01`, prima = mesi.get(km) || {};
        const sal = testo(r[33]), nota = r.slice(34).map(testo).filter(Boolean).join(' · ') || null;
        mesi.set(km, { saldato: sal || prima.saldato || null, note: nota || prima.note || null, ore_extra: extra });
        ordine.set(nome, { pos: ++pos, mese: `${anno}-${mm}`, ultimo: n ? `${anno}-${mm}` : (ordine.get(nome) || {}).ultimo || '' });
      }
    }
    for (const [k, v] of mesi) if (!v.saldato && !v.note && !v.ore_extra) mesi.delete(k);
    return { giorni, mesi, avvisi, ordine };
  };
})();
