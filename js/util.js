// util.js — utilidades puras (sin DOM): ids, fechas, formato es-AR, importes, CSV, base64url.
const A36 = '0123456789abcdefghijklmnopqrstuvwxyz';

export function uid(n = 10) {
  const b = new Uint8Array(n);
  if (globalThis.crypto && crypto.getRandomValues) crypto.getRandomValues(b);
  else for (let i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
  return Array.from(b, x => A36[x % 36]).join('');
}

// Reloj estrictamente creciente en este dispositivo (sirve para ordenar cambios).
let _ult = 0;
export function ahora() { _ult = Math.max(Date.now(), _ult + 1); return _ult; }

// ---------- Fechas (siempre texto AAAA-MM-DD, hora local) ----------
const p2 = n => String(n).padStart(2, '0');
export function hoy() { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; }
export const mesDe = iso => iso.slice(0, 7);
export const primerDia = ym => ym + '-01';
export function ultimoDia(ym) { const [y, m] = ym.split('-').map(Number); return `${ym}-${p2(new Date(y, m, 0).getDate())}`; }
export function addDias(iso, n) {
  const [y, m, d] = iso.split('-').map(Number); const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}-${p2(dt.getDate())}`;
}
export function addMeses(ym, n) {
  const [y, m] = ym.split('-').map(Number); const dt = new Date(y, m - 1 + n, 1);
  return `${dt.getFullYear()}-${p2(dt.getMonth() + 1)}`;
}
export function mesesEntre(desde, hasta) {
  const out = []; let c = desde;
  while (c <= hasta && out.length < 600) { out.push(c); c = addMeses(c, 1); }
  return out;
}
export function fechaValida(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return false;
  const [y, m, d] = iso.split('-').map(Number); const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}
export function diaSemana(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).getDay(); }

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export function fmtFecha(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; }
export function fmtDiaLargo(iso) {
  const [y, m, d] = iso.split('-').map(Number); const dt = new Date(y, m - 1, d);
  const extra = y !== new Date().getFullYear() ? ' ' + y : '';
  return `${DIAS[dt.getDay()].slice(0, 3)} ${d} ${MES[m - 1]}${extra}`;
}
export function fmtMes(ym) { const [y, m] = ym.split('-').map(Number); return `${MES[m - 1]} ${y}`; }
export function fmtMesLargo(ym) { const [y, m] = ym.split('-').map(Number); return `${MES_L[m - 1]} ${y}`; }

// ---------- Importes ----------
export const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const nf = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
const SIMB = { ARS: '$', USD: 'US$', EUR: '€', BRL: 'R$', UYU: '$U', CLP: 'CLP$', GBP: '£', PYG: '₲' };
export const MONEDAS = ['ARS', 'USD', 'EUR', 'BRL', 'UYU', 'CLP', 'GBP', 'PYG'];
export const simbolo = m => SIMB[m] || m;
export function fmtNum(n) { return nf.format(r2(n || 0)); }
export function fmtMonto(n, mon = 'ARS') { n = r2(n || 0); return (n < 0 ? '-' : '') + simbolo(mon) + ' ' + nf.format(Math.abs(n)); }
export function fmtCorto(n) {
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e6) return s + nf.format(a / 1e6).replace(/,00$/, '') + ' M';
  if (a >= 1e4) return s + nf0.format(a / 1e3) + ' mil';
  return s + nf0.format(a);
}
export const fmtPct = n => (isFinite(n) ? nf.format(n) : '0,00') + '%';

// Acepta "1.234,56", "1234,56", "1234.56", "1,234.56", "1.234" (=1234 como miles es-AR).
export function parseMonto(s) {
  if (typeof s === 'number') return isFinite(s) ? r2(s) : NaN;
  s = String(s ?? '').trim().replace(/[\s$€]|US|R\$/g, '');
  if (!s) return NaN;
  let neg = false;
  if (s[0] === '-') { neg = true; s = s.slice(1); }
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c >= 0 && p >= 0) {
    const dec = c > p ? ',' : '.', mil = dec === ',' ? '.' : ',';
    s = s.split(mil).join('').replace(dec, '.');
  } else if (c >= 0) {
    s = s.split(',').length > 2 ? s.split(',').join('') : s.replace(',', '.');
  } else if (p >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.split('.').join('');
  }
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  const n = parseFloat(s);
  return isFinite(n) ? r2(neg ? -n : n) : NaN;
}

// ---------- Cotizaciones (tipos de cambio) ----------
// A diferencia de los importes (2 decimales), una cotización admite hasta 6.
export const r6 = n => Math.round((Number(n) + Number.EPSILON) * 1e6) / 1e6;
const nfT = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
export const fmtTasa = n => nfT.format(r6(n || 0));
// Cotización escrita a mano: "1.250,50", "1250,5", "1250.5". Debe ser mayor que cero.
export function parseTasa(s) {
  if (typeof s === 'number') return isFinite(s) && s > 0 ? r6(s) : NaN;
  s = String(s ?? '').trim().replace(/[\s$€]|US|R\$/g, '');
  if (!s || s[0] === '-') return NaN;
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c >= 0 && p >= 0) {
    const dec = c > p ? ',' : '.', mil = dec === ',' ? '.' : ',';
    s = s.split(mil).join('').replace(dec, '.');
  } else if (c >= 0) {
    s = s.split(',').length > 2 ? s.split(',').join('') : s.replace(',', '.');
  } else if (p >= 0 && /^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) {
    s = s.split('.').join('');
  }
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  const n = parseFloat(s);
  return isFinite(n) && n > 0 ? r6(n) : NaN;
}
// Días entre dos fechas AAAA-MM-DD (a - b).
export function difDias(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 864e5);
}

// ---------- Texto ----------
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export function cmpCodigo(a, b) {
  const A = String(a).split('.'), B = String(b).split('.');
  for (let i = 0; i < Math.max(A.length, B.length); i++) {
    const x = A[i], y = B[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const nx = Number(x), ny = Number(y);
    if (!isNaN(nx) && !isNaN(ny)) { if (nx !== ny) return nx - ny; }
    else { const c = x.localeCompare(y); if (c) return c; }
  }
  return 0;
}
export function cuitValido(s) {
  const d = String(s || '').replace(/\D/g, '');
  if (d.length !== 11) return false;
  const m = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]; let t = 0;
  for (let i = 0; i < 10; i++) t += Number(d[i]) * m[i];
  let v = 11 - (t % 11); if (v === 11) v = 0; if (v === 10) v = 9;
  return v === Number(d[10]);
}
export function fmtCuit(s) { const d = String(s || '').replace(/\D/g, ''); return d.length === 11 ? `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}` : (s || ''); }

// ---------- Archivos / codificación ----------
// CSV para Excel en español: separador ';', números con coma decimal, BOM UTF-8.
export function csv(filas) {
  return '\ufeff' + filas.map(f => f.map(c => {
    let s = typeof c === 'number' ? String(c).replace('.', ',') : String(c ?? '');
    if (/[;"\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }).join(';')).join('\r\n');
}
export function b64uEnc(str) {
  const b = new TextEncoder().encode(str); let s = '';
  b.forEach(x => { s += String.fromCharCode(x); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function b64uDec(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  const bin = atob(s); return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
export async function sha256b64u(texto) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)));
  let s = ''; h.forEach(x => { s += String.fromCharCode(x); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export const stamp = (d = new Date()) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
