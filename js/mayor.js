// mayor.js — Mayor de cuentas (libro mayor): para cada cuenta elegida, el saldo inicial (antes de la fecha Desde), los
// movimientos del período con su debe, su haber y el saldo acumulado, y el saldo final (a la fecha Hasta). Funciones puras.
//
// Convención (la misma de los saldos de la app):
//  · Fondos, tarjetas y deudas: «Debe» es lo que SUMA al saldo (entra dinero, se paga una deuda) y «Haber» lo que RESTA
//    (sale dinero, se compra con la tarjeta). El saldo es el de la app: lo que se debe figura en negativo.
//  · Gastos: lo gastado va al Debe; una devolución, al Haber. Saldo = Debe − Haber (lo gastado, en positivo).
//  · Ingresos: lo cobrado va al Haber; una devolución, al Debe. Saldo = Haber − Debe (lo cobrado, en positivo).
// Un fondo siempre arrastra su historia (saldo inicial de la cuenta + todo lo anterior a Desde). Las cuentas de ingresos y de
// gastos no tienen saldo inicial propio: empiezan en cero al inicio del período, o del año, o del historial, según `acumula`.
import { cmpCodigo, r2, fmtFecha } from './util.js';
import { esFondo, cmpMovAsc, monedaDe, miembroDe, nombreMiembro } from './calc.js';

export const ACUMULA = [['periodo', 'Solo el período elegido'], ['anio', 'Acumulado del año'], ['todo', 'Acumulado desde el principio']];
export const grupoDe = c => (esFondo(c) ? 'F' : c.tipo);

// Las cuentas que reciben movimientos (imputables) que hay dentro de lo elegido: un rubro vale por todo lo que tiene adentro.
export function hojasDe(idx, ids) {
  const hijos = new Map();
  for (const c of idx.cuentas.values()) if (!c._d && c.padre) { if (!hijos.has(c.padre)) hijos.set(c.padre, []); hijos.get(c.padre).push(c); }
  const out = new Map();
  const ver = (c, g = 0) => {
    if (!c || c._d || g > 12) return;
    if (c.imputable) out.set(c.id, c); else for (const h of hijos.get(c.id) || []) ver(h, g + 1);
  };
  for (const id of ids || []) ver(idx.cuentas.get(id));
  return [...out.values()].sort((a, b) => cmpCodigo(a.codigo, b.codigo));
}

// Cómo se titula un movimiento en las listas: su detalle o, si no tiene, qué es.
export const tituloMov = (idx, m) => m.detalle || (m.tipo === 'T' ? 'Transferencia' : idx.cuentas.get(m.conceptoId)?.nombre || '(sin concepto)');

