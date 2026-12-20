// importar.js — «Importar extractos»: lee los PDF de bancos, tarjetas, Mercado Pago y los recibos de sueldo, muestra qué se cargaría
// (con los saldos controlados contra cada extracto) y, si confirmas, lo carga. Todo ocurre en este dispositivo: los archivos no se
// envían a ningún servidor. Lo que corriges acá («esto es Supermercado») queda como regla y se usa en las próximas importaciones.
import { S, vivos, guardarAjustes } from '../store.js';
import * as N from '../nube.js';
import { hoja, acciones, cambios, confirmar, aviso, toast, ico, infoBtn } from '../ui.js';
import { esc, fmtMonto, fmtFecha, hoy } from '../util.js';
import { pintar } from '../nav.js';
import { verMovimientos } from './movimientos.js';

// El motor (pdf.js y los lectores) pesa bastante: se carga recién al abrir esta pantalla.
let MOTOR = null;
async function motor() {
  if (MOTOR) return MOTOR;
  const [pr, pdf, pl, ap, de, li] = await Promise.all([
    import('../importar/procesar.js'), import('../importar/pdf.js'), import('../importar/planificar.js'), import('../importar/aprender.js'),
    import('../importar/detectar.js'), import('../importar/lineas.js'),
  ]);
  MOTOR = { ...pr, ...pdf, ...pl, ...ap, ...de, ES_TARJETA: li.ES_TARJETA, hash: li.hash };
  return MOTOR;
}

let E = null;                                    // la importación que está abierta (null si no hay ninguna)
const nueva = () => ({
  fase: 'inicio', desde: S.aj.impDesde || `${hoy().slice(0, 4)}-01-01`, docs: [], res: null, reglas: new Map(), grupos: new Map(),
  prog: { n: 0, total: 0, nombre: '' }, cancelar: false, h: null, hecho: null, calculando: false, error: '', tope: 40, q: '', t: 0,
});
const vigente = s => E === s && !!s.h;
const REGLAS = s => [...vivos('reglas'), ...s.reglas.values()];

// ---------------------------------------------------------------------------------------------------- abrir y cerrar
function abrir() {
  if (E) return;
  const s = E = nueva();
  s.h = hoja({ titulo: 'Importar extractos', clase: 'ancha', cuerpo: '', pie: '<span></span>', onCerrar: () => { s.cancelar = true; clearTimeout(s.t); if (E === s) E = null; } });
  dibujar();
}

// ---------------------------------------------------------------------------------------------------- archivos
const esPdf = f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
async function recorrer(en, out) {
  if (en.isFile) { out.push(await new Promise((res, rej) => en.file(res, rej))); return; }
  if (en.isDirectory) {
    const r = en.createReader();
    for (;;) {
      const lote = await new Promise((res, rej) => r.readEntries(res, rej));
      if (!lote.length) break;
      for (const x of lote) await recorrer(x, out);
    }
  }
}
// Lo que se suelta puede ser una carpeta (con subcarpetas): hay que pedir las entradas antes de cualquier espera.
async function archivosDeDrop(dt) {
  const entradas = [...(dt.items || [])].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entradas.length) return [...(dt.files || [])];
  const out = [];
  for (const en of entradas) await recorrer(en, out);
  return out;
}

async function leer(archivos) {
  const s = E; if (!s) return;
  const pdfs = [...archivos].filter(esPdf).sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, 'es', { numeric: true }));
  if (!pdfs.length) { s.error = 'No encontré archivos PDF en lo que elegiste.'; dibujar(); return; }
  s.error = ''; s.fase = 'leyendo'; s.cancelar = false; s.docs = []; s.prog = { n: 0, total: pdfs.length, nombre: '' };
  dibujar();
  let M;
  try { M = await motor(); } catch (e) { console.error(e); s.fase = 'inicio'; s.error = 'No se pudo cargar el lector de PDF. Revisa la conexión y vuelve a intentar.'; if (vigente(s)) dibujar(); return; }
  let pdfjs;
  try { pdfjs = await M.cargarPdfjs(); } catch (e) { console.error(e); s.fase = 'inicio'; s.error = 'No se pudo cargar el lector de PDF. Revisa la conexión y vuelve a intentar.'; if (vigente(s)) dibujar(); return; }
  for (let i = 0; i < pdfs.length; i++) {
    if (!vigente(s) || s.cancelar) return;
    const f = pdfs[i];
    s.prog = { n: i, total: pdfs.length, nombre: M.textoSeguro(f.name) };
    barra(s);
    const datos = await f.arrayBuffer();
    s.docs.push(await M.procesarArchivo({ nombre: f.name, datos, lastModified: f.lastModified }, pdfjs, {}));
    await new Promise(r => setTimeout(r, 0));          // la pantalla respira entre un archivo y otro
  }
  if (!vigente(s)) return;
  s.prog = { n: pdfs.length, total: pdfs.length, nombre: '' };
  await recalcular(s);
}

