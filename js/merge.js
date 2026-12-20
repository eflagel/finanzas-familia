// merge.js — formato del archivo y fusión de cambios entre dispositivos (puro, sin DOM).
// Cada registro lleva: id, _c (creado), _u (última modificación, ms), _by (miembro), _d (1 = eliminado).
// Regla de fusión: gana el registro con _u mayor; ante empate gana el remoto (copia compartida).
import { uid } from './util.js';

// «pendientes»: movimientos programados (cuotas) que todavía no ocurrieron. No afectan ningún saldo hasta que se registran.
// El archivo conserva VERSION 1: una app anterior simplemente no conoce la tabla y la deja intacta al fusionar.
// «reglas»: cómo imputar lo que traen los extractos (patrón → cuenta). Son datos de la familia, por eso viven en la base y no en
// el código de la app. Tampoco afectan ningún saldo; una app anterior simplemente no conoce la tabla y la deja intacta al fusionar.
export const TABLAS = ['miembros', 'cuentas', 'proveedores', 'beneficiarios', 'movimientos', 'presupuestos', 'cotizaciones', 'pendientes', 'reglas'];
export const FORMATO = 'finanzas-familia';
// Archivo de cambios («Importar cambios»): suma o corrige registros sin borrar nada. Tiene otro formato a propósito: así una
// versión anterior de la app (o «Restaurar desde archivo») no lo toma por una copia completa y no elimina lo que no figura en él.
export const FORMATO_CAMBIOS = 'finanzas-familia-cambios';
export const VERSION = 1;

// "Grupo Familiar": miembro especial que representa a toda la familia. Es el dueño de lo que no se asigna a una persona.
// Id fijo (como las cuentas del plan inicial) para que todos los dispositivos coincidan y no se duplique; _u: 0 para que
// cualquier edición real (por ejemplo, cambiarle el color) gane siempre sobre el valor inicial.
export const GRUPO_ID = 's:grupo';
export const NOMBRE_GRUPO = 'Grupo Familiar';
export const grupoFamiliar = () => ({ id: GRUPO_ID, nombre: NOMBRE_GRUPO, parentesco: 'Toda la familia', email: '', color: 7, activo: true, _c: 0, _u: 0, _by: '' });

export function docVacio(hogar = 'Mi hogar') {
  const d = { formato: FORMATO, version: VERSION, id: uid(12), creado: new Date().toISOString(), config: { hogar, monedaBase: 'ARS', _u: 0 } };
  TABLAS.forEach(t => { d[t] = []; });
  return d;
}

export function validar(doc) {
  if (!doc || typeof doc !== 'object') return { ok: false, error: 'El archivo no tiene datos válidos.' };
  if (doc.formato === FORMATO_CAMBIOS) return { ok: false, error: 'Este archivo es de cambios, no una copia completa. Para usarlo, elige «Importar cambios».' };
  if (doc.formato !== FORMATO) return { ok: false, error: 'El archivo no es una base de Finanzas Familia.' };
  if ((doc.version || 1) > VERSION) return { ok: false, error: 'La base fue creada con una versión más nueva de la app. Actualiza la app.' };
  return { ok: true };
}

// Completa tablas faltantes (por ejemplo, bases creadas con versiones anteriores).
export function normalizar(doc) {
  const d = { ...doc };
  d.config = d.config || { hogar: 'Mi hogar', monedaBase: 'ARS', _u: 0 };
  TABLAS.forEach(t => { if (!Array.isArray(d[t])) d[t] = []; });
  // El Grupo Familiar existe siempre que haya miembros (las bases anteriores a la versión 1.2 lo reciben acá).
  // Si alguien lo eliminó o desactivó desde una versión vieja de la app, se restablece.
  if (d.miembros.some(m => !m._d && m.id !== GRUPO_ID)) {
    const g = d.miembros.find(m => m.id === GRUPO_ID);
    if (!g) d.miembros = [...d.miembros, grupoFamiliar()];
    else if (g._d || g.activo === false) {
      const { _d, ...resto } = g; void _d;
      d.miembros = d.miembros.map(m => (m === g ? { ...resto, activo: true, _u: Date.now() } : m));
    }
  }
  return d;
}

const elegir = (a, b) => (!a ? b : !b ? a : ((a._u || 0) > (b._u || 0) ? a : b));

export function mezclar(local, remoto) {
  const out = { ...remoto };
  out.id = remoto.id || local.id;
  out.config = elegir(local.config, remoto.config);
  for (const t of TABLAS) {
    const m = new Map();
    for (const r of remoto[t] || []) m.set(r.id, r);
    for (const r of local[t] || []) m.set(r.id, elegir(r, m.get(r.id)));
    out[t] = [...m.values()];
  }
  return out;
}

// Firma liviana: dos documentos con la misma firma tienen los mismos registros en la misma versión.
export function firma(doc) {
  const partes = [`c${doc.config?._u || 0}`];
  for (const t of TABLAS) {
    partes.push(t + ':' + (doc[t] || []).map(r => `${r.id}.${r._u || 0}.${r._d ? 1 : 0}`).sort().join(','));
  }
  return partes.join('|');
}
export const mismoContenido = (a, b) => firma(a) === firma(b);

// Quita lápidas (registros eliminados) con más de `dias` días para que el archivo no crezca sin límite.
export function compactar(doc, ahoraMs = Date.now(), dias = 400) {
  const lim = ahoraMs - dias * 864e5;
  for (const t of TABLAS) doc[t] = (doc[t] || []).filter(r => !(r._d && (r._u || 0) < lim));
  return doc;
}

// Restaurar una copia como "estado nuevo": lo que está en la copia gana, lo que no está se elimina.
// `marca` (opcional) se agrega a cada baja que genera: al deshacer una importación, `{ deshecho: 1 }` distingue lo que se dio de baja
// por deshacer (una nueva importación lo puede volver a crear) de lo que la persona eliminó a propósito (no vuelve).
export function restaurarComo(actual, copia, t, by = '', marca = null) {
  const out = JSON.parse(JSON.stringify(actual));
  out.config = { ...(copia.config || {}), _u: t };
  for (const tb of TABLAS) {
    const bmap = new Map((copia[tb] || []).map(r => [r.id, r]));
    const res = new Map((actual[tb] || []).map(r => [r.id, JSON.parse(JSON.stringify(r))]));
    for (const [id, r] of bmap) if (!r._d) res.set(id, { ...JSON.parse(JSON.stringify(r)), _u: t, _by: by });
    for (const [id, r] of res) {
      const b = bmap.get(id);
      if ((!b || b._d) && !r._d) res.set(id, { ...r, _d: 1, _u: t, _by: by, ...(marca || {}) });
    }
    out[tb] = [...res.values()];
  }
  return out;
}

export function estadisticas(doc) {
  const o = {};
  for (const t of TABLAS) o[t] = (doc[t] || []).filter(r => !r._d).length;
  o.miembros = (doc.miembros || []).filter(r => !r._d && r.id !== GRUPO_ID).length;   // el Grupo Familiar no cuenta
  return o;
}
