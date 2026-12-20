// cambios.js — «Importar cambios»: suma o corrige registros desde un archivo, sin borrar nada (puro, sin DOM).
// «Restaurar» deja la base igual a la copia y elimina lo que no figura en ella. Acá es al revés: solo se agregan registros
// nuevos y se corrigen los existentes si el archivo trae una versión más reciente. Nunca se elimina nada, y aplicar dos veces
// el mismo archivo no cambia nada la segunda vez. Los proveedores y beneficiarios se reconocen por id: quien arma el archivo
// decide si ya existen. Las cuentas, además, se reconocen por código y por nombre dentro del mismo rubro, para no duplicarlas.
import { FORMATO, FORMATO_CAMBIOS } from './merge.js';
import { norm } from './util.js';

export { FORMATO_CAMBIOS };
export const VERSION_CAMBIOS = 1;
// Tablas que acepta el archivo, en el orden en que se procesan (lo que se referencia va antes que lo que referencia).
export const TABLAS_CAMBIOS = ['cuentas', 'proveedores', 'beneficiarios', 'movimientos', 'reglas'];
const META = new Set(['id', '_c', '_u', '_by', '_d']);
const AVISOS = new Set(['formato', 'version', 'generado', 'descripcion', 'id']);
// Campos que apuntan a otro registro: el registro solo entra si lo que referencia existe (o entra en el mismo archivo).
const REFS = {
  cuentas: { padre: ['cuentas', 'la cuenta madre'], miembroId: ['miembros', 'el miembro dueño'] },
  movimientos: {
    cuentaId: ['cuentas', 'una cuenta'], destinoId: ['cuentas', 'una cuenta'], conceptoId: ['cuentas', 'una cuenta'],
    proveedorId: ['proveedores', 'el proveedor'], beneficiarioId: ['beneficiarios', 'el beneficiario'], miembroId: ['miembros', 'el miembro'],
  },
};

export function validarCambios(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { ok: false, error: 'El archivo no tiene datos válidos.' };
  if (doc.formato === FORMATO) return { ok: false, error: 'Este archivo es una copia completa. Para usarlo, elige «Restaurar desde archivo».' };
  if (doc.formato !== FORMATO_CAMBIOS) return { ok: false, error: 'El archivo no es un archivo de cambios de Finanzas Familia.' };
  if ((doc.version || 1) > VERSION_CAMBIOS) return { ok: false, error: 'El archivo fue creado con una versión más nueva de la app. Actualiza la app.' };
  for (const [k, v] of Object.entries(doc)) {
    if (AVISOS.has(k) || TABLAS_CAMBIOS.includes(k)) continue;
    if (Array.isArray(v) && v.length) return { ok: false, error: `El archivo trae datos de «${k}», que esta función no importa.` };
  }
  for (const t of TABLAS_CAMBIOS) {
    const l = doc[t]; if (l === undefined) continue;
    if (!Array.isArray(l)) return { ok: false, error: `Los datos de «${t}» no son válidos.` };
    const vistos = new Set();
    for (const r of l) {
      if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id) return { ok: false, error: `Hay un registro de «${t}» sin identificador.` };
      if (vistos.has(r.id)) return { ok: false, error: `Hay registros repetidos en «${t}».` };
      vistos.add(r.id);
    }
  }
  return { ok: true };
}

export function leerCambios(texto) {
  let j;
  try { j = JSON.parse(texto); } catch { throw new Error('El archivo está dañado o no es un archivo de cambios de Finanzas Familia.'); }
  const v = validarCambios(j);
  if (!v.ok) throw new Error(v.error);
  const d = { formato: FORMATO_CAMBIOS, version: j.version || 1, generado: Number(j.generado) || 0, descripcion: String(j.descripcion || '') };
  TABLAS_CAMBIOS.forEach(t => { d[t] = Array.isArray(j[t]) ? j[t] : []; });
  return d;
}

export function etiqueta(tabla, r) {
  if (tabla === 'cuentas') return `${r.codigo || ''} ${r.nombre || ''}`.trim() || r.id;
  if (tabla === 'movimientos') return [r.fecha, r.detalle].filter(Boolean).join(' · ') || r.id;
  if (tabla === 'reglas') return r.canon || r.clave || r.rx || r.cuit || r.cuenta || r.id;
  return r.nombre || r.id;
}

const vacio = x => (x === undefined || x === null || x === '' ? null : x);
const mismo = (a, b) => JSON.stringify(vacio(a)) === JSON.stringify(vacio(b));
const diferencias = (e, r) => Object.keys(r).filter(k => !META.has(k) && !mismo(e[k], r[k])).map(k => ({ campo: k, de: e[k], a: r[k] }));