function barra(s) {
  const el = s.h?.el.querySelector('[data-barra]'); if (!el) return;
  const { n, total, nombre } = s.prog;
  el.style.width = `${total ? Math.round(100 * n / total) : 0}%`;
  const t = s.h.el.querySelector('[data-prog]'); if (t) t.textContent = `Leyendo ${Math.min(n + 1, total)} de ${total}${nombre ? ' · ' + nombre : ''}`;
}

// ---------------------------------------------------------------------------------------------------- planificar
async function recalcular(s = E) {
  if (!s) return;
  s.calculando = true; s.fase = 'vista'; s.error = '';
  if (vigente(s)) dibujar();
  await new Promise(r => setTimeout(r, 40));               // deja pintar «Calculando…» antes del trabajo pesado
  try {
    const M = await motor();
    s.docs.forEach(d => M.aplicarDesde(d, s.desde));
    s.res = M.planificar({ docs: s.docs, db: S.db, reglas: REGLAS(s), opciones: { desde: s.desde, ms: Date.now(), by: S.aj.yo || '' } });
  } catch (e) { console.error(e); s.res = null; s.error = 'No se pudo preparar la importación: ' + (e?.message || e); }
  s.calculando = false; s.pendiente = false;
  if (vigente(s)) dibujar();
}
const programar = s => { s.pendiente = true; clearTimeout(s.t); s.t = setTimeout(() => recalcular(s), 600); pie(s); };

// ---------------------------------------------------------------------------------------------------- dibujo
const TIPO_GRUPO = { regla: 'Imputados con las reglas', propia: 'Transferencias entre tus cuentas', tarjeta: 'Pagos de tarjeta', dolares: 'Compra de dólares', plazo: 'Plazos fijos', fondo: 'Fondos comunes de inversión', recibo: 'Sueldo y descuentos (recibos)' };
const monedaDe = codigo => S.db.cuentas.find(c => c.codigo === codigo && !c._d)?.moneda || 'ARS';
const n = x => Number(x || 0).toLocaleString('es-AR');
const hayCambios = R => R.reemplazos.length > 0 || ['cuentas', 'proveedores', 'beneficiarios', 'movimientos'].some(t => R.cambios[t].length);
const chip = (t, c = '') => `<span class="chip ${c}">${esc(t)}</span>`;

function dibujar() {
  const s = E; if (!s?.h) return;
  const cuerpo = s.h.cuerpo, sc = cuerpo.scrollTop;
  cuerpo.innerHTML = s.fase === 'inicio' ? vistaInicio(s) : s.fase === 'leyendo' ? vistaLeyendo(s) : s.fase === 'listo' ? vistaListo(s) : vistaPrevia(s);
  cuerpo.scrollTop = s.fase === 'vista' ? sc : 0;
  pie(s);
  if (s.fase === 'leyendo') barra(s);
}

