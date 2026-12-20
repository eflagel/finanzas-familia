// lector-patagonia.js — «Estado de cuentas unificado» del Banco Patagonia (cuenta sueldo en pesos, caja de ahorro en dólares).
// Entrada: líneas de texto en formato «layout» (columnas alineadas, ver pdf.js). Las columnas de importes se reconocen por
// la posición donde terminan los títulos DEBITOS / CREDITOS / SALDO, así que la alineación del texto importa.
import { numAr, fechaDmy, r2, enmascarar } from './util.js';

const RE_NUM_FUENTE = '\\d{1,3}(?:\\.\\d{3})*,\\d{2}|\\d+,\\d{2}';
const RE_FECHA = /^\s*(\d{1,2}\/\d{2}\/\d{2})\s+(.*)$/;
const RE_SECCION = /^(INVERSIONES|DEPOSITOS A PLAZO FIJO|PATAGONIA 24 - COMPRAS|DEBITOS AUTOMATICOS REALIZADOS|TRANSFERENCIAS RECIBIDAS|TRANSFERENCIAS ENVIADAS|TARJETAS DE CREDITO|DETALLE - COMISION|SITUACION IMPOSITIVA|PAGOS DE SERVICIOS|CHEQUES|ACREDITACIONES)/;
const RE_CABECERA = /^\s*(CTA\.SUELDO\/SEG\.SOCIAL PESOS|CAJA DE AHORROS DOLARES|CUENTA CORRIENTE[^\d]*|CAJA DE AHORROS PESOS|CAJA DE AHORRO[^\d]*)\s+(\d+)\s+SUBCTA\s+(\d+)/;

const finDe = (re, h) => [...h.matchAll(re)].map(m => m.index + m[0].length);

// posiciones de fin de las columnas DEBITOS / CREDITOS / SALDO a partir del encabezado
function columnas(h) {
  const d = finDe(/DEBITOS/g, h), c = finDe(/CREDITOS/g, h), s = finDe(/SALDO/g, h);
  return [d[0], c[0], s[s.length - 1]];
}

