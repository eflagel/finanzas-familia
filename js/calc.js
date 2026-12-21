// calc.js — cálculos puros: saldos, filtros, agrupaciones y tablas para reportes.
import { cmpCodigo, norm, r2, ultimoDia, diaSemana, fmtMes, DIAS, difDias, fmtMonto } from './util.js';
import { GRUPO_ID, NOMBRE_GRUPO } from './merge.js';
import { abiertos } from './pendientes.js';

export { GRUPO_ID };
export const vivos = a => (a || []).filter(r => !r._d);
export const esFondo = c => !!c && (c.tipo === 'A' || c.tipo === 'P');

export function indices(doc) {
  const mk = t => new Map((doc[t] || []).map(r => [r.id, r]));
  return { cuentas: mk('cuentas'), miembros: mk('miembros'), proveedores: mk('proveedores'), beneficiarios: mk('beneficiarios') };
}
// Cadena desde la raíz hasta la cuenta: [raíz, rubro, concepto...]
export function cadena(idx, c) {
  const out = []; let x = c, g = 0;
  while (x && g++ < 12) { out.unshift(x); x = x.padre ? idx.cuentas.get(x.padre) : null; }
  return out;
}
export function ancestro(idx, c, nivel) { const ch = cadena(idx, c); return ch[Math.min(nivel, ch.length) - 1] || null; }
export const monedaDe = (idx, cuentaId) => idx.cuentas.get(cuentaId)?.moneda || 'ARS';
export const monedaMov = (idx, m) => monedaDe(idx, m.cuentaId);

// ---------- Dueño (miembro) y plazo de las cuentas ----------
// Lo que se marca en un rubro vale para las cuentas de adentro que no tengan un valor propio.
function heredado(idx, c, campo) {
  let x = c, g = 0;
  while (x && g++ < 12) {
    const v = x[campo];
    if (v && (campo !== 'miembroId' || (idx.miembros.has(v) && !idx.miembros.get(v)._d))) return { valor: v, de: x };
    x = x.padre ? idx.cuentas.get(x.padre) : null;
  }
  return null;
}
// Lo que heredaría una cuenta nueva dentro de ese rubro (lo usa el formulario del plan): { valor, de } o null.
export const herenciaDe = (idx, padreId, campo) => { const p = idx.cuentas.get(padreId); return p ? heredado(idx, p, campo) : null; };
// Dueño marcado en la cuenta o en su rubro: id de miembro, o '' si nadie lo marcó.
export const duenoExplicito = (idx, c) => heredado(idx, c, 'miembroId')?.valor || '';
// Dueño a todos los efectos: si nadie lo marcó, es el Grupo Familiar.
export const duenoDe = (idx, c) => duenoExplicito(idx, c) || GRUPO_ID;
// 'C' corto plazo (por omisión, también llamado corriente) o 'L' largo plazo (no corriente).
export const plazoDe = (idx, c) => (heredado(idx, c, 'plazo')?.valor === 'L' ? 'L' : 'C');
export const nombreMiembro = (idx, id) => idx.miembros.get(id || GRUPO_ID)?.nombre || (id && id !== GRUPO_ID ? '(eliminado)' : NOMBRE_GRUPO);
// Los miembros en listas: el Grupo Familiar siempre al final.
export const ordenMiembros = (a, b) => (a.id === GRUPO_ID) - (b.id === GRUPO_ID);
// A qué miembro se atribuye un movimiento: el que se anotó en el movimiento; si no hay, el dueño del concepto;
// si tampoco, el de la cuenta de fondos; y si nadie lo marcó, el Grupo Familiar.
export function miembroDe(idx, m) {
  return m.miembroId || duenoExplicito(idx, idx.cuentas.get(m.conceptoId)) || duenoExplicito(idx, idx.cuentas.get(m.cuentaId)) || GRUPO_ID;
}

// Saldo de cada cuenta de fondos hasta una fecha (saldo inicial + movimientos).
export function saldos(doc, idx, hasta = '9999-12-31') {
  const s = new Map();
  for (const c of doc.cuentas) if (!c._d && esFondo(c) && c.imputable) s.set(c.id, c.saldoInicial || 0);
  const add = (id, v) => s.set(id, (s.get(id) || 0) + v);
  for (const m of doc.movimientos) {
    if (m._d || m.fecha > hasta) continue;
    if (m.tipo === 'I') add(m.cuentaId, m.importe);
    else if (m.tipo === 'G') add(m.cuentaId, -m.importe);
    else if (m.tipo === 'T') { add(m.cuentaId, -m.importe); add(m.destinoId, m.importeDestino ?? m.importe); }
  }
  for (const [k, v] of s) s.set(k, r2(v));
  return s;
}