function pie(s) {
  const el = s.h?.el.querySelector('.hoja-pie'); if (!el) return;
  const R = s.res;
  if (s.fase === 'inicio') el.innerHTML = '<button class="btn" data-act="imp-cerrar">Cerrar</button>';
  else if (s.fase === 'leyendo') el.innerHTML = '<button class="btn" data-act="imp-cerrar">Cancelar</button>';
  else if (s.fase === 'aplicando') el.innerHTML = '<span class="muted small">Importando…</span>';
  else if (s.fase === 'listo') el.innerHTML = '<button class="btn peligro" data-act="imp-deshacer">Deshacer la importación</button><button class="btn" data-act="imp-ver">Ver movimientos</button><button class="btn pri" data-act="imp-cerrar">Listo</button>';
  else {
    const nm = R?.resumen.movimientos || 0, ocupado = s.calculando || s.pendiente;
    el.innerHTML = `<button class="btn" data-act="imp-cerrar">Cancelar</button><button class="btn pri" data-act="imp-aplicar" ${!R || ocupado || !hayCambios(R) ? 'disabled' : ''}>${ocupado ? 'Actualizando…' : nm ? `Importar ${n(nm)} movimientos` : 'Importar'}</button>`;
  }
}

function vistaInicio(s) {
  const hayReglas = vivos('reglas').length > 0;
  return `<p class="muted" style="margin-top:0">Elige la carpeta donde guardas los extractos (PDF) de tus bancos, tarjetas y Mercado Pago, y los recibos de sueldo. Se leen en este dispositivo: <b>los archivos no se envían a ningún servidor</b>.</p>
    ${s.error ? `<div class="aviso err">${esc(s.error)}</div>` : ''}
    ${hayReglas ? '' : `<div class="aviso info">${ico('info', 18)}<div>Esta base todavía no tiene reglas de importación. Puedes importar igual: vas a poder indicar a qué cuenta corresponde cada extracto y cada comercio, y la app lo recuerda para la próxima vez.</div></div>`}
    <div class="row wrap">
      <label class="btn pri" style="margin:0">${ico('subir', 16)} Elegir carpeta<input type="file" webkitdirectory multiple hidden data-chg="imp-carpeta"></label>
      <label class="btn" style="margin:0">${ico('subir', 16)} Elegir archivos<input type="file" accept=".pdf,application/pdf" multiple hidden data-chg="imp-archivos"></label>
    </div>
    <div class="imp-drop" id="imp-drop">O suelta aquí la carpeta o los PDF</div>
    <label class="campo"><span>Cargar movimientos desde ${infoBtn('Lo anterior a esta fecha no se carga como movimientos: solo se usa para calcular los saldos iniciales de cada cuenta. Si ya cargaste datos a mano, puedes dejar la fecha desde la que empieza tu registro.', 'Cargar desde')}</span>
      <input type="date" data-chg="imp-desde" value="${esc(s.desde)}"></label>
    <p class="muted small" style="margin-bottom:0">Lo que ya importaste antes no se repite, aunque vuelvas a elegir los mismos archivos. Antes de cargar vas a ver todo en una vista previa, con los saldos controlados contra cada extracto.</p>`;
}

function vistaLeyendo(s) {
  return `<p class="muted" style="margin-top:0">Leyendo los archivos en este dispositivo…</p>
    <div class="imp-barra"><i data-barra style="width:0"></i></div><p class="small muted" data-prog>Preparando…</p>`;
}

const ESTADO = { ok: ['Leído', 'on'], con_problemas: ['Leído con avisos', 'warn'], omitido: ['No se usa', ''], no_reconocido: ['No reconocido', 'err'], error: ['Con error', 'err'] };

