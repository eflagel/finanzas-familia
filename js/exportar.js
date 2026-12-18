// exportar.js — exportación a CSV (se abre directo en Excel con configuración regional de Argentina).
import { csv, fmtFecha, hoy } from './util.js';
import { nombreFrecuencia, textoRegla } from './recurrencia.js';
import * as C from './calc.js';

export function csvMovimientos(doc, movs) {
  const idx = C.indices(doc);
  const filas = [['Fecha', 'Tipo', 'Cuenta de fondos', 'Cuenta destino', 'Código concepto', 'Concepto', 'Rubro', 'Importe', 'Moneda', 'Importe destino', 'Detalle', 'Proveedor', 'Beneficiario', 'Miembro', 'Comprobante', 'Conciliado', 'Notas']];
  const TIPO = { G: 'Gasto', I: 'Ingreso', T: 'Transferencia' };
  for (const m of [...movs].sort(C.cmpMovAsc)) {
    const c = idx.cuentas.get(m.conceptoId), f = idx.cuentas.get(m.cuentaId), d = idx.cuentas.get(m.destinoId);
    const rub = c ? C.ancestro(idx, c, 2) : null;
    filas.push([fmtFecha(m.fecha), TIPO[m.tipo] || m.tipo, f?.nombre || '', d?.nombre || '', c?.codigo || '', c?.nombre || '', rub && rub.id !== c?.id ? rub.nombre : '',
      m.importe, f?.moneda || '', m.tipo === 'T' ? (m.importeDestino ?? m.importe) : '', m.detalle || '', idx.proveedores.get(m.proveedorId)?.nombre || '',
      idx.beneficiarios.get(m.beneficiarioId)?.nombre || '', C.nombreMiembro(idx, C.miembroDe(idx, m)), m.comprobante || '', m.conciliado ? 'Sí' : '', m.notas || '']);
  }
  return csv(filas);
}

export function csvPlan(doc) {
  const idx = C.indices(doc);
  const filas = [['Código', 'Nombre', 'Tipo', 'Imputable', 'Activa', 'Moneda', 'Saldo inicial', 'Miembro (dueño)', 'Plazo']];
  const T = { A: 'Fondos', P: 'Tarjetas y deudas', I: 'Ingreso', G: 'Gasto' };
  for (const c of [...doc.cuentas].filter(c => !c._d).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }))) {
    filas.push([c.codigo, c.nombre, T[c.tipo], c.imputable ? 'Sí' : 'No', c.activo === false ? 'No' : 'Sí', c.moneda || '', c.saldoInicial ?? '',
      C.nombreMiembro(idx, C.duenoDe(idx, c)), C.esFondo(c) ? (C.plazoDe(idx, c) === 'L' ? 'Largo plazo' : 'Corto plazo') : '']);
  }
  return csv(filas);
}

// Movimientos programados que todavía no se registraron (de la fecha más cercana a la más lejana).
export function csvPendientes(doc, lista, hoyIso = hoy()) {
  const idx = C.indices(doc), TIPO = { G: 'Gasto', I: 'Ingreso', T: 'Transferencia' };
  const filas = [['Fecha', 'Estado', 'Tipo', 'Cuenta de fondos', 'Cuenta destino', 'Concepto', 'Importe', 'Moneda', 'Importe destino', 'Detalle', 'Proveedor', 'Beneficiario', 'Miembro',
    'Cuota', 'Se repite', 'Débito directo', 'Se registra solo', 'Notas']];
  for (const p of lista) {
    const c = idx.cuentas.get(p.conceptoId), f = idx.cuentas.get(p.cuentaId), d = idx.cuentas.get(p.destinoId);
    const rep = p.frec && (p.total || 1) > 1 ? nombreFrecuencia(p.frec) + (p.regla && p.regla.t !== 'dia' ? ` (${textoRegla(p.regla)})` : '') : '';
    filas.push([fmtFecha(p.fecha), p.fecha < hoyIso ? 'Vencido' : p.fecha === hoyIso ? 'Vence hoy' : 'Pendiente', TIPO[p.tipo] || p.tipo, f?.nombre || '', d?.nombre || '', c?.nombre || '',
      p.importe, f?.moneda || '', p.tipo === 'T' ? (p.importeDestino ?? p.importe) : '', p.detalle || '', idx.proveedores.get(p.proveedorId)?.nombre || '', idx.beneficiarios.get(p.beneficiarioId)?.nombre || '',
      C.nombreMiembro(idx, C.miembroDe(idx, p)), (p.total || 1) > 1 ? `${p.nro}/${p.total}` : '', rep, p.debito ? 'Sí' : '', p.debito && p.auto ? 'Sí' : '', p.notas || '']);
  }
  return csv(filas);
}