// Lo que se debe hoy en una cuenta de tarjetas y deudas (su saldo, negativo, pasado a positivo); null si la cuenta no es de ese tipo.
// Sirve para pagar el total de una tarjeta aunque el importe cambie cada mes.
export function deudaDe(doc, idx, cuentaId, hasta = '9999-12-31') {
  const c = idx.cuentas.get(cuentaId);
  if (!c || c.tipo !== 'P') return null;
  const s = saldos(doc, idx, hasta).get(cuentaId) ?? 0;
  return s < 0 ? r2(-s) : 0;
}
// Texto de ayuda para una transferencia pendiente hacia una tarjeta o deuda (vacío si no corresponde).
export function pistaDeuda(doc, idx, p, hasta = '9999-12-31') {
  if (!p || p.tipo !== 'T') return '';
  const d = deudaDe(doc, idx, p.destinoId, hasta); if (d === null) return '';
  const c = idx.cuentas.get(p.destinoId), pago = p.importeDestino ?? p.importe;
  if (d === 0) return `«${c.nombre}» no tiene deuda hoy.`;
  return d === pago ? `Coincide con lo que se debe hoy en «${c.nombre}» (${fmtMonto(d, c.moneda)}).`
    : `Hoy se debe ${fmtMonto(d, c.moneda)} en «${c.nombre}». Si vas a pagar otro importe, corrígelo.`;
}

export function textoMov(idx, m) {
  return norm([m.detalle, m.notas, m.comprobante, idx.cuentas.get(m.conceptoId)?.nombre, idx.cuentas.get(m.cuentaId)?.nombre,
    idx.cuentas.get(m.destinoId)?.nombre, idx.proveedores.get(m.proveedorId)?.nombre, idx.beneficiarios.get(m.beneficiarioId)?.nombre,
    nombreMiembro(idx, miembroDe(idx, m)), String(m.importe)].join(' '));
}
export const cmpMovDesc = (a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : ((b._c || 0) - (a._c || 0)) || (a.id < b.id ? 1 : -1));
export const cmpMovAsc = (a, b) => -cmpMovDesc(a, b);

// El valor '-' en un filtro significa "sin valor" (p. ej. movimientos sin proveedor).
const coincide = (valor, filtro) => (filtro === '-' ? !valor : valor === filtro);

// Primer mes («AAAA-MM») que tiene movimientos cargados, o null si todavía no hay ninguno (sirve para no dejar retroceder más allá de los datos).
export function primerMes(doc) {
  let min = '';
  for (const m of doc.movimientos) if (!m._d && m.fecha && (!min || m.fecha < min)) min = m.fecha;
  return min ? min.slice(0, 7) : null;
}

export function filtrarMov(doc, idx, f = {}) {
  const txt = f.texto ? norm(f.texto) : '';
  const res = [];
  for (const m of doc.movimientos) {
    if (m._d) continue;
    if (f.desde && m.fecha < f.desde) continue;
    if (f.hasta && m.fecha > f.hasta) continue;
    if (f.tipo && m.tipo !== f.tipo) continue;
    if (f.cuentaId && m.cuentaId !== f.cuentaId && m.destinoId !== f.cuentaId) continue;
    if (f.miembroId && miembroDe(idx, m) !== (f.miembroId === '-' ? GRUPO_ID : f.miembroId)) continue;   // '-' (filtro de versiones anteriores) = Grupo Familiar
    if (f.proveedorId && !coincide(m.proveedorId, f.proveedorId)) continue;
    if (f.beneficiarioId && !coincide(m.beneficiarioId, f.beneficiarioId)) continue;
    if (f.conceptoId && !coincide(m.conceptoId, f.conceptoId)) continue;
    if (f.rubroId) {
      const r = ancestro(idx, idx.cuentas.get(m.conceptoId), 2);
      if (!coincide(r?.id, f.rubroId)) continue;
    }
    if (f.moneda && monedaMov(idx, m) !== f.moneda) continue;
    if (f.conciliado === true && !m.conciliado) continue;
    if (f.conciliado === false && m.conciliado) continue;
    if (txt && !textoMov(idx, m).includes(txt)) continue;
    res.push(m);
  }
  return res.sort(cmpMovDesc);
}

