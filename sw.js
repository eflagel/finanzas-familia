// Service worker: permite instalar la app y usarla sin conexión.
// Estrategia: red primero (así las actualizaciones llegan solas) y, si no hay red, copia guardada.
const VERSION = 'ff-1.3.0';
const ARCHIVOS = [
  'index.html', 'config.js', 'manifest.webmanifest', 'css/app.css', 'lib/chart.umd.min.js',
  'js/main.js', 'js/util.js', 'js/merge.js', 'js/recurrencia.js', 'js/pendientes.js', 'js/calc.js', 'js/mayor.js', 'js/seed.js', 'js/store.js', 'js/ui.js', 'js/nav.js', 'js/nube.js', 'js/nube-auth.js', 'js/nube-graph.js', 'js/exportar.js', 'js/graficos.js', 'js/cotizaciones.js', 'js/calculo.js', 'js/calcui.js', 'js/textos.js',
  'js/vistas/inicio.js', 'js/vistas/movimientos.js', 'js/vistas/pendientes.js', 'js/vistas/vencimientos.js', 'js/vistas/mayor.js', 'js/vistas/formmov.js', 'js/vistas/maestros.js', 'js/vistas/plan.js',
  'js/vistas/reportes.js', 'js/vistas/presupuesto.js', 'js/vistas/cambio.js', 'js/vistas/ajustes.js', 'js/vistas/bienvenida.js', 'js/vistas/mas.js', 'js/vistas/conexion.js', 'js/vistas/respaldos.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(ARCHIVOS.map(a => c.add(a).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'saltar-espera') self.skipWaiting(); });

const conTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;           // Microsoft (login y Graph) nunca pasan por acá
  e.respondWith((async () => {
    const nav = r.mode === 'navigate';
    try {
      const net = await conTimeout(fetch(r), 6000);
      if (net.ok && !nav) { const c = await caches.open(VERSION); c.put(r, net.clone()); }
      return net;
    } catch {
      const c = await caches.open(VERSION);
      const hit = nav ? await c.match('index.html') : await c.match(r, { ignoreSearch: true });
      return hit || Response.error();
    }
  })());
});
