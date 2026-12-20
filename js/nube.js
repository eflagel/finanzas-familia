// nube.js — la base compartida en OneDrive: crear, unirse, sincronizar, respaldar e invitar.
// Idea central: cada dispositivo guarda todo localmente y funciona sin conexión. Al sincronizar se baja el archivo
// de OneDrive, se fusiona registro por registro (gana la modificación más reciente) y se vuelve a subir si hace falta.
import { S, guardarAjustes, aplicarDoc, modificarConfig, config, onCambio, guardarInstantanea, leerInstantanea } from './store.js';
import { mezclar, mismoContenido, validar, normalizar, restaurarComo, compactar } from './merge.js';
import { b64uEnc, b64uDec, stamp, ahora } from './util.js';
import { aplicarCambios, aplicarImportacion } from './cambios.js';
import * as A from './nube-auth.js';
import * as G from './nube-graph.js';

export const auth = A;
const cfg = () => window.FF_CONFIG || {};
export const carpetaNombre = () => cfg().carpeta || 'FinanzasFamilia';
export const archivoNombre = () => cfg().archivo || 'finanzas.json';
const PAT_RESP = /^finanzas-\d{8}-\d{6}.*\.json$/i;
const MANTENER = 15;

// ---------- Estado visible ----------
export const estado = { fase: 'local', msg: '' };
const oyentes = new Set();
export const onEstado = fn => { oyentes.add(fn); return () => oyentes.delete(fn); };
function fijar(fase, msg = '') {
  estado.fase = fase; estado.msg = msg;
  oyentes.forEach(f => { try { f(estado); } catch (e) { console.error(e); } });
}
export const conectada = () => !!S.aj.ref;
export function etiqueta() {
  if (!S.aj.ref) return { clase: 'local', icono: 'nubeOff', texto: 'Solo local' };
  switch (estado.fase) {
    case 'sync': return { clase: 'sync', icono: 'refrescar', texto: 'Sincronizando' };
    case 'offline': return { clase: 'off', icono: 'nubeOff', texto: S.aj.sucio ? 'Sin conexión · pendiente' : 'Sin conexión' };
    case 'reauth': return { clase: 'err', icono: 'alerta', texto: 'Reconectar' };
    case 'error': return { clase: 'err', icono: 'alerta', texto: 'Revisar' };
    default: return S.aj.sucio ? { clase: 'pend', icono: 'subir', texto: 'Pendiente' } : { clase: 'ok', icono: 'nube', texto: 'Al día' };
  }
}

// ---------- Sesión ----------
// Devuelve true si hay sesión usable. Si no, lleva a Microsoft (la página se va) y devuelve false.
export async function asegurarSesion(vuelta) {
  if (A.haySesion()) {
    try { await A.tokenAcceso(); return true; } catch (e) { if (!(e instanceof A.ErrAuth)) throw e; }
  }
  await A.iniciarSesion({ vuelta });
  return false;
}

// ---------- Leer y validar el archivo de la nube ----------
export function leerDoc(texto) {
  let j;
  try { j = JSON.parse(texto); } catch { throw new Error('El archivo está dañado o no es una base de Finanzas Familia.'); }
  const v = validar(j);
  if (!v.ok) throw new Error(v.error);
  return normalizar(j);
}
const driveDe = it => it?.parentReference?.driveId || it?.remoteItem?.parentReference?.driveId || '';

// ---------- Crear o abrir la base propia (OneDrive de quien instala primero) ----------
export async function buscarBasePropia() {
  const car = await G.itemPorRuta(null, carpetaNombre());
  const arch = car ? await G.itemPorRuta({ d: driveDe(car), i: car.id }, archivoNombre()) : null;
  return { car, arch };
}
export async function crearBaseEnNube() {
  let { car, arch } = await buscarBasePropia();
  if (arch) throw Object.assign(new Error('Ya existe una base en tu OneDrive.'), { codigo: 'existe' });
  if (!car) car = await G.crearCarpeta(null, carpetaNombre());
  const d = driveDe(car);
  const it = await G.subirPorRuta({ d, i: car.id }, archivoNombre(), JSON.stringify(S.db));
  guardarAjustes({ ref: { d, i: it.id, c: car.id, n: it.name, propio: true }, etag: it.eTag || '', sucio: false, ult: Date.now(), errorRef: '' });
  fijar('ok');
}
export async function abrirBasePropia() {
  const { car, arch } = await buscarBasePropia();
  if (!arch) throw new Error('No encontré la base en tu OneDrive. Verifica que estés usando la misma cuenta de Microsoft con la que la creaste.');
  guardarAjustes({ ref: { d: driveDe(car), i: arch.id, c: car.id, n: arch.name, propio: true }, etag: '', errorRef: '' });
  return sincronizar({ forzar: true });
}