// → { desde, hasta, acumula, bloques: [...], sinBloque: [cuentas], error? }
// Cada bloque es una cuenta (los ingresos y gastos, además, uno por moneda: la cuenta no tiene moneda, el movimiento sí).
//   { id, cuentaId, cuenta, moneda, grupo, inicial, debe, haber, final, vacio, filas: [{ m, fecha, lado: 'D'|'H', debe, haber, saldo, contraId, otro }] }
// `contraId` es la cuenta del otro lado del movimiento; `otro` ({ importe, moneda }) aparece en una transferencia entre monedas distintas.
export function mayor(doc, idx, { cuentas = [], desde = '', hasta = '', acumula = 'periodo' } = {}) {
  const base = { desde, hasta, acumula, bloques: [], sinBloque: [] };
  if (desde && hasta && desde > hasta) return { ...base, error: 'rango' };
  const hojas = hojasDe(idx, cuentas), elegidas = new Map(hojas.map(c => [c.id, c]));
  const inicioAcum = acumula === 'todo' ? '' : acumula === 'anio' ? (desde ? desde.slice(0, 4) + '-01-01' : '') : desde;
  const bloques = new Map();
  const alta = (k, c, moneda, inicial) => {
    const b = { id: k, cuentaId: c.id, cuenta: c, moneda, grupo: grupoDe(c), signo: c.tipo === 'I' ? -1 : 1, inicial, saldo: inicial, debe: 0, haber: 0, final: inicial, vacio: false, filas: [] };
    bloques.set(k, b); return b;
  };
  // Un fondo existe aunque no tenga movimientos: su saldo inicial cuenta.
  for (const c of hojas) if (esFondo(c)) alta(c.id, c, c.moneda || 'ARS', r2(c.saldoInicial || 0));

  const lado = (m, cuentaId, l, importe, contraId, otro = null) => {
    const c = elegidas.get(cuentaId); if (!c) return;
    const fondo = esFondo(c), moneda = fondo ? c.moneda || 'ARS' : monedaDe(idx, m.cuentaId), k = fondo ? c.id : `${c.id}|${moneda}`;
    const b = bloques.get(k) || alta(k, c, moneda, 0);
    let imp = Number(importe) || 0;
    if (imp < 0) { imp = -imp; l = l === 'D' ? 'H' : 'D'; }            // un importe negativo va al lado contrario
    const delta = (l === 'D' ? imp : -imp) * b.signo;
    if (desde && m.fecha < desde) {                                     // antes del período: forma el saldo inicial
      if (fondo || m.fecha >= inicioAcum) { b.saldo = r2(b.saldo + delta); b.inicial = b.saldo; }
      return;
    }
    b.saldo = r2(b.saldo + delta);
    b.filas.push({ m, fecha: m.fecha, lado: l, debe: l === 'D' ? imp : 0, haber: l === 'H' ? imp : 0, saldo: b.saldo, contraId, otro });
    if (l === 'D') b.debe = r2(b.debe + imp); else b.haber = r2(b.haber + imp);
  };

  const movs = doc.movimientos.filter(m => !m._d && (!hasta || m.fecha <= hasta)).sort(cmpMovAsc);
  for (const m of movs) {
    if (m.tipo === 'T') {
      const sale = m.importe, entra = m.importeDestino ?? m.importe, monO = monedaDe(idx, m.cuentaId), monD = monedaDe(idx, m.destinoId), dist = monO !== monD;
      lado(m, m.cuentaId, 'H', sale, m.destinoId, dist ? { importe: entra, moneda: monD } : null);
      lado(m, m.destinoId, 'D', entra, m.cuentaId, dist ? { importe: sale, moneda: monO } : null);
    } else if (m.tipo === 'I' || m.tipo === 'G') {
      lado(m, m.cuentaId, m.tipo === 'I' ? 'D' : 'H', m.importe, m.conceptoId);                 // el fondo
      if (m.conceptoId) lado(m, m.conceptoId, m.tipo === 'G' ? 'D' : 'H', m.importe, m.cuentaId); // el concepto (ingreso o gasto)
    }
  }
  for (const b of bloques.values()) { b.final = b.saldo; b.vacio = !b.filas.length && !b.inicial && !b.final; }
  const lista = [...bloques.values()].sort((a, b) => cmpCodigo(a.cuenta.codigo, b.cuenta.codigo) || (a.moneda < b.moneda ? -1 : a.moneda > b.moneda ? 1 : 0));
  const con = new Set(lista.map(b => b.cuentaId));
  return { ...base, bloques: lista, sinBloque: hojas.filter(c => !con.has(c.id)) };
}

// Los totales de varios bloques solo se pueden sumar si son de la misma clase de cuenta y de la misma moneda.
export function sumable(bloques) {
  return bloques.length > 1 && bloques.every(b => b.grupo === bloques[0].grupo && b.moneda === bloques[0].moneda);
}

// Filas para exportar a Excel (CSV): una por movimiento, con el saldo inicial y el final de cada cuenta.
export function filasMayor(idx, res) {
  const TIPO = { G: 'Gasto', I: 'Ingreso', T: 'Transferencia' }, nom = id => idx.cuentas.get(id)?.nombre || '';
  const periodo = res.desde || res.hasta ? `${res.desde ? fmtFecha(res.desde) : 'el principio'} al ${res.hasta ? fmtFecha(res.hasta) : 'hoy'}` : 'Todo el historial';
  const out = [['Mayor de cuentas', periodo]];
  if (res.bloques.some(b => b.grupo !== 'F')) out.push(['Ingresos y gastos', (ACUMULA.find(a => a[0] === res.acumula) || ACUMULA[0])[1]]);
  out.push([], ['Cuenta', 'Código', 'Moneda', 'Fecha', 'Tipo', 'Movimiento', 'Cuenta (contrapartida)', 'Beneficiario', 'Proveedor', 'Miembro', 'Comprobante', 'Conciliado', 'Debe', 'Haber', 'Saldo', 'Notas']);
  for (const b of res.bloques) {
    if (b.vacio) continue;
    const ini = [b.cuenta.nombre, b.cuenta.codigo, b.moneda];
    out.push([...ini, res.desde ? fmtFecha(res.desde) : '', '', 'Saldo inicial', '', '', '', '', '', '', '', '', b.inicial, '']);
    for (const f of b.filas) {
      const m = f.m;
      out.push([...ini, fmtFecha(f.fecha), TIPO[m.tipo] || m.tipo, tituloMov(idx, m), nom(f.contraId), idx.beneficiarios.get(m.beneficiarioId)?.nombre || '', idx.proveedores.get(m.proveedorId)?.nombre || '',
        nombreMiembro(idx, miembroDe(idx, m)), m.comprobante || '', m.conciliado ? 'Sí' : '', f.lado === 'D' ? f.debe : '', f.lado === 'H' ? f.haber : '', f.saldo, m.notas || '']);
    }
    out.push([...ini, res.hasta ? fmtFecha(res.hasta) : '', '', 'Totales del período y saldo final', '', '', '', '', '', '', b.debe, b.haber, b.final, ''], []);
  }
  return out;
}
