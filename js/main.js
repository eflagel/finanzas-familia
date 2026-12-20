// main.js — arranque: datos locales, menú, regreso desde Microsoft, botón "atrás" e instalación.
import { S, iniciar as iniciarDatos, inicializada, yo, onCambio, guardarAjustes } from './store.js';
import * as N from './nube.js';
import { NAV, ir, pintar } from './nav.js';
import { ico, acciones, toast, $ } from './ui.js';
import './calcui.js';
import './vistas/inicio.js';
import './vistas/movimientos.js';
import './vistas/pendientes.js';
import './vistas/reportes.js';
import './vistas/presupuesto.js';
import './vistas/cambio.js';
import './vistas/plan.js';
import './vistas/maestros.js';
import './vistas/mas.js';
import './vistas/ajustes.js';
import './vistas/importar.js';
import { abrirFormMov } from './vistas/formmov.js';
import { autoCotizaciones } from './vistas/cambio.js';
import { iniciarVencimientos, habilitarVencimientos } from './vistas/vencimientos.js';
import { mostrarBienvenida, ocultarBienvenida, cuandoTermine } from './vistas/bienvenida.js';
import { elegirYo, procesarVuelta } from './vistas/conexion.js';

const GRUPOS = [
  [['inicio', 'Inicio', 'inicio'], ['movimientos', 'Movimientos', 'lista'], ['pendientes', 'Pendientes', 'reloj'], ['reportes', 'Reportes', 'grafico'], ['presupuesto', 'Presupuesto', 'meta']],
  [['plan', 'Plan de cuentas', 'libro'], ['cambio', 'Tipos de cambio', 'divisa'], ['proveedores', 'Proveedores', 'tienda'], ['beneficiarios', 'Beneficiarios', 'usuario'], ['miembros', 'Miembros', 'usuarios']],
  [['ajustes', 'Ajustes', 'ajustes']],
];
const TABS = [['inicio', 'Inicio', 'inicio'], ['movimientos', 'Movimientos', 'lista'], ['reportes', 'Reportes', 'grafico'], ['mas', 'Más', 'mas']];
const boton = ([v, t, i], tab) => `<button data-act="nav" data-ir="${v}"${tab ? ` data-tab="${v}"` : ''}>${ico(i, tab ? 22 : 20)}<span>${t}</span></button>`;

function armarMenus() {
  $('#side').innerHTML = `<div class="marca"><img src="icons/icon-192.png" alt=""><span>Finanzas</span></div>`
    + GRUPOS.map(g => g.map(b => boton(b, false)).join('')).join('<div class="sep"></div>');
  $('#tabbar').innerHTML = TABS.map(b => boton(b, true)).join('');
}

// ---------- Indicador de sincronización ----------
function pintarChip() {
  const c = $('#chip-sync'); if (!c) return;
  const e = N.etiqueta();
  c.className = `sync ${e.clase}`;
  c.innerHTML = `${ico(e.icono, 15).replace('class="ico"', `class="ico${e.clase === 'sync' ? ' spin' : ''}"`)}<span>${e.texto}</span>`;
  c.title = N.estado.msg || '';
}

// ---------- Repintado cuando cambian los datos ----------
let rp = 0, diferido = false;
const escribiendo = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !!a.closest('#vista'); };
function repintar() {
  if (rp) return;
  rp = requestAnimationFrame(() => { rp = 0; pintarChip(); if (!$('#app').hidden && S.db) pintar(); });
}
onCambio(origen => {
  pintarChip();
  if (origen === 'sync' && escribiendo()) { diferido = true; return; }   // no interrumpir a quien está escribiendo
  repintar();
});
document.addEventListener('focusout', () => { if (diferido) setTimeout(() => { if (!escribiendo()) { diferido = false; repintar(); } }, 120); });
N.onEstado(pintarChip);
setInterval(pintarChip, 30e3);

// ---------- Botón "atrás" ----------
let ultAtras = 0;
function armarHistorial() {
  history.replaceState({ raiz: true }, '', location.href);
  history.pushState({ app: true }, '', location.href);
}
window.addEventListener('ff-atras', () => {
  if (NAV.actual && NAV.actual !== 'inicio' && !$('#app').hidden) { ir('inicio'); history.pushState({ app: true }, '', location.href); return; }
  if (Date.now() - ultAtras < 2500) { history.back(); return; }          // segunda vez seguida: salir
  ultAtras = Date.now(); toast('Toca «atrás» otra vez para salir'); history.pushState({ app: true }, '', location.href);
});

