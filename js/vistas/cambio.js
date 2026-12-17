// cambio.js — tipos de cambio: cotización de cada moneda por fecha (cargada a mano o traída de Google Finanzas).
// El patrimonio (Reportes) valúa cada cuenta con la última cotización cargada hasta la fecha elegida.
import { S, vivos, porId, baja, config, monedasEnUso, modificarConfig, guardarAjustes, guardarCotizacion, importarCotizaciones } from '../store.js';
import * as C from '../calc.js';
import { esc, fmtFecha, fmtTasa, hoy, parseTasa, fechaValida, simbolo, MONEDAS } from '../util.js';
import { resolver } from '../calculo.js';
import { idCotizacion, leerCotizacionesCSV, planearImportacion, resumenImportacion, normalizarUrlHoja } from '../cotizaciones.js';
import { registrar, pintar, NAV } from '../nav.js';
import { ico, hoja, confirmar, toast, acciones, formularios, cambios, valores, campo, selectorCampo } from '../ui.js';

let hAct = null, cargando = false;
const verTodas = {};
const base = () => config().monedaBase || 'ARS';
const HORAS_AUTO = 12;

// ---------- Pantalla ----------
function monedasConCambio() {
  const b = base(), s = new Set(monedasEnUso().filter(m => m !== b));
  vivos('cotizaciones').forEach(q => s.add(q.moneda));
  return [...s].sort();
}
function opcionesMoneda(extra) {
  const b = base(), s = new Set([...MONEDAS, ...monedasConCambio(), ...(extra ? [extra] : [])]);
  s.delete(b);
  return [...s].sort();
}
const cuando = ts => new Date(ts).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function tarjetaFuente() {
  const url = config().cotizacionesFuente, ult = S.aj.cotUlt;
  if (!url) {
    return `<div class="card"><div class="row"><span class="tipoic">${ico('nube', 18)}</span><div class="grow"><b>Traer cotizaciones de Google Finanzas</b>
      <div class="small muted">Opcional. Lo que cargues a mano siempre tiene prioridad.</div></div><button class="btn chico suave" data-act="cot-fuente">Configurar</button></div></div>`;
  }
  return `<div class="card"><div class="row"><span class="tipoic">${ico('nube', 18)}</span><div class="grow"><b>Google Finanzas</b>
    <div class="small muted">${cargando ? 'Actualizando…' : ult ? `Actualizado ${esc(cuando(ult))}` : 'Todavía sin actualizar'}${!cargando && S.aj.cotMsg ? ` · ${esc(S.aj.cotMsg)}` : ''}</div></div>
    <button class="btn chico" data-act="cot-actualizar" ${cargando ? 'disabled' : ''}>${ico('refrescar', 14)} Actualizar</button>
    <button class="icono" data-act="cot-fuente" aria-label="Configurar la fuente">${ico('ajustes', 18)}</button></div></div>`;
}

function tarjetaMoneda(m, todas) {
  const b = base(), qs = todas.filter(q => q.moneda === m).sort((x, y) => (x.fecha < y.fecha ? 1 : x.fecha > y.fecha ? -1 : 0));
  const u = qs[0], lim = verTodas[m] ? qs.length : 20;
  const fila = q => `<button class="fila" style="padding:9px 4px" data-act="cot-editar" data-id="${esc(q.id)}"><span class="grow"><div class="tit">${fmtFecha(q.fecha)}</div>${q.nota ? `<div class="sub">${esc(q.nota)}</div>` : ''}</span>
    ${q.origen === 'google' ? '<span class="chip">Google</span>' : ''}<span class="imp">${fmtTasa(q.tasa)}</span></button>`;
  return `<div class="card"><div class="row mb"><h3 class="grow" style="margin:0">1 ${esc(m)} en ${esc(b)}</h3>
    ${u ? `<span class="num"><b>${simbolo(b)} ${fmtTasa(u.tasa)}</b> <span class="small muted">al ${fmtFecha(u.fecha)}</span></span>` : '<span class="chip warn">sin cotización</span>'}</div>
    ${qs.length ? `<div class="lista">${qs.slice(0, lim).map(fila).join('')}</div>` : '<div class="small muted">Todavía no cargaste ninguna.</div>'}
    ${qs.length > lim ? `<button class="lnk" data-act="cot-mas" data-m="${esc(m)}">Ver las ${qs.length} cotizaciones</button>` : ''}
    <div class="mt"><button class="btn chico suave" data-act="cot-nueva" data-m="${esc(m)}">${ico('plus', 14)} Cotización de ${esc(m)}</button></div></div>`;
}

