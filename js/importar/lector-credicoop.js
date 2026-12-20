// lector-credicoop.js — «Detalle de movimientos» de la caja de ahorro del Banco Credicoop (PDF).
// Cada movimiento tiene una fila con fecha, concepto, importe, comprobante y saldo; el concepto sigue en las líneas de abajo.
// El PDF viene del más nuevo al más viejo: el lector devuelve los movimientos en orden cronológico.
import { numAr, r2, MESES } from './util.js';

const RE_FECHA = /^(\d{2}) (\w{3}) (\d{4})\s+(.*)$/;
const RE_IMP = '-?\\s?\\d[\\d.]*,\\d{2}';
const RE_COLAS = new RegExp(`^(.*?)\\s{2,}(${RE_IMP})(?:\\s+(\\d+))?\\s+(${RE_IMP})\\s*$`);

export function leerCredicoop(lineas) {
  const res = { titular: null, cuenta: null, desde: null, hasta: null, saldoDisponible: null, movs: [], ini: null, fin: null, avisos: [] };
  let ultimo = null, enMovs = false;
  for (const l of lineas) {
    const s = l.replace(/\f/g, '').trimEnd();
    const t = s.trim();
    if (!t) continue;
    if (t === 'DETALLE DE MOVIMIENTOS' || /^Fecha\s+Concepto\s+Importe/.test(t) || /^Día y hora:/.test(t)) continue;
    if (/^Banco Credicoop Coop\. Ltdo\./.test(t)) continue;   // pie de página
    if (!enMovs) {
      let m = /^CA\s+\$\s+(\d{3}-\d{6}\/\d)/.exec(t);
      if (m) res.cuenta = m[1];
      m = /^Desde el (\d{2}) (\w{3}) (\d{4}) hasta el (\d{2}) (\w{3}) (\d{4})/.exec(t);
      if (m) { res.desde = fechaCred(m[1], m[2], m[3]); res.hasta = fechaCred(m[4], m[5], m[6]); }
      if (/^\$\s*[\d.]+,\d{2}$/.test(t) && res.saldoDisponible === null) res.saldoDisponible = numAr(t);
      if (res.titular === null && /^[A-ZÁÉÍÓÚÑa-záéíóúñ ,.]+$/.test(t) && !/^(MOVIMIENTOS|Saldo disponible)$/.test(t) && t.length > 5) res.titular = t;
    }
    const mf = RE_FECHA.exec(t);
    if (mf && MESES[mf[2].toLowerCase()]) {
      enMovs = true;
      const mc = RE_COLAS.exec(mf[4]);
      if (!mc) { res.avisos.push('fila no leída: ' + s.trim().slice(0, 90)); ultimo = null; continue; }
      ultimo = { fecha: fechaCred(mf[1], mf[2], mf[3]), concepto: mc[1].trim(), importe: numAr(mc[2]), comprobante: mc[3] ?? '', saldo: numAr(mc[4]) };
      res.movs.push(ultimo);
      continue;
    }
    if (enMovs) {
      // el banco corta el texto del concepto en renglones: después de un guion no hay espacio
      if (ultimo !== null) ultimo.concepto += (ultimo.concepto.endsWith('-') ? '' : ' ') + t;
      else res.avisos.push('línea suelta: ' + t.slice(0, 80));
    }
  }
  res.movs.reverse();
  for (const m of res.movs) m.concepto = m.concepto.replace(/\s+/g, ' ').trim();
  if (res.movs.length) {
    res.ini = r2(res.movs[0].saldo - res.movs[0].importe);
    res.fin = res.movs[res.movs.length - 1].saldo;
  }
  return res;
}

function fechaCred(d, mes, a) {
  return `${a}-${String(MESES[mes.toLowerCase()]).padStart(2, '0')}-${d}`;
}

// Saldo corrido de cada fila contra el anterior. Devuelve la lista de problemas.
export function controlarCredicoop(res) {
  const prob = [];
  let corr = res.ini;
  res.movs.forEach((m, k) => {
    corr = r2(corr + m.importe);
    if (Math.abs(corr - m.saldo) > 0.011) { prob.push(`fila ${k} (${m.fecha}): corrido ${corr.toFixed(2)} figura ${m.saldo.toFixed(2)}`); corr = m.saldo; }
  });
  if (res.saldoDisponible !== null && res.fin !== null && Math.abs(res.saldoDisponible - res.fin) > 0.011) prob.push(`saldo disponible ${res.saldoDisponible.toFixed(2)} ≠ último saldo ${res.fin.toFixed(2)}`);
  return prob;
}
