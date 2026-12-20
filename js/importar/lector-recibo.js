// lector-recibo.js — recibos de haberes en PDF (los que entrega el empleador para descargar).
// Dos diseños del mismo recibo:
//   «A»  hoja apaisada con dos copias lado a lado (ORIGINAL y DUPLICADO): se lee una sola copia, por posición de las palabras.
//   «B»  hoja vertical, dos páginas por copia, con «SUELDO BRUTO» y «SUELDO NETO»: se lee la primera página, por líneas.
// Devuelve el período, la fecha de pago, cada concepto (código, descripción, importe, columna), el bruto y el neto.
// El neto es siempre: haberes + adicionales (incluye devoluciones y redondeo) − retenciones.
// También lee al empleador (razón social y CUIT del encabezado) para vincular los movimientos del recibo con su beneficiario.
// Todo se lee en el dispositivo; este módulo no guarda ni muestra datos personales del empleado (nombre, CUIL, legajo).
import { palabrasDePagina } from './pdf.js';
import { r2 } from './util.js';
import { cuitValido } from '../util.js';

const RE_ES = '-?\\d{1,3}(?:\\.\\d{3})*,\\d{2}';      // 1.234,56
const RE_US = '-?\\d{1,3}(?:,\\d{3})*\\.\\d{2}';      // 1,234.56
const esNum = s => parseFloat(s.replace(/\./g, '').replace(',', '.'));
const usNum = s => parseFloat(s.replace(/,/g, ''));
const fechaIso = dmy => { const [d, m, a] = dmy.split('/'); return `${a}-${m}-${d}`; };
const porBanda = ws => [...ws].sort((a, b) => Math.round(a.top / 3) - Math.round(b.top / 3) || a.x0 - b.x0);

// La descripción del pago dice de qué se trata: «SAC 1 SEMESTRE 2026», «NOVIEMBRE 2026 - EXT REM», «FEBRERO 2026».
export function tipoDeRecibo(descripcion) {
  const d = String(descripcion || '').toUpperCase();
  if (/\bSAC\b|AGUINALDO|COMPLEMENTARIO/.test(d)) return 'SAC';
  if (/\bEXT\b|EXTRA|GRATIF/.test(d)) return 'EXR';
  return 'MEN';
}

// ¿La primera página parece un recibo de haberes?
export function pareceRecibo(paginas) {
  const t = (paginas?.[0] || []).join('\n');
  return /PER[ÍI]ODO ABONADO/.test(t) && /Recibo de haberes/i.test(t) && /(Total neto\s*:|SUELDO NETO)/i.test(t);
}

// El empleador figura en el encabezado: razón social y CUIT. Los CUIT de empresas empiezan con 30, 33 o 34 (los CUIL del empleado, no).
const RE_CUIT_EMP = /(?<!\d)((?:30|33|34)-?\d{8}-?\d)(?!\d)/;
const cuitEmpresa = txt => { const m = RE_CUIT_EMP.exec(txt); const d = m ? m[1].replace(/\D/g, '') : ''; return d && cuitValido(d) ? d : ''; };
const limpiarNombre = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 80);
// Diseño A (texto corrido en orden de lectura): «… Recibo de Haberes 27 Empresa SA 30-…-… Dirección : …».
export function empleadorDeA(txt) {
  const fin = txt.search(/PER[ÍI]ODO ABONADO/), cab = fin > 0 ? txt.slice(0, fin) : txt.slice(0, 400);
  const cuit = cuitEmpresa(cab);
  const m = /Recibo de haberes\s+(?:\d+\s+)?(.+?)\s+(?:30|33|34)-?\d{8}-?\d(?!\d)/i.exec(cab);
  const nombre = m ? limpiarNombre(m[1]) : '';
  return nombre || cuit ? { nombre, cuit } : null;
}
// Diseño B (líneas): el nombre está en la línea siguiente a «Recibo de haberes» y el CUIT, en alguna de las primeras líneas.
export function empleadorDeB(lineas) {
  const cab = (lineas || []).slice(0, 16);
  const i = cab.findIndex(l => /Recibo de haberes/i.test(l));
  const nombre = i >= 0 ? limpiarNombre(cab.slice(i + 1).find(l => l.trim())) : '';
  let cuit = '';
  for (const l of cab) { cuit = cuitEmpresa(l); if (cuit) break; }
  return nombre || cuit ? { nombre, cuit } : null;
}