registrar('cambio', {
  titulo: 'Tipos de cambio', tab: 'mas', sinFab: true,
  render() {
    const todas = vivos('cotizaciones'), monedas = monedasConCambio(), b = base();
    return `<p class="muted small" style="margin-top:0">Cuánto vale en ${esc(b)} una unidad de cada moneda, por fecha. El reporte de <b>patrimonio</b> valúa cada cuenta con la última cotización cargada hasta el día que elijas.</p>
      ${tarjetaFuente()}
      <div class="row mb"><span class="grow"></span><button class="btn pri" data-act="cot-nueva">${ico('plus', 16)} Nueva cotización</button></div>
      ${monedas.length ? monedas.map(m => tarjetaMoneda(m, todas)).join('') : `<div class="card vacio">Todavía no tienes cuentas en otra moneda ni cotizaciones.<br><span class="small">Cuando crees una cuenta en dólares (u otra moneda), carga aquí su cotización.</span></div>`}`;
  },
  montar() { autoCotizaciones(); },
});

// ---------- Alta y edición de una cotización ----------
export function abrirCotizacion({ id, moneda, fecha } = {}) {
  const b = base(), q = id ? porId('cotizaciones', id) : null;
  const opts = opcionesMoneda(q?.moneda || moneda), m0 = q?.moneda || moneda || opts[0], f0 = q?.fecha || fecha || hoy();
  const cuerpo = `<form id="f-cot" data-form="cot" autocomplete="off"><input type="hidden" name="cotId" value="${esc(q?.id || '')}">
    ${selectorCampo({ label: 'Moneda', name: 'moneda', items: opts.map(m => ({ v: m, t: m })), valor: m0 })}
    ${campo({ label: 'Fecha', name: 'fecha', tipo: 'date', valor: f0, req: true })}
    ${campo({ label: `Cotización (cuántos ${b} vale 1 unidad)`, name: 'tasa', valor: q ? String(q.tasa).replace('.', ',') : '', req: true, attrs: 'inputmode="decimal" data-calc="tasa" placeholder="1.250,00"' })}
    <p class="small muted" id="cot-prev" style="margin-top:-4px"></p>
    ${campo({ label: 'Nota (opcional)', name: 'nota', valor: q?.nota || '', attrs: 'maxlength="80" placeholder="Ej: dólar oficial, MEP, banco…"' })}
    ${q?.origen === 'google' ? '<p class="small muted">Esta cotización vino de Google Finanzas. Si la editas, pasa a ser manual y ya no se vuelve a pisar.</p>' : ''}</form>`;
  const pie = (q ? '<button class="btn peligro" data-act="cot-borrar">Eliminar</button>' : '') + '<button class="btn pri" type="submit" form="f-cot">Guardar</button>';
  const h = hAct = hoja({ titulo: q ? 'Editar cotización' : 'Nueva cotización', cuerpo, pie, clase: 'chica' });
  const f = h.$('#f-cot'), prev = h.$('#cot-prev');
  const actualizar = () => { const t = parseTasa(resolver(f.tasa.value, 'tasa') ?? ''); prev.textContent = Number.isNaN(t) ? '' : `1 ${f.moneda.value} = ${simbolo(b)} ${fmtTasa(t)}`; };
  ['input', 'change'].forEach(ev => f.addEventListener(ev, actualizar)); actualizar();
  setTimeout(() => f.tasa.focus(), 250);
}

