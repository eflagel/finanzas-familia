// lector-visa-santander.js — secciones «Tarjeta Santander» (Visa crédito, American Express crédito…) que el Santander incluye dentro
// del PDF de la cuenta. Cada producto trae: período (cierre y vencimiento), pagos y devoluciones del resumen anterior,
// consumos por tarjeta, impuestos y total a pagar. Entrada: líneas de texto en formato «layout». Sin secciones → lista vacía.
import { numAr, fechaDmy, r2 } from './util.js';

const RE_FECHA = /^\s*(\d{2}\/\d{2}\/\d{2})\b/;
const RE_SOLO_FECHA = /^\s*(\d{2}\/\d{2}\/\d{2})\s*$/;
const RE_PESOS = /(-?)\s?\$\s?(-?[\d.]+,\d{2})/;
const RE_USD = /(-?)\s?U\$S\s?(-?[\d.]+,\d{2})/;
const importeDe = (signo, num) => { const v = numAr(num); return signo === '-' ? -Math.abs(v) : v; };

function leerProducto(lineas, producto) {
  const res = { producto, cierre: null, vence: null, cierre_ant: null, vence_ant: null, saldo_ant: { ARS: null, USD: null }, residuo: { ARS: null, USD: null },
    total: { ARS: null, USD: null }, pago_minimo: null, cuenta4: null, tarjetas: [], pagos: [], movs: [], avisos: [] };
  let sec = null, tarjeta = null, fechaPend = null, ultimo = null, esperaCuenta = false;
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i], s = l.trim();
    if (!s) continue;
    if (/^Sucursal\s+Número de cuenta/.test(s)) { esperaCuenta = true; continue; }
    if (esperaCuenta) {                                   // la fila de abajo trae sucursal y número de cuenta: se guardan solo 4 cifras
      const d = /\b(\d{6,})\b/.exec(s);
      if (d) res.cuenta4 = d[1].slice(-4);
      esperaCuenta = false;
      continue;
    }
    let m;
    if ((m = /^Cierre anterior:\s*(\d{2}\/\d{2}\/\d{2})\s+Vencimiento anterior:\s*(\d{2}\/\d{2}\/\d{2})/.exec(s))) { res.cierre_ant = fechaDmy(m[1]); res.vence_ant = fechaDmy(m[2]); continue; }
    if (res.cierre === null && (m = /\b(\d{2}\/\d{2}\/\d{2})\s+(\d{2}\/\d{2}\/\d{2})\s*$/.exec(s)) && /^\$/.test(s)) { res.cierre = fechaDmy(m[1]); res.vence = fechaDmy(m[2]); continue; }
    if (/^Pago anterior y devoluciones/.test(s)) { sec = 'PAGOS'; tarjeta = null; fechaPend = null; ultimo = null; continue; }
    if (/^Consumos del mes/.test(s)) { sec = 'CONSUMOS'; fechaPend = null; ultimo = null; continue; }
    if (/^Impuestos\s*$/.test(s)) { sec = 'IMPUESTOS'; tarjeta = null; fechaPend = null; ultimo = null; continue; }
    if ((m = /^Total consumos de\s+(?:.*\|\s*)?Tarjeta terminada en (\d{4})/.exec(s))) { tarjeta = m[1]; if (!res.tarjetas.includes(tarjeta)) res.tarjetas.push(tarjeta); ultimo = null; continue; }
    if (/^Fecha\s+(Comprobante\s+)?Descripción/.test(s)) continue;
    if (/Total a pagar\s+-?\s?\$/.test(s)) {                      // a veces comparte renglón con el texto del pago mínimo
      const resto = s.slice(s.indexOf('Total a pagar'));
      const p = RE_PESOS.exec(resto), u = RE_USD.exec(resto);
      if (p) res.total.ARS = importeDe(p[1], p[2]);
      if (u) res.total.USD = importeDe(u[1], u[2]); else if (p) res.total.USD = 0;
      sec = null;
      continue;
    }
    if (/Pago mínimo\s+-?\s?\$/.test(s)) { const p = RE_PESOS.exec(s.slice(s.indexOf('Pago mínimo'))); if (p && res.pago_minimo === null) res.pago_minimo = importeDe(p[1], p[2]); continue; }
    if (/^Total\s{2,}/.test(s) && sec === 'PAGOS') {
      const p = RE_PESOS.exec(s), u = RE_USD.exec(s);
      res.residuo.ARS = p ? importeDe(p[1], p[2]) : 0; res.residuo.USD = u ? importeDe(u[1], u[2]) : 0;
      sec = null;
      continue;
    }
    if (/^Consumos totales\b|^Total\s{2,}/.test(s)) { ultimo = null; continue; }
    if (sec === null) continue;
    // fecha sola en un renglón: la fila sigue más abajo
    if ((m = RE_SOLO_FECHA.exec(l))) { fechaPend = m[1]; continue; }
    const conFecha = RE_FECHA.exec(l);
    const tieneImporte = RE_PESOS.test(s) || RE_USD.test(s);
    if (!conFecha && !tieneImporte) {                  // renglón de continuación de la descripción anterior
      if (ultimo) ultimo.detalle = (ultimo.detalle + ' ' + s).replace(/\s+/g, ' ').trim();
      fechaPend = null;
      continue;
    }
    let fecha = null, resto = s;
    if (conFecha) { fecha = conFecha[1]; resto = s.slice(conFecha[0].trim().length).trim(); }
    else if (fechaPend) { fecha = fechaPend; }
    else { res.avisos.push('fila sin fecha: ' + s.slice(0, 80)); continue; }
    fechaPend = null;
    const p = RE_PESOS.exec(resto), u = RE_USD.exec(resto);
    if (!p && !u) { res.avisos.push('fila sin importe: ' + s.slice(0, 80)); continue; }
    let desc = resto.replace(RE_PESOS, '').replace(RE_USD, '').replace(/\s+/g, ' ').trim();
    let comprobante = null, cuota = null;
    const mc = /^(\d{4,})\s+(.*)$/.exec(desc);
    if (mc && sec === 'CONSUMOS') { comprobante = mc[1]; desc = mc[2]; }
    const mq = /\s(\d{2}) de (\d{2})$/.exec(desc);
    if (mq) { cuota = [Number(mq[1]), Number(mq[2])]; desc = desc.slice(0, mq.index).trim(); }
    if (sec === 'PAGOS' && /^Saldo anterior/i.test(desc)) {
      if (p) res.saldo_ant.ARS = importeDe(p[1], p[2]);
      if (u) res.saldo_ant.USD = importeDe(u[1], u[2]);
      ultimo = null;
      continue;
    }
    const base = { fecha: fechaDmy(fecha), comprobante, detalle: desc, cuota, tarjeta: sec === 'CONSUMOS' ? tarjeta : null };
    const seccion = sec === 'PAGOS' ? 'pagos' : sec === 'IMPUESTOS' ? 'impuestos' : 'consumos';
    // una fila puede traer pesos y dólares a la vez; cada una es un movimiento
    for (const [mon, x] of [['ARS', p], ['USD', u]]) {
      if (!x) continue;
      ultimo = { ...base, seccion, moneda: mon, importe: importeDe(x[1], x[2]) };
      res.movs.push(ultimo);
    }
  }
  return res;
}

