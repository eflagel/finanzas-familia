// aprender.js — de una corrección de la persona («esto es Supermercado») a una regla que la app recuerda (puro, sin DOM).
// Cada grupo «a revisar» que devuelve planificar() trae lo necesario para armar la regla: si lo mandó «a revisar» una regla, se copia
// esa con la cuenta nueva (mismas condiciones); si no, se arma por CUIT (si el extracto lo trae) o por la clave del texto.
// El id de la regla sale de sus condiciones: corregir dos veces el mismo grupo actualiza la misma regla, no suma otra.
import { hash } from './lineas.js';
import { nombreVisible, titulo, esPersona, normTexto, CTA_REVISAR } from './reglas.js';
import { colapsar } from './normalizar.js';

const CONDICIONES = ['src', 'sentido', 'moneda', 'importe', 'desde', 'hasta', 'cuit', 'rx', 'clave'];

// Nombre con el que se propone crear el proveedor o beneficiario del grupo (la persona lo puede cambiar o vaciar).
export function nombreSugerido(g) {
  if (g.contraparte) return g.contraparte;
  const t = colapsar(nombreVisible(g.ejemplo?.texto || '')).replace(/[…*]+/g, ' ').trim();
  return t.length >= 3 ? titulo(t).slice(0, 60) : '';
}
// B = beneficiario (una persona), P = proveedor (un comercio o una empresa).
export const tipoSugerido = g => g.ctipo || (esPersona(normTexto(nombreSugerido(g))) ? 'B' : 'P');

// cuenta: código de una cuenta de ingresos o gastos ('4.05.02'), 'T:código' para una transferencia a una cuenta propia, o '' para dejarlo
// «a revisar» (no crea regla). Devuelve el registro de la tabla «reglas», o null.
export function reglaDeGrupo(g, cuenta, { reglas = [], ms, by = '', contraparte = '', ctipo = '' } = {}) {
  if (!cuenta || cuenta === CTA_REVISAR.gasto || cuenta === CTA_REVISAR.ingreso) return null;
  const orig = g.regla ? reglas.find(r => r.id === g.regla && !r._d) : null;
  let cond;
  if (orig) cond = Object.fromEntries(CONDICIONES.filter(k => orig[k] !== undefined && orig[k] !== null && orig[k] !== '').map(k => [k, orig[k]]));
  else if (g.cuitRegla) cond = { cuit: g.cuitRegla, sentido: g.sentido, ...(g.src ? { src: g.src } : {}) };
  else if (g.clave) cond = { clave: g.clave, sentido: g.sentido };
  else return null;
  if (!orig) cond.sentido = g.sentido;
  const nombre = colapsar(contraparte);
  const r = {
    id: 'u:' + hash(JSON.stringify(CONDICIONES.map(k => cond[k] ?? null))), tipo: 'regla', origen: 'usuario',
    ...cond, cuenta, canon: nombre || orig?.canon || g.canon, contraparte: nombre, ctipo: nombre ? (ctipo || tipoSugerido(g)) : '',
    detalle: orig?.detalle || '', conf: 'A', nota: '', _c: ms, _u: ms, _by: by,
  };
  return r;
}

// Opciones para elegir la cuenta de un grupo: conceptos imputables del tipo que corresponde al sentido (gastos si sale plata,
// ingresos si entra), agrupados por rubro, y las cuentas de fondos para marcarlo como transferencia entre cuentas propias.
export function opcionesDeCuenta(cuentas, sentido) {
  const vivas = cuentas.filter(c => !c._d);
  const porCodigo = new Map(vivas.map(c => [c.codigo, c]));
  const tipo = sentido === 'entra' ? 'I' : 'G';
  // el rubro es el segundo nivel del código (4.05.02 → 4.05)
  const rubroDe = c => { const r = porCodigo.get(c.codigo.split('.').slice(0, 2).join('.')); return r && r.id !== c.id ? r : null; };
  const cmp = (a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true });
  const conceptos = vivas.filter(c => c.tipo === tipo && c.imputable && c.activo !== false && c.codigo !== CTA_REVISAR.gasto && c.codigo !== CTA_REVISAR.ingreso).sort(cmp);
  const grupos = new Map();
  for (const c of conceptos) {
    const r = rubroDe(c), k = r ? r.id : '-';
    if (!grupos.has(k)) grupos.set(k, { rubro: r ? r.nombre : 'Otros', items: [] });
    grupos.get(k).items.push({ codigo: c.codigo, nombre: c.nombre });
  }
  const fondos = vivas.filter(c => (c.tipo === 'A' || c.tipo === 'P') && c.imputable && c.activo !== false).sort(cmp).map(c => ({ codigo: 'T:' + c.codigo, nombre: c.nombre.replace(/\s*-\s*\d[\d\-/.]{5,}\s*$/, '') }));
  return { conceptos: [...grupos.values()], fondos };
}