formularios({
  cot: async f => {
    const v = valores(f), b = base(), moneda = v.moneda, fecha = v.fecha, txtTasa = resolver(v.tasa, 'tasa'), tasa = parseTasa(txtTasa ?? '');
    if (!moneda || moneda === b) return toast(`Elige una moneda distinta de ${b}`, 'err');
    if (!fechaValida(fecha)) return toast('La fecha no es válida', 'err');
    if (txtTasa === null) return toast('No se puede calcular la cotización: revisa la cuenta', 'err');
    if (Number.isNaN(tasa)) return toast('La cotización no es válida', 'err');
    const cer = C.cotizacionCercana(S.db, moneda, fecha, v.cotId);
    if (cer && (tasa / cer.tasa > 4 || tasa / cer.tasa < 0.25)
      && !await confirmar({ titulo: 'Cotización muy distinta', texto: `Ingresaste <b>${fmtTasa(tasa)}</b>, pero la cotización cargada para el ${fmtFecha(cer.fecha)} es <b>${fmtTasa(cer.tasa)}</b>. ¿Es correcta?`, ok: 'Sí, guardar' })) return;
    const nuevoId = idCotizacion(moneda, fecha), ya = S.db.cotizaciones.find(x => x.id === nuevoId && !x._d);
    if (ya && ya.id !== v.cotId
      && !await confirmar({ titulo: 'Ya existe', texto: `Ya hay una cotización de <b>${esc(moneda)}</b> para el ${fmtFecha(fecha)} (${fmtTasa(ya.tasa)}). ¿Reemplazarla?`, ok: 'Reemplazar' })) return;
    if (v.cotId && v.cotId !== nuevoId) baja('cotizaciones', v.cotId);
    guardarCotizacion({ moneda, fecha, tasa, nota: (v.nota || '').trim(), origen: 'manual' });
    toast('Guardado'); await hAct?.cerrar();
  },
  fuente: async f => {
    const v = valores(f), entrada = (v.url || '').trim();
    if (!entrada) { if (config().cotizacionesFuente) quitarFuente(); return hAct?.cerrar(); }
    const url = normalizarUrlHoja(entrada);
    if (!url) return toast('El enlace debe ser de una hoja de Google (docs.google.com/spreadsheets…)', 'err');
    modificarConfig({ cotizacionesFuente: url });
    guardarAjustes({ cotUlt: 0, cotIntento: 0, cotMsg: '' }, true);
    await hAct?.cerrar();
    await actualizarCotizaciones();
  },
});

function quitarFuente() {
  modificarConfig({ cotizacionesFuente: '' });
  guardarAjustes({ cotMsg: '' }, true);
  toast('Se quitó la fuente. Las cotizaciones ya cargadas se conservan.');
}

// ---------- Fuente de Google Finanzas (hoja de Google Sheets publicada como CSV) ----------
function abrirFuente() {
  const url = config().cotizacionesFuente || '';
  const cuerpo = `<form id="f-fuente" data-form="fuente" autocomplete="off">
    <p class="small muted" style="margin-top:0">Google no ofrece una conexión directa a Google Finanzas: la vía oficial es la función <code>GOOGLEFINANCE</code> de Google Sheets. Armas una hoja con esa función (la guía trae la plantilla), la <b>publicas como CSV</b> y pegas aquí el enlace. Las cotizaciones cargadas a mano nunca se pisan.</p>
    ${campo({ label: 'Enlace de la hoja publicada (CSV)', name: 'url', valor: url, attrs: 'inputmode="url" placeholder="https://docs.google.com/spreadsheets/d/e/…/pub?output=csv"' })}
    <details class="mas"><summary>¿Cómo publico la hoja?</summary><ol class="pasos">
      <li>Abre la hoja en Google Sheets desde una computadora.</li>
      <li>Menú <b>Archivo → Compartir → Publicar en la web</b>.</li>
      <li>Elige la pestaña <b>Cotizaciones</b> y el formato <b>Valores separados por comas (.csv)</b>; toca <b>Publicar</b>.</li>
      <li>Copia el enlace que aparece y pégalo arriba.</li></ol>
      <p class="small muted">Más detalle en la <a href="GUIA.html#traer-las-cotizaciones-de-google-finanzas-opcional" target="_blank" rel="noopener">guía</a>.</p></details>
    <details class="mas"><summary>Importar a mano (sin enlace)</summary>
      <label class="campo"><span>Pega el contenido CSV (fecha, moneda, tasa)</span><textarea name="pegado" rows="4" placeholder="fecha,moneda,tasa&#10;2026-12-17,USD,1250.0000"></textarea></label>
      <button class="btn mb" type="button" data-act="cot-importar-texto">Importar lo pegado</button>
      <label class="campo"><span>…o elige un archivo .csv</span><input type="file" accept=".csv,text/csv,text/plain" data-chg="cot-archivo"></label></details></form>`;
  const pie = (url ? '<button class="btn peligro" data-act="cot-quitar">Quitar fuente</button>' : '') + '<button class="btn pri" type="submit" form="f-fuente">Guardar y actualizar</button>';
  hAct = hoja({ titulo: 'Cotizaciones de Google Finanzas', cuerpo, pie });
}

function procesarTexto(texto) {
  const lec = leerCotizacionesCSV(texto, { base: base() });
  if (!lec.filas.length) throw new Error(lec.errores ? 'No se entendió el formato: debe tener columnas fecha, moneda y tasa.' : 'No se encontraron cotizaciones.');
  const plan = planearImportacion(S.db.cotizaciones, lec.filas);
  importarCotizaciones(plan);
  return resumenImportacion(lec, plan);
}

