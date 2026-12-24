/* Riceve gli avvisi anche ad app chiusa. Non tiene copie delle pagine: l'app si carica sempre aggiornata. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) { /* avviso senza testo */ }
  e.waitUntil(self.registration.showNotification(d.titolo || 'Azienda Medei', {
    body: d.testo || 'Apri l\'app per vedere le novità.', icon: 'icona-192.png', badge: 'icona-avviso.png', lang: 'it',
    data: { apri: d.apri || '' }, ...(d.tag ? { tag: d.tag, renotify: true } : {}) }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const apri = (e.notification.data || {}).apri || '', base = self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async l => {
    const c = l.find(x => x.url.startsWith(base) && x.frameType !== 'nested');
    if (!c) return self.clients.openWindow(base + (apri ? '#' + apri : ''));
    c.postMessage({ apri }); return c.focus();
  }));
});
