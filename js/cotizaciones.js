// cotizaciones.js — lectura de cotizaciones desde una hoja de Google Sheets publicada como CSV
// y reglas de importación. Puro (sin DOM ni almacenamiento): se prueba con `node --test`.
//
// Formato esperado (el que genera la plantilla de la guía), una fila por moneda y día:
//   fecha,moneda,tasa
//   2026-12-17,USD,1250.0000        ← cuántos pesos (moneda base) vale 1 USD ese día
import { fechaValida, addDias, hoy, r6 } from './util.js';

// Una cotización por moneda y día: el mismo id en todos los dispositivos evita duplicados al sincronizar.
export const idCotizacion = (moneda, fecha) => `q:${moneda}:${fecha}`;
export const esMoneda = s => /^[A-Z]{3}$/.test(s || '');

// ---------- CSV ----------
// Texto CSV (separador , ; o tabulación, comillas dobles, BOM) → matriz de filas. Ignora las filas vacías.
export function parseCSV(texto) {
  const t = String(texto ?? '').replace(/^\ufeff/, '');
  if (t.length > 4e6) throw new Error('El archivo es demasiado grande.');
  // Separador: el que más aparece en la primera línea, fuera de comillas.
  const cuenta = { ',': 0, ';': 0, '\t': 0 }; let q0 = false;
  for (let i = 0; i < t.length && t[i] !== '\n' && t[i] !== '\r'; i++) {
    if (t[i] === '"') q0 = !q0; else if (!q0 && t[i] in cuenta) cuenta[t[i]]++;
  }
  const sep = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0][0];
  const filas = []; let fila = [], campo = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else q = false; } else campo += ch;
    } else if (ch === '"' && campo === '') q = true;
    else if (ch === sep) { fila.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; fila.push(campo); campo = ''; filas.push(fila); fila = []; }
    else campo += ch;
  }
  if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
  return filas.filter(f => f.some(c => String(c).trim() !== ''));
}

// ---------- Valores ----------
// Cotización de un archivo hecho por una máquina: estricta, para no confundir "1.250" (¿1250 o 1,25?).
export function parseTasaFeed(s) {
  s = String(s ?? '').trim();
  if (!s) return NaN;
  let m;
  if (/^\d{1,3}(\.\d{3})+$/.test(s) || /^\d{1,3}(,\d{3})+$/.test(s)) return NaN;               // "1.250" / "1,250": ambiguo
  if (/^\d+(\.\d+)?$/.test(s)) m = s;                                                          // 1250.5
  else if (/^\d+,\d+$/.test(s)) m = s.replace(',', '.');                                       // 1250,5
  else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) m = s.replace(/\./g, '').replace(',', '.');      // 1.250,5
  else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(s)) m = s.replace(/,/g, '');                         // 1,250.5
  else return NaN;
  const n = parseFloat(m);
  return isFinite(n) && n > 0 && n < 1e9 ? r6(n) : NaN;
}
// Fecha ISO (con o sin hora) o d/m/aaaa. Cualquier otra cosa (p. ej. mm/dd/aaaa con mes > 12) se rechaza.
export function parseFechaFeed(s) {
  s = String(s ?? '').trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T].*)?$/.exec(s);
  if (m) { const iso = `${m[1]}-${m[2]}-${m[3]}`; return fechaValida(iso) ? iso : null; }
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s.*)?$/.exec(s);
  if (m) { const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return fechaValida(iso) ? iso : null; }
  return null;
}

