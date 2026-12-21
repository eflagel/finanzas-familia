// ui.js — componentes de interfaz: íconos, avisos, hojas (diálogos), formularios y acciones.
import { esc } from './util.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const IC = {
  inicio: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  grafico: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  mas: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  ajustes: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  nube: '<path d="M7 18a4 4 0 010-8 5.5 5.5 0 0110.6 1.5A3.5 3.5 0 0117 18H7z"/>',
  nubeOff: '<path d="M7 18a4 4 0 010-8 5.5 5.5 0 013-3.6M17.6 11.5A3.5 3.5 0 0117 18H9"/><path d="M3 3l18 18"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  buscar: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  izq: '<path d="M15 5l-7 7 7 7"/>',
  der: '<path d="M9 5l7 7-7 7"/>',
  abajo: '<path d="M5 9l7 7 7-7"/>',
  libro: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3V4z"/><path d="M9 8h6M9 12h6"/>',
  tienda: '<path d="M3 9l2-5h14l2 5M3 9h18M5 9v11h14V9M10 20v-6h4v6"/>',
  usuario: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  usuarios: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.5c3 0 5 1.6 5 4.5"/>',
  meta: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  descarga: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  ayuda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 015 .5c0 1.7-2.5 2-2.5 3.5M12 17v.1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.1"/>',
  filtro: '<path d="M4 5h16l-6 8v6l-4-2v-4L4 5z"/>',
  copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
  refrescar: '<path d="M20 11a8 8 0 00-14-4M4 5v4h4M4 13a8 8 0 0014 4M20 19v-4h-4"/>',
  gasto: '<path d="M7 7l10 10M17 9v8H9"/>',
  ingreso: '<path d="M17 17L7 7M7 15V7h8"/>',
  transf: '<path d="M5 8h13l-3-3M19 16H6l3 3"/>',
  enlace: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
  alerta: '<path d="M12 3l10 18H2L12 3zM12 10v5M12 18v.1"/>',
  subir: '<path d="M12 20V9M7 13l5-5 5 5M5 4h14"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  divisa: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.2c-.4-.8-1.300-1.200-2.500-1.200-1.500 0-2.500.7-2.500 1.800s1 1.500 2.500 1.800 2.500.7 2.500 1.800-1 1.800-2.500 1.800c-1.200 0-2.100-.4-2.500-1.200M12 6.500V8M12 16v1.500"/>',
};
export function ico(n, t = 20) {
  return `<svg class="ico" viewBox="0 0 24 24" width="${t}" height="${t}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;
}

// ---------- Paleta ----------
export const COLORES = ['#0f766e', '#2563eb', '#c2410c', '#7c3aed', '#be185d', '#15803d', '#b45309', '#475569'];
export const PALETA_GRAF = ['#0f766e', '#2563eb', '#c2410c', '#7c3aed', '#be185d', '#ca8a04', '#0891b2', '#65a30d', '#db2777', '#475569', '#9333ea', '#ea580c'];
export const colorMiembro = m => COLORES[(m?.color || 0) % COLORES.length];
export const avatar = (m, chico = false) => `<span class="avatar${chico ? ' chica' : ''}" style="background:${colorMiembro(m)}" title="${esc(m?.nombre || '')}">${esc((m?.nombre || '?').trim().charAt(0).toUpperCase())}</span>`;

// ---------- Avisos ----------
export function toast(msg, opt = {}) {
  if (typeof opt === 'string') opt = { tipo: opt };
  const c = $('#toasts'); if (!c) return;
  while (c.children.length >= 3) c.firstChild.remove();
  const t = document.createElement('div'); t.className = 'toast ' + (opt.tipo || 'ok');
  t.innerHTML = `<span>${esc(msg)}</span>${opt.accion ? `<button class="lnk">${esc(opt.accion)}</button>` : ''}`;
  if (opt.accion) t.querySelector('button').onclick = () => { opt.fn?.(); t.remove(); };
  c.appendChild(t);
  setTimeout(() => t.classList.add('sale'), (opt.ms || 3500) - 250);
  setTimeout(() => t.remove(), opt.ms || 3500);
}

// ---------- Hojas (diálogos). Integradas con el botón "atrás" del teléfono ----------
const pila = []; let saltar = 0; const esperas = [];
export function hoja({ titulo, cuerpo, pie = '', clase = '', onCerrar }) {
  const el = document.createElement('div'); el.className = 'hoja-fondo';
  el.innerHTML = `<div class="hoja ${clase}" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
    <div class="hoja-cab"><h2>${esc(titulo)}</h2><button class="icono" data-cerrar aria-label="Cerrar">${ico('x')}</button></div>
    <div class="hoja-cuerpo">${cuerpo}</div>${pie ? `<div class="hoja-pie">${pie}</div>` : ''}</div>`;
  $('#hojas').appendChild(el);
  const h = { el, cuerpo: el.querySelector('.hoja-cuerpo'), onCerrar, cerrar: () => cerrarHoja(h), $: s => el.querySelector(s) };
  el.addEventListener('mousedown', e => { if (e.target === el) h.cerrar(); });
  el.querySelector('[data-cerrar]').onclick = () => h.cerrar();
  history.pushState({ hoja: pila.length + 1 }, '');
  pila.push(h);
  requestAnimationFrame(() => el.classList.add('abierta'));
  return h;
}
function cerrarHoja(h, desdePop = false) {
  const i = pila.indexOf(h); if (i < 0) return Promise.resolve();
  pila.splice(i, 1);
  h.el.classList.remove('abierta'); setTimeout(() => h.el.remove(), 200);
  try { h.onCerrar?.(); } catch (e) { console.error(e); }
  if (desdePop) return Promise.resolve();
  return new Promise(res => { esperas.push(res); saltar++; history.back(); setTimeout(res, 400); });
}
window.addEventListener('popstate', () => {
  if (saltar > 0) { saltar--; esperas.shift()?.(); return; }
  const h = pila[pila.length - 1];
  if (h) cerrarHoja(h, true); else window.dispatchEvent(new CustomEvent('ff-atras'));
});
export const hojasAbiertas = () => pila.length;

export function confirmar({ titulo = 'Confirmar', texto = '', ok = 'Aceptar', peligro = false, cancelar = 'Cancelar' }) {
  return new Promise(res => {
    let r = false;
    const h = hoja({
      titulo, clase: 'chica', cuerpo: `<p class="texto-conf">${texto}</p>`,
      pie: `<button class="btn" data-no>${esc(cancelar)}</button><button class="btn ${peligro ? 'peligro' : 'pri'}" data-si>${esc(ok)}</button>`,
      onCerrar: () => res(r),
    });
    h.$('[data-no]').onclick = () => h.cerrar();
    h.$('[data-si]').onclick = () => { r = true; h.cerrar(); };
  });
}
export function aviso(titulo, texto) {
  return new Promise(res => {
    const h = hoja({ titulo, clase: 'chica', cuerpo: `<p class="texto-conf">${texto}</p>`, pie: '<button class="btn pri" data-si>Entendido</button>', onCerrar: res });
    h.$('[data-si]').onclick = () => h.cerrar();
  });
}

// ---------- Nota con "i" (ⓘ): se lee al pasar el mouse por encima o al tocarla ----------
export const infoBtn = (texto, titulo = 'Información') =>
  `<button type="button" class="info-i" data-act="info" data-tit="${esc(titulo)}" data-txt="${esc(texto)}" aria-label="${esc(titulo)}: toca para leer">${ico('info', 18)}</button>`;
let tip = null;
function ponerTip(btn) {
  if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
  tip.textContent = btn.dataset.txt; tip.hidden = false;
  const r = btn.getBoundingClientRect(), w = Math.min(320, window.innerWidth - 16);
  tip.style.width = w + 'px';
  tip.style.left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8) + 'px';
  const h = tip.offsetHeight;
  tip.style.top = (r.bottom + 8 + h > window.innerHeight ? Math.max(8, r.top - 8 - h) : r.bottom + 8) + 'px';
}
const quitarTip = () => { if (tip) tip.hidden = true; };
const hayMouse = () => !!(window.matchMedia && window.matchMedia('(hover: hover)').matches);
document.addEventListener('mouseover', e => { const b = e.target.closest?.('.info-i'); if (b && hayMouse()) ponerTip(b); });
document.addEventListener('mouseout', e => { if (e.target.closest?.('.info-i')) quitarTip(); });
document.addEventListener('focusin', e => { const b = e.target.closest?.('.info-i'); if (b && hayMouse()) ponerTip(b); });
document.addEventListener('focusout', e => { if (e.target.closest?.('.info-i')) quitarTip(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') quitarTip(); });

// ---------- Acciones y formularios (delegación de eventos) ----------
const ACC = {}, FORMS = {};
export const acciones = obj => Object.assign(ACC, obj);
export const formularios = obj => Object.assign(FORMS, obj);
// Al tocar la "i" se abre la nota completa (en el celular no existe el "pasar el mouse por encima").
ACC.info = el => { quitarTip(); return aviso(el.dataset.tit || 'Información', esc(el.dataset.txt || '').replace(/\n/g, '<br>')); };
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const fn = ACC[el.dataset.act];
  if (fn) { e.preventDefault(); Promise.resolve(fn(el, e)).catch(err => { console.error(err); toast(err?.message || 'Ocurrió un error', 'err'); }); }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault();
  const fn = FORMS[f.dataset.form];
  if (fn) Promise.resolve(fn(f, e)).catch(err => { console.error(err); toast(err?.message || 'Ocurrió un error', 'err'); });
});

// Selectores y casillas con data-chg="nombre" disparan esta función al cambiar su valor.
const CHG = {};
export const cambios = obj => Object.assign(CHG, obj);
document.addEventListener('change', e => {
  const el = e.target.closest('[data-chg]'); if (!el) return;
  const fn = CHG[el.dataset.chg];
  if (fn) Promise.resolve(fn(el, e)).catch(err => { console.error(err); toast(err?.message || 'Ocurrió un error', 'err'); });
});

// ---------- Helpers de formularios ----------
export const valores = form => Object.fromEntries(new FormData(form).entries());
export function opciones(items, sel, vacio) {
  const o = vacio !== undefined ? [`<option value="">${esc(vacio)}</option>`] : [];
  for (const it of items) o.push(`<option value="${esc(it.v)}"${String(it.v) === String(sel ?? '') ? ' selected' : ''}${it.off ? ' disabled' : ''}>${esc(it.t)}</option>`);
  return o.join('');
}
export function campo({ label, name, valor = '', tipo = 'text', req = false, attrs = '', ayuda = '', clase = '' }) {
  return `<label class="campo ${clase}"><span>${esc(label)}${req ? ' *' : ''}</span><input name="${name}" type="${tipo}" value="${esc(valor)}" ${req ? 'required' : ''} ${attrs}>${ayuda ? `<small>${esc(ayuda)}</small>` : ''}</label>`;
}
export function selectorCampo({ label, name, items, valor, vacio, req = false, attrs = '', clase = '' }) {
  return `<label class="campo ${clase}"><span>${esc(label)}${req ? ' *' : ''}</span><select name="${name}" ${req ? 'required' : ''} ${attrs}>${opciones(items, valor, vacio)}</select></label>`;
}
export function areaCampo({ label, name, valor = '', filas = 2 }) {
  return `<label class="campo"><span>${esc(label)}</span><textarea name="${name}" rows="${filas}">${esc(valor)}</textarea></label>`;
}

export function descargar(nombre, texto, mime = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([texto], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); toast('Copiado'); return true; }
  catch {
    const t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* nada */ } t.remove();
    toast(ok ? 'Copiado' : 'No se pudo copiar', ok ? 'ok' : 'err'); return ok;
  }
}
