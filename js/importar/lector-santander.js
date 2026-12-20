// lector-santander.js — «Mi resumen de cuenta» del Santander (cuenta única en pesos y dólares).
// Entrada: líneas de texto en formato «layout» (ver pdf.js). Salida: períodos, saldos y movimientos de cada moneda,
// más las secciones de la tarjeta Visa que el banco incluye en el mismo PDF (ver tarjetaSantander).
import { numAr, fechaDmy, r2 } from './util.js';

const RE_IMP = '-?\\s?(?:U\\$S|\\$)\\s?[\\d.]+,\\d{2}';
const RE_FILA = new RegExp(`^\\s*(\\d{2}/\\d{2}/\\d{2})\\s+(?:(\\d{3,})\\s+)?(.+?)\\s{2,}((?:${RE_IMP})(?:\\s+${RE_IMP}){0,2})\\s*$`);
const RE_FILA_SIN_COMP = new RegExp(`^\\s*(\\d{2}/\\d{2}/\\d{2})\\s+(.+?)\\s{2,}((?:${RE_IMP})(?:\\s+${RE_IMP}){0,2})\\s*$`);
const RE_AMT = new RegExp(RE_IMP, 'g');

export function leerSantander(lineas) {
  const res = { desde: null, hasta: null, cuenta: null, titular: null,
    ARS: { ini: null, fin: null, movs: [] }, USD: { ini: null, fin: null, movs: [] }, avisos: [] };
  let sec = null, ultimo = null, pie = false;   // pie: estamos en el texto legal del final de la página
  for (const l of lineas) {
    const s = l.trim();
    if (!s) continue;
    if (/^Banco Santander Argentina S\.A\./.test(s)) { pie = true; ultimo = null; continue; }
    let m = /^Desde:\s*(\d{2}\/\d{2}\/\d{2})/.exec(s);
    if (m && res.desde === null) res.desde = fechaDmy(m[1]);
    m = /^Hasta:\s*(\d{2}\/\d{2}\/\d{2})/.exec(s);
    if (m && res.hasta === null) res.hasta = fechaDmy(m[1]);
    m = /^Cuenta\s+(\d{3}-\d{6}\/\d)\s*$/.exec(s);
    if (m && res.cuenta === null) res.cuenta = m[1];
    if (s.startsWith('Movimientos en pesos')) { sec = 'ARS'; ultimo = null; continue; }
    if (s.startsWith('Movimientos en dólares')) { sec = 'USD'; ultimo = null; continue; }
    if (/^(Así usaste tu dinero|Resumen de tus productos|Tarjeta de débito$|Tarjeta Santander|Impuestos$|Detalle impositivo)/.test(s)) {
      if (sec === 'ARS' || sec === 'USD') sec = null;
      ultimo = null;
      if (s.startsWith('Resumen de tus productos')) sec = 'RESUMEN';
      continue;
    }
    if (sec === 'ARS' || sec === 'USD') {
      if (s.startsWith('Saldo total')) {
        const a = s.match(RE_AMT);
        if (a) res[sec].fin = numAr(a[a.length - 1]);
        ultimo = null;
        continue;
      }
      if (/^(Fecha\s+Comprobante|Cuenta\s+\d|Saldo total al|\d+\s*-\s*\d+$)/.test(s)) { ultimo = null; pie = false; continue; }
      if (pie && !/^\d{2}\/\d{2}\/\d{2}\s/.test(s)) continue;
      if (/^(Total:\s|No tenés movimientos)/.test(s)) { ultimo = null; continue; }   // leyendas sueltas del resumen
      let fecha, comp, mov, amts;
      let m1 = RE_FILA.exec(l);
      if (m1) [, fecha, comp, mov, amts] = m1;
      else {
        const m2 = RE_FILA_SIN_COMP.exec(l);
        if (m2) { fecha = m2[1]; comp = null; mov = m2[2]; amts = m2[3]; }
        else {
          // línea de detalle del movimiento anterior
          if (ultimo !== null && !/^\s*\d{2}\/\d{2}\/\d{2}/.test(l)) ultimo.detalle = ultimo.detalle ? ultimo.detalle + ' | ' + s : s;
          else if (ultimo === null) res.avisos.push('línea suelta: ' + s.slice(0, 80));
          continue;
        }
      }
      comp = comp ?? null;                           // sin número de comprobante
      const a = (amts.match(RE_AMT) || []).map(x => numAr(x.replace(/ /g, '')));
      mov = mov.replace(/\s+/g, ' ').trim();
      if (mov.toLowerCase().startsWith('saldo inicial')) { res[sec].ini = a[a.length - 1]; ultimo = null; continue; }
      pie = false;
      const mv = { fecha: fechaDmy(fecha), comprobante: comp, tipo_banco: mov, importe: a[0], saldo: a[a.length - 1], detalle: '', n_importes: a.length, moneda: sec };
      res[sec].movs.push(mv);
      ultimo = mv;
    }
  }
  return res;
}

// Saldo corrido que no cierra, o apertura + movimientos ≠ cierre. Devuelve la lista de problemas.
export function controlarSantander(res) {
  const prob = [];
  for (const mon of ['ARS', 'USD']) {
    const d = res[mon];
    if (d.ini === null && d.movs.length === 0) continue;       // el extracto no trae esa moneda
    if (d.ini === null) { prob.push(`${mon} sin saldo inicial`); continue; }
    let saldo = d.ini;
    d.movs.forEach((mv, k) => {
      const esperado = r2(saldo + mv.importe);
      if (Math.abs(esperado - mv.saldo) > 0.011) prob.push(`${mon} mov ${k} (${mv.fecha}): esperado ${esperado.toFixed(2)}, figura ${mv.saldo.toFixed(2)}`);
      saldo = mv.saldo;
    });
    if (d.fin !== null && Math.abs(saldo - d.fin) > 0.011) prob.push(`${mon} cierre: calculado ${saldo.toFixed(2)}, figura ${d.fin.toFixed(2)}`);
  }
  return prob;
}