function leerA(pagina) {
  const todas = palabrasDePagina(pagina);
  const mitad = pagina.ancho / 2;
  let ws = todas.filter(w => w.x0 < mitad);
  let txt = porBanda(ws).map(w => w.text).join(' ');
  if (!/PER[ÍI]ODO ABONADO/.test(txt)) {                // hay recibos con la copia solo en la mitad derecha
    ws = todas.filter(w => w.x0 >= mitad);
    txt = porBanda(ws).map(w => w.text).join(' ');
  }
  const res = { formato: 'A', empleador: empleadorDeA(txt) };
  const mp = /PER[ÍI]ODO ABONADO.*?(\d{2})\/(\d{4})\s+(.+?)\s+(\d{2}\/\d{2}\/\d{4})/.exec(txt);
  if (mp) {
    res.periodo = `${mp[2]}-${mp[1]}`;
    res.descripcion_pago = mp[3].trim();
    res.fecha_pago = fechaIso(mp[4]);
  }
  // fila de títulos de columna: la que trae «Retenciones»
  const wRet = ws.find(w => w.text === 'Retenciones');
  const hx = {};                                         // borde derecho de cada título
  let xCodHdr = null;
  if (wRet) {
    for (const w of ws) {
      if (Math.abs(w.top - wRet.top) > 3) continue;
      if (w.text === 'Haberes' || w.text === 'Retenciones' || w.text === 'Adicionales') hx[w.text.toLowerCase()] = w.x1;
      if (/^C[óo]d\.?$/.test(w.text)) xCodHdr = w.x0;
    }
  }
  const items = [];
  const reUS = new RegExp(`^${RE_US}$`);
  const porX = (a, b) => a.x0 - b.x0;
  // columna a la que pertenece un monto: la del título cuyo borde derecho queda más cerca del suyo
  const columnaDe = (w, titulos) => { let col = null, mejor = Infinity; for (const [nombre, x1] of Object.entries(titulos)) { const d = Math.abs(x1 - w.x1); if (d < mejor) { mejor = d; col = nombre; } } return col; };
  if (wRet && Object.keys(hx).length === 3 && xCodHdr != null) {
    const xMax = Math.max(...Object.values(hx)) + 12;
    // cada concepto empieza con su código (4 o 5 dígitos) debajo del título «Cód.»; las filas se arman con las palabras a la misma altura
    const codigos = ws.filter(w => /^\d{4,5}$/.test(w.text) && w.top > wRet.top + 3 && w.x0 > xCodHdr - 20 && w.x0 < xCodHdr + 26 && !(+w.text >= 80000 && +w.text < 90000))   // 8xxxx: contribuciones del empleador, no son del recibo
      .sort((a, b) => a.top - b.top);
    for (const c of codigos) {
      const fila = ws.filter(w => Math.abs(w.top - c.top) <= 3);
      const desc = fila.filter(w => w.x1 < c.x0 - 2).sort(porX).map(w => w.text).join(' ').replace(/\s+/g, ' ').trim();
      const montos = fila.filter(w => reUS.test(w.text) && w.x0 > c.x0 + 40 && w.x1 <= xMax).sort(porX);
      if (!montos.length) continue;
      const mto = montos[montos.length - 1];
      items.push({ cod: c.text, desc, importe: usNum(mto.text), columna: columnaDe(mto, hx) });
    }
  }
  res.items = items;
  const mb = new RegExp(`Total bruto\\s*:\\s*(${RE_US})`).exec(txt);
  const mn = new RegExp(`Total neto\\s*:\\s*(${RE_US})`).exec(txt);
  res.bruto = mb ? usNum(mb[1]) : null;
  res.neto = mn ? usNum(mn[1]) : null;
  // fila «Totales :» (desde mayo se agrega una cuarta columna, «Contribuciones», del empleador)
  const wTot = ws.find(w => w.text === 'Totales' && w.x0 > 100);
  if (wTot && Object.keys(hx).length === 3) {
    const titulos = { ...hx };
    const wCon = ws.find(w => w.text === 'Contribuciones' && Math.abs(w.top - wRet.top) <= 3);
    if (wCon) titulos.contribuciones = wCon.x1;
    const tot = {};
    for (const w of ws.filter(w => Math.abs(w.top - wTot.top) <= 4.5 && w.x0 > wTot.x0 && reUS.test(w.text)).sort(porX)) {
      const col = columnaDe(w, titulos);
      if (!(col in tot)) tot[col] = usNum(w.text);
    }
    if ('haberes' in tot && 'retenciones' in tot) { res.tot_haberes = tot.haberes; res.tot_retenciones = tot.retenciones; res.tot_adicionales = tot.adicionales ?? 0; }
  }
  const md = /Depositados en:\s*(Banco [A-Za-zÁÉÍÓÚáéíóúñ ]+?)\s+S\.A/.exec(txt);
  res.banco_deposito = md ? md[1].trim() : null;
  return res;
}