// ---------- Unirse a la base de otra persona (enlace de OneDrive) ----------
export async function unirseConEnlace(enlace) {
  enlace = String(enlace || '').trim();
  if (!/^https?:\/\//i.test(enlace)) throw new Error('El enlace de OneDrive no es válido.');
  let it;
  try { it = await G.graph(`/shares/u!${b64uEnc(enlace)}/driveItem`, { cab: { Prefer: 'redeemSharingLink' } }); }
  catch (e) {
    if (e instanceof G.ErrGraph && [400, 401, 403, 404].includes(e.status)) throw new Error('No se pudo abrir el enlace compartido. Revisa que sea el enlace correcto y que tu cuenta de Microsoft tenga acceso.');
    throw e;
  }
  let car = null, arch = null;
  if (it.folder) {
    car = it;
    const base = { d: driveDe(it), i: it.id };
    arch = await G.itemPorRuta(base, archivoNombre());
    if (!arch) arch = (await G.hijos(base)).find(x => x.file && /^finanzas.*\.json$/i.test(x.name)) || null;
    if (!arch) throw new Error('La carpeta compartida no contiene el archivo de Finanzas Familia (finanzas.json).');
  } else if (it.file) arch = it;
  else throw new Error('El enlace no apunta a un archivo ni a una carpeta.');
  const d = driveDe(arch) || driveDe(it);
  if (!d) throw new Error('OneDrive no informó dónde está el archivo compartido.');
  guardarAjustes({ ref: { d, i: arch.id, c: car ? car.id : null, n: arch.name, propio: false }, etag: '', errorRef: '' });
  return sincronizar({ forzar: true });
}

export function desconectar({ cerrar = false } = {}) {
  guardarAjustes({ ref: null, etag: '', ult: 0, errorRef: '', sucio: false });
  if (cerrar) A.cerrarSesion();
  fijar('local');
}

// ---------- Sincronización ----------
let enCurso = null, repetir = false, tp = null;
export function programar(ms = 2000) { clearTimeout(tp); tp = setTimeout(() => sincronizar(), ms); }
export function sincronizar(opt = {}) {
  if (!S.aj.ref) return Promise.resolve({ ok: false, motivo: 'sin-ref' });
  if (enCurso) { repetir = true; return enCurso; }
  enCurso = (async () => { try { return await ciclo(opt); } finally { enCurso = null; if (repetir) { repetir = false; programar(150); } } })();
  return enCurso;
}

let sinIfMatch = false;          // se vuelve true (hasta recargar) si se comprobó que el encabezado If-Match no pasa
async function ciclo({ forzar = false } = {}) {
  if (navigator.onLine === false) { fijar('offline', 'Sin conexión'); return { ok: false, motivo: 'offline' }; }
  fijar('sync');
  try {
    for (let vuelta = 0; vuelta < 5; vuelta++) {
      const ref = S.aj.ref;
      if (!ref) { fijar('local'); return { ok: false, motivo: 'sin-ref' }; }
      const m = await G.meta(ref);
      let remoto = null;
      if (forzar || !S.db || m.eTag !== S.aj.etag) remoto = leerDoc(await G.descargarTexto(m));
      if (remoto) {
        const unido = S.db ? mezclar(S.db, remoto) : remoto;
        compactar(unido);
        const igual = mismoContenido(unido, remoto);       // ¿la nube ya tiene todo lo que hay acá?
        aplicarDoc(unido, { origen: 'sync' });              // sin esperas entre fusionar y aplicar: no se pierden ediciones
        if (igual) { guardarAjustes({ etag: m.eTag || '', ult: Date.now(), sucio: false, errorRef: '' }, true); fijar('ok'); respaldoAutomatico(); return { ok: true, subio: false, bajo: true }; }
      } else if (!S.aj.sucio) {
        guardarAjustes({ ult: Date.now(), errorRef: '' }, true); fijar('ok'); respaldoAutomatico(); return { ok: true, subio: false };
      }
      const texto = JSON.stringify(S.db), vSnap = S.vDatos;
      let res;
      try { res = await G.subir(ref, texto, vuelta < 3 && !sinIfMatch ? m.eTag : null); }
      catch (e) {
        if (e instanceof G.ErrGraph && e.status === 412) continue;                       // alguien guardó en el medio: volver a fusionar
        if (e instanceof G.ErrGraph && e.status === 0 && vuelta < 3 && !sinIfMatch && navigator.onLine !== false) {
          // Si el navegador rechazara el encabezado If-Match no se distingue de un corte de red: se reintenta sin él.
          // (Es solo una protección extra: la fusión por registro converge igual.) Si también falla, era un corte real.
          res = await G.subir(ref, texto, null); sinIfMatch = true;
        } else throw e;
      }
      guardarAjustes({ etag: res?.eTag || '', ult: Date.now(), sucio: S.vDatos !== vSnap, errorRef: '' }, true);
      if (S.vDatos !== vSnap) continue;                      // hubo ediciones mientras subía: otra vuelta
      fijar('ok'); respaldoAutomatico(); return { ok: true, subio: true };
    }
    throw new Error('El archivo cambia demasiado seguido; se reintentará en un momento.');
  } catch (e) { return manejarError(e); }
}

function manejarError(e) {
  if (e instanceof A.ErrAuth) { fijar('reauth', 'Vuelve a conectar tu cuenta de Microsoft.'); return { ok: false, motivo: 'reauth' }; }
  if (e?.codigo === 'red' || (e instanceof G.ErrGraph && e.status === 0)) { fijar('offline', 'Sin conexión'); return { ok: false, motivo: 'offline' }; }
  if (e instanceof G.ErrGraph && e.status === 404) {
    guardarAjustes({ errorRef: '404' }, true);
    fijar('error', S.aj.ref?.propio ? 'El archivo ya no está en tu OneDrive.' : 'El archivo compartido ya no está disponible. Pídele a quien lo creó que lo vuelva a compartir.');
    return { ok: false, motivo: 'no-existe' };
  }
  if (e instanceof G.ErrGraph && e.status === 403) { fijar('error', 'Tu cuenta no tiene permiso para modificar el archivo (¿el enlace era de solo lectura?).'); return { ok: false, motivo: 'permiso' }; }
  console.error(e);
  fijar('error', e?.message || 'No se pudo sincronizar.');
  return { ok: false, motivo: 'error', error: e };
}

// Reemplaza el archivo de OneDrive con los datos de este dispositivo (recuperación manual).
export async function reemplazarArchivoNube() {
  const ref = S.aj.ref; if (!ref) throw new Error('Este dispositivo no está conectado a OneDrive.');
  let it;
  try { it = await G.subir(ref, JSON.stringify(S.db), null); }
  catch (e) {
    if (!(e instanceof G.ErrGraph && e.status === 404) || !ref.c) throw e;
    it = await G.subirPorRuta({ d: ref.d, i: ref.c }, archivoNombre(), JSON.stringify(S.db));
    guardarAjustes({ ref: { ...ref, i: it.id } }, true);
  }
  guardarAjustes({ etag: it?.eTag || '', sucio: false, ult: Date.now(), errorRef: '' });
  fijar('ok');
}

// ---------- Copias de seguridad ----------
export function textoRespaldoLocal() {
  return { nombre: `finanzas-familia-respaldo-${stamp()}.json`, texto: JSON.stringify(S.db, null, 1) };
}
async function carpetaRespaldos(crear) {
  const r = S.aj.ref;
  if (!r?.c) throw new Error('Este dispositivo no tiene acceso a la carpeta de OneDrive donde se guardan las copias.');
  const base = { d: r.d, i: r.c };
  let it = await G.itemPorRuta(base, 'Respaldos');
  if (!it && crear) it = await G.crearCarpeta(base, 'Respaldos');
  return it ? { d: r.d, i: it.id } : null;
}
export const puedeRespaldarEnNube = () => !!S.aj.ref?.c;

export async function respaldoNube(motivo = 'manual') {
  const car = await carpetaRespaldos(true);
  const sufijo = String(motivo).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 20);
  const it = await G.subirPorRuta(car, `finanzas-${stamp()}${sufijo ? '-' + sufijo : ''}.json`, JSON.stringify(S.db));
  try { await podarRespaldos(car); } catch (e) { console.warn('No se pudo ordenar la carpeta de copias', e); }
  return it;
}
async function podarRespaldos(car) {
  const lista = (await G.hijos(car)).filter(x => x.file && PAT_RESP.test(x.name)).sort((a, b) => b.name.localeCompare(a.name));
  for (const x of lista.slice(MANTENER)) await G.borrar({ d: car.d, i: x.id });
}
export async function listarRespaldosNube() {
  const car = await carpetaRespaldos(false);
  if (!car) return [];
  return (await G.hijos(car)).filter(x => x.file && PAT_RESP.test(x.name)).sort((a, b) => b.name.localeCompare(a.name))
    .map(x => ({ d: car.d, i: x.id, nombre: x.name, tam: x.size || 0, fecha: x.lastModifiedDateTime || '' }));
}
export async function leerRespaldoNube(r) { return leerDoc(await G.descargarTexto(await G.meta({ d: r.d, i: r.i }))); }