// Qué pasaría al aplicar el archivo, sin tocar nada. Cada registro cae en una sola de estas listas:
// nuevas, cambiadas (existía y el archivo trae algo distinto y más reciente), iguales (ya estaba) u omitidas (con el motivo).
export function planearCambios(actual, cambios) {
  const plan = { nuevas: {}, cambiadas: {}, iguales: 0, omitidas: [], total: 0, descripcion: cambios.descripcion || '' };
  TABLAS_CAMBIOS.forEach(t => { plan.nuevas[t] = []; plan.cambiadas[t] = []; });
  const omitir = (t, r, motivo) => plan.omitidas.push({ tabla: t, id: r.id, etiqueta: etiqueta(t, r), motivo });
  const existentes = {}, existiran = {};
  for (const t of [...TABLAS_CAMBIOS, 'miembros']) {
    existentes[t] = new Map((actual[t] || []).map(r => [r.id, r]));
    existiran[t] = new Set((actual[t] || []).filter(r => !r._d).map(r => r.id));
  }
  for (const t of TABLAS_CAMBIOS) {
    let cand = [];
    for (const r of cambios[t] || []) {
      if (r._d) { omitir(t, r, 'las eliminaciones no se importan'); continue; }
      const e = existentes[t].get(r.id);
      if (!e) { cand.push({ r, e: null }); continue; }
      // Lo que se dio de baja al deshacer una importación (marca `deshecho`) sí se vuelve a crear si el archivo lo trae de nuevo.
      if (e._d && e.deshecho) { cand.push({ r, e, dif: diferencias(e, r), revive: true }); continue; }
      if (e._d) { omitir(t, r, 'estaba eliminado y no se vuelve a crear'); continue; }
      const dif = diferencias(e, r);
      if (!dif.length) { plan.iguales++; continue; }
      if ((r._u || 0) <= (e._u || 0)) { omitir(t, r, 'tu versión es más reciente'); continue; }
      cand.push({ r, e, dif });
    }
    // Se repite mientras algo se acepte: un rubro nuevo puede venir después de las cuentas que lo usan.
    const aceptadas = [];
    for (let seguir = true; seguir && cand.length;) {
      seguir = false;
      const resto = [];
      for (const p of cand) {
        const v = revisar(t, p, existiran, cand, actual, aceptadas);
        if (v === 'esperar') { resto.push(p); continue; }
        if (v) { omitir(t, p.r, v); seguir = true; continue; }
        aceptadas.push(p); existiran[t].add(p.r.id); seguir = true;
      }
      cand = resto;
    }
    for (const p of cand) omitir(t, p.r, 'depende de algo que no se pudo importar');
    for (const p of aceptadas) {
      if (p.e) plan.cambiadas[t].push({
        id: p.r.id, etiqueta: etiqueta(t, p.e), diffs: p.dif, revive: !!p.revive,
        valores: Object.fromEntries((p.revive ? Object.keys(p.r).filter(k => !META.has(k)).map(k => ({ campo: k, a: p.r[k] })) : p.dif).map(d => [d.campo, d.a])),
      });
      else plan.nuevas[t].push(p.r);
    }
  }
  plan.total = TABLAS_CAMBIOS.reduce((n, t) => n + plan.nuevas[t].length + plan.cambiadas[t].length, 0);
  return plan;
}

// null = se acepta; 'esperar' = depende de otro registro del mismo archivo que todavía no se aceptó; texto = motivo para omitirlo.
function revisar(t, p, existiran, cand, actual, aceptadas) {
  const { r } = p;
  for (const [campo, [destino, que]] of Object.entries(REFS[t] || {})) {
    const v = r[campo]; if (!v) continue;
    if (v === r.id) return `${que} no puede ser el mismo registro`;
    if (existiran[destino]?.has(v)) continue;
    if (destino === t && cand.some(x => x.r.id === v)) return 'esperar';
    return `falta ${que}`;
  }
  if (t === 'cuentas') {
    // Las demás cuentas: las que ya existen y las que este mismo archivo ya hizo entrar (con lo que traen).
    const otras = [...(actual.cuentas || []).filter(c => !c._d && c.id !== r.id), ...aceptadas.map(x => ({ ...(x.e || {}), ...x.r })).filter(c => c.id !== r.id)];
    const mismoCodigo = otras.find(c => c.codigo === r.codigo);
    if (mismoCodigo) return `ya existe la cuenta ${r.codigo}`;
    const mismoNombre = otras.find(c => norm(c.nombre) === norm(r.nombre) && (c.padre || '') === (r.padre || ''));
    if (mismoNombre) return 'ya existe una cuenta con ese nombre en el mismo rubro';
  }
  return null;
}