export function leerPatagonia(lineas) {
  const res = { cuentas: {}, compras: [], debitos_auto: [], transf_recibidas: [], transf_enviadas: [], plazos_fijos: [], avisos: [], resumen: {} };
  let cuenta = null, cols = null, seccionDet = null;
  for (const l of lineas) {
    if (/^\s*\d\s+\d{3}\s+(\$|USD)\s+[\d.]+,\d{2}/.test(l)) {
      for (const mm of l.matchAll(/(\d)\s+(\d{3})\s+(\$|USD)\s+([\d.]+,\d{2})/g)) res.resumen[mm[3] === 'USD' ? 'USD' : 'ARS'] = numAr(mm[4]);
      break;
    }
  }
  for (const l of lineas) {
    const s = l.trim();
    if (!s) continue;
    // cabecera de cuenta
    const m = RE_CABECERA.exec(l);
    if (m) {
      const nombre = m[1].trim();
      cuenta = { nombre, moneda: nombre.includes('DOLAR') ? 'USD' : 'ARS', subcta: m[3], ini: null, fin: null, movs: [] };
      res.cuentas[nombre] = cuenta;
      seccionDet = null;
      continue;
    }
    if (cuenta !== null && /FECHA\s+CONCEPTO\s+REFER/.test(l)) { cols = columnas(l); continue; }
    // secciones de detalle
    if (RE_SECCION.test(s)) {
      if (cuenta !== null && cuenta.fin !== null) cuenta = null;
      seccionDet = s.split('  ')[0].slice(0, 40);
      continue;
    }
    const mf = RE_FECHA.exec(l);
    if (cuenta !== null && cols && mf) {
      const fecha = fechaDmy(mf[1]);
      const resto = mf[2];
      const off = l.length - resto.length;
      const montos = [...resto.matchAll(new RegExp(RE_NUM_FUENTE, 'g'))].map(x => [x[0], off + x.index + x[0].length]);
      const concepto = resto.replace(new RegExp(RE_NUM_FUENTE, 'g'), '').replace(/\b\d{1,2}\/\d{2}\/\d{2}\b/g, '').replace(/\s+/g, ' ').trim();
      const fValor = /\b(\d{1,2}\/\d{2}\/\d{2})\b/.exec(resto);
      const [dEnd, cEnd, sEnd] = cols;
      const limDC = (dEnd + (cEnd - 4)) / 2;
      const limCS = ((cEnd - 4) + (sEnd + 2)) / 2;
      let deb = null, cre = null, sal = null;
      for (const [txt, fin] of montos) {
        const v = numAr(txt);
        if (fin <= limDC) deb = v;
        else if (fin <= limCS) cre = v;
        else sal = v;
      }
      if (concepto.startsWith('SALDO ANTERIOR')) { cuenta.ini = sal; continue; }
      if (concepto.startsWith('SALDO ACTUAL')) { cuenta.fin = sal; continue; }
      const imp = (cre || 0) - (deb || 0);
      if (deb === null && cre === null) { res.avisos.push('fila sin importe: ' + l.trim().slice(0, 90)); continue; }
      cuenta.movs.push({ fecha, concepto, importe: (deb || cre) ? r2(imp) : 0, saldo: sal, valor: fValor ? fechaDmy(fValor[1]) : null, detalle: '', moneda: cuenta.moneda });
      continue;
    }
    // detalles de compras / débitos automáticos / transferencias
    if (mf && seccionDet) {
      const fecha = fechaDmy(mf[1]);
      const resto = mf[2];
      const texto = resto.replace(/\s+/g, ' ').trim();
      if (seccionDet.startsWith('PATAGONIA 24')) {
        const mm = /^(\d{16})\s+C\.A\.\s+(\$|USD)\s+\d+\s+\d+\s+(.+?)\s+(\d{4,})\s+(REV\.COMPRA|COMPRA|EXTRACCION|REV\.EXTRACCION)\s+([\d.]+,\d{2})\s+([\d.]+,\d{2})/.exec(resto);
        if (mm) res.compras.push({ fecha, tarjeta: enmascarar(mm[1]), moneda: mm[2] === '$' ? 'ARS' : 'USD', comercio: mm[3].trim(), ref: mm[4], concepto: mm[5], importe: numAr(mm[6]) + numAr(mm[7]) });
        else res.avisos.push('compra no leída: ' + l.trim().slice(0, 100));
      } else if (seccionDet.startsWith('DEBITOS AUTOMATICOS')) {
        const nums = resto.match(new RegExp(RE_NUM_FUENTE, 'g'));
        res.debitos_auto.push({ fecha, texto, importe: nums ? numAr(nums[0]) : null });
      } else if (seccionDet.startsWith('TRANSFERENCIAS RECIBIDAS')) res.transf_recibidas.push({ fecha, texto });
      else if (seccionDet.startsWith('TRANSFERENCIAS ENVIADAS')) res.transf_enviadas.push({ fecha, texto });
      else if (seccionDet.startsWith('DEPOSITOS A PLAZO FIJO') || seccionDet.startsWith('INVERSIONES')) res.plazos_fijos.push({ fecha, texto });
    }
  }
  return res;
}

// Saldo corrido y cierre de cada cuenta. Devuelve la lista de problemas.
export function controlarPatagonia(res) {
  const prob = [];
  for (const [nombre, c] of Object.entries(res.cuentas)) {
    if (c.ini === null) { prob.push(`${nombre} sin saldo anterior`); continue; }
    let corr = c.ini;
    c.movs.forEach((mv, k) => {
      corr = r2(corr + mv.importe);
      if (mv.saldo !== null && Math.abs(corr - mv.saldo) > 0.011) { prob.push(`${nombre.slice(0, 12)} fila ${k} (${mv.fecha}): corrido ${corr.toFixed(2)} figura ${mv.saldo.toFixed(2)}`); corr = mv.saldo; }
    });
    if (c.fin !== null && Math.abs(corr - c.fin) > 0.011) prob.push(`${nombre.slice(0, 12)} cierre: calculado ${corr.toFixed(2)} figura ${c.fin.toFixed(2)}`);
    if (c.fin === null) prob.push(`${nombre.slice(0, 12)} sin saldo actual`);
  }
  return prob;
}
