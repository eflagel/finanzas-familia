// lector-mp.js — «Resumen de cuenta en pesos» de Mercado Pago.
// La descripción de cada movimiento se reparte en renglones arriba y abajo del renglón con la fecha, así que este lector
// trabaja con la posición de las palabras (no con líneas de texto): ver palabrasDePagina en pdf.js.
import { numAr, r2 } from './util.js';
import { palabrasDePagina } from './pdf.js';

const RE_FECHA = /^\d{2}-\d{2}-\d{4}$/;
const RE_MONTO = /^-?\d[\d.]*,\d{2}$/;
const IGNORAR = new Set(['ID', 'de', 'la', 'operación', 'Descripción']);

// crudo: [{ alto, ancho, items }] por página (lo que devuelve leerPdf en `crudo`).
export function leerMercadoPago(crudo) {
  const res = { ini: null, fin: null, entradas: null, salidas: null, periodo: null, movs: [], avisos: [] };
  const filas = [];   // { np, y, pal }
  const desc = [];    // { np, y, x0, t }
  crudo.forEach((pg, np) => {
    const ws = palabrasDePagina(pg);
    if (np === 0) {
      const titulo = ws.find(w => w.text === 'DETALLE');
      const tope = titulo ? titulo.top - 5 : 140;
      const aLaDerecha = etiqueta => {
        for (const lw of ws) {
          if (lw.text === etiqueta && lw.top < tope) {
            const cand = ws.filter(w => RE_MONTO.test(w.text) && Math.abs(w.top - lw.top) < 4 && w.x0 > lw.x0);
            if (cand.length) return numAr(cand.reduce((a, b) => (b.x0 < a.x0 ? b : a)).text);
          }
        }
        return null;
      };
      res.ini = aLaDerecha('inicial:');
      res.fin = aLaDerecha('final:');
      res.entradas = aLaDerecha('Entradas:');
      res.salidas = aLaDerecha('Salidas:');
      const m = /Del (\d+) al (\d+) de (\w+) de (\d{4})/.exec(ws.map(w => w.text).join(' '));
      if (m) res.periodo = [m[1], m[2], m[3], m[4]];
    }
    // límites verticales de la tabla en esta página
    let yIni = 0;
    for (const w of ws) if (w.text === 'Saldo' && w.x0 > 370 && w.top > 155 && w.top < 270) yIni = Math.max(yIni, w.top + 6);
    const pies = ws.filter(w => w.text.startsWith('generación')).map(w => w.top);
    const yPie = (pies.length ? Math.min(...pies) : 10000) - 3;
    for (const w of ws) {
      if (w.top < yIni || w.top >= yPie) continue;
      if (RE_FECHA.test(w.text) && w.x0 < 60) continue;
      if (w.x0 >= 80 && w.x0 < 190) desc.push({ np, y: w.top, x0: w.x0, t: w.text });
    }
    for (const fw of ws.filter(w => RE_FECHA.test(w.text) && w.x0 < 60)) {
      filas.push({ np, y: fw.top, pal: ws.filter(w => Math.abs(w.top - fw.top) < 3.5) });
    }
  });
  // cada palabra de la descripción va a la fila más cercana de su página
  const porFila = filas.map(() => []);
  for (const d of desc) {
    let mejor = null, dist = 1e9;
    filas.forEach((f, i) => {
      if (f.np !== d.np) return;
      const dd = Math.abs(f.y - d.y);
      if (dd < dist) { mejor = i; dist = dd; }
    });
    if (mejor !== null && dist < 22) porFila[mejor].push(d);
    else if (!IGNORAR.has(d.t)) res.avisos.push(`palabra suelta: ${d.t} (pág ${d.np})`);
  }
  filas.forEach((f, i) => {
    const fecha = f.pal.find(w => RE_FECHA.test(w.text)).text;
    const opid = f.pal.filter(w => /^\d{9,}$/.test(w.text)).map(w => w.text);
    const montos = f.pal.filter(w => RE_MONTO.test(w.text) && w.x0 > 250).sort((a, b) => a.x0 - b.x0);
    if (montos.length !== 2) { res.avisos.push(`fila con ${montos.length} montos: ${fecha}`); return; }
    const ordenadas = porFila[i].slice().sort((a, b) => (Math.round(a.y / 3) - Math.round(b.y / 3)) || (a.x0 - b.x0));
    const descripcion = ordenadas.map(d => d.t).join(' ').replace(/\s+/g, ' ').trim();
    const [d, m, a] = fecha.split('-');
    res.movs.push({ fecha: `${a}-${m}-${d}`, descripcion, operacion: opid[0] ?? null, importe: numAr(montos[0].text), saldo: numAr(montos[1].text) });
  });
  return res;
}

// Saldo corrido, cierre y totales de entradas y salidas contra lo que dice el encabezado. Devuelve la lista de problemas.
export function controlarMercadoPago(res) {
  const prob = [];
  let corr = res.ini, ent = 0, sal = 0;
  res.movs.forEach((m, k) => {
    corr = r2(corr + m.importe);
    if (m.importe >= 0) ent += m.importe; else sal += m.importe;
    if (Math.abs(corr - m.saldo) > 0.011) { prob.push(`fila ${k} (${m.fecha}): corrido ${corr.toFixed(2)} figura ${m.saldo.toFixed(2)}`); corr = m.saldo; }
  });
  if (res.fin !== null && Math.abs(corr - res.fin) > 0.011) prob.push(`cierre calculado ${corr.toFixed(2)}, figura ${res.fin.toFixed(2)}`);
  if (res.entradas !== null && Math.abs(r2(ent) - res.entradas) > 0.011) prob.push(`entradas calculadas ${ent.toFixed(2)}, figuran ${res.entradas.toFixed(2)}`);
  if (res.salidas !== null && Math.abs(r2(sal) - res.salidas) > 0.011) prob.push(`salidas calculadas ${sal.toFixed(2)}, figuran ${res.salidas.toFixed(2)}`);
  return prob;
}
