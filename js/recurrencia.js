// recurrencia.js — cuotas programadas («renta»): fechas de cada cuota y reparto de un total (puro, sin DOM).
// Las fechas son texto AAAA-MM-DD, igual que en el resto de la app. Se calculan con el calendario (UTC), sin husos horarios.

export const MAX_CUOTAS = 500;

// Cada frecuencia avanza por días o por meses. La quincenal es «cada 15 días» (no «dos veces por mes»).
export const FRECUENCIAS = [
  { id: 'dia', nombre: 'Diaria', plural: 'diarias', dias: 1 },
  { id: 'sem', nombre: 'Semanal', plural: 'semanales', dias: 7 },
  { id: 'qui', nombre: 'Quincenal', plural: 'quincenales (cada 15 días)', dias: 15 },
  { id: 'mes', nombre: 'Mensual', plural: 'mensuales', meses: 1 },
  { id: 'bim', nombre: 'Bimestral', plural: 'bimestrales', meses: 2 },
  { id: 'tri', nombre: 'Trimestral', plural: 'trimestrales', meses: 3 },
  { id: 'cua', nombre: 'Cuatrimestral', plural: 'cuatrimestrales', meses: 4 },
  { id: 'ses', nombre: 'Semestral', plural: 'semestrales', meses: 6 },
  { id: 'anu', nombre: 'Anual', plural: 'anuales', meses: 12 },
];
export const frecuencia = id => FRECUENCIAS.find(f => f.id === id) || null;
export const nombreFrecuencia = id => frecuencia(id)?.nombre || '';
export const porMeses = id => !!frecuencia(id)?.meses;

// Reglas de fecha para las frecuencias por meses:
//  { t: 'dia' }                               el mismo día del mes que la fecha elegida (en un mes más corto, el último día)
//  { t: 'ultimo' }                            el último día del mes
//  { t: 'nesimo', n: 1|2|3|4|-1, dow: 0..6 }  por ejemplo el primer lunes o el último viernes (dow: 0 = domingo)
//  { t: 'habil1' } · { t: 'habilU' }          el primer / el último día hábil (lunes a viernes; no se conocen los feriados)
export const ORDINALES = [{ v: 1, t: 'primer' }, { v: 2, t: 'segundo' }, { v: 3, t: 'tercer' }, { v: 4, t: 'cuarto' }, { v: -1, t: 'último' }];
export const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const reglaValida = r => !!r && (
  r.t === 'dia' || r.t === 'ultimo' || r.t === 'habil1' || r.t === 'habilU'
  || (r.t === 'nesimo' && [1, 2, 3, 4, -1].includes(r.n) && Number.isInteger(r.dow) && r.dow >= 0 && r.dow <= 6));

const p2 = n => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${p2(m)}-${p2(d)}`;
const diasDelMes = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const diaSem = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const sumarMeses = (y, m, k) => { const t = y * 12 + (m - 1) + k; return [Math.floor(t / 12), (t % 12) + 1]; };

// Día del mes (1..31) que corresponde a la regla en ese mes. `base` es el día de la fecha elegida (regla «dia»).
function diaDeRegla(y, m, regla, base) {
  const n = diasDelMes(y, m);
  switch (regla.t) {
    case 'ultimo': return n;
    case 'nesimo': {
      if (regla.n === -1) return n - ((diaSem(y, m, n) - regla.dow + 7) % 7);
      return 1 + ((regla.dow - diaSem(y, m, 1) + 7) % 7) + 7 * (regla.n - 1);       // con n ≤ 4 siempre cabe en el mes
    }
    case 'habil1': { const w = diaSem(y, m, 1); return w === 6 ? 3 : w === 0 ? 2 : 1; }
    case 'habilU': { const w = diaSem(y, m, n); return w === 6 ? n - 1 : w === 0 ? n - 2 : n; }
    default: return Math.min(base, n);
  }
}

// Fechas de las cuotas, de la primera a la última. Devuelve [] si algún dato no es válido.
//  · Por días (diaria, semanal, quincenal): la primera cuota es la fecha elegida y las demás suman 1, 7 o 15 días.
//  · Por meses: con la regla «dia» la primera cuota es la fecha elegida; con otra regla, es la primera fecha de la regla
//    que cae en esa fecha o después. Cada cuota se calcula desde la primera (no desde la anterior), así un 31 no «deriva».
export function generarFechas({ inicio, frec, cuotas, regla = { t: 'dia' } }) {
  const f = frecuencia(frec), n = Number(cuotas);
  if (!f || !/^\d{4}-\d{2}-\d{2}$/.test(inicio || '') || !Number.isInteger(n) || n < 1 || n > MAX_CUOTAS) return [];
  const [y0, m0, d0] = inicio.split('-').map(Number);
  if (m0 < 1 || m0 > 12 || d0 < 1 || d0 > diasDelMes(y0, m0)) return [];
  const out = [];
  if (f.dias) {
    const base = Date.UTC(y0, m0 - 1, d0);
    for (let k = 0; k < n; k++) { const t = new Date(base + k * f.dias * 864e5); out.push(iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())); }
    return out;
  }
  if (!reglaValida(regla)) return [];
  let [yb, mb] = [y0, m0];
  if (regla.t !== 'dia' && iso(y0, m0, diaDeRegla(y0, m0, regla, d0)) < inicio) [yb, mb] = sumarMeses(y0, m0, 1);
  for (let k = 0; k < n; k++) {
    const [y, m] = sumarMeses(yb, mb, k * f.meses);
    out.push(iso(y, m, diaDeRegla(y, m, regla, d0)));
  }
  return out;
}

// Reparte un total en n cuotas sin perder centavos: todas valen lo mismo y, si sobran centavos, se suman de a uno
// a las últimas cuotas (la diferencia entre dos cuotas nunca pasa de un centavo). Devuelve [] si no se puede.
export function repartir(total, n) {
  const cent = Math.round(Number(total) * 100);
  if (!Number.isFinite(cent) || !Number.isInteger(n) || n < 1 || cent < n) return [];
  const base = Math.floor(cent / n), resto = cent - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i >= n - resto ? 1 : 0)) / 100);
}

// «el día 15», «el último día», «el primer lunes», «el último día hábil»…
export function textoRegla(regla, inicio = '') {
  switch (regla?.t) {
    case 'ultimo': return 'el último día';
    case 'habil1': return 'el primer día hábil';
    case 'habilU': return 'el último día hábil';
    case 'nesimo': return `el ${ORDINALES.find(o => o.v === regla.n)?.t || ''} ${DIAS_SEM[regla.dow] || ''}`.trim();
    default: return inicio ? `el día ${Number(inicio.slice(8, 10))}` : 'el mismo día';
  }
}
