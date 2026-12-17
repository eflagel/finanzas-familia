// exportar.js — exportación a CSV (se abre directo en Excel con configuración regional de Argentina).
import { csv, fmtFecha } from './util.js';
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
