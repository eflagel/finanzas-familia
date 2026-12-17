// nube-graph.js — llamadas a Microsoft Graph (OneDrive): archivos, carpetas y enlaces.
import { graphBase, tokenAcceso, invalidarAcceso, ErrAuth } from './nube-auth.js';

export class ErrGraph extends Error {
  constructor(status, codigo, msg) { super(msg); this.name = 'ErrGraph'; this.status = status; this.codigo = codigo; }
}
export { ErrAuth };

const esperar = ms => new Promise(r => setTimeout(r, ms));
const enc = s => encodeURIComponent(s);
const limite = ms => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);
const seg = ruta => String(ruta).split('/').filter(Boolean).map(enc).join('/');

export async function graph(ruta, { metodo = 'GET', cuerpo, cab = {}, tipo, crudo = false } = {}) {
  let body = cuerpo;
  const h = { ...cab };
  if (cuerpo !== undefined && typeof cuerpo !== 'string') { body = JSON.stringify(cuerpo); h['Content-Type'] = 'application/json'; }
  else if (tipo) h['Content-Type'] = tipo;
  let r, renovado = false;
  for (let intento = 0; ; intento++) {
    h.Authorization = 'Bearer ' + await tokenAcceso();
    try { r = await fetch(graphBase() + ruta, { method: metodo, headers: h, body, signal: limite(45000) }); }
    catch { throw new ErrGraph(0, 'red', 'Sin conexión'); }
    if (r.status === 401 && !renovado) { renovado = true; invalidarAcceso(); continue; }       // el token pudo vencer antes de lo previsto
    if ((r.status === 429 || r.status === 503) && intento < 3) { await esperar(Math.min(Number(r.headers.get('Retry-After')) || 2 ** intento, 15) * 1000); continue; }
    break;
  }
  if (r.status === 401) throw new ErrAuth('Microsoft rechazó la sesión.', 'reauth');
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new ErrGraph(r.status, j.error?.code || '', j.error?.message || `Error ${r.status} de OneDrive`);
  }
  if (crudo) return r;
  if (r.status === 204) return null;
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// ref = { d: id de unidad, i: id de elemento }. base = null → raíz del OneDrive propio.
export const rutaItem = ref => `/drives/${enc(ref.d)}/items/${enc(ref.i)}`;
const rutaBase = base => (base ? rutaItem(base) : '/me/drive/root');
const refDe = it => ({ d: it.parentReference?.driveId, i: it.id });

export const meta = ref => graph(rutaItem(ref));

// La descarga va por la dirección temporal que Microsoft entrega con el elemento (no lleva credenciales).
export async function descargarTexto(it) {
  const url = it['@microsoft.graph.downloadUrl'];
  if (!url) throw new ErrGraph(0, 'sin-descarga', 'OneDrive no entregó la dirección de descarga del archivo.');
  let r;
  try { r = await fetch(url, { signal: limite(45000) }); } catch { throw new ErrGraph(0, 'red', 'Sin conexión'); }
  if (!r.ok) throw new ErrGraph(r.status, 'descarga', `No se pudo descargar el archivo (${r.status}).`);
  return r.text();
}

export async function itemPorRuta(base, ruta) {
  try { return await graph(`${rutaBase(base)}:/${seg(ruta)}`); }
  catch (e) { if (e instanceof ErrGraph && e.status === 404) return null; throw e; }
}

export async function crearCarpeta(base, nombre) {
  try {
    return await graph(`${rutaBase(base)}/children`, { metodo: 'POST', cuerpo: { name: nombre, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' } });
  } catch (e) {
    if (e instanceof ErrGraph && e.status === 409) { const ya = await itemPorRuta(base, nombre); if (ya) return ya; }
    throw e;
  }
}

// Reemplaza el contenido de un archivo existente. Si hay etag, OneDrive rechaza (412) la subida cuando alguien más lo modificó.
export function subir(ref, texto, etag = null) {
  return graph(`${rutaItem(ref)}/content`, { metodo: 'PUT', cuerpo: texto, tipo: 'text/plain', cab: etag ? { 'If-Match': etag } : {} });
}
// Crea (o reemplaza) un archivo dentro de una carpeta.
export function subirPorRuta(base, nombre, texto) {
  return graph(`${rutaBase(base)}:/${seg(nombre)}:/content`, { metodo: 'PUT', cuerpo: texto, tipo: 'text/plain' });
}
export async function hijos(ref) {
  const j = await graph(`${rutaItem(ref)}/children?$top=200`);
  return j?.value || [];
}
export const borrar = ref => graph(rutaItem(ref), { metodo: 'DELETE' });
export { refDe };