export function totales(idx, movs, moneda) {
  let i = 0, g = 0;
  for (const m of movs) {
    if (moneda && monedaMov(idx, m) !== moneda) continue;
    if (m.tipo === 'I') i += m.importe; else if (m.tipo === 'G') g += m.importe;
  }
  return { ingresos: r2(i), gastos: r2(g), neto: r2(i - g) };
}

function claveDe(idx, m, dim) {
  const nom = (map, id, vacio) => { const x = map.get(id); return { clave: id || '-', nombre: x ? x.nombre : (id ? '(eliminado)' : vacio) }; };
  switch (dim) {
    case 'rubro': { const r = ancestro(idx, idx.cuentas.get(m.conceptoId), 2); return { clave: r?.id || '-', nombre: r?.nombre || '(sin concepto)' }; }
    case 'concepto': return nom(idx.cuentas, m.conceptoId, '(sin concepto)');
    case 'miembro': { const id = miembroDe(idx, m); return { clave: id, nombre: nombreMiembro(idx, id) }; }
    case 'proveedor': return nom(idx.proveedores, m.proveedorId, '(sin proveedor)');
    case 'beneficiario': return nom(idx.beneficiarios, m.beneficiarioId, '(sin beneficiario)');
    case 'cuenta': return nom(idx.cuentas, m.cuentaId, '(sin cuenta)');
    case 'mes': return { clave: m.fecha.slice(0, 7), nombre: fmtMes(m.fecha.slice(0, 7)), orden: m.fecha.slice(0, 7) };
    case 'dia': { const d = diaSemana(m.fecha); return { clave: String(d), nombre: DIAS[d], orden: String((d + 6) % 7) }; }
    default: return { clave: '-', nombre: '-' };
  }
}

// Agrupa gastos (G) o ingresos (I) por una variable de análisis.
export function agrupar(idx, movs, { medida = 'G', dim = 'rubro', moneda } = {}) {
  const mapa = new Map(); let total = 0;
  for (const m of movs) {
    if (m.tipo !== medida) continue;
    if (moneda && monedaMov(idx, m) !== moneda) continue;
    const k = claveDe(idx, m, dim);
    const o = mapa.get(k.clave) || { ...k, total: 0, n: 0 };
    o.total += m.importe; o.n++; total += m.importe; mapa.set(k.clave, o);
  }
  const T = r2(total);
  const filas = [...mapa.values()].map(o => ({ ...o, total: r2(o.total), pct: T ? (o.total / T) * 100 : 0, prom: o.n ? r2(o.total / o.n) : 0 }));
  if (dim === 'mes' || dim === 'dia') filas.sort((a, b) => (a.orden < b.orden ? -1 : 1));
  else filas.sort((a, b) => b.total - a.total);
  return { filas, total: T, n: filas.reduce((s, o) => s + o.n, 0) };
}

export function resumenMeses(idx, movs, moneda, meses) {
  const o = new Map(meses.map(ym => [ym, { ingresos: 0, gastos: 0 }]));
  for (const m of movs) {
    if (m.tipo === 'T') continue;
    if (moneda && monedaMov(idx, m) !== moneda) continue;
    const r = o.get(m.fecha.slice(0, 7)); if (!r) continue;
    if (m.tipo === 'I') r.ingresos += m.importe; else r.gastos += m.importe;
  }
  return meses.map(ym => { const r = o.get(ym); return { mes: ym, ingresos: r2(r.ingresos), gastos: r2(r.gastos), neto: r2(r.ingresos - r.gastos) }; });
}

// Ingresos, gastos y resultado de cada miembro (el Grupo Familiar cuenta como un miembro más; va al final).
// Las transferencias entre cuentas no son ni ingreso ni gasto, así que no entran.
export function resultadoPorMiembro(idx, movs, moneda) {
  const mapa = new Map();
  for (const m of movs) {
    if (m.tipo === 'T') continue;
    if (moneda && monedaMov(idx, m) !== moneda) continue;
    const id = miembroDe(idx, m);
    const o = mapa.get(id) || { clave: id, nombre: nombreMiembro(idx, id), ingresos: 0, gastos: 0, n: 0 };
    if (m.tipo === 'I') o.ingresos += m.importe; else o.gastos += m.importe;
    o.n++; mapa.set(id, o);
  }
  const orden = [...idx.miembros.keys()];
  const pos = id => (id === GRUPO_ID ? Infinity : orden.indexOf(id) < 0 ? orden.length : orden.indexOf(id));
  const filas = [...mapa.values()].map(o => ({ ...o, ingresos: r2(o.ingresos), gastos: r2(o.gastos), neto: r2(o.ingresos - o.gastos) }))
    .sort((a, b) => (pos(a.clave) === pos(b.clave) ? 0 : pos(a.clave) < pos(b.clave) ? -1 : 1));
  const ingresos = r2(filas.reduce((s, f) => s + f.ingresos, 0)), gastos = r2(filas.reduce((s, f) => s + f.gastos, 0));
  return { filas, ingresos, gastos, neto: r2(ingresos - gastos) };
}