let respaldando = false;
async function respaldoAutomatico() {
  if (respaldando || !S.aj.ref?.c || S.aj.respAuto === false || !S.db) return;
  const ult = Date.parse(config().ultimoRespaldo || '') || 0;
  if (Date.now() - ult < 7 * 864e5) return;
  respaldando = true;
  try { await respaldoNube('auto'); modificarConfig({ ultimoRespaldo: new Date().toISOString() }); }
  catch (e) { console.warn('Copia automática:', e); }
  finally { respaldando = false; }
}

// Restaura una copia (ya validada): lo que está en la copia pasa a ser el estado actual y se sincroniza con todos.
export async function restaurarCopia(copia) {
  await guardarInstantanea('antes-de-restaurar');
  if (S.aj.ref?.c) { try { await respaldoNube('antes-de-restaurar'); } catch (e) { console.warn(e); } }
  aplicarDoc(restaurarComo(S.db, copia, ahora(), S.aj.yo || ''), { sucio: true, origen: 'datos' });
  S.vDatos++;
}

// Importa un archivo de cambios (ya leído y revisado con cambios.js): suma o corrige sin eliminar nada y se sincroniza con todos.
// Igual que al restaurar, primero queda una copia del estado actual (en este dispositivo y, si se puede, en OneDrive).
export async function importarCambios(cambios) {
  await guardarInstantanea('antes-de-importar');
  if (S.aj.ref?.c) { try { await respaldoNube('antes-de-importar'); } catch (e) { console.warn(e); } }
  const { doc, plan } = aplicarCambios(S.db, cambios, ahora(), S.aj.yo || '');
  if (plan.total) { aplicarDoc(doc, { sucio: true, origen: 'datos' }); S.vDatos++; }
  return plan;
}

