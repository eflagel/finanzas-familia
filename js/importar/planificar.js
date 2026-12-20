// planificar.js — de las líneas de los extractos a los movimientos de la app (puro, sin DOM, sin tocar la base).
// Recibe los documentos ya leídos (procesar.js), la base actual y las reglas de la familia, y devuelve el archivo de cambios que
// «Importar cambios» sabe aplicar, más todo lo necesario para mostrar una vista previa y controlar los saldos contra cada extracto.
//
//   1. cada fuente (extracto, resumen de tarjeta) se asocia con su cuenta de fondos; lo que no tiene cuenta se informa y se saltea
//   2. se reconoce lo que aparece en dos fuentes (transferencias propias, pagos de tarjeta, compra de dólares, plazos fijos, fondos
//      comunes, sueldo contra recibo): es un solo movimiento, no un gasto y un ingreso
//   3. el resto se imputa con las reglas; lo que ninguna regla reconoce va a «a revisar»
//   4. se concilia con lo que la persona ya cargó a mano, se reconocen o crean los proveedores y beneficiarios, y se calculan los
//      saldos iniciales para que el saldo de la app a cada fecha coincida con el del extracto
//
// Es idempotente: cada línea deja su identidad en el campo `imp` del movimiento; lo ya importado no se vuelve a importar, y lo que
// la persona elimine no vuelve a aparecer.
import { juntarLineas, hash, ES_TARJETA } from './lineas.js';
import * as X from './cruces.js';
import { leerConfig, codigoDeFondo, cuentaDeConcepto } from './configuracion.js';
import { Maestros } from './maestros.js';
import { textos, claveDe, porDefecto, cuitDe, cuitPropio, signoDe, CTA_REVISAR, nombreVisible, titulo, normTexto } from './reglas.js';
import { diasEntre, colapsar } from './normalizar.js';
import { aplicarImportacion } from '../cambios.js';
import { indices, saldos } from '../calc.js';
import { FORMATO_CAMBIOS } from '../merge.js';

const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const cerca = (a, b, t = 0.011) => Math.abs(a - b) < t;
const dias = (a, b) => Math.abs(diasEntre(a, b));
const mask = s => String(s ?? '').replace(/\d{7,}/g, d => '…' + d.slice(-4));
const corto = s => String(s ?? '').replace(/\s*-\s*\d[\d\-/.]{5,}\s*$/, '').trim();
const esFondo = c => !!c && (c.tipo === 'A' || c.tipo === 'P');
// efecto de una línea en el saldo de su cuenta de fondos (en tarjetas, un consumo es deuda: baja el saldo)
const efecto = l => (ES_TARJETA.has(l.src) ? -l.importe : l.importe);
// qué le hace un movimiento al saldo de cada cuenta de fondos: [[cuentaId, delta]]
export const patas = m => (m.tipo === 'I' ? [[m.cuentaId, m.importe]] : m.tipo === 'G' ? [[m.cuentaId, -m.importe]]
  : [[m.cuentaId, -m.importe], [m.destinoId, m.importeDestino ?? m.importe]]);

function reunirRecibos(docs) {
  const out = [], vistos = new Set();
  docs.forEach((d, n) => {
    if (!d.recibo || (d.estado !== 'ok' && d.estado !== 'con_problemas')) return;
    const r = d.recibo, id = [r.periodo, r.tipo, r.fecha_pago, Number(r.neto).toFixed(2)].join('|');
    if (vistos.has(id)) return;
    vistos.add(id);
    out.push({ id, token: 'R' + hash('recibo|' + id), periodo: r.periodo, tipo: r.tipo, neto: r.neto, fecha_pago: r.fecha_pago, items: r.items || [], empleador: r.empleador || null, doc: n });
  });
  return out;
}

// Saldo de resumen de tarjeta por moneda: el formato cambia según la tarjeta.
const num = v => (v == null ? 0 : Number(v));
function saldoAnterior(f, mon) { const a = f.resumen?.saldo_ant; return a && typeof a === 'object' ? num(a[mon]) : (mon === 'ARS' ? num(a) : 0); }
function saldoCierre(f, mon) {
  const r = f.resumen || {}, t = r.total ?? r.saldo;
  return t && typeof t === 'object' ? num(t[mon]) : (mon === 'ARS' ? num(t) : 0);
}