// ---------- Hoja de Google ----------
// Acepta el enlace de "Publicar en la web" (…/d/e/…/pub…) o el enlace normal de la hoja (…/d/ID/edit#gid=0)
// y devuelve la dirección que entrega CSV. Solo se admite docs.google.com (nada más se consulta).
export function normalizarUrlHoja(entrada) {
  let u; try { u = new URL(String(entrada ?? '').trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.hostname !== 'docs.google.com') return null;
  const e = /^\/spreadsheets\/d\/e\/([\w-]+)\/pub/.exec(u.pathname);
  if (e) {
    const gid = u.searchParams.get('gid');
    return `https://docs.google.com/spreadsheets/d/e/${e[1]}/pub?${gid && /^\d+$/.test(gid) ? `gid=${gid}&` : ''}single=true&output=csv`;
  }
  const d = /^\/spreadsheets\/d\/([\w-]+)/.exec(u.pathname);
  if (d && d[1] !== 'e') {
    const g = /[#&?]gid=(\d+)/.exec(u.hash || '') || /[?&]gid=(\d+)/.exec(u.search);
    return `https://docs.google.com/spreadsheets/d/${d[1]}/gviz/tq?tqx=out:csv${g ? `&gid=${g[1]}` : ''}`;
  }
  return null;
}

// ---------- Lectura de la hoja ----------
const sinAcentos = s => String(s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Devuelve { filas:[{moneda,fecha,tasa}], errores, ignoradas }. No inventa nada: lo que no se entiende se cuenta como error.
export function leerCotizacionesCSV(texto, { base = 'ARS', hoyIso = hoy() } = {}) {
  const filas = parseCSV(texto);
  if (!filas.length) return { filas: [], errores: 0, ignoradas: 0 };
  const cab = filas[0].map(sinAcentos);
  const col = nombres => cab.findIndex(c => nombres.includes(c));
  let iF = col(['fecha', 'date', 'dia']), iM = col(['moneda', 'currency', 'divisa', 'par', 'codigo']), iT = col(['tasa', 'cotizacion', 'rate', 'close', 'cierre', 'valor', 'precio', 'price']);
  let datos;
  if (iF >= 0 && iM >= 0 && iT >= 0) datos = filas.slice(1);
  else { iF = 0; iM = 1; iT = 2; datos = parseFechaFeed(filas[0][0]) ? filas : filas.slice(1); }   // sin encabezado reconocible: fecha, moneda, tasa
  const limite = addDias(hoyIso, 2), out = new Map(); let errores = 0, ignoradas = 0;
  for (const f of datos.slice(0, 20000)) {
    const fecha = parseFechaFeed(f[iF]);
    let mon = String(f[iM] ?? '').trim().toUpperCase().replace(/^CURRENCY:/, '');
    if (mon.length === 6 && mon.endsWith(base)) mon = mon.slice(0, 3);                  // "USDARS" → "USD"
    const tasa = parseTasaFeed(f[iT]);
    if (!fecha || !esMoneda(mon) || Number.isNaN(tasa)) { errores++; continue; }
    if (mon === base || fecha < '2000-01-01' || fecha > limite) { ignoradas++; continue; }
    out.set(idCotizacion(mon, fecha), { moneda: mon, fecha, tasa });                   // si se repite el día, vale la última fila
  }
  return { filas: [...out.values()], errores, ignoradas };
}

// ---------- Qué hacer con lo leído ----------
// Regla de oro: lo cargado a mano NUNCA se pisa; lo que la persona eliminó no vuelve; lo igual no se toca (así no genera cambios que sincronizar).
export function planearImportacion(existentes, filas) {
  const por = new Map((existentes || []).map(r => [r.id, r]));
  const nuevas = [], cambiadas = []; let iguales = 0, manuales = 0, eliminadas = 0;
  for (const f of filas) {
    const id = idCotizacion(f.moneda, f.fecha), r = por.get(id);
    if (!r) nuevas.push({ ...f, id });
    else if (r._d) eliminadas++;
    else if (r.origen !== 'google') manuales++;
    else if (r.tasa === f.tasa) iguales++;
    else cambiadas.push({ ...f, id });
  }
  return { nuevas, cambiadas, iguales, manuales, eliminadas };
}
export function resumenImportacion(lec, plan) {
  const p = [];
  if (plan.nuevas.length) p.push(`${plan.nuevas.length} nueva${plan.nuevas.length === 1 ? '' : 's'}`);
  if (plan.cambiadas.length) p.push(`${plan.cambiadas.length} actualizada${plan.cambiadas.length === 1 ? '' : 's'}`);
  if (!p.length) p.push('sin novedades');
  if (plan.manuales) p.push(`${plan.manuales} manual${plan.manuales === 1 ? '' : 'es'} respetada${plan.manuales === 1 ? '' : 's'}`);
  if (lec.errores) p.push(`${lec.errores} fila${lec.errores === 1 ? '' : 's'} no se entendió`);
  return p.join(' · ');
}