// ---------- Acciones generales ----------
acciones({
  nav: el => ir(el.dataset.ir),
  'sync-chip': async () => {
    const f = N.estado.fase;
    if (!S.aj.ref || f === 'error') return ir('ajustes');
    if (f === 'reauth') return N.auth.iniciarSesion({ vuelta: { accion: 'sync' } });
    const r = await N.sincronizar({ forzar: true });
    toast(r?.ok ? 'Sincronizado' : r?.motivo === 'offline' ? 'Sin conexión: se sincronizará cuando vuelva' : 'No se pudo sincronizar', r?.ok ? 'ok' : 'err');
  },
  instalar: async () => {
    const e = S.instalar; if (!e) return;
    e.prompt(); const r = await e.userChoice; S.instalar = null;
    toast(r.outcome === 'accepted' ? 'Instalando la app…' : 'Puedes instalarla después desde Ajustes'); repintar();
  },
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.instalar = e; repintar(); });
window.addEventListener('appinstalled', () => { S.instalar = null; toast('App instalada'); repintar(); });

// ---------- Mostrar la pantalla correspondiente ----------
let appMostrada = false;
// La invitación se recuerda hasta que la persona se una (o la descarte): así no se pierde si instala la app antes de entrar.
const invPendiente = () => { const p = S.aj.invPend; return p && Date.now() - p.t < 14 * 864e5 ? p.v : null; };
function mostrar(inv) {
  if (!inicializada()) { const i = inv || invPendiente(); mostrarBienvenida(i ? { paso: 'invitado', inv: i } : {}); return false; }
  if (S.aj.invPend) guardarAjustes({ invPend: null }, true);
  ocultarBienvenida(); $('#app').hidden = false;
  if (!appMostrada) { appMostrada = true; ir('inicio'); } else pintar();
  pintarChip();
  return true;
}
// Primera sincronización y, cuando termina (o pasados unos segundos), la revisión de los débitos directos que vencieron:
// así un dispositivo no registra solo lo que otro ya registró y todavía no le llegó.
function arrancarNube() {
  const espera = new Promise(r => setTimeout(r, 12000));
  Promise.race([N.arrancar().catch(() => {}), espera]).then(habilitarVencimientos);
  setTimeout(autoCotizaciones, 8000);
}
async function despuesDeConfigurar() {
  if (!mostrar()) return;
  if (!yo()) await elegirYo();
  arrancarNube();
}
cuandoTermine(despuesDeConfigurar);

async function arrancar() {
  await iniciarDatos();
  armarMenus();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Sin modo sin conexión:', e));
  N.iniciar();
  const retorno = await N.auth.procesarRetorno();        // ¿venimos de iniciar sesión en Microsoft?
  const q = new URLSearchParams(location.search);
  const inv = q.has('inv') ? N.leerInvitacion(q.get('inv')) : null;
  const nuevo = q.get('nuevo');
  if (q.has('inv') || q.has('nuevo')) history.replaceState(null, '', N.auth.urlApp());   // que el enlace secreto no quede en la barra
  armarHistorial();
  if (inv?.c && !N.auth.clientId()) guardarAjustes({ clientId: inv.c }, true);
  if (inv && !inicializada()) guardarAjustes({ invPend: { v: inv, t: Date.now() } }, true);
  mostrar(inicializada() ? null : inv);
  if (retorno) await procesarVuelta(retorno);
  if (!mostrar(inicializada() ? null : inv)) return;
  if (!yo()) await elegirYo();
  arrancarNube();
  if (nuevo === 'G' || nuevo === 'I') abrirFormMov({ tipo: nuevo });
}
iniciarVencimientos();
window.addEventListener('error', e => console.error('Error:', e.message));
arrancar().catch(e => { console.error(e); document.body.insertAdjacentHTML('afterbegin', `<p style="padding:20px;font:16px system-ui;color:#991b1b">No se pudo iniciar la aplicación: ${String(e.message || e).replace(/[<>&]/g, '')}</p>`); });