// Importa extractos ya revisados (importar/planificar.js): suma lo nuevo, da de baja lo que cargaste a mano y el extracto reemplaza, y
// queda sincronizado con todos. Antes se guarda una copia; `copia` identifica esa copia para poder deshacer esta importación.
export async function importarExtractos({ cambios, reemplazos = [] }) {
  await guardarInstantanea('antes-de-importar');
  const copia = (await leerInstantanea('antes-de-importar'))?.t || 0;
  if (S.aj.ref?.c) { try { await respaldoNube('antes-de-importar'); } catch (e) { console.warn(e); } }
  const { doc, plan } = aplicarImportacion(S.db, cambios, reemplazos, ahora(), S.aj.yo || '');
  if (plan.total || reemplazos.length) { aplicarDoc(doc, { sucio: true, origen: 'datos' }); S.vDatos++; }
  return { plan, copia };
}
// Vuelve al estado de antes de esa importación (solo si la copia guardada es la de esa importación). Lo que la importación había creado
// se da de baja con la marca `deshecho`: así llega la baja a los demás dispositivos y, si se vuelve a importar, se vuelve a crear.
export async function deshacerImportacion(copia) {
  const snap = await leerInstantanea('antes-de-importar');
  if (!snap?.db || (copia && snap.t !== copia)) throw new Error('La copia de antes de esa importación ya no está disponible. Puedes restaurar otra desde «Ajustes › Copias de seguridad».');
  await guardarInstantanea('antes-de-restaurar');
  if (S.aj.ref?.c) { try { await respaldoNube('antes-de-restaurar'); } catch (e) { console.warn(e); } }
  aplicarDoc(restaurarComo(S.db, snap.db, ahora(), S.aj.yo || '', { deshecho: 1 }), { sucio: true, origen: 'datos' });
  S.vDatos++;
}

