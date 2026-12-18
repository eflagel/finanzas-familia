// store.js — estado de la app, persistencia local (IndexedDB) y altas/bajas/modificaciones.
// Todo funciona sin conexión; la sincronización con OneDrive (nube.js) trabaja sobre este estado.
import { docVacio, normalizar, TABLAS, GRUPO_ID, grupoFamiliar } from './merge.js';
import { planInicial } from './seed.js';
import { uid, ahora, norm, cmpCodigo, r2 } from './util.js';
import { idCotizacion } from './cotizaciones.js';
import { idMov, abiertos, datosMovimiento } from './pendientes.js';

export const S = { db: null, aj: {}, version: 0, vDatos: 0 };
const oyentes = new Set();
export const onCambio = fn => { oyentes.add(fn); return () => oyentes.delete(fn); };
export function emitir(origen = 'datos') {
  S.version++;
  oyentes.forEach(fn => { try { fn(origen); } catch (e) { console.error(e); } });
}

// ---------- Ajustes de este dispositivo (no se sincronizan) ----------
const AJ_KEY = 'ff.ajustes';
export function cargarAjustes() {
  try { S.aj = JSON.parse(localStorage.getItem(AJ_KEY) || '{}') || {}; } catch { S.aj = {}; }
  return S.aj;
}
function volcarAjustes() { try { localStorage.setItem(AJ_KEY, JSON.stringify(S.aj)); } catch (e) { console.warn(e); } }
export function guardarAjustes(patch, silencioso = false) {
  Object.assign(S.aj, patch); volcarAjustes();
  if (!silencioso) emitir('ajustes');
}

