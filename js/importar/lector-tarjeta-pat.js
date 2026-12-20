// lector-tarjeta-pat.js — resúmenes de tarjeta de crédito del Banco Patagonia (Visa y Mastercard).
// Entrada: líneas de texto en formato «layout». Las columnas PESOS y DOLARES se ubican por la posición de sus títulos en el
// encabezado de la tabla, no por números fijos, así no importa cuánto margen deje la página a la izquierda.
import { numAr, fechaDmy, MESES, r2 } from './util.js';

const RE_N = /\d[\d.]*,\d{2}-?/g;

const fechaCorta = (d, mes, a) => `20${a}-${String(MESES[mes.toLowerCase()]).padStart(2, '0')}-${d}`;
const montos = l => [...l.matchAll(RE_N)].map(x => ({ t: x[0], fin: x.index + x[0].length }));

export function leerTarjetaPatagonia(lineas) {
  const res = { cierre: null, vence: null, cierre_ant: null, saldo_vto: null, saldo_ant: { ARS: null, USD: null }, saldo: { ARS: null, USD: null },
    movs: [], tarjetas: {}, avisos: [] };
  let pend = [], enTabla = false, esperandoVto = false, colP = null, colD = null;
  for (const l of lineas) {
    let m = /CIERRE ACTUAL:\s*(\d{2})\s+(\w{3})\s+(\d{2})/.exec(l);
    if (m) res.cierre = fechaCorta(m[1], m[2], m[3]);
    m = /CIERRE ANTERIOR\s+(\d{2})\s+(\w{3})\s+(\d{2})/.exec(l);
    if (m) res.cierre_ant = fechaCorta(m[1], m[2], m[3]);
    if (/VENCIMIENTO\s+SALDO \$/.test(l)) { esperandoVto = true; continue; }
    if (esperandoVto) {
      const mv = /(\d{2})\s+(\w{3})\s+(\d{2})\s+(\d[\d.]*,\d{2}-?)\s+(\d[\d.]*,\d{2}-?|-,--)/.exec(l);
      if (mv) { res.vence = fechaCorta(mv[1], mv[2], mv[3]); res.saldo_vto = numAr(mv[4]); esperandoVto = false; }
    }
    m = /SALDO ANTERIOR\s+\$\s+(\d[\d.]*,\d{2}-?)\s+U\$S\s+(\d[\d.]*,\d{2}-?)/.exec(l);
    if (m) res.saldo_ant = { ARS: numAr(m[1]), USD: numAr(m[2]) };
    if (/FECHA\s+COMPROBANTE\s+DETALLE DE TRANSACCION/.test(l)) {
      enTabla = true;
      const p = l.indexOf('PESOS'), d = l.indexOf('DOLARES');
      colP = p >= 0 ? p + 5 : null; colD = d >= 0 ? d + 7 : null;
      continue;
    }
    if (!enTabla) continue;
    if (/^\s*SALDO ACTUAL/.test(l)) {
      const nums = montos(l);
      res.saldo.ARS = nums.length ? numAr(nums[0].t) : null;
      res.saldo.USD = nums.length > 1 ? numAr(nums[1].t) : 0;
      enTabla = false;
      continue;
    }
    if (/^\s*SALDO ANTERIOR/.test(l)) continue;
    const mt = /^\s*Tarjeta\s+(\d{4})\s+Total Consumos de\s+(.+?)\s{2,}/.exec(l);
    if (mt) {
      const nums = montos(l).map(x => numAr(x.t));
      res.tarjetas[mt[1]] = { titular: mt[2].trim(), total_ars: nums.length ? nums[0] : null, total_usd: nums.length > 1 ? nums[1] : null };
      for (const p of pend) { p.tarjeta = mt[1]; p.titular_tarjeta = mt[2].trim(); }
      res.movs.push(...pend);
      pend = [];
      continue;
    }
    const mf = /^\s*(\d{2}\.\d{2}\.\d{2})\s+(.*)$/.exec(l);
    if (!mf || colP === null || colD === null) continue;
    const fecha = fechaDmy(mf[1]);
    const off = l.length - mf[2].length;
    const resto = mf[2];
    let pesos = null, usd = null;
    for (const x of montos(resto)) {
      const fin = off + x.fin;
      if (fin >= colP - 10 && fin <= colP + 6) pesos = numAr(x.t);         // columna PESOS
      else if (fin >= colD - 10) usd = numAr(x.t);                          // columna DOLARES
    }
    const mc = /^([0-9A-Z]{5,8}[*KQPNJ]?)\s{2,}(.*)$/.exec(resto);
    let comp = null, resto2 = resto;
    if (mc && /\d/.test(mc[1])) { comp = mc[1]; resto2 = mc[2]; }
    const mcuota = /Cuota\s+(\d{2})\/(\d{2})/.exec(resto2);
    const detalle = resto2.replace(RE_N, '').replace(/Cuota\s+\d{2}\/\d{2}/g, '').replace(/\s+/g, ' ').trim();
    pend.push({ fecha, comprobante: comp, detalle, cuota: mcuota ? [Number(mcuota[1]), Number(mcuota[2])] : null, ars: pesos, usd, tarjeta: null, titular_tarjeta: null });
  }
  res.movs.push(...pend);   // lo que quedó sin tarjeta (pagos, impuestos)
  return res;
}

// Saldo anterior + movimientos = saldo actual, en cada moneda. Devuelve la lista de problemas.
export function controlarTarjetaPatagonia(res) {
  const prob = [];
  for (const [mon, k] of [['ARS', 'ars'], ['USD', 'usd']]) {
    const ini = res.saldo_ant[mon], fin = res.saldo[mon];
    if (ini === null || fin === null) { prob.push(`${mon} sin saldo ini/fin (${ini},${fin})`); continue; }
    const tot = res.movs.reduce((a, m) => a + (m[k] || 0), 0);
    const calc = r2(ini + tot);
    if (Math.abs(calc - fin) > 0.011) prob.push(`${mon}: ini ${ini.toFixed(2)} + movs ${tot.toFixed(2)} = ${calc.toFixed(2)}, figura ${fin.toFixed(2)}`);
  }
  return prob;
}
