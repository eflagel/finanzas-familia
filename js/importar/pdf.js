// pdf.js — lee un PDF en este dispositivo (nada se envía a ningún servidor) y lo entrega como líneas de texto
// con las columnas separadas como en `pdftotext -layout`, que es el formato que esperan los lectores de extractos.
// La parte geométrica (lineasDePagina) es pura y se prueba sin navegador; la carga de pdf.js se inyecta.

const MEDIANA = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };

// Elementos de texto útiles de una página: sin espacios sueltos ni texto girado (marcas de agua).
export function elementosUtiles(items) {
  const it = [];
  for (const t of items) {
    if (!t || typeof t.str !== 'string' || !t.transform) continue;
    const s = t.str.replace(/\u00a0/g, ' ');
    if (!s.trim()) continue;
    const tr = t.transform;
    if (Math.abs(tr[1]) > 0.01 || Math.abs(tr[2]) > 0.01) continue;
    it.push({ s, x: tr[4], y: tr[5], w: t.width || 0, h: Math.abs(tr[3]) || t.height || 8 });
  }
  return it;
}

// items: lo que devuelve pdf.js en getTextContent().items → líneas de la página, de arriba hacia abajo.
export function lineasDePagina(items) {
  const it = elementosUtiles(items);                // los espacios sueltos no aportan: las columnas salen de la posición
  if (!it.length) return [];
  // ancho de un carácter: mediana del ancho por carácter de los textos de la página
  const pitch = Math.max(2.5, MEDIANA(it.filter(i => i.s.length >= 4 && i.w > 0).map(i => i.w / i.s.length)) || 4.2);
  // agrupar por renglón (misma línea de base, con tolerancia según el cuerpo de la letra)
  it.sort((a, b) => b.y - a.y || a.x - b.x);
  const lineas = [];
  for (const i of it) {
    const L = lineas[lineas.length - 1];
    if (L && Math.abs(L.y - i.y) <= Math.max(1.2, 0.42 * Math.min(L.h, i.h))) { L.items.push(i); L.n++; L.y = (L.y * (L.n - 1) + i.y) / L.n; L.h = Math.min(L.h, i.h); }
    else lineas.push({ y: i.y, h: i.h, n: 1, items: [i] });
  }
  const paso = MEDIANA(lineas.slice(1).map((l, k) => lineas[k].y - l.y).filter(d => d > 0.5));
  const out = [];
  let yPrev = null;
  for (const L of lineas) {
    L.items.sort((a, b) => a.x - b.x);
    // ancho de un carácter en este renglón (en letra de ancho fijo es exacto; en las demás, el promedio)
    const pl = MEDIANA(L.items.filter(i => i.s.length >= 2 && i.w > 0).map(i => i.w / i.s.length)) || pitch;
    let s = '', xFin = null;                          // xFin: dónde termina (en puntos) el fragmento anterior
    for (const i of L.items) {
      const col = Math.round(i.x / pitch);
      if (xFin === null) s = ' '.repeat(Math.max(0, col));
      else {
        const hueco = i.x - xFin;
        let sp = hueco > 0.2 * pl ? Math.max(1, Math.round(hueco / pl)) : 0;   // por la distancia real entre fragmentos
        if (sp > 0) sp = Math.max(sp, col - s.length);                         // y sin perder la alineación de columnas
        s += ' '.repeat(sp);
      }
      s += i.s; xFin = i.x + i.w;
    }
    if (yPrev !== null && paso && yPrev - L.y > 1.8 * paso) out.push('');     // salto vertical grande: línea en blanco
    out.push(s.replace(/\s+$/, ''));
    yPrev = L.y;
  }
  return out;
}

// Elementos de una página → palabras sueltas con su posición: x0 (borde izquierdo, en puntos) y top (distancia de la línea
// de base al borde superior de la página). Cada elemento se parte en los espacios y el x0 de cada palabra se reparte según
// la cantidad de letras (exacto en letra de ancho fijo, aproximado en las demás).
export function palabrasDePagina(pagina) {
  const out = [];
  for (const t of pagina.items) {
    const n = t.s.length;
    if (!n) continue;
    const cw = t.w / n;
    for (const m of t.s.matchAll(/\S+/g)) out.push({ text: m[0], x0: t.x + m.index * cw, x1: t.x + (m.index + m[0].length) * cw, top: pagina.alto - t.y, h: t.h });
  }
  return out;
}

// Lee un PDF (ArrayBuffer o Uint8Array) con la biblioteca pdf.js que se le pase (cargarPdfjs() en el navegador).
export async function leerPdf(datos, pdfjs) {
  // copia propia (un Uint8Array común, nunca un Buffer): pdf.js se queda con el búfer que recibe
  const data = Uint8Array.from(datos instanceof ArrayBuffer ? new Uint8Array(datos) : new Uint8Array(datos.buffer, datos.byteOffset, datos.byteLength));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false, verbosity: 0 }).promise;
  const paginas = [], crudo = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const pag = await doc.getPage(n);
      const tc = await pag.getTextContent({ includeMarkedContent: false });
      paginas.push(lineasDePagina(tc.items));
      crudo.push({ alto: pag.view[3], ancho: pag.view[2], items: elementosUtiles(tc.items) });
      pag.cleanup?.();
    }
  } finally { await doc.destroy?.(); }
  return { paginas, crudo, texto: paginas.map(p => p.join('\n')).join('\n\f\n') };
}

// En el navegador: carga pdf.js (local, de lib/pdfjs) solo cuando hace falta. Los archivos llevan extensión .js (son módulos) para que
// cualquier servidor los entregue como JavaScript.
let _pdfjs = null;
export async function cargarPdfjs() {
  if (_pdfjs) return _pdfjs;
  const base = new URL('../../lib/pdfjs/', import.meta.url);
  const m = await import(new URL('pdf.min.js', base).href);
  m.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.js', base).href;
  _pdfjs = m;
  return m;
}