// ---------- Invitaciones ----------
export function enlaceInvitacion(enlaceOneDrive) {
  const p = { v: 1, c: A.clientId(), l: enlaceOneDrive, h: config().hogar || '' };
  return A.urlApp() + '?inv=' + b64uEnc(JSON.stringify(p));
}
// Acepta el enlace completo de invitación, solo el código, o un enlace de OneDrive pegado directamente.
// Acepta el mensaje completo tal como llegó por WhatsApp (texto + enlace), solo el enlace, solo el código,
// o un enlace de OneDrive pegado a secas.
export function leerInvitacion(valor) {
  const txt = String(valor || '').trim(); if (!txt) return null;
  const decodificar = c => { try { const p = JSON.parse(b64uDec(c)); if (p && typeof p.l === 'string' && /^https?:\/\//i.test(p.l)) return p; } catch { /* no era un código */ } return null; };
  const direcciones = (txt.match(/https?:\/\/[^\s<>"']+/gi) || []).map(u => u.replace(/[.,;:!?)\]}»”]+$/, ''));
  for (const d of direcciones) {                                  // 1) enlace de la app con ?inv=
    try { const c = new URL(d).searchParams.get('inv'); const p = c && decodificar(c); if (p) return p; } catch { /* siguiente */ }
  }
  for (const palabra of txt.split(/\s+/)) {                       // 2) solo el código (o una palabra que lo sea)
    if (palabra.length >= 24 && /^[A-Za-z0-9_-]+$/.test(palabra)) { const p = decodificar(palabra); if (p) return p; }
  }
  const od = direcciones.find(d => /(1drv\.ms|onedrive\.live\.com|sharepoint\.com|onedrive\.com)/i.test(d)); // 3) enlace de OneDrive suelto
  return od ? { v: 1, c: '', l: od, h: '' } : null;
}
export async function crearEnlaceDeEdicion() {
  const r = S.aj.ref;
  if (!r?.propio) throw new Error('Solo quien creó la base puede generar el enlace.');
  try {
    const j = await G.graph(`${G.rutaItem({ d: r.d, i: r.c || r.i })}/createLink`, { metodo: 'POST', cuerpo: { type: 'edit', scope: 'anonymous' } });
    if (!j?.link?.webUrl) throw new Error('OneDrive no devolvió el enlace.');
    return j.link.webUrl;
  } catch (e) {
    if (e instanceof G.ErrGraph && [400, 403].includes(e.status)) throw new Error('OneDrive no permitió crear el enlace automáticamente. Compártelo desde la app de OneDrive (carpeta FinanzasFamilia > Compartir) y pega aquí el enlace.');
    throw e;
  }
}

// ---------- Puesta en marcha ----------
let iniciada = false;
export function iniciar() {
  if (iniciada) return; iniciada = true;
  fijar(S.aj.ref ? (S.aj.reauth ? 'reauth' : 'ok') : 'local');
  onCambio(o => { if (o === 'datos' && S.aj.ref) programar(2500); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.aj.ref) programar(400); });
  window.addEventListener('online', () => { if (S.aj.ref) programar(600); });
  window.addEventListener('offline', () => { if (S.aj.ref) fijar('offline', 'Sin conexión'); });
  setInterval(() => { if (document.visibilityState === 'visible' && S.aj.ref && estado.fase !== 'reauth') sincronizar(); }, 60e3);
}
// Primera sincronización al abrir la app. Si la sesión venció, intenta renovarla sin molestar (una sola vez).
export async function arrancar() {
  if (!S.aj.ref) return;
  const r = await sincronizar();
  if (r?.motivo === 'reauth' && A.clientId() && !A.silenciosoReciente()) await A.iniciarSesion({ silencioso: true, vuelta: { accion: 'sync' } });
}