// ------------------------------------------------------------------------------------------------------------------------------
export function planificar({ docs, db, reglas = [], opciones = {} }) {
  const op = { desde: '2026-01-01', ms: Date.now(), by: '', ...opciones };
  op.lote = op.lote || 'extractos-' + new Date(op.ms).toISOString().slice(0, 10);
  const cfg = leerConfig(reglas);
  const avisos = [...cfg.errores, ...cfg.motor.errores];

  // ---------------------------------------------------------------------------------------------------- cuentas
  const porCodigo = new Map((db.cuentas || []).filter(c => !c._d).map(c => [c.codigo, c]));
  const cuentasNuevas = [];
  const cta = codigo => porCodigo.get(codigo) || null;
  const crearCuenta = (codigo, nombre, tipo, padreCodigo, imputable) => {
    const padre = cta(padreCodigo);
    const c = { id: 'c:' + codigo, codigo, nombre, tipo, padre: padre ? padre.id : null, imputable, activo: true };
    cuentasNuevas.push(c); porCodigo.set(codigo, c);
    return c;
  };
  // «a revisar»: una cuenta por sentido; se crea la primera vez que hace falta
  const revisar = entra => {
    const [cod, nombre, tipo, rubro, nombreRubro, raiz] = entra
      ? [CTA_REVISAR.ingreso, 'Ingresos a revisar', 'I', '3.99', 'Pendiente de clasificar (ingresos)', '3']
      : [CTA_REVISAR.gasto, 'Gastos a revisar', 'G', '4.99', 'Pendiente de clasificar (egresos)', '4'];
    if (cta(cod)) return cta(cod);
    if (!cta(rubro)) crearCuenta(rubro, nombreRubro, tipo, raiz, false);
    return crearCuenta(cod, nombre, tipo, rubro, true);
  };
  const rol = n => cta(cfg.roles[n]);

  // ---------------------------------------------------------------------------------------------------- líneas y fondos
  const { lineas, repetidas } = juntarLineas(docs);
  const sinMapear = new Map();
  for (const l of lineas) {
    const cod = codigoDeFondo(cfg, l), c = cod ? cta(cod) : null;
    if (esFondo(c) && c.imputable !== false && (!c.moneda || c.moneda === l.moneda)) { l.fondo = c; continue; }
    const k = `${l.fid}|${l.moneda}`;
    const e = sinMapear.get(k) || { fid: l.fid, src: l.src, cuenta4: l.cuenta4, moneda: l.moneda, n: 0, desde: l.fechaEf, hasta: l.fechaEf, motivo: '' };
    e.n++; if (l.fechaEf < e.desde) e.desde = l.fechaEf; if (l.fechaEf > e.hasta) e.hasta = l.fechaEf;
    e.motivo = !cod ? 'No tiene cuenta de fondos asignada' : !c ? `No existe la cuenta ${cod}` : !esFondo(c) ? `La cuenta ${cod} no es de fondos` : `La cuenta ${cod} es de otra moneda`;
    sinMapear.set(k, e);
  }
  const L = lineas.filter(l => l.fondo);
  const porI = new Map(L.map(l => [l.i, l]));
  const cuitProp = cuitPropio(L.filter(l => !ES_TARJETA.has(l.src)));

  // ---------------------------------------------------------------------------------------------------- lo ya cargado
  const impSet = new Set(), tieneImp = new Set(), existentes = [];
  for (const m of db.movimientos || []) {
    if (m._d && m.deshecho) continue;                // dado de baja al deshacer una importación: se puede volver a importar
    if (m.imp) { for (const k of String(m.imp).split('+')) impSet.add(k); tieneImp.add(m.cuentaId); if (m.destinoId) tieneImp.add(m.destinoId); }
    else if (!m._d) existentes.push(m);
  }

  // ---------------------------------------------------------------------------------------------------- fuentes por fondo
  const fuentesDe = new Map();                       // id del fondo → { fondo, docs: [{ desde, hasta, ini, fin }], banco }
  const registrar = (fondo, banco, d) => {
    const e = fuentesDe.get(fondo.id) || { fondo, banco, docs: [], vistos: new Set() };
    const k = [d.desde, d.hasta, d.ini, d.fin].join('|');
    if (!e.vistos.has(k)) { e.vistos.add(k); e.docs.push(d); }
    fuentesDe.set(fondo.id, e);
  };
  for (const doc of docs) {
    if (doc.estado !== 'ok' && doc.estado !== 'con_problemas') continue;
    for (const f of doc.fuentes) {
      const esTj = ES_TARJETA.has(f.src);
      const fechas = f.movs.map(m => m.fecha).sort();
      for (const mon of esTj ? ['ARS', 'USD'] : [f.moneda]) {
        const cod = codigoDeFondo(cfg, { src: f.src, cuenta4: f.cuenta4, moneda: mon }), fondo = cod && cta(cod);
        if (!esFondo(fondo) || (fondo.moneda && fondo.moneda !== mon)) continue;
        if (esTj) registrar(fondo, false, { desde: null, hasta: f.resumen?.cierre || f.hasta, ini: -saldoAnterior(f, mon), fin: -saldoCierre(f, mon) });
        else if (f.ini != null && f.fin != null) registrar(fondo, true, { desde: f.desde || fechas[0] || null, hasta: f.hasta || fechas[fechas.length - 1] || null, ini: f.ini, fin: f.fin });
      }
    }
  }
  for (const e of fuentesDe.values()) e.docs.sort((a, b) => ((a.hasta || '') < (b.hasta || '') ? -1 : 1));

  // ¿hay un extracto cargado de esa cuenta que cubra esa fecha? (si lo hay y la otra pata no aparece, algo no cierra)
  const cubierta = (fondo, fecha) => { const e = fuentesDe.get(fondo.id); return !!e && e.banco && e.docs.some(d => d.desde && d.hasta && d.desde <= fecha && fecha <= d.hasta); };

  // ---------------------------------------------------------------------------------------------------- bloques
  // Un bloque es lo que sale de un mismo grupo de líneas: se importa entero o no se importa. Cada candidato = un movimiento.
  const bloques = [], diferidas = [], tomada = new Set();
  const libres = () => L.filter(l => !tomada.has(l.i));
  const dif = (l, motivo) => { tomada.add(l.i); diferidas.push({ l, motivo }); };
  function bloque(lineasB, fecha, specs, extra = {}) {
    const claves = [...lineasB.map(l => l.clave), ...(extra.claves || [])];
    const cands = specs.filter(Boolean).map((s, n) => ({
      rec: {
        id: 'i:' + hash(claves.join('+') + '|' + (s.rol ?? n)), tipo: s.tipo, fecha, cuentaId: s.fondo.id, conceptoId: s.concepto?.id || '',
        destinoId: s.destino?.id || '', importe: r2(s.importe), importeDestino: s.tipo === 'T' ? r2(s.importeDestino ?? s.importe) : null,
        detalle: s.detalle || '', notas: s.notas || '', comprobante: s.comprobante || '', proveedorId: '', beneficiarioId: '', miembroId: '',
        conciliado: true, imp: claves.join('+'), lote: op.lote,
      },
      rev: !!s.rev, ctp: s.ctp || null, grupo: extra.grupo || 'regla',
    }));
    bloques.push({ lineas: lineasB, claves, fecha, cands, grupo: extra.grupo || 'regla' });
    for (const l of lineasB) tomada.add(l.i);
    return cands;
  }
  const T = (fondo, destino, importe, importeDestino, detalle, extra = {}) => ({ tipo: 'T', fondo, destino, importe, importeDestino, detalle, ...extra });
  const fechaPar = (a, b) => ((a < op.desde) !== (b < op.desde) ? (a > b ? a : b) : a);       // un par que cruza el inicio cuenta en la fecha posterior

  // ---- 1) sueldo contra recibo
  const recibos = reunirRecibos(docs).filter(r => r.fecha_pago >= op.desde);
  const hab = X.emparejarHaberes(libres(), recibos);
  const recPorId = new Map(recibos.map(r => [r.id, r]));
  const fondosDeposito = new Map();
  const movsDeRecibo = (r, fondo, fecha) => {
    const efectos = new Map();                       // cuenta → efecto neto sobre el fondo
    const suma = (cuenta, v) => efectos.set(cuenta, r2((efectos.get(cuenta) || 0) + v));
    for (const it of r.items) {
      const v = it.columna === 'retenciones' ? -Math.abs(it.importe) : it.importe;
      if (!v) continue;
      let cod = cuentaDeConcepto(cfg, it, r.tipo);
      if (!cod) cod = it.columna === 'retenciones' ? (revisar(false).codigo) : it.cod === '99999' || it.columna === 'haberes' ? cfg.roles[r.tipo === 'SAC' ? 'aguinaldo' : 'sueldo'] : revisar(true).codigo;
      suma(cod, v);
    }
    // el empleador es la contraparte de todo lo del recibo: la regla de la familia le pone el nombre con que ya lo tiene cargado y el recibo, el CUIT
    const emp = r.empleador, pref = cfg.empleador;
    const ctp = emp?.cuit || emp?.nombre || pref?.nombre ? { nombre: pref?.nombre || emp?.nombre || '', cuit: emp?.cuit || '', tipo: pref?.tipo || 'B', crear: true } : null;
    const out = [];
    for (const [cod, e] of efectos) {
      if (Math.abs(e) < 0.005) continue;
      let c = cta(cod), tipo = e > 0 ? 'I' : 'G';
      if (!c) { avisos.push(`Recibo ${r.periodo}: no existe la cuenta ${cod}; va a «a revisar».`); c = revisar(e > 0); }
      else if ((c.tipo === 'I') !== (tipo === 'I')) { avisos.push(`Recibo ${r.periodo}: el concepto de la cuenta ${cod} tiene el signo contrario; va a «a revisar».`); c = revisar(e > 0); }
      const etq = (c.codigo === cfg.roles.sueldo ? (r.tipo === 'EXR' ? 'Sueldo (pago extraordinario)' : 'Sueldo') : c.codigo === cfg.roles.aguinaldo ? 'Aguinaldo' : corto(c.nombre)) + ' ' + r.periodo;
      out.push({ tipo, fondo, concepto: c, importe: Math.abs(e), detalle: etq, notas: `Recibo de haberes ${r.periodo}`, rol: 'rec:' + c.codigo, rev: c.codigo === CTA_REVISAR.gasto || c.codigo === CTA_REVISAR.ingreso, ctp });
    }
    const total = r2(out.reduce((a, s) => a + (s.tipo === 'I' ? s.importe : -s.importe), 0));
    if (!cerca(total, r.neto, 0.02)) avisos.push(`Recibo ${r.periodo}: los conceptos suman ${total.toFixed(2)} y el neto dice ${Number(r.neto).toFixed(2)}.`);
    return out;
  };
  for (const p of hab.pares) {
    const r = recPorId.get(p.recibo), d = porI.get(p.deposito);
    fondosDeposito.set(d.fondo.id, (fondosDeposito.get(d.fondo.id) || 0) + 1);
    bloque([d], d.fecha, movsDeRecibo(r, d.fondo, d.fecha), { claves: [r.token], grupo: 'recibo' });
  }
  const fondoHaberes = [...fondosDeposito.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const id of hab.sinDeposito) {
    const r = recPorId.get(id), f = fondoHaberes && porCodigoPorId(fondoHaberes);
    if (!f) { avisos.push(`El recibo ${r.periodo} no tiene un depósito en los extractos cargados y no sé en qué cuenta cayó.`); continue; }
    bloque([], r.fecha_pago, movsDeRecibo(r, f, r.fecha_pago), { claves: [r.token], grupo: 'recibo' });
  }
  function porCodigoPorId(id) { for (const c of porCodigo.values()) if (c.id === id) return c; return null; }

  // ---- 2) transferencias entre cuentas propias
  for (const p of X.emparejarPropias(libres(), cfg.propia)) {
    const a = porI.get(p.s), b = porI.get(p.e);
    bloque([a, b], fechaPar(a.fechaEf, b.fechaEf), [T(a.fondo, b.fondo, Math.abs(a.importe), Math.abs(b.importe), 'Transferencia a ' + corto(b.fondo.nombre))], { grupo: 'propia' });
  }

  // ---- 3) pagos de tarjeta: el débito del banco y el pago que figura en el resumen son un solo movimiento
  const tj = X.emparejarTarjetas(libres());
  for (const p of tj.pares) {
    const b = porI.get(p.banco), gl = p.lineas.map(i => porI.get(i));
    const fondoDe = mon => gl.find(l => l.moneda === mon)?.fondo;
    const fa = fondoDe('ARS'), fu = fondoDe('USD'), monto = Math.abs(b.importe);
    const nombre = f => 'Pago tarjeta ' + corto(f.nombre);
    const specs = [];
    if (p.modo === 'USD' && fu) specs.push(T(b.fondo, fu, p.usd, p.usd, nombre(fu), { rol: 'usd' }));
    else if (p.modo === 'ARS' && fa) specs.push(T(b.fondo, fa, p.ars, p.ars, nombre(fa), { rol: 'ars' }));
    else if (p.modo === 'ARS+USD') {
      if (fa && p.ars > 0.005) specs.push(T(b.fondo, fa, p.ars, p.ars, nombre(fa), { rol: 'ars' }));
      if (fu) specs.push(T(b.fondo, fu, r2(monto - (fa ? p.ars : 0)), p.usd, nombre(fu) + ` (USD a $${p.tc})`, { rol: 'usd' }));
    } else if (p.modo === 'USD+ARS') {
      if (fu) specs.push(T(b.fondo, fu, p.usd, p.usd, nombre(fu), { rol: 'usd' }));
      if (fa) specs.push(T(b.fondo, fa, r2(monto - (fu ? p.usd : 0)), p.ars, nombre(fa) + ` (pesos a $${p.tc})`, { rol: 'ars' }));
    }
    bloque([b, ...gl], b.fecha, specs, { grupo: 'tarjeta' });
  }
  // pagos del resumen sin débito en los extractos cargados: no se importan; el débito, si ya se cargó, los cubre
  for (const g of tj.sinDebito) for (const i of g.lineas) { const l = porI.get(i); if (l) dif(l, 'Pago de tarjeta que no figura en los extractos de banco cargados'); }
  // débitos del banco sin resumen: son pagos de la única tarjeta que pueden estar pagando
  const tarjetas = new Map();
  for (const l of L) if (ES_TARJETA.has(l.src)) {
    const t = tarjetas.get(l.fid) || { fid: l.fid, src: l.src, bancoFid: l.bancoFid || null, fondos: new Map() };
    t.fondos.set(l.moneda, l.fondo); tarjetas.set(l.fid, t);
  }
  for (const i of tj.debitosSinResumen) {
    const d = porI.get(i);
    const pos = X.tarjetasQuePaga(d, [...tarjetas.values()]).filter(t => t.fondos.has(d.moneda));
    if (pos.length !== 1) continue;
    const fc = pos[0].fondos.get(d.moneda);
    bloque([d], d.fecha, [T(d.fondo, fc, Math.abs(d.importe), Math.abs(d.importe), 'Pago tarjeta ' + corto(fc.nombre), { notas: 'El resumen que lo incluye no está cargado' })], { grupo: 'tarjeta' });
  }

  // ---- 4) compra de dólares
  const fx = X.emparejarDolares(libres());
  for (const p of fx.pares) {
    const a = porI.get(p.ars), u = porI.get(p.usd);
    bloque([a, u], a.fecha, [T(a.fondo, u.fondo, Math.abs(a.importe), Math.abs(u.importe), 'Compra de dólares' + (p.cotizacion ? ' a $' + p.cotizacion : ''))], { grupo: 'dolares' });
  }

  // ---- 5) plazos fijos y fondos comunes
  const inv = rol('inversiones'), interes = rol('intereses');
  const pfPrevio = venc => cfg.pfPrevios.find(x => x.fid === venc.fid && x.fecha === venc.fecha);
  for (const p of X.emparejarPlazosFijos(libres())) {
    const cons = p.cons != null ? porI.get(p.cons) : null, venc = p.venc != null ? porI.get(p.venc) : null;
    if (!inv) continue;
    if (cons && inv.moneda === cons.moneda) bloque([cons], cons.fecha, [T(cons.fondo, inv, Math.abs(cons.importe), Math.abs(cons.importe), 'Plazo fijo (constitución)')], { grupo: 'plazo' });
    if (venc && inv.moneda === venc.moneda) {
      const capital = p.principal ?? pfPrevio(venc)?.capital;
      if (capital == null) continue;                      // sin saber el capital no se puede separar el interés: queda para las reglas («a revisar»)
      const gan = r2(venc.importe - capital), specs = [T(inv, venc.fondo, capital, capital, 'Plazo fijo (vencimiento)', { rol: 'cap' })];
      if (gan > 0.004 && interes) specs.push({ tipo: 'I', fondo: venc.fondo, concepto: interes, importe: gan, detalle: 'Intereses de plazo fijo', rol: 'int' });
      bloque([venc], venc.fecha, specs, { grupo: 'plazo' });
    }
  }
  for (const f of X.repartirFondos(libres())) {
    const l = porI.get(f.i);
    if (!inv || inv.moneda !== l.moneda) continue;
    if (f.tipo === 'suscripcion') bloque([l], l.fecha, [T(l.fondo, inv, f.capital, f.capital, 'Fondo común (suscripción)')], { grupo: 'fondo' });
    else {
      const specs = [];
      if (f.capital > 0.004) specs.push(T(inv, l.fondo, f.capital, f.capital, 'Fondo común (rescate)', { rol: 'cap' }));
      if (f.rendimiento > 0.004 && interes) specs.push({ tipo: 'I', fondo: l.fondo, concepto: interes, importe: f.rendimiento, detalle: 'Rendimiento de fondo común', rol: 'rend' });
      bloque([l], l.fecha, specs, { grupo: 'fondo' });
    }
  }

  // ---- 6) operaciones anuladas por una devolución (no cambian nada)
  for (const p of X.emparejarAnuladas(libres(), normTexto)) bloque([porI.get(p.a), porI.get(p.b)], porI.get(p.a).fechaEf, [], { grupo: 'anulada' });

  // ---- 7) todo lo demás, con las reglas
  const maes = new Maestros(db, op.ms);
  const idxCuentas = new Map(); for (const c of porCodigo.values()) idxCuentas.set(c.id, c);
  const clasificar = l => {
    const t = textos(l), cuit = cuitDe(l, cuitProp), ctx = { txts: t, clave: claveDe(l), cuit };
    let res = cfg.motor.clasificar(l, ctx);
    // sin regla, el maestro que ya tiene ese CUIT puede traer su concepto habitual
    if (!res && cuit) {
      const m = maes.porCuitDe(cuit), conc = m && (m.r.conceptoId ? idxCuentas.get(m.r.conceptoId) : null);
      if (conc && (conc.tipo === 'G' || conc.tipo === 'I')) res = { cuenta: conc.codigo, contraparte: m.r.nombre, ctipo: m.tabla === 'proveedores' ? 'P' : 'B', detalle: '', conf: 'M', nota: '', canon: m.r.nombre, regla: null };
    }
    return { res: res || porDefecto(l, ctx), cuit, t };
  };
  const clasificadas = [];
  for (const l of libres()) {
    const { res, cuit, t } = clasificar(l);
    const entra = signoDe(l) > 0, monto = Math.abs(l.importe), fondo = l.fondo;
    let rev = false, nota = res.nota || '', cuenta = res.cuenta || '', spec = null;
    const aRevisar = (motivo) => { rev = true; if (motivo) nota = motivo; return revisar(entra); };
    let motivoT = '';
    const transferir = destino => {
      if (destino && destino.id === fondo.id) { motivoT = `Transferencia ${entra ? 'desde' : 'hacia'} otra cuenta tuya que no figura entre los extractos. Elige a qué cuenta corresponde`; return null; }
      if (!destino || (destino.moneda && fondo.moneda && destino.moneda !== fondo.moneda)) return null;
      if (cubierta(destino, l.fechaEf)) { motivoT = `Transferencia ${entra ? 'desde' : 'hacia'} ${corto(destino.nombre)} que no figura en el extracto de esa cuenta`; return null; }
      return entra ? T(destino, fondo, monto, monto) : T(fondo, destino, monto, monto);
    };
    if (cuenta === 'T:?' || cuenta === CTA_REVISAR.gasto || cuenta === CTA_REVISAR.ingreso) cuenta = '';
    if (cuenta.startsWith('T:')) {
      const destino = cta(cuenta.slice(2));
      spec = transferir(destino);
      if (!spec) { if (!destino) avisos.push(`Falta la cuenta ${cuenta.slice(2)} (la usa una regla de «${res.canon}»).`); spec = { tipo: entra ? 'I' : 'G', fondo, concepto: aRevisar(motivoT || 'Transferencia sin cuenta de destino conocida'), importe: monto }; }
    } else {
      let c = cuenta ? cta(cuenta) : null;
      if (cuenta && !c) { avisos.push(`Falta la cuenta ${cuenta} (la usa una regla de «${res.canon}»).`); c = null; }
      if (c && esFondo(c)) { spec = transferir(c); if (!spec) c = null; }
      if (!spec) {
        if (c && c.tipo === 'G' && entra) { const dev = rol('devolucion'); c = dev || aRevisar('Devolución sin cuenta de ingreso'); }
        else if (c && c.tipo === 'I' && !entra) c = aRevisar('Salida de dinero en una cuenta de ingresos');
        else if (!c) c = aRevisar(motivoT);
        spec = { tipo: entra ? 'I' : 'G', fondo, concepto: c, importe: monto };
      }
    }
    if (spec.concepto && (spec.concepto.codigo === CTA_REVISAR.gasto || spec.concepto.codigo === CTA_REVISAR.ingreso)) rev = true;
    // texto del movimiento
    const cuota = l.cuota && l.cuota[1] > 1 ? ` (cuota ${l.cuota[0]}/${l.cuota[1]})` : '';
    const base = res.detalle || (spec.tipo === 'T' ? '' : res.contraparte) || nombreVisible(t.ent) || l.tipo || '';
    spec.detalle = spec.detalle || (titulo(colapsar(base)).slice(0, 70) + cuota) || (spec.tipo === 'T' ? 'Transferencia' : '');
    if (spec.tipo === 'T' && !res.detalle) spec.detalle = 'Transferencia ' + (entra ? 'de ' + corto(spec.fondo.nombre) : 'a ' + corto(spec.destino.nombre));
    const otro = mask(l.det);
    spec.notas = [rev ? nota : '', l.tipo, otro && normTexto(otro) !== normTexto(l.tipo) && normTexto(otro) !== normTexto(t.ent) ? otro : ''].filter(Boolean).join(' · ').slice(0, 240);
    spec.comprobante = l.ref && String(l.ref).length <= 30 ? mask(l.ref) : '';
    spec.rev = rev;
    // contraparte: se reconoce por CUIT o por nombre; solo se crea si una regla la nombra o si el extracto trae CUIT y nombre
    if (res.contraparte || cuit) spec.ctp = { nombre: res.contraparte || '', cuit, tipo: res.ctipo || '', crear: !!res.contraparte && (!res.porDefecto || !!cuit) };
    const [c] = bloque([l], l.fechaEf, [spec], { grupo: 'regla' });
    clasificadas.push({ l, res, cuit, c, t, nota });
  }

  // ---------------------------------------------------------------------------------------------------- decidir qué entra
  const fm = new Map();                              // línea → fecha del movimiento que la contiene (para saldos iniciales)
  const nuevas = [], cubiertas = [], previas = [];
  const usadaE = new Map();                          // movimiento existente → patas ya conciliadas
  const conciliados = new Map();                     // id → movimiento existente actualizado
  const conciliar = c => {
    const pc = patas(c.rec);
    let mejor = null;
    for (const e of existentes) {
      const dd = dias(e.fecha, c.rec.fecha);
      if (dd > 3) continue;
      const pe = patas(e), usadas = usadaE.get(e.id) || new Set();
      const usa = [];
      let ok = true;
      for (const [f, d] of pc) {
        const k = pe.findIndex(([f2, d2], j) => f === f2 && cerca(d, d2) && !usadas.has(j) && !usa.includes(j));
        if (k < 0) { ok = false; break; }
        usa.push(k);
      }
      if (ok && (!mejor || dd < mejor.dd)) mejor = { e, usa, dd };
    }
    if (!mejor) return null;
    const s = usadaE.get(mejor.e.id) || new Set(); mejor.usa.forEach(j => s.add(j)); usadaE.set(mejor.e.id, s);
    const prev = conciliados.get(mejor.e.id) || { ...mejor.e };
    prev.conciliado = true; prev.imp = [prev.imp, c.rec.imp].filter(Boolean).join('+'); prev._u = op.ms;
    conciliados.set(mejor.e.id, prev);
    return mejor.e;
  };
  let nConciliadas = 0, nAnuladas = 0;
  const NUNCA = '9999-12-31', ANTES = '0000-00-00', appFecha = new Map();     // fecha con la que cada línea queda en la app
  for (const b of bloques) {
    for (const l of b.lineas) fm.set(l.i, b.fecha);
    const poner = f => b.lineas.forEach(l => appFecha.set(l.i, f));
    if (b.claves.some(k => impSet.has(k))) { cubiertas.push(b); poner(b.fecha); continue; }
    if (b.fecha < op.desde) { previas.push(b); poner(ANTES); continue; }
    if (b.grupo === 'anulada') { nAnuladas++; poner(NUNCA); continue; }
    for (const c of b.cands) { const e = conciliar(c); if (e) { nConciliadas++; c.fechaApp = e.fecha; } else nuevas.push(c); }
    poner(b.cands.length === 1 && b.cands[0].fechaApp ? b.cands[0].fechaApp : b.fecha);
  }
  for (const l of L) if (!fm.has(l.i)) fm.set(l.i, l.fechaEf);
  for (const d of diferidas) appFecha.set(d.l.i, d.l.fechaEf < op.desde ? ANTES : NUNCA);

  // movimientos que la persona cargó a mano y los de los extractos reemplazan (solo los que una regla de la familia señala)
  const reemplazos = [];
  const libresE = e => !(usadaE.get(e.id)?.size);
  for (const e of existentes) {
    if (!libresE(e) || !cfg.reemplazar.some(rx => rx.test(normTexto(e.detalle || '')))) continue;
    const pe = patas(e);
    const comparte = nuevas.some(c => dias(c.rec.fecha, e.fecha) <= 4 && patas(c.rec).some(([f, d]) => pe.some(([f2, d2]) => f === f2 && cerca(d, d2))));
    if (comparte) reemplazos.push(e);
  }
  const parciales = [];
  for (const e of existentes) {
    if (!libresE(e) || reemplazos.includes(e)) continue;
    const pe = patas(e);
    const c = nuevas.find(c => dias(c.rec.fecha, e.fecha) <= 3 && patas(c.rec).some(([f, d]) => pe.some(([f2, d2]) => f === f2 && cerca(d, d2))));
    if (c) parciales.push({ e, c });
  }
  // movimientos cargados a mano que un extracto cargado debería mostrar y no muestra
  for (const e of existentes) {
    if (e.fecha < op.desde || reemplazos.includes(e) || usadaE.get(e.id)?.size || parciales.some(p => p.e === e)) continue;
    const f = patas(e).map(([id]) => fuentesDe.get(id)).find(x => x && x.banco && x.docs.some(d => d.desde && d.hasta && d.desde <= e.fecha && e.fecha <= d.hasta));
    if (f) avisos.push(`El ${e.fecha} cargaste a mano «${(e.detalle || 'sin detalle').slice(0, 40)}» (${r2(e.importe)}) y el extracto de ${corto(f.fondo.nombre)} no lo muestra: el saldo de la app va a quedar distinto del del banco por ese importe.`);
  }
  for (const p of parciales) avisos.push(`Posible duplicado: el movimiento que cargaste el ${p.e.fecha} («${(p.e.detalle || '').slice(0, 40)}») coincide en parte con uno de los extractos.`);

  // contrapartes
  for (const c of nuevas) {
    if (!c.ctp) continue;
    const r = maes.asegurar({ nombre: c.ctp.nombre, cuit: c.ctp.cuit, tipo: c.ctp.tipo, crear: c.ctp.crear });
    if (r) c.rec[r.tabla === 'proveedores' ? 'proveedorId' : 'beneficiarioId'] = r.id;
  }
  // ids repetidos dentro del archivo (no debería): se desambiguan
  const vistos = new Set();
  for (const c of nuevas) { while (vistos.has(c.rec.id)) c.rec.id += 'x'; vistos.add(c.rec.id); }

  // ---------------------------------------------------------------------------------------------------- saldos iniciales
  const aReemplazar = new Set(reemplazos.map(e => e.id));
  const efectoPrevio = id => {                       // lo que ya hay en la app, anterior al inicio de la carga, sobre ese fondo
    let s = 0;
    for (const m of db.movimientos || []) {
      if (m._d || m.fecha >= op.desde || aReemplazar.has(m.id) || (usadaE.get(m.id)?.size && !m.imp)) continue;
      for (const [f, d] of patas(m)) if (f === id) s += d;
    }
    return s;
  };
  const aperturas = [], cuentasCambiadas = new Map();
  for (const e of fuentesDe.values()) {
    const { fondo } = e;
    if (tieneImp.has(fondo.id) || !e.docs.length) continue;
    let b0 = e.docs[0].ini;
    for (const l of L) if (l.fondo.id === fondo.id && fm.get(l.i) < op.desde) b0 += efecto(l);
    const ap = cfg.aperturas.get(fondo.codigo);
    const nuevo = r2(ap && ap.inicial != null ? ap.inicial : b0 - efectoPrevio(fondo.id));
    if (e.banco && e.docs[0].desde && e.docs[0].desde > op.desde) {
      const lim = dias(e.docs[0].desde, op.desde);
      if (lim > 3) avisos.push(`${corto(fondo.nombre)}: el primer extracto empieza el ${e.docs[0].desde}; el saldo inicial es el de esa fecha (faltan los días anteriores).`);
    }
    if (Math.abs((fondo.saldoInicial || 0) - nuevo) > 0.004) { cuentasCambiadas.set(fondo.id, { ...fondo, saldoInicial: nuevo, _u: op.ms }); aperturas.push({ fondo, de: fondo.saldoInicial || 0, a: nuevo }); }
  }

  // ---------------------------------------------------------------------------------------------------- el archivo de cambios
  const reg = maes.registros();
  {
    const usadas = new Set();
    for (const c of nuevas) [c.rec.cuentaId, c.rec.conceptoId, c.rec.destinoId].forEach(id => id && usadas.add(id));
    for (const c of [...cuentasNuevas].reverse()) if (usadas.has(c.id) && c.padre) usadas.add(c.padre);
    for (let i = cuentasNuevas.length - 1; i >= 0; i--) if (!usadas.has(cuentasNuevas[i].id)) cuentasNuevas.splice(i, 1);
  }
  const armar = () => ({
    formato: FORMATO_CAMBIOS, version: 1, generado: op.ms, descripcion: `Importación de extractos (${op.lote})`,
    cuentas: [...cuentasNuevas, ...cuentasCambiadas.values()], proveedores: reg.proveedores, beneficiarios: reg.beneficiarios,
    movimientos: [...nuevas.map(c => c.rec), ...conciliados.values()],
  });
  let cambios = armar();
  let sim = aplicarImportacion(db, cambios, reemplazos, op.ms, op.by);

  // saldo final que la persona sabe que debe dar (por ejemplo, las reservas de Mercado Pago, hoy en cero)
  for (const [cod, ap] of cfg.aperturas) {
    if (ap.final == null) continue;
    const f = cta(cod);
    if (!f || tieneImp.has(f.id)) continue;
    const s = saldos(sim.doc, indices(sim.doc)).get(f.id) ?? 0;
    const base = cuentasCambiadas.get(f.id) || f;
    const nuevo = r2((base.saldoInicial || 0) + (ap.final - s));
    if (Math.abs(nuevo - (f.saldoInicial || 0)) > 0.004) { cuentasCambiadas.set(f.id, { ...f, saldoInicial: nuevo, _u: op.ms }); aperturas.push({ fondo: f, de: f.saldoInicial || 0, a: nuevo, retro: true }); }
  }
  cambios = armar();
  sim = aplicarImportacion(db, cambios, reemplazos, op.ms, op.by);
  for (const o of sim.plan.omitidas) avisos.push(`No se pudo importar «${o.etiqueta}»: ${o.motivo}.`);

  // ---------------------------------------------------------------------------------------------------- controles de saldo
  const idxSim = indices(sim.doc), memo = new Map();
  const saldoA = (id, h) => { if (!memo.has(h)) memo.set(h, saldos(sim.doc, idxSim, h)); return memo.get(h).get(id) ?? 0; };
  // Lo que el extracto muestra a esa fecha y la app todavía no (o ya sí): patas de una transferencia con fechas distintas, lo diferido, lo anulado
  const porFondoL = new Map();
  for (const l of L) { if (!porFondoL.has(l.fondo.id)) porFondoL.set(l.fondo.id, []); porFondoL.get(l.fondo.id).push(l); }
  const pendiente = (id, h) => (porFondoL.get(id) || []).reduce((a, l) => {
    const ap = appFecha.get(l.i);
    return ap == null ? a : a + efecto(l) * ((l.fechaEf <= h ? 1 : 0) - (ap <= h ? 1 : 0));
  }, 0);
  const controles = [];
  for (const e of fuentesDe.values()) {
    const { fondo } = e, ds = e.docs;
    if (!e.banco) {
      const u = ds[ds.length - 1], app = saldoA(fondo.id, u.hasta), pend = pendiente(fondo.id, u.hasta);
      controles.push({ fondo: corto(fondo.nombre), codigo: fondo.codigo, tipo: 'tarjeta', fecha: u.hasta, esperado: r2(u.fin), app: r2(app), dif: r2(u.fin - app), pendiente: r2(pend), ok: cerca(u.fin - app, pend, 0.02) });
      for (let k = 0; k + 1 < ds.length; k++) if (!cerca(ds[k].fin, ds[k + 1].ini, 0.02)) avisos.push(`${corto(fondo.nombre)}: el resumen del ${ds[k].hasta} no empalma con el siguiente (puede faltar uno).`);
    } else {
      for (const d of ds) {
        if (!d.hasta) continue;
        const app = saldoA(fondo.id, d.hasta), pend = pendiente(fondo.id, d.hasta);
        controles.push({ fondo: corto(fondo.nombre), codigo: fondo.codigo, tipo: 'banco', fecha: d.hasta, esperado: r2(d.fin), app: r2(app), dif: r2(d.fin - app), pendiente: r2(pend), ok: cerca(d.fin - app, pend, 0.02) });
      }
      for (let k = 0; k + 1 < ds.length; k++) if (!cerca(ds[k].fin, ds[k + 1].ini, 0.02)) avisos.push(`${corto(fondo.nombre)}: el extracto que termina el ${ds[k].hasta} no empalma con el siguiente (puede faltar un extracto).`);
    }
  }

  // ---------------------------------------------------------------------------------------------------- vista previa
  const porRevisar = new Map();
  for (const x of clasificadas) {
    if (!x.c || !nuevas.includes(x.c) || !x.c.rev) continue;
    const k = x.res.canon + '|' + (signoDe(x.l) > 0 ? 'entra' : 'sale');
    // Para corregir un grupo se crea una regla: si ya lo mandó «a revisar» una regla, se copia esa; si no, se arma por CUIT o por clave.
    const e = porRevisar.get(k) || {
      canon: x.res.canon, sentido: signoDe(x.l) > 0 ? 'entra' : 'sale', nota: x.nota || x.res.nota, cuit: x.cuit, n: 0, total: 0, ejemplo: null, ejemplos: [], fondos: new Set(),
      clave: x.res.porDefecto && !x.res.cuit ? x.res.canon : '', cuitRegla: x.res.cuit || '', contraparte: x.res.contraparte || '', ctipo: x.res.ctipo || '',
      porDefecto: !!x.res.porDefecto, regla: x.res.regla || null, src: x.l.src,
    };
    e.n++; e.total = r2(e.total + Math.abs(x.l.importe));
    const ej = { fecha: x.l.fecha, importe: x.l.importe, moneda: x.l.moneda, texto: mask(x.t.ent || x.l.det).slice(0, 60) };
    if (!e.ejemplo) e.ejemplo = ej;
    if (e.ejemplos.length < 3) e.ejemplos.push(ej);
    e.fondos.add(corto(x.l.fondo.nombre));
    porRevisar.set(k, e);
  }
  const contar = g => nuevas.filter(c => c.grupo === g).length;
  const resumen = {
    documentos: docs.length, lineas: lineas.length, repetidas, sinCuenta: [...sinMapear.values()].reduce((a, e) => a + e.n, 0),
    movimientos: nuevas.length, conciliadas: nConciliadas, yaImportadas: cubiertas.reduce((a, b) => a + b.lineas.length, 0),
    previas: previas.reduce((a, b) => a + b.lineas.length, 0), anuladas: nAnuladas, diferidas: diferidas.filter(d => d.l.fechaEf >= op.desde).length,
    porGrupo: Object.fromEntries(['regla', 'propia', 'tarjeta', 'dolares', 'plazo', 'fondo', 'recibo'].map(g => [g, contar(g)])),
    aRevisar: nuevas.filter(c => c.rev).length, cuentasNuevas: cuentasNuevas.length, maestrosNuevos: { proveedores: maes.nuevos.proveedores.length, beneficiarios: maes.nuevos.beneficiarios.length },
    reemplazos: reemplazos.length, saldosIniciales: aperturas.length, controlesFallidos: controles.filter(c => !c.ok).length,
  };
  return {
    cambios, reemplazos, resumen, avisos: [...new Set(avisos)], controles, aperturas, plan: sim.plan,
    sinMapear: [...sinMapear.values()], diferidas: diferidas.filter(d => d.l.fechaEf >= op.desde).map(d => ({ fecha: d.l.fecha, fid: d.l.fid, importe: d.l.importe, moneda: d.l.moneda, motivo: d.motivo })),
    revisar: [...porRevisar.values()].map(e => ({ ...e, fondos: [...e.fondos] })).sort((a, b) => b.n - a.n),
    nuevas: nuevas.map(c => ({ rec: c.rec, rev: c.rev, grupo: c.grupo })),
    _internos: { lineas, L, fm, bloques, diferidas },
  };
}

export { aplicarImportacion };