// ---------- IndexedDB (con respaldo en localStorage si no estuviera disponible) ----------
let _db;
function abrir() {
  if (!_db) _db = new Promise((res, rej) => {
    const r = indexedDB.open('finanzas-familia', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return _db;
}
async function kvGet(k) {
  try {
    const d = await abrir();
    return await new Promise((res, rej) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  } catch { try { return JSON.parse(localStorage.getItem('ff.kv.' + k) || 'null') || undefined; } catch { return undefined; } }
}
async function kvSet(k, v) {
  try {
    const d = await abrir();
    return await new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
  } catch { try { localStorage.setItem('ff.kv.' + k, JSON.stringify(v)); } catch (e) { console.warn('No se pudo guardar', e); } }
}
export async function kvBorrarTodo() {
  try { const d = await abrir(); await new Promise(r => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').clear(); t.oncomplete = r; t.onerror = r; }); } catch { /* nada */ }
  Object.keys(localStorage).filter(k => k.startsWith('ff.')).forEach(k => localStorage.removeItem(k));
}

let canal = null;
try { canal = new BroadcastChannel('ff-datos'); } catch { /* no disponible */ }

let pend = null;
export function persistir(ya = false) {
  clearTimeout(pend);
  const f = async () => { pend = null; if (S.db) { await kvSet('db', S.db); try { canal?.postMessage({ t: Date.now() }); } catch { /* nada */ } } };
  if (ya) return f();
  pend = setTimeout(f, 250);
}
export async function guardarInstantanea(nombre) { if (S.db) await kvSet('snap:' + nombre, { t: Date.now(), db: S.db }); }
export async function leerInstantanea(nombre) { return kvGet('snap:' + nombre); }

export async function iniciar() {
  cargarAjustes();
  const doc = await kvGet('db');
  S.db = doc ? normalizar(doc) : null;
  if (canal) canal.onmessage = async () => { // otra ventana de la app guardó cambios: los incorporamos sin pisar los nuestros
    const otro = await kvGet('db'); if (!otro || !S.db) return;
    const { mezclar } = await import('./merge.js');
    cargarAjustes(); S.db = mezclar(S.db, normalizar(otro)); emitir('datos');
  };
  window.addEventListener('pagehide', () => persistir(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persistir(true); });
}

export const inicializada = () => !!S.db && (S.db.miembros || []).some(m => !m._d && m.id !== GRUPO_ID);

// ---------- Base nueva ----------
export function crearBaseNueva({ hogar, nombre, parentesco = 'Titular', monedaBase = 'ARS' }) {
  const d = docVacio(hogar || 'Mi hogar');
  d.config.monedaBase = monedaBase; d.config._u = ahora();
  d.cuentas = planInicial();
  const t = ahora(), id = uid();
  d.miembros = [{ id, nombre, parentesco, color: 0, activo: true, _c: t, _u: t, _by: id }, grupoFamiliar()];
  S.db = d; guardarAjustes({ yo: id, sucio: true }, true);
  persistir(); emitir('datos'); return id;
}

// ---------- Altas, bajas y modificaciones ----------
function tocar() { S.vDatos++; S.aj.sucio = true; volcarAjustes(); persistir(); emitir('datos'); }
const quien = () => S.aj.yo || '';
export function alta(tabla, datos) {
  const t = ahora(); const r = { id: uid(), ...datos, _c: t, _u: t, _by: quien() };
  S.db[tabla].push(r); tocar(); return r;
}
export function modificar(tabla, id, cambios) {
  const r = S.db[tabla].find(x => x.id === id); if (!r) return null;
  Object.assign(r, cambios, { _u: ahora(), _by: quien() }); tocar(); return r;
}
export function baja(tabla, id) {
  const r = S.db[tabla].find(x => x.id === id); if (!r) return;
  r._d = 1; r._u = ahora(); r._by = quien(); tocar();
}
export function recuperar(tabla, id) {
  const r = S.db[tabla].find(x => x.id === id); if (!r) return;
  delete r._d; r._u = ahora(); r._by = quien(); tocar();
}
export function modificarConfig(cambios) {
  Object.assign(S.db.config, cambios, { _u: ahora() }); tocar();
}

// ---------- Cotizaciones (tipos de cambio) ----------
// Una por moneda y día, con id fijo (q:USD:2026-12-17): dos dispositivos que cargan la misma no se duplican.
export function guardarCotizacion({ moneda, fecha, tasa, nota = '', origen = 'manual' }) {
  const id = idCotizacion(moneda, fecha), t = ahora();
  let r = S.db.cotizaciones.find(x => x.id === id);
  if (r) { Object.assign(r, { moneda, fecha, tasa, nota, origen, _u: t, _by: quien() }); delete r._d; }
  else { r = { id, moneda, fecha, tasa, nota, origen, _c: t, _u: t, _by: quien() }; S.db.cotizaciones.push(r); }
  tocar(); return r;
}
// Aplica el plan de cotizaciones.js › planearImportacion en un solo cambio (no hay una sincronización por fila).
export function importarCotizaciones(plan) {
  for (const f of plan.nuevas) {
    const t = ahora();
    S.db.cotizaciones.push({ id: f.id, moneda: f.moneda, fecha: f.fecha, tasa: f.tasa, nota: '', origen: 'google', _c: t, _u: t, _by: quien() });
  }
  for (const f of plan.cambiadas) {
    const r = S.db.cotizaciones.find(x => x.id === f.id);
    if (r) Object.assign(r, { tasa: f.tasa, _u: ahora(), _by: quien() });
  }
  if (plan.nuevas.length || plan.cambiadas.length) tocar();
}
// ---------- Pendientes (cuotas programadas) ----------
// No son movimientos: no tocan ningún saldo. Cada cambio (una cuota o toda una serie) es un solo guardado.
export function altaPendientes(filas) {
  const t = ahora();
  for (const f of filas) S.db.pendientes.push({ ...f, _c: t, _u: t, _by: quien() });
  if (filas.length) tocar();
  return filas.length;
}
function cambiarPendientes(ids, fn) {
  const lista = new Set(ids), t = ahora(); let n = 0;
  for (const r of S.db.pendientes) if (lista.has(r.id)) { fn(r); r._u = t; r._by = quien(); n++; }
  if (n) tocar();
  return n;
}
export const modificarPendientes = (ids, cambios) => cambiarPendientes(ids, r => Object.assign(r, cambios));
export const bajaPendientes = ids => cambiarPendientes(ids, r => { r._d = 1; });
export const recuperarPendientes = ids => cambiarPendientes(ids, r => { delete r._d; });
// Registrar una cuota = crear su movimiento con un id fijo ('r:' + id de la cuota), o revivir el que se había eliminado.
// Con ese id, dos dispositivos que la registran a la vez terminan con un solo movimiento.
export function registrarPendiente(pid, datos) {
  const id = idMov(pid), t = ahora();
  let r = S.db.movimientos.find(x => x.id === id);
  if (r) { Object.assign(r, datos, { _u: t, _by: quien() }); delete r._d; }
  else { r = { id, ...datos, _c: t, _u: t, _by: quien() }; S.db.movimientos.push(r); }
  tocar(); return r;
}
export const yaRegistrada = pid => S.db.movimientos.some(m => m.id === idMov(pid) && !m._d);
// Registra varias cuotas tal como están programadas (con la fecha de cada una), en un solo guardado: es lo que hacen
// «Confirmar» en el aviso de débitos y el registro automático. Con auto, deja marcado que ya se hizo solo.
export function registrarCuotas(lista, { auto = false } = {}) {
  const t = ahora(); let n = 0;
  for (const p of lista) {
    const q = S.db.pendientes.find(x => x.id === p.id); if (!q || q._d) continue;
    const id = idMov(q.id), datos = datosMovimiento(q), m = S.db.movimientos.find(x => x.id === id);
    if (!m) { S.db.movimientos.push({ id, ...datos, _c: t, _u: t, _by: quien() }); n++; }
    else if (m._d) { Object.assign(m, datos, { _u: t, _by: quien() }); delete m._d; n++; }
    if (auto) { q.autoHecho = true; q._u = t; q._by = quien(); }
  }
  if (n || auto) tocar();
  return n;
}

// Aplica un documento resultante de sincronizar/restaurar (no marca "pendiente").
// origen 'sync' = viene de la nube (no dispara otra sincronización); 'datos' = cambio local (sí la dispara).
export function aplicarDoc(doc, { sucio, origen = 'sync' } = {}) {
  S.db = normalizar(doc);
  if (sucio !== undefined) { S.aj.sucio = !!sucio; volcarAjustes(); }
  persistir(); emitir(origen);
}
export function marcarSucio() { S.aj.sucio = true; S.vDatos++; volcarAjustes(); persistir(); }

// ---------- Consultas de ayuda ----------
export const vivos = t => S.db[t].filter(r => !r._d);
export const porId = (t, id) => S.db[t].find(r => r.id === id);
export const yo = () => (S.db ? S.db.miembros.find(m => m.id === S.aj.yo && !m._d) : null);
// Primer color de la paleta (0 a 6; el 7, gris, es del Grupo Familiar) que ningún miembro usa todavía.
export function colorLibre() {
  const usados = new Set(S.db.miembros.filter(m => !m._d).map(m => Number(m.color) || 0));
  for (let i = 0; i < 7; i++) if (!usados.has(i)) return i;
  return S.db.miembros.filter(m => !m._d).length % 7;
}

export function usoDe(tabla, id) {
  const m = S.db.movimientos.filter(x => !x._d), pe = abiertos(S.db);                // las cuotas programadas también cuentan
  switch (tabla) {
    case 'cuentas': return m.filter(x => x.cuentaId === id || x.destinoId === id || x.conceptoId === id).length
      + pe.filter(x => x.cuentaId === id || x.destinoId === id || x.conceptoId === id).length
      + S.db.presupuestos.filter(p => !p._d && p.conceptoId === id).length + S.db.cuentas.filter(c => !c._d && c.padre === id).length;
    case 'proveedores': return m.filter(x => x.proveedorId === id).length + pe.filter(x => x.proveedorId === id).length;
    case 'beneficiarios': return m.filter(x => x.beneficiarioId === id).length + pe.filter(x => x.beneficiarioId === id).length;
    case 'miembros': return m.filter(x => x.miembroId === id).length + pe.filter(x => x.miembroId === id).length + S.db.cuentas.filter(c => !c._d && c.miembroId === id).length;
    default: return 0;
  }
}

// Busca por nombre (sin acentos ni mayúsculas); si no existe y se pide, lo crea (como el "beneficiario" de Money).
export function buscarOCrear(tabla, nombre, extra = {}, crear = true) {
  const n = norm(nombre); if (!n) return null;
  const hay = S.db[tabla].find(r => !r._d && norm(r.nombre) === n);
  if (hay) { if (hay.activo === false) modificar(tabla, hay.id, { activo: true }); return { reg: hay, nuevo: false }; }
  if (!crear) return null;
  return { reg: alta(tabla, { nombre: nombre.trim(), activo: true, ...extra }), nuevo: true };
}

export function siguienteCodigo(padreId) {
  const padre = porId('cuentas', padreId); if (!padre) return '';
  const hijos = S.db.cuentas.filter(c => c.padre === padreId).map(c => c.codigo).sort(cmpCodigo);
  const ult = hijos.length ? hijos[hijos.length - 1] : null;
  const n = ult ? parseInt(ult.split('.').pop(), 10) + 1 : 1;
  return `${padre.codigo}.${String(isNaN(n) ? 1 : n).padStart(2, '0')}`;
}

export const config = () => S.db?.config || { hogar: 'Mi hogar', monedaBase: 'ARS' };
export const monedasEnUso = () => {
  const s = new Set([config().monedaBase || 'ARS']);
  S.db.cuentas.forEach(c => { if (!c._d && c.moneda) s.add(c.moneda); });
  return [...s];
};
export { TABLAS, r2 };