// Cuadro concepto × mes (rubros con sus conceptos).
export function pivot(idx, movs, medida, moneda, meses) {
  const val = new Map();
  for (const m of movs) {
    if (m.tipo !== medida) continue;
    if (moneda && monedaMov(idx, m) !== moneda) continue;
    const k = m.conceptoId || '-'; let mm = val.get(k);
    if (!mm) val.set(k, mm = new Map());
    const ym = m.fecha.slice(0, 7); mm.set(ym, (mm.get(ym) || 0) + m.importe);
  }
  const rubros = new Map();
  for (const [cid, mm] of val) {
    const c = idx.cuentas.get(cid), r = c ? ancestro(idx, c, 2) : null, rid = r?.id || '-';
    let R = rubros.get(rid);
    if (!R) rubros.set(rid, R = { id: rid, codigo: r?.codigo || '9', nombre: r?.nombre || '(sin concepto)', hijos: [] });
    R.hijos.push({ id: cid, codigo: c?.codigo || '9', nombre: c?.nombre || '(sin concepto)', mm });
  }
  const filas = [], tot = meses.map(() => 0);
  const suma = v => r2(v.reduce((a, b) => a + b, 0));
  [...rubros.values()].sort((a, b) => cmpCodigo(a.codigo, b.codigo)).forEach(R => {
    R.hijos.sort((a, b) => cmpCodigo(a.codigo, b.codigo));
    const vr = meses.map(ym => r2(R.hijos.reduce((s, h) => s + (h.mm.get(ym) || 0), 0)));
    filas.push({ nivel: 1, id: R.id, codigo: R.codigo, nombre: R.nombre, valores: vr, total: suma(vr) });
    vr.forEach((v, i) => { tot[i] += v; });
    R.hijos.forEach(h => {
      const v = meses.map(ym => r2(h.mm.get(ym) || 0));
      filas.push({ nivel: 2, id: h.id, codigo: h.codigo, nombre: h.nombre, valores: v, total: suma(v) });
    });
  });
  const tv = tot.map(r2);
  return { meses, filas, totales: tv, total: suma(tv) };
}

// Saldos al cierre de cada mes (para el gráfico de evolución).
export function evolucionSaldos(doc, idx, meses) {
  return meses.map(ym => ({ mes: ym, saldos: saldos(doc, idx, ultimoDia(ym)) }));
}