function vistaPrevia(s) {
  const R = s.res;
  if (s.calculando && !R) return '<p class="center muted" style="padding:24px">Calculando…</p>';
  if (!R) return `<div class="aviso err">${esc(s.error || 'No se pudo preparar la importación.')}</div><button class="btn" data-act="imp-reintentar">Volver a intentar</button>`;
  const r = R.resumen, fechas = R.cambios.movimientos.map(m => m.fecha).sort();
  const malos = R.controles.filter(c => !c.ok);
  const docsOk = s.docs.filter(d => d.estado === 'ok' || d.estado === 'con_problemas').length;
  const partes = Object.entries(r.porGrupo).filter(([, v]) => v).map(([g, v]) => `${n(v)} ${TIPO_GRUPO[g] ? TIPO_GRUPO[g].toLowerCase() : g}`);
  return `${s.calculando ? '<div class="aviso info">Actualizando la vista previa…</div>' : ''}${s.error ? `<div class="aviso err">${esc(s.error)}</div>` : ''}
    <div class="grid g3 mb">
      <div class="kpi"><span>Archivos leídos</span><b>${n(docsOk)} de ${n(s.docs.length)}</b></div>
      <div class="kpi"><span>Movimientos nuevos</span><b>${n(r.movimientos)}</b></div>
      <div class="kpi"><span>Para revisar</span><b>${n(r.aRevisar)}</b></div>
    </div>
    ${fechas.length ? `<p class="small muted" style="margin-top:0">Del ${fmtFecha(fechas[0])} al ${fmtFecha(fechas[fechas.length - 1])}${partes.length ? ' · ' + esc(partes.join(' · ')) : ''}.</p>` : '<p class="small muted" style="margin-top:0">No hay movimientos nuevos para cargar.</p>'}
    ${seccionSaldos(R, malos)}
    ${seccionSinCuenta(s, R)}
    ${seccionRevisar(s, R)}
    ${seccionCambios(s, R)}
    ${seccionAvisos(R)}
    ${seccionArchivos(s)}
    <label class="campo mt"><span>Cargar movimientos desde</span><input type="date" data-chg="imp-desde" value="${esc(s.desde)}"></label>`;
}

function seccionSaldos(R, malos) {
  if (!R.controles.length) return '';
  const fila = c => `<div class="kv"><span>${esc(c.fondo)} · ${fmtFecha(c.fecha)}</span><span class="num ${c.ok ? '' : 'neg'}">extracto ${fmtMonto(c.esperado, monedaDe(c.codigo))} · app ${fmtMonto(c.app, monedaDe(c.codigo))}${c.ok ? '' : ` · dif. ${fmtMonto(c.dif - c.pendiente, monedaDe(c.codigo))}`}</span></div>`;
  return `<div class="card"><h3>Saldos contra los extractos</h3>
    ${malos.length
      ? `<div class="aviso">${ico('alerta', 18)}<div>${n(malos.length)} de ${n(R.controles.length)} saldos no coinciden con el extracto. Revisa estos antes de importar:</div></div>${malos.map(fila).join('')}`
      : `<p style="margin:0" class="ing">${ico('check', 16)} Los ${n(R.controles.length)} saldos coinciden con los extractos.</p>`}
    <details class="mas mt"><summary>Ver el detalle</summary>${R.controles.map(fila).join('')}</details></div>`;
}

function seccionSinCuenta(s, R) {
  if (!R.sinMapear.length) return '';
  const fondos = vivos('cuentas').filter(c => (c.tipo === 'A' || c.tipo === 'P') && c.imputable && c.activo !== false).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
  return `<div class="card"><h3>Extractos sin cuenta ${infoBtn('La app no sabe a qué cuenta de tu plan corresponde cada extracto. Elígela una vez y queda guardada para las próximas importaciones. Lo que no se asigne no se importa.', 'Extractos sin cuenta')}</h3>
    ${R.sinMapear.map(e => {
      const op = fondos.filter(c => !e.moneda || c.moneda === e.moneda).map(c => `<option value="${esc(c.codigo)}">${esc(c.nombre.replace(/\s*-\s*\d[\d\-/.]{5,}\s*$/, ''))}</option>`).join('');
      const k = `${e.src}|${e.cuenta4 || ''}|${e.moneda || ''}`;
      return `<div class="imp-grupo"><div class="small">${esc(nombreFuente(e))}${e.cuenta4 ? ' · terminada en ' + esc(e.cuenta4) : ''} · ${esc(e.moneda || '')} · ${n(e.n)} movimientos</div>
        <select data-chg="imp-fuente" data-k="${esc(k)}"><option value="">Elegir la cuenta…</option>${op}</select></div>`;
    }).join('')}</div>`;
}
function nombreFuente(e) {
  const t = { SAN: 'Santander', PAT: 'Banco Patagonia', CRE: 'Banco Credicoop', MP: 'Mercado Pago', VISAPAT: 'Visa Patagonia', MASTERPAT: 'Mastercard Patagonia', MCMP: 'Mastercard Mercado Pago', VISASAN: 'Visa Santander', AMEXSAN: 'American Express Santander', TCSAN: 'Tarjeta Santander' };
  return t[e.src] || t[String(e.src).split('_')[0]] || e.src;
}

