// lector-mc-mp.js — resumen de la tarjeta Mastercard de Mercado Pago («resumen-tarjeta-mercado-pago-AAAA-MM.pdf»).
// El resumen no trae el año en el texto: se toma del nombre del archivo (opciones.anio) o, si no, del año de la fecha de cierre.
import { numAr, r2 } from './util.js';

const MES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12 };
const MES_LARGO = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
const dos = n => String(n).padStart(2, '0');
const aNum = t => numAr(t.replace(/\$/g, '').replace(/ /g, ''));
const RE_FILA = /^\s*(\d{1,2})\/(\w{3})\s+(.+?)\s+(?:(\d+) de (\d+)\s+)?(\d{5,})?\s*(-?\$\s?-?\d[\d.]*,\d{2})(?:\s+US\$\s?-?\d[\d.]*,\d{2})?\s*$/;

export function leerMcMercadoPago(lineas, opciones = {}) {
  const t = lineas.join('\n');
  const res = { cierre: null, vence: null, saldo_ant: null, total: null, consumos: null, pagos: null, impuestos: null, movs: [], avisos: [] };
  const anio = opciones.anio ?? null;
  const mc = /Cierre actual\s+(\d{1,2}) de (\w+)\s+Vencimiento actual\s+(\d{1,2}) de (\w+)/.exec(t);
  if (mc && anio) {
    res.cierre = `${anio}-${dos(MES_LARGO[mc[2].toLowerCase()])}-${dos(+mc[1])}`;
    res.vence = `${anio}-${dos(MES_LARGO[mc[4].toLowerCase()])}-${dos(+mc[3])}`;
    if (res.vence < res.cierre) res.vence = `${anio + 1}-${dos(MES_LARGO[mc[4].toLowerCase()])}-${dos(+mc[3])}`;
  }
  const monto = etq => {
    const m = new RegExp(etq + '\\s+(-?\\$\\s?-?\\d[\\d.]*,\\d{2})').exec(t);
    return m ? aNum(m[1]) : null;
  };
  res.saldo_ant = monto('Saldo del periodo anterior');
  res.consumos = monto('Consumos');
  res.impuestos = monto('Impuestos e intereses');
  res.pagos = monto('Pagos anticipados');
  const mt = /Consolidado[\s\S]*?Total a pagar\s+(-?\$\s?-?\d[\d.]*,\d{2})/.exec(t);
  res.total = mt ? aNum(mt[1]) : null;
  let seccion = null;
  for (const l of lineas) {
    const s = l.trim();
    if (/^(Consumos|Impuestos e intereses|Pagos anticipados|Ajustes y devoluciones|Financiaciones)$/.test(s)) { seccion = s; continue; }
    if (seccion === null) continue;
    const mf = RE_FILA.exec(l);
    if (!mf || s.startsWith('Subtotal')) continue;
    const d = +mf[1], mes = MES[mf[2].toLowerCase()];
    if (!mes) continue;
    let a = anio;
    if (res.cierre && mes > +res.cierre.slice(5, 7)) a = anio - 1;     // un mes posterior al del cierre es del año anterior
    res.movs.push({ seccion, fecha: `${a}-${dos(mes)}-${dos(d)}`, detalle: mf[3].replace(/\s+/g, ' ').trim(),
      cuota: mf[4] ? [Number(mf[4]), Number(mf[5])] : null, operacion: mf[6] ?? null, importe: aNum(mf[7]) });
  }
  return res;
}

// Consumos, pagos y total del resumen contra lo que sumamos. Devuelve la lista de problemas.
export function controlarMcMercadoPago(res) {
  const prob = [];
  const suma = f => res.movs.filter(f).reduce((a, m) => a + m.importe, 0);
  const cons = suma(m => m.seccion === 'Consumos'), pag = suma(m => m.seccion === 'Pagos anticipados');
  const otros = suma(m => m.seccion !== 'Consumos' && m.seccion !== 'Pagos anticipados');
  if (res.consumos !== null && Math.abs(r2(cons) - res.consumos) > 0.011) prob.push(`consumos leídos ${cons.toFixed(2)}, figuran ${res.consumos.toFixed(2)}`);
  if (res.pagos !== null && Math.abs(r2(pag) - res.pagos) > 0.011) prob.push(`pagos leídos ${pag.toFixed(2)}, figuran ${res.pagos.toFixed(2)}`);
  const tot = r2((res.saldo_ant || 0) + cons + pag + otros);
  if (res.total !== null && Math.abs(tot - res.total) > 0.011) prob.push(`total calculado ${tot.toFixed(2)}, figura ${res.total.toFixed(2)}`);
  return prob;
}
