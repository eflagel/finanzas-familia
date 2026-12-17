// calculo.js — cuentas dentro de los campos de importe: + − × ÷ y paréntesis (sin eval, puro, sin DOM).
// Los números se escriben igual que en cualquier importe de la app: 1.234,56 · 1234,56 · 1234.56.
// El resultado de una cuenta se redondea a 2 decimales (importes) o a 6 (cotizaciones).

export const DECIMALES = { monto: 2, tasa: 6 };
const MAX_LARGO = 200, MAX_PROF = 20, MAX_RESULTADO = 1e13;

// Unifica los símbolos que se pueden escribir o pegar (teclado, celular, planilla) en + - * / ( ).
function limpiar(texto) {
  return String(texto ?? '')
    .replace(/[\u2212\u2013\u2014]/g, '-')        // − – —
    .replace(/[×xX]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[\s$€]|US|R\$/g, '');
}

// Un número suelto se lee igual que en parseMonto / parseTasa (miles con punto o coma, decimales con coma o punto),
// pero sin redondear: el redondeo se hace una sola vez, sobre el resultado de la cuenta.
function numero(t, tasa) {
  let s = t;
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c >= 0 && p >= 0) {
    const dec = c > p ? ',' : '.', mil = dec === ',' ? '.' : ',';
    s = s.split(mil).join('').replace(dec, '.');
  } else if (c >= 0) {
    s = s.split(',').length > 2 ? s.split(',').join('') : s.replace(',', '.');
  } else if (p >= 0 && (tasa ? /^[1-9]\d{0,2}(\.\d{3})+$/ : /^\d{1,3}(\.\d{3})+$/).test(s)) {
    s = s.split('.').join('');
  }
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
}

function fichas(s) {
  const t = []; let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/[0-9.,]/.test(ch)) { let j = i + 1; while (j < s.length && /[0-9.,]/.test(s[j])) j++; t.push({ n: s.slice(i, j) }); i = j; }
    else if ('+-*/()'.includes(ch)) { t.push({ o: ch }); i++; }
    else return null;
  }
  return t;
}

// ¿Lo escrito es una cuenta (tiene un operador que opera) y no un número común?
// Un menos al principio es un número negativo ("-85000"), no una resta.
export function esExpresion(texto) {
  const s = limpiar(texto).replace(/=+$/, '');
  return /[+*/()]/.test(s) || s.slice(1).includes('-');
}

// Resultado de la cuenta sin redondear, o NaN si no se puede calcular (cuenta incompleta, división por cero, etc.).
export function evaluar(texto, modo = 'monto') {
  let s = limpiar(texto).replace(/=+$/, '');
  if (!s || s.length > MAX_LARGO) return NaN;
  const t = fichas(s); if (!t || !t.length) return NaN;
  const tasa = modo === 'tasa', malo = new Error('cuenta inválida');
  let p = 0, prof = 0;
  const expr = () => {
    let v = termino();
    while (t[p]?.o === '+' || t[p]?.o === '-') { const o = t[p++].o, w = termino(); v = o === '+' ? v + w : v - w; }
    return v;
  };
  const termino = () => {
    let v = unario();
    while (t[p]?.o === '*' || t[p]?.o === '/') {
      const o = t[p++].o, w = unario();
      if (o === '/' && w === 0) throw malo;
      v = o === '*' ? v * w : v / w;
    }
    return v;
  };
  const unario = () => {
    const f = t[p];
    if (f?.o === '-' || f?.o === '+') {
      p++; if (++prof > MAX_PROF * 2) throw malo;
      const v = unario(); prof--; return f.o === '-' ? -v : v;
    }
    return primario();
  };
  const primario = () => {
    const f = t[p++];
    if (!f) throw malo;
    if (f.n !== undefined) { const n = numero(f.n, tasa); if (Number.isNaN(n)) throw malo; return n; }
    if (f.o === '(') {
      if (++prof > MAX_PROF) throw malo;
      const v = expr(); if (t[p++]?.o !== ')') throw malo;
      prof--; return v;
    }
    throw malo;
  };
  try {
    const v = expr();
    return p === t.length && Number.isFinite(v) && Math.abs(v) < MAX_RESULTADO ? v : NaN;
  } catch { return NaN; }
}

// Texto que se deja en el campo: "1500,5" (coma decimal, sin separador de miles), listo para parseMonto / parseTasa.
//  · si no era una cuenta (o está vacío) devuelve el mismo texto: lo interpreta parseMonto / parseTasa como siempre;
//  · si era una cuenta válida, devuelve el resultado redondeado;
//  · si era una cuenta inválida, devuelve null.
export function resolver(texto, modo = 'monto') {
  const s = String(texto ?? '');
  if (!esExpresion(s)) return s;
  const v = evaluar(s, modo);
  if (Number.isNaN(v)) return null;
  const k = 10 ** DECIMALES[modo], r = Math.round((v + Number.EPSILON) * k) / k;
  return String(r).replace('.', ',');
}
