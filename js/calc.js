// calc.js — cálculos puros: saldos, filtros, agrupaciones y tablas para reportes.
import { cmpCodigo, norm, r2, ultimoDia, diaSemana, fmtMes, DIAS, difDias } from './util.js';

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

export function textoMov(idx, m) {
  return norm([m.detalle, m.notas, m.comprobante, idx.cuentas.get(m.conceptoId)?.nombre, idx.cuentas.get(m.cuentaId)?.nombre,
    idx.cuentas.get(m.destinoId)?.nombre, idx.proveedores.get(m.proveedorId)?.nombre, idx.beneficiarios.get(m.beneficiarioId)?.nombre,
    idx.miembros.get(m.miembroId)?.nombre, String(m.importe)].join(' '));
}
export const cmpMovDesc = (a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : ((b._c || 0) - (a._c || 0)) || (a.id < b.id ? 1 : -1));
export const cmpMovAsc = (a, b) => -cmpMovDesc(a, b);

// El valor '-' en un filtro significa "sin valor" (p. ej. movimientos sin proveedor).
const coincide = (valor, filtro) => (filtro === '-' ? !valor : valor === filtro);

export function filtrarMov(doc, idx, f = {}) {
  const txt = f.texto ? norm(f.texto) : '';
  const res = [];
  for (const m of doc.movimientos) {
    if (m._d) continue;
    if (f.desde && m.fecha < f.desde) continue;
    if (f.hasta && m.fecha > f.hasta) continue;
    if (f.tipo && m.tipo !== f.tipo) continue;
    if (f.cuentaId && m.cuentaId !== f.cuentaId && m.destinoId !== f.cuentaId) continue;
    if (f.miembroId && !coincide(m.miembroId, f.miembroId)) continue;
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
    case 'miembro': return nom(idx.miembros, m.miembroId, '(sin asignar)');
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

export function presupuestoVsReal(doc, idx, ym, moneda) {
  const real = new Map(); let totalReal = 0;
  for (const m of doc.movimientos) {
    if (m._d || m.tipo !== 'G' || m.fecha.slice(0, 7) !== ym) continue;
    if (moneda && monedaMov(idx, m) !== moneda) continue;
    real.set(m.conceptoId, (real.get(m.conceptoId) || 0) + m.importe); totalReal += m.importe;
  }
  const filas = []; let totPres = 0, realPres = 0;
  for (const p of doc.presupuestos) {
    if (p._d || (p.moneda || 'ARS') !== moneda) continue;
    const c = idx.cuentas.get(p.conceptoId); if (!c || c._d) continue;
    const r = r2(real.get(p.conceptoId) || 0);
    filas.push({ id: p.conceptoId, codigo: c.codigo, nombre: c.nombre, presupuesto: p.importe, real: r, dif: r2(p.importe - r), pct: p.importe ? (r / p.importe) * 100 : 0 });
    totPres += p.importe; realPres += r;
  }
  filas.sort((a, b) => cmpCodigo(a.codigo, b.codigo));
  return { filas, presupuesto: r2(totPres), real: r2(realPres), sinPresupuesto: r2(totalReal - realPres), totalReal: r2(totalReal) };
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
export function patrimonio(doc, idx, fecha, base = 'ARS') {
  const sal = saldos(doc, idx, fecha), filas = [];
  for (const c of doc.cuentas) {
    if (c._d || !esFondo(c) || !c.imputable) continue;
    const saldo = sal.get(c.id) || 0;
    if (!saldo && c.activo === false) continue;
    const moneda = c.moneda || base, cot = cotizacionVigente(doc, moneda, fecha, base);
    filas.push({
      id: c.id, codigo: c.codigo, nombre: c.nombre, tipo: c.tipo, moneda, saldo, activa: c.activo !== false,
      tasa: cot ? cot.tasa : null, fechaCot: cot ? cot.fecha : null, origen: cot ? cot.origen : null,
      dias: cot && cot.origen !== 'base' ? difDias(fecha, cot.fecha) : 0,
      valor: cot ? r2(saldo * cot.tasa) : (saldo ? null : 0),
    });
  }
  filas.sort((a, b) => (a.tipo === b.tipo ? cmpCodigo(a.codigo, b.codigo) : a.tipo < b.tipo ? -1 : 1));
  const suma = tipo => r2(filas.filter(f => f.tipo === tipo && f.valor != null).reduce((s, f) => s + f.valor, 0));
  const activos = suma('A'), pasivos = suma('P');
  const por = new Map();
  for (const f of filas) {
    const o = por.get(f.moneda) || { moneda: f.moneda, saldo: 0, valor: 0, tasa: f.tasa, fechaCot: f.fechaCot, dias: f.dias, origen: f.origen, falta: false };
    o.saldo += f.saldo; if (f.valor != null) o.valor += f.valor; else o.falta = true;
    por.set(f.moneda, o);
  }
  const porMoneda = [...por.values()].map(o => ({ ...o, saldo: r2(o.saldo), valor: r2(o.valor) }))
    .sort((a, b) => (a.moneda === base ? -1 : b.moneda === base ? 1 : a.moneda.localeCompare(b.moneda)));
  const sinCotizacion = porMoneda.filter(o => o.falta).map(o => ({ moneda: o.moneda, posterior: cotizacionPosterior(doc, o.moneda, fecha)?.fecha || null }));
  return { fecha, base, filas, activos, pasivos, neto: r2(activos + pasivos), porMoneda, sinCotizacion };
}