function opcionesCuentas(sentido) {
  const o = MOTOR.opcionesDeCuenta(S.db.cuentas, sentido);
  return '<option value="">Elegir la cuenta…</option>'
    + o.conceptos.map(g => `<optgroup label="${esc(g.rubro)}">${g.items.map(i => `<option value="${esc(i.codigo)}">${esc(i.nombre)}</option>`).join('')}</optgroup>`).join('')
    + (o.fondos.length ? `<optgroup label="Es una transferencia a/desde una cuenta mía">${o.fondos.map(i => `<option value="${esc(i.codigo)}">${esc(i.nombre)}</option>`).join('')}</optgroup>` : '');
}

function seccionRevisar(s, R) {
  if (!R.revisar.length) return `<div class="card"><h3>Para revisar</h3><p class="muted" style="margin:0">No quedó nada sin reconocer.</p></div>`;
  const total = R.revisar.reduce((a, g) => a + g.n, 0);
  return `<div class="card"><h3>Para revisar ${infoBtn('Estos movimientos no coinciden con ninguna regla, así que se cargarían en una cuenta «a revisar». Elige la cuenta que corresponde y la app la recuerda: la próxima vez que aparezca lo mismo, lo imputa sola. Lo que no corrijas acá lo puedes corregir después, movimiento por movimiento.', 'Para revisar')}</h3>
    <p class="small muted" style="margin-top:0">${n(total)} movimientos en ${n(R.revisar.length)} grupos. Se ordenan por cantidad; corrige los primeros y deja el resto para después.</p>
    <label class="campo" style="margin-bottom:8px"><input type="search" id="imp-q" placeholder="Buscar un nombre…" value="${esc(s.q)}"></label>
    <div id="imp-grupos">${listaGrupos(s, R)}</div></div>`;
}

function listaGrupos(s, R) {
  const q = s.q.trim().toLowerCase();
  const lista = R.revisar.filter(g => !q || [g.canon, g.contraparte, g.cuit, ...g.ejemplos.map(e => e.texto)].join(' ').toLowerCase().includes(q));
  s.grupos = new Map();
  const vis = lista.slice(0, s.tope);
  const html = vis.map(g => {
    const k = `${g.canon}|${g.sentido}`; s.grupos.set(k, g);
    const nom = MOTOR.nombreSugerido(g), tipo = MOTOR.tipoSugerido(g), mon = g.ejemplo?.moneda || 'ARS';
    const ej = g.ejemplos.map(e => `${fmtFecha(e.fecha)} ${fmtMonto(Math.abs(e.importe), e.moneda)}`).join(' · ');
    return `<div class="imp-grupo" data-k="${esc(k)}">
      <div class="row" style="align-items:flex-start"><div class="grow"><div style="font-weight:650;overflow-wrap:anywhere">${esc(nom || g.ejemplo?.texto || g.canon)}</div>
        <div class="small muted">${n(g.n)} ${g.n === 1 ? 'movimiento' : 'movimientos'} · ${g.sentido === 'entra' ? 'entra' : 'sale'} ${fmtMonto(g.total, mon)}${g.cuit ? ' · CUIT ' + esc(g.cuit.replace(/^(\d{2})(\d{8})(\d)$/, '$1-$2-$3')) : ''}</div>
        ${g.nota ? `<div class="small muted">${esc(g.nota)}</div>` : ''}<div class="small muted">${esc(ej)}${g.fondos.length ? ' · ' + esc(g.fondos.join(', ')) : ''}</div></div></div>
      <select data-chg="imp-cuenta" data-k="${esc(k)}">${opcionesCuentas(g.sentido)}</select>
      <details class="mas" style="margin:4px 0 0"><summary class="small">${tipo === 'B' ? 'Beneficiario' : 'Proveedor'}: ${esc(nom || 'sin nombre')}</summary>
        <div class="row"><input class="grow" data-f="nombre" value="${esc(nom)}" placeholder="Nombre (se crea en la lista de ${tipo === 'B' ? 'beneficiarios' : 'proveedores'})" maxlength="60">
        <select data-f="tipo" aria-label="Tipo"><option value="P"${tipo === 'P' ? ' selected' : ''}>Proveedor</option><option value="B"${tipo === 'B' ? ' selected' : ''}>Beneficiario</option></select></div></details></div>`;
  }).join('');
  return html + (lista.length > s.tope ? `<div class="center mt"><button class="btn" data-act="imp-mas">Mostrar más (${n(lista.length - s.tope)} grupos más)</button></div>` : '')
    + (!lista.length ? '<p class="muted center">No hay grupos con ese nombre.</p>' : '');
}