// Presupuesto del mes frente a lo real y a lo pendiente.
//  · real: gastos ya registrados en el mes (es lo único que cuentan los saldos y los demás reportes).
//  · pendiente: cuotas programadas del mes que todavía no se registraron. No son gastos hechos, pero ya comprometen el
//    presupuesto. Una cuota registrada deja de ser pendiente y pasa a ser un gasto real: nunca se cuenta dos veces.
// dif y pct comparan solo lo real; difProy y pctProy suman también lo pendiente. Las cuotas de ingreso se suman aparte
// (ingresosPend) y las transferencias no entran: mover plata entre cuentas propias no es gastar.
export function presupuestoVsReal(doc, idx, ym, moneda) {
  const real = new Map(), pend = new Map(); let totalReal = 0, totalPend = 0, ingresosPend = 0;
  for (const m of doc.movimientos) {
    if (m._d || m.tipo !== 'G' || m.fecha.slice(0, 7) !== ym) continue;
    if (moneda && monedaMov(idx, m) !== moneda) continue;
    real.set(m.conceptoId, (real.get(m.conceptoId) || 0) + m.importe); totalReal += m.importe;
  }
  for (const q of abiertos(doc)) {
    if (q.fecha.slice(0, 7) !== ym || (moneda && monedaMov(idx, q) !== moneda)) continue;
    if (q.tipo === 'G') { pend.set(q.conceptoId, (pend.get(q.conceptoId) || 0) + q.importe); totalPend += q.importe; }
    else if (q.tipo === 'I') ingresosPend += q.importe;
  }
  const filas = []; let totPres = 0, realPres = 0, pendPres = 0;
  for (const p of doc.presupuestos) {
    if (p._d || (p.moneda || 'ARS') !== moneda) continue;
    const c = idx.cuentas.get(p.conceptoId); if (!c || c._d) continue;
    const r = r2(real.get(p.conceptoId) || 0), q = r2(pend.get(p.conceptoId) || 0);
    filas.push({
      id: p.conceptoId, codigo: c.codigo, nombre: c.nombre, presupuesto: p.importe, real: r, dif: r2(p.importe - r), pct: p.importe ? (r / p.importe) * 100 : 0,
      pendiente: q, proyectado: r2(r + q), difProy: r2(p.importe - r - q), pctProy: p.importe ? ((r + q) / p.importe) * 100 : 0,
    });
    totPres += p.importe; realPres += r; pendPres += q;
  }
  filas.sort((a, b) => cmpCodigo(a.codigo, b.codigo));
  return {
    filas, presupuesto: r2(totPres), real: r2(realPres), pendiente: r2(pendPres),
    sinPresupuesto: r2(totalReal - realPres), sinPresupuestoPend: r2(totalPend - pendPres),
    totalReal: r2(totalReal), totalPend: r2(totalPend), ingresosPend: r2(ingresosPend),
  };
}

// Gastos, ingresos y transferencias de una lista de cuotas, por moneda de la cuenta: { ARS: { G, I, T }, USD: {…} }.
export function totalesPendientes(idx, lista) {
  const out = {};
  for (const p of lista) {
    const o = (out[monedaMov(idx, p)] ||= { G: 0, I: 0, T: 0 });
    o[p.tipo] = r2((o[p.tipo] || 0) + p.importe);
  }
  return out;
}

// ---------- Cotizaciones y patrimonio ----------
// Cotización de una moneda para una fecha: la última cargada con fecha igual o anterior (nunca una posterior).
// La moneda base vale 1. Devuelve { tasa, fecha, origen, id } o null si todavía no hay ninguna.
export function cotizacionVigente(doc, moneda, fecha, base = 'ARS') {
  if (!moneda || moneda === base) return { tasa: 1, fecha, origen: 'base' };
  let m = null;
  for (const q of doc.cotizaciones || []) {
    if (q._d || q.moneda !== moneda || q.fecha > fecha) continue;
    if (!m || q.fecha > m.fecha || (q.fecha === m.fecha && (q._u || 0) > (m._u || 0))) m = q;
  }
  return m ? { tasa: m.tasa, fecha: m.fecha, origen: m.origen || 'manual', id: m.id } : null;
}
// La cotización más cercana a una fecha (antes o después): sirve para detectar un valor tipeado de más o de menos.
export function cotizacionCercana(doc, moneda, fecha, excluirId = '') {
  let m = null, dm = Infinity;
  for (const q of doc.cotizaciones || []) {
    if (q._d || q.moneda !== moneda || q.id === excluirId) continue;
    const d = Math.abs(difDias(q.fecha, fecha));
    if (d < dm) { m = q; dm = d; }
  }
  return m;
}
// Primera cotización cargada después de una fecha (para explicar por qué falta).
export function cotizacionPosterior(doc, moneda, fecha) {
  let m = null;
  for (const q of doc.cotizaciones || []) if (!q._d && q.moneda === moneda && q.fecha > fecha && (!m || q.fecha < m.fecha)) m = q;
  return m;
}

