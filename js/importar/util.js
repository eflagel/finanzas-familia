// util.js — utilidades comunes de los lectores de extractos (números y fechas a la argentina).

export const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 };

// '1.234.567,89' → 1234567.89; acepta signo '-' delante o detrás, '$', 'U$S', 'USD' y espacios.
export function numAr(s) {
  if (s === null || s === undefined) return null;
  let t = String(s).trim().replace(/U\$S|US\$|USD|\$/g, '').replace(/\s+/g, '');
  let neg = false;
  if (t.startsWith('-')) { neg = true; t = t.slice(1); }
  if (t.endsWith('-')) { neg = true; t = t.slice(0, -1); }
  t = t.replace(/\./g, '').replace(',', '.');
  const v = Number(t);
  if (!Number.isFinite(v) || t === '') throw new Error('número inválido: ' + s);
  return neg ? -v : v;
}

const dos = n => String(n).padStart(2, '0');

// '05/01/26' | '05/01/2026' | '5.01.26' → '2026-01-05'
export function fechaDmy(s, siglo = 2000) {
  const m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/.exec(String(s).trim());
  if (!m) throw new Error('fecha inválida: ' + s);
  let y = Number(m[3]);
  if (y < 100) y += siglo;
  return `${String(y).padStart(4, '0')}-${dos(Number(m[2]))}-${dos(Number(m[1]))}`;
}

// Redondeo a centavos igual de hacia arriba para positivos y negativos (como el lector de referencia).
export const r2 = x => (x >= 0 ? Math.round((x + 1e-7) * 100) / 100 : -Math.round((-x + 1e-7) * 100) / 100);

// Deja solo los últimos n dígitos: «…1234». Nunca se muestra un número de cuenta, CBU o tarjeta completo.
export function enmascarar(num, n = 4) {
  const d = String(num ?? '').replace(/\D/g, '');
  return d ? '…' + d.slice(-n) : '';
}

export const lineasDe = texto => String(texto).split('\n');