// Devuelve una copia de la base con los cambios aplicados (nada se elimina) y el plan que se siguió.
// ms = momento del cambio; by = miembro que lo hace. Los registros tocados quedan con _u = ms, así viajan a los demás dispositivos.
export function aplicarCambios(actual, cambios, ms, by = '') {
  if (!Number.isFinite(ms)) throw new Error('Falta el momento del cambio.');
  const plan = planearCambios(actual, cambios);
  const doc = JSON.parse(JSON.stringify(actual));
  for (const t of TABLAS_CAMBIOS) {
    if (!Array.isArray(doc[t])) doc[t] = [];
    const porId = new Map(doc[t].map(r => [r.id, r]));
    for (const r of plan.nuevas[t]) {
      const { _d, ...resto } = JSON.parse(JSON.stringify(r)); void _d;
      doc[t].push({ ...resto, _c: ms, _u: ms, _by: by });
    }
    for (const c of plan.cambiadas[t]) {
      const rec = porId.get(c.id);
      Object.assign(rec, JSON.parse(JSON.stringify(c.valores)), { _u: ms, _by: by });
      if (c.revive) { delete rec._d; delete rec.deshecho; }
    }
  }
  return { doc, plan };
}

// Importación de extractos: aplica el archivo de cambios y, además, da de baja los movimientos que la persona había cargado a mano y
// que el extracto reemplaza (el archivo de cambios nunca elimina). `reemplazos` son registros de movimientos o sus ids.
export function aplicarImportacion(actual, cambios, reemplazos, ms, by = '') {
  const r = aplicarCambios(actual, cambios, ms, by);
  const ids = new Set((reemplazos || []).map(e => (typeof e === 'string' ? e : e.id)));
  if (ids.size) for (const m of r.doc.movimientos) if (ids.has(m.id) && !m._d) { m._d = 1; m._u = ms; m._by = by; }
  return r;
}

// Texto para mostrar antes de importar: bloques con un título y, debajo, las líneas (recortadas si son muchas).
const PLURAL = { cuentas: ['cuenta', 'cuentas'], proveedores: ['proveedor', 'proveedores'], beneficiarios: ['beneficiario', 'beneficiarios'], movimientos: ['movimiento', 'movimientos'], reglas: ['regla de importación', 'reglas de importación'] };
const CAMPOS = { nombre: 'el nombre', codigo: 'el código', padre: 'el rubro', miembroId: 'el dueño', moneda: 'la moneda', saldoInicial: 'el saldo inicial', plazo: 'el plazo', activo: 'si está activa', imputable: 'si se puede imputar', tipo: 'el tipo' };
const cant = (k, t) => `${k} ${PLURAL[t][k === 1 ? 0 : 1]}`;
const recortar = (l, tope) => (l.length > tope ? [...l.slice(0, tope), `… y ${l.length - tope} más`] : l);
export function describirPlan(plan, tope = 15) {
  const sec = [];
  for (const t of TABLAS_CAMBIOS) {
    const nv = plan.nuevas[t];
    if (nv.length) sec.push({ titulo: `Se agregan ${cant(nv.length, t)}`, lineas: recortar(nv.map(r => etiqueta(t, r)), tope) });
    const rv = plan.cambiadas[t].filter(c => c.revive);
    if (rv.length) sec.push({ titulo: `Se vuelven a agregar ${cant(rv.length, t)}`, lineas: recortar(rv.map(c => c.etiqueta), tope) });
    const cb = plan.cambiadas[t].filter(c => !c.revive);
    if (cb.length) {
      const f = c => c.diffs.map(d => (d.campo === 'nombre' || d.campo === 'codigo' ? `${d.campo === 'codigo' ? 'código' : 'nombre'} «${d.de}» → «${d.a}»` : `cambia ${CAMPOS[d.campo] || d.campo}`)).join('; ');
      sec.push({ titulo: `Se corrigen ${cant(cb.length, t)}`, lineas: recortar(cb.map(c => `${c.etiqueta}: ${f(c)}`), tope) });
    }
  }
  if (plan.iguales) sec.push({ titulo: `Ya estaban cargados: ${plan.iguales}`, lineas: [] });
  if (plan.omitidas.length) sec.push({ titulo: `No se importan (${plan.omitidas.length})`, lineas: recortar(plan.omitidas.map(o => `${o.etiqueta}: ${o.motivo}`), tope) });
  return sec;
}