function seccionCambios(s, R) {
  const r = R.resumen, filas = [];
  if (r.yaImportadas) filas.push(`<div class="kv"><span>Ya importados antes</span><span>${n(r.yaImportadas)}</span></div>`);
  if (r.previas) filas.push(`<div class="kv"><span>Anteriores a la fecha de inicio (cuentan en los saldos iniciales)</span><span>${n(r.previas)}</span></div>`);
  if (r.repetidas) filas.push(`<div class="kv"><span>Repetidos entre extractos (se cargan una vez)</span><span>${n(r.repetidas)}</span></div>`);
  if (r.conciliadas) filas.push(`<div class="kv"><span>Coinciden con movimientos que cargaste a mano (se marcan conciliados)</span><span>${n(r.conciliadas)}</span></div>`);
  if (r.reemplazos) filas.push(`<div class="kv"><span>Movimientos tuyos que se reemplazan por los reales del extracto</span><span>${n(r.reemplazos)}</span></div>`);
  if (r.anuladas) filas.push(`<div class="kv"><span>Cobros anulados (no se cargan)</span><span>${n(r.anuladas)}</span></div>`);
  if (r.cuentasNuevas) filas.push(`<div class="kv"><span>Cuentas nuevas (para lo que queda «a revisar»)</span><span>${n(r.cuentasNuevas)}</span></div>`);
  const mp = r.maestrosNuevos;
  if (mp.proveedores || mp.beneficiarios) filas.push(`<div class="kv"><span>Proveedores y beneficiarios nuevos</span><span>${n(mp.proveedores)} y ${n(mp.beneficiarios)}</span></div>`);
  const ap = R.aperturas.map(a => `<div class="kv"><span>${esc((a.fondo.nombre || '').replace(/\s*-\s*\d[\d\-/.]{5,}\s*$/, ''))}</span><span class="num">${fmtMonto(a.de, a.fondo.moneda)} → ${fmtMonto(a.a, a.fondo.moneda)}</span></div>`);
  const mias = [...s.reglas.values()];
  return `<div class="card"><h3>Qué cambia</h3>${filas.join('') || '<p class="muted" style="margin:0">Nada más.</p>'}
    ${ap.length ? `<details class="mas mt"><summary>Saldos iniciales que se ajustan (${ap.length})</summary><p class="small muted" style="margin-top:0">Para que el saldo de cada cuenta coincida con el extracto desde la fecha de inicio.</p>${ap.join('')}</details>` : ''}
    ${mias.length ? `<details class="mas"><summary>Correcciones que hiciste (${mias.length})</summary>${mias.map(m => `<div class="kv"><span>${esc(m.canon)}</span><span><span class="small">${esc(nombreCuenta(m.cuenta))}</span> <button class="lnk" data-act="imp-quitar" data-id="${esc(m.id)}" aria-label="Quitar">${ico('x', 14)}</button></span></div>`).join('')}<p class="small muted" style="margin-bottom:0">Se guardan como reglas cuando importas.</p></details>` : ''}</div>`;
}
const nombreCuenta = cod => { const c = S.db.cuentas.find(x => x.codigo === String(cod).replace(/^T:/, '') && !x._d); return c ? (String(cod).startsWith('T:') ? 'Transferencia: ' : '') + c.nombre.replace(/\s*-\s*\d[\d\-/.]{5,}\s*$/, '') : cod; };