function leerB(lineas) {
  const t = lineas.join('\n');
  const res = { formato: 'B', empleador: empleadorDeB(lineas) };
  const mp = /(\d{2})\/(\d{4})\s+([A-ZÁÉÍÓÚÑ0-9 ./-]+?)\s+(\d{2}\/\d{2}\/\d{4})\s+\w+/.exec(t);
  if (mp) {
    res.periodo = `${mp[2]}-${mp[1]}`;
    res.descripcion_pago = mp[3].trim();
    res.fecha_pago = fechaIso(mp[4]);
  }
  const items = [];
  let enRemu = false;
  for (const l of lineas) {
    const s = l.trim();
    if (/SUELDO BRUTO/.test(s)) {
      enRemu = true;
      const mb = new RegExp(`SUELDO BRUTO\\s+(${RE_ES})`).exec(s);
      res.bruto = mb ? esNum(mb[1]) : null;
      continue;
    }
    if (/SUELDO NETO\s*:/.test(s)) {
      const mn = new RegExp(`SUELDO NETO\\s*:\\s*(${RE_ES})`).exec(s);
      res.neto = mn ? esNum(mn[1]) : null;
      enRemu = false;
      continue;
    }
    const mc = new RegExp(`Descuentos:\\s*(${RE_ES})`).exec(s);
    if (mc) res.tot_descuentos = esNum(mc[1]);
    if (!enRemu) continue;
    const m = /^\s*(\d{4,5})\s+(.+?)\s{2,}(.*)$/.exec(l);
    if (!m) continue;
    const montos = [...m[3].matchAll(new RegExp(RE_ES, 'g'))];
    if (!montos.length) continue;
    const v = esNum(montos[montos.length - 1][0]);
    items.push({
      cod: m[1], desc: m[2].replace(/\s+/g, ' ').trim(), importe: v,
      columna: v < 0 ? 'retenciones' : (m[1] === '99999' || m[1] === '91000' || v === 0 ? 'adicionales' : 'haberes'),
    });
  }
  res.items = items;
  res.banco_deposito = null;
  return res;
}

// `crudo` y `paginas` son los de leerPdf(). Devuelve null si la primera página no parece un recibo.
export function leerRecibo(crudo, paginas) {
  if (!crudo?.length || !paginas?.length) return null;
  const p0 = crudo[0];
  const r = p0.ancho > p0.alto ? leerA(p0) : leerB(paginas[0]);
  if (!r.periodo || r.neto == null || !r.items.length) return null;
  r.tipo = tipoDeRecibo(r.descripcion_pago);
  return r;
}

// Controles: el neto cierra con los conceptos; los totales impresos coinciden con la suma de la composición.
export function controlarRecibo(r) {
  const prob = [];
  const hab = r.items.filter(i => i.columna === 'haberes' || i.columna === 'adicionales').reduce((a, i) => a + i.importe, 0);
  const ret = r.items.filter(i => i.columna === 'retenciones').reduce((a, i) => a + Math.abs(i.importe), 0);
  if (r.neto != null && Math.abs(r2(hab - ret) - r.neto) > 0.011) prob.push(`haberes+adicionales ${hab.toFixed(2)} − retenciones ${ret.toFixed(2)} ≠ neto ${r.neto.toFixed(2)}`);
  if (r.tot_retenciones != null && Math.abs(r2(ret) - r.tot_retenciones) > 0.011) prob.push(`retenciones ${ret.toFixed(2)} ≠ total del recibo ${r.tot_retenciones.toFixed(2)}`);
  if (r.tot_descuentos != null && Math.abs(r2(ret) - r.tot_descuentos) > 0.011) prob.push(`descuentos ${ret.toFixed(2)} ≠ composición ${r.tot_descuentos.toFixed(2)}`);
  if (r.bruto != null) {
    const d = r2(hab - r.bruto);
    const dev = r.items.filter(i => i.cod === '91000').reduce((a, i) => a + i.importe, 0);   // devolución de Ganancias: a veces el bruto impreso la incluye y a veces no
    if (Math.abs(d) > 0.011 && Math.abs(d - dev) > 0.011) prob.push(`bruto impreso ${r.bruto.toFixed(2)} difiere de la suma de ítems ${hab.toFixed(2)} (devolución de Ganancias ${dev.toFixed(2)})`);
  }
  return prob;
}