// Todas las secciones de tarjeta de crédito del PDF (una por producto: Visa, American Express…).
export function leerTarjetasSantander(lineas) {
  const inicios = [];
  lineas.forEach((l, i) => { if (/^\s*Tarjeta Santander\s*$/.test(l)) inicios.push(i); });
  const out = [];
  inicios.forEach((ini, k) => {
    let fin = k + 1 < inicios.length ? inicios[k + 1] : lineas.length;
    for (let i = ini + 1; i < fin; i++) if (/^\s*Tarjeta de débito/.test(lineas[i])) { fin = i; break; }
    const cuerpo = lineas.slice(ini + 1, fin);
    const producto = (cuerpo.find(l => l.trim()) || '').trim();
    out.push(leerProducto(cuerpo, producto));
  });
  return out;
}

// Residuo del resumen anterior + consumos + impuestos = total a pagar, en cada moneda. Devuelve la lista de problemas.
export function controlarVisaSantander(res) {
  const prob = [];
  for (const mon of ['ARS', 'USD']) {
    if (res.total[mon] === null) { prob.push(`${mon} sin total a pagar`); continue; }
    const cargos = res.movs.filter(m => m.moneda === mon && m.seccion !== 'pagos').reduce((a, m) => a + m.importe, 0);
    const residuo = res.residuo[mon] ?? 0;
    const calc = r2(residuo + cargos);
    if (Math.abs(calc - res.total[mon]) > 0.011) prob.push(`${mon}: residuo ${residuo.toFixed(2)} + consumos e impuestos ${cargos.toFixed(2)} = ${calc.toFixed(2)}, figura ${res.total[mon].toFixed(2)}`);
    // saldo anterior - pagos y devoluciones = residuo
    if (res.saldo_ant[mon] !== null) {
      const pagos = res.movs.filter(m => m.moneda === mon && m.seccion === 'pagos').reduce((a, m) => a + m.importe, 0);
      const r = r2(res.saldo_ant[mon] + pagos);
      if (Math.abs(r - residuo) > 0.011) prob.push(`${mon}: saldo anterior ${res.saldo_ant[mon].toFixed(2)} + pagos ${pagos.toFixed(2)} = ${r.toFixed(2)}, residuo figura ${residuo.toFixed(2)}`);
    }
  }
  return prob;
}