function seccionAvisos(R) {
  if (!R.avisos.length) return '';
  return `<div class="card"><h3>Avisos (${R.avisos.length})</h3>${R.avisos.slice(0, 12).map(a => `<p class="small" style="margin:0 0 6px">${esc(a)}</p>`).join('')}${R.avisos.length > 12 ? `<details class="mas"><summary>Ver los ${R.avisos.length - 12} restantes</summary>${R.avisos.slice(12).map(a => `<p class="small" style="margin:0 0 6px">${esc(a)}</p>`).join('')}</details>` : ''}</div>`;
}

function seccionArchivos(s) {
  const cuenta = k => s.docs.filter(d => d.estado === k).length;
  const resumen = ['ok', 'con_problemas', 'omitido', 'no_reconocido', 'error'].filter(k => cuenta(k)).map(k => `${cuenta(k)} ${ESTADO[k][0].toLowerCase()}`).join(' · ');
  return `<details class="mas"><summary>Archivos (${s.docs.length}): ${esc(resumen)}</summary>
    ${s.docs.map(d => { const [t, c] = ESTADO[d.estado] || [d.estado, '']; return `<div class="kv"><span style="overflow-wrap:anywhere">${esc(d.nombreSeguro || d.nombre)}${d.nota ? `<br><span class="small">${esc(d.nota)}</span>` : ''}</span><span>${chip(t, c)}</span></div>`; }).join('')}</details>`;
}

function vistaListo(s) {
  const { plan } = s.hecho, nv = plan.nuevas.movimientos.length + plan.cambiadas.movimientos.filter(c => c.revive).length;
  return `<div class="center" style="padding:14px 0"><div class="ing" style="font-size:42px">${ico('check', 42)}</div>
    <h3 style="margin:8px 0">Listo: se cargaron ${n(nv)} movimientos</h3>
    <p class="muted" style="margin:0">Quedaron sincronizados con los demás dispositivos de la familia. Antes de cargar se guardó una copia: si algo no te convence, puedes deshacer la importación.</p></div>
    ${s.res?.resumen.aRevisar ? `<div class="aviso info">${ico('info', 18)}<div>${n(s.res.resumen.aRevisar)} movimientos quedaron en una cuenta «a revisar». Los encuentras en Movimientos, filtrando por esa cuenta.</div></div>` : ''}`;
}

// ---------------------------------------------------------------------------------------------------- acciones
async function aplicar() {
  const s = E; if (!s) return;
  if (s.pendiente || s.calculando) { toast('Espera un instante: se está actualizando la vista previa'); return; }
  const R = s.res; if (!R) return;
  const nm = R.resumen.movimientos, malos = R.controles.filter(c => !c.ok).length;
  const texto = `Se cargarán <b>${n(nm)}</b> movimientos${R.reemplazos.length ? ` y se reemplazarán ${n(R.reemplazos.length)} que cargaste a mano` : ''}${s.reglas.size ? `, y se guardarán ${n(s.reglas.size)} reglas nuevas` : ''}.`
    + (malos ? `<br><br><b>Ojo:</b> ${n(malos)} saldos no coinciden con el extracto (los viste en «Saldos contra los extractos»).` : '')
    + '<br><br>Antes se guarda una copia del estado actual; si algo no te convence, puedes deshacer la importación. Los movimientos llegan a todos los dispositivos de la familia.';
  if (!(await confirmar({ titulo: 'Importar extractos', ok: 'Importar', texto }))) return;
  if (!vigente(s)) return;
  s.fase = 'aplicando'; dibujar();
  try {
    const cambiosDoc = { ...R.cambios, reglas: [...s.reglas.values()] };
    const hecho = await N.importarExtractos({ cambios: cambiosDoc, reemplazos: R.reemplazos });
    guardarAjustes({ impDesde: s.desde }, true);
    s.hecho = hecho; s.fase = 'listo';
    pintar();
  } catch (e) {
    console.error(e); s.fase = 'vista';
    if (vigente(s)) { dibujar(); aviso('No se pudo importar', esc(e?.message || 'Ocurrió un error. No se cambió nada.')); }
    return;
  }
  if (vigente(s)) dibujar();
}