// Patrimonio a una fecha: saldo de todas las cuentas de fondos (activos) y tarjetas/deudas (pasivos, con saldo negativo)
// valuado en la moneda base con la cotización vigente a esa fecha. Si falta la cotización de una moneda, esas cuentas
// no se suman al total y se informan en `sinCotizacion` (no se inventa ningún valor).
// Además de los totales, lo separa por plazo (C corto / L largo, según lo marcado en cada cuenta) y por dueño, y calcula
//  · liquidez = activos de corto plazo ÷ pasivos de corto plazo (veces),
//  · solvencia = patrimonio neto ÷ pasivos totales (veces);
// ambas son null si no hay deudas (no se puede dividir por cero). Con `miembroId` se mira solo lo de ese dueño.
export function patrimonio(doc, idx, fecha, base = 'ARS', { miembroId = '' } = {}) {
  const sal = saldos(doc, idx, fecha); let filas = [];
  for (const c of doc.cuentas) {
    if (c._d || !esFondo(c) || !c.imputable) continue;
    const saldo = sal.get(c.id) || 0;
    if (!saldo && c.activo === false) continue;
    const moneda = c.moneda || base, cot = cotizacionVigente(doc, moneda, fecha, base);
    filas.push({
      id: c.id, codigo: c.codigo, nombre: c.nombre, tipo: c.tipo, moneda, saldo, activa: c.activo !== false,
      plazo: plazoDe(idx, c), miembroId: duenoDe(idx, c), duenoMarcado: duenoExplicito(idx, c),
      tasa: cot ? cot.tasa : null, fechaCot: cot ? cot.fecha : null, origen: cot ? cot.origen : null,
      dias: cot && cot.origen !== 'base' ? difDias(fecha, cot.fecha) : 0,
      valor: cot ? r2(saldo * cot.tasa) : (saldo ? null : 0),
    });
  }
  if (miembroId) { const quien = miembroId === '-' ? GRUPO_ID : miembroId; filas = filas.filter(f => f.miembroId === quien); }
  filas.sort((a, b) => (a.tipo === b.tipo ? cmpCodigo(a.codigo, b.codigo) : a.tipo < b.tipo ? -1 : 1));
  const suma = (tipo, plazo) => r2(filas.filter(f => f.tipo === tipo && (!plazo || f.plazo === plazo) && f.valor != null).reduce((s, f) => s + f.valor, 0));
  const activos = suma('A'), pasivos = suma('P'), neto = r2(activos + pasivos);
  const plazos = {};
  for (const z of ['C', 'L']) { const a = suma('A', z), p = suma('P', z); plazos[z] = { activos: a, pasivos: p, neto: r2(a + p) }; }
  const liquidez = plazos.C.pasivos < 0 ? r2(plazos.C.activos / Math.abs(plazos.C.pasivos)) : null;
  const solvencia = pasivos < 0 ? r2(neto / Math.abs(pasivos)) : null;
  const por = new Map();
  for (const f of filas) {
    const o = por.get(f.moneda) || { moneda: f.moneda, saldo: 0, valor: 0, tasa: f.tasa, fechaCot: f.fechaCot, dias: f.dias, origen: f.origen, falta: false };
    o.saldo += f.saldo; if (f.valor != null) o.valor += f.valor; else o.falta = true;
    por.set(f.moneda, o);
  }
  const porMoneda = [...por.values()].map(o => ({ ...o, saldo: r2(o.saldo), valor: r2(o.valor) }))
    .sort((a, b) => (a.moneda === base ? -1 : b.moneda === base ? 1 : a.moneda.localeCompare(b.moneda)));
  const sinCotizacion = porMoneda.filter(o => o.falta).map(o => ({ moneda: o.moneda, posterior: cotizacionPosterior(doc, o.moneda, fecha)?.fecha || null }));
  // Por dueño: lo de cada miembro y, aparte, lo de la familia en conjunto (el Grupo Familiar va al final, sin repartirlo).
  const pm = new Map();
  for (const f of filas) {
    if (f.valor == null || !f.valor) continue;
    const o = pm.get(f.miembroId) || { clave: f.miembroId, nombre: nombreMiembro(idx, f.miembroId), activos: 0, pasivos: 0 };
    if (f.tipo === 'A') o.activos += f.valor; else o.pasivos += f.valor;
    pm.set(f.miembroId, o);
  }
  const orden = [...idx.miembros.keys()];
  const pos = id => (id === GRUPO_ID ? Infinity : orden.indexOf(id) < 0 ? orden.length : orden.indexOf(id));
  const porMiembro = [...pm.values()].map(o => ({ ...o, activos: r2(o.activos), pasivos: r2(o.pasivos), neto: r2(o.activos + o.pasivos) }))
    .map(o => ({ ...o, pct: neto > 0 ? (o.neto / neto) * 100 : null }))
    .sort((a, b) => (pos(a.clave) === pos(b.clave) ? 0 : pos(a.clave) < pos(b.clave) ? -1 : 1));
  return { fecha, base, filas, activos, pasivos, neto, plazos, liquidez, solvencia, porMiembro, porMoneda, sinCotizacion };
}
