// lineas.js — de los documentos leídos a una lista única de líneas: sin repetidas, con su identidad y su fecha efectiva.
// Una «línea» es un movimiento normalizado de un extracto o de un resumen de tarjeta. Cada una recibe:
//   i       posición en la lista            clave   identidad estable (hash corto) de la línea
//   fid     fuente (src:últimos 4 dígitos)   fechaEf fecha en que cuenta (cuotas 2 o más: cierre del resumen)
// Hash de 53 bits (cyrb53) en base 36: corto, sin dependencias y estable entre dispositivos.
export function hash(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

// Una compra en cuotas figura en cada resumen con la fecha de la compra original. Desde la segunda cuota, la que cuenta es la del
// cierre del resumen en que se cobra (la compra ya se registró en su momento).
export function fechaEfectiva(m) {
  return m.cuota && m.cuota[0] >= 2 && m.cierre ? m.cierre : m.fecha;
}

export const ES_TARJETA = new Set(['VISAPAT', 'MASTERPAT', 'MCMP', 'VISASAN', 'AMEXSAN', 'TCSAN']);
export const ES_BANCO = new Set(['SAN_ARS', 'SAN_USD', 'PAT_ARS', 'PAT_USD', 'CRE_ARS', 'MP_ARS']);

// Identidad de la línea: la misma línea leída dos veces (un extracto repetido, un archivo con otro nombre) da la misma clave.
// Si en un mismo documento hay dos líneas idénticas, se distinguen por el orden en que aparecen.
const base = m => [m.fid, m.fecha, Number(m.importe).toFixed(2), m.moneda, m.tipo, m.ent, m.ref, m.cuota ? m.cuota.join('/') : ''].join('|');

// docs: documentos de procesar.js. Devuelve { lineas, repetidas } — solo de documentos leídos (estado ok o con problemas).
export function juntarLineas(docs) {
  const lineas = [], vistas = new Set();
  let repetidas = 0;
  docs.forEach((doc, d) => {
    if (doc.estado !== 'ok' && doc.estado !== 'con_problemas') return;
    for (const f of doc.fuentes) {
      const ocurrencias = new Map();
      for (const m of f.movs) {
        const b = base(m), n = ocurrencias.get(b) || 0;
        ocurrencias.set(b, n + 1);
        const clave = hash(b + '#' + n);
        if (vistas.has(clave)) { repetidas++; continue; }
        vistas.add(clave);
        lineas.push({ ...m, i: lineas.length, clave, doc: d, docNombre: doc.nombreSeguro, fechaEf: fechaEfectiva(m) });
      }
    }
  });
  return { lineas, repetidas };
}