acciones({
  'imp-abrir': () => { abrir(); },
  'imp-cerrar': () => E?.h?.cerrar(),
  'imp-aplicar': () => aplicar(),
  'imp-reintentar': () => recalcular(E),
  'imp-mas': () => { const s = E; s.tope += 60; const c = s.h.el.querySelector('#imp-grupos'); if (c) c.innerHTML = listaGrupos(s, s.res); },
  'imp-quitar': el => { const s = E; if (!s) return; s.reglas.delete(el.dataset.id); programar(s); },
  'imp-ver': () => { const d = E?.desde; E?.h.cerrar(); verMovimientos({ desde: d || '' }); },
  'imp-deshacer': async () => {
    const s = E; if (!s?.hecho) return;
    if (!(await confirmar({ titulo: 'Deshacer la importación', ok: 'Deshacer', peligro: true, texto: 'Todo vuelve a como estaba antes de importar, también en los demás dispositivos de la familia. <b>Si alguien cargó algo después de importar, se pierde.</b>' }))) return;
    try { await N.deshacerImportacion(s.hecho.copia); } catch (e) { return aviso('No se pudo deshacer', esc(e?.message || 'Ocurrió un error.')); }
    toast('Se deshizo la importación');
    s.h.cerrar(); pintar();
  },
});

const fila = el => el.closest('.imp-grupo');
cambios({
  'imp-carpeta': el => { const l = [...el.files]; el.value = ''; return leer(l); },
  'imp-archivos': el => { const l = [...el.files]; el.value = ''; return leer(l); },
  'imp-desde': el => {
    const s = E; if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(el.value)) return;
    s.desde = el.value;
    if (s.docs.length) programar(s);
  },
  'imp-cuenta': async el => {
    const s = E; if (!s || !el.value) return;
    const g = s.grupos.get(el.dataset.k); if (!g) return;
    const M = await motor(), f = fila(el);
    const r = M.reglaDeGrupo(g, el.value, { reglas: REGLAS(s), ms: Date.now(), by: S.aj.yo || '', contraparte: f?.querySelector('[data-f=nombre]')?.value || '', ctipo: f?.querySelector('[data-f=tipo]')?.value || '' });
    if (!r) { toast('No se pudo crear la regla para este grupo', 'err'); el.value = ''; return; }
    s.reglas.set(r.id, r); programar(s);
    f?.classList.add('hecho');
  },
  'imp-fuente': async el => {
    const s = E; if (!s || !el.value) return;
    const [src, cuenta4, moneda] = el.dataset.k.split('|'), M = await motor();
    const regla = { id: 'f:' + M.hash(el.dataset.k), tipo: 'fuente', src, cuenta4, ...(M.ES_TARJETA.has(src) && moneda ? { moneda } : {}), cuenta: el.value, _c: Date.now(), _u: Date.now(), _by: S.aj.yo || '' };
    s.reglas.set(regla.id, regla); programar(s);
  },
});

// Buscar entre los grupos: se redibuja solo la lista (no toda la pantalla) para no perder el foco.
document.addEventListener('input', e => {
  const q = e.target.closest?.('#imp-q'); const s = E;
  if (!q || !s?.res) return;
  s.q = q.value; s.tope = 40;
  const c = s.h.el.querySelector('#imp-grupos'); if (c) c.innerHTML = listaGrupos(s, s.res);
});

// Arrastrar y soltar (en la computadora): una carpeta o varios PDF.
document.addEventListener('dragover', e => { const z = e.target.closest?.('#imp-drop'); if (z && E) { e.preventDefault(); z.classList.add('sobre'); } });
document.addEventListener('dragleave', e => { e.target.closest?.('#imp-drop')?.classList.remove('sobre'); });
document.addEventListener('drop', async e => {
  const z = e.target.closest?.('#imp-drop'); if (!z || !E) return;
  e.preventDefault(); z.classList.remove('sobre');
  try { const l = await archivosDeDrop(e.dataTransfer); if (l.length) await leer(l); } catch (err) { console.error(err); toast('No se pudieron leer los archivos soltados', 'err'); }
});