// Lee la hoja publicada y suma lo nuevo. Nunca borra nada ni pisa cotizaciones manuales.
export async function actualizarCotizaciones({ silencioso = false } = {}) {
  const url = config().cotizacionesFuente;
  if (!url || cargando || !S.db) return null;
  cargando = true; if (NAV.actual === 'cambio') pintar();
  let res;
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
    let r; try { r = await fetch(url, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal }); } finally { clearTimeout(to); }
    if (!r.ok) throw new Error(`Google respondió ${r.status}. Revisa que la hoja esté publicada.`);
    const texto = await r.text();
    if (/^\s*<(!doctype|html)/i.test(texto)) throw new Error('Google devolvió una página y no datos: revisa que esté publicada como CSV.');
    const msg = procesarTexto(texto);
    guardarAjustes({ cotUlt: Date.now(), cotMsg: msg }, true);
    if (!silencioso) toast('Google Finanzas: ' + msg);
    res = { ok: true, msg };
  } catch (e) {
    const sinRed = e?.name === 'AbortError' || e instanceof TypeError || navigator.onLine === false;
    const msg = sinRed ? 'No se pudo leer la hoja (¿sin conexión?). Puedes importar el CSV a mano desde ⚙.' : (e.message || 'No se pudo actualizar');
    guardarAjustes({ cotMsg: msg }, true);
    if (!silencioso) toast(msg, { tipo: 'err', ms: 6000 });
    res = { ok: false, msg };
  } finally { cargando = false; if (NAV.actual === 'cambio') pintar(); }
  return res;
}

// Actualiza sola si pasaron más de 12 horas (y no insiste si falló hace poco).
export function autoCotizaciones() {
  if (!S.db || !config().cotizacionesFuente || cargando) return;
  const t = Date.now();
  if (t - (S.aj.cotUlt || 0) < HORAS_AUTO * 36e5 || t - (S.aj.cotIntento || 0) < 30 * 6e4) return;
  guardarAjustes({ cotIntento: t }, true);
  actualizarCotizaciones({ silencioso: true });
}

acciones({
  'cot-nueva': el => abrirCotizacion({ moneda: el.dataset.m }),
  'cot-editar': el => abrirCotizacion({ id: el.dataset.id }),
  'cot-mas': el => { verTodas[el.dataset.m] = true; pintar(); },
  'cot-borrar': async () => {
    const id = hAct?.$('[name=cotId]')?.value, q = id && porId('cotizaciones', id); if (!q) return;
    if (!await confirmar({ titulo: 'Eliminar cotización', texto: `¿Eliminar la cotización de <b>${esc(q.moneda)}</b> del ${fmtFecha(q.fecha)} (${fmtTasa(q.tasa)})?`, ok: 'Eliminar', peligro: true })) return;
    baja('cotizaciones', id); toast('Eliminada'); await hAct?.cerrar();
  },
  'cot-fuente': () => abrirFuente(),
  'cot-quitar': async () => {
    if (!await confirmar({ titulo: 'Quitar la fuente', texto: 'Se deja de leer la hoja de Google. Las cotizaciones ya cargadas se conservan.', ok: 'Quitar' })) return;
    quitarFuente(); await hAct?.cerrar();
  },
  'cot-actualizar': () => actualizarCotizaciones(),
  'cot-importar-texto': async () => {
    const t = hAct?.$('[name=pegado]')?.value || '';
    if (!t.trim()) return toast('Pega primero el contenido', 'err');
    try { const msg = procesarTexto(t); guardarAjustes({ cotUlt: Date.now(), cotMsg: 'Importado a mano: ' + msg }, true); toast('Importado: ' + msg); await hAct?.cerrar(); }
    catch (e) { toast(e.message, { tipo: 'err', ms: 6000 }); }
  },
});
cambios({
  'cot-archivo': async el => {
    const arch = el.files?.[0]; if (!arch) return;
    if (arch.size > 4e6) return toast('El archivo es demasiado grande', 'err');
    try { const msg = procesarTexto(await arch.text()); guardarAjustes({ cotUlt: Date.now(), cotMsg: 'Importado de archivo: ' + msg }, true); toast('Importado: ' + msg); await hAct?.cerrar(); }
    catch (e) { toast(e.message, { tipo: 'err', ms: 6000 }); }
  },
});
