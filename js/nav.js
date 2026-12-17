// nav.js — navegación entre vistas (sin recargar la página) y ayuda para gráficos.
import { $ } from './ui.js';

export const NAV = { vistas: {}, actual: null, params: {}, charts: [] };

// def: { titulo, tab, render(params) -> html, montar?(root, params) }
export const registrar = (nombre, def) => { NAV.vistas[nombre] = def; };

export function destruirGraficos() { NAV.charts.forEach(c => { try { c.destroy(); } catch { /* nada */ } }); NAV.charts = []; }

export function pintar() {
  const v = NAV.vistas[NAV.actual]; if (!v) return;
  destruirGraficos();
  const root = $('#vista');
  $('#titulo').textContent = typeof v.titulo === 'function' ? v.titulo(NAV.params) : v.titulo;
  root.innerHTML = v.render(NAV.params);
  try { v.montar?.(root, NAV.params); } catch (e) { console.error(e); }
  document.querySelectorAll('[data-ir]').forEach(b => b.classList.toggle('on', b.dataset.ir === NAV.actual || (!!b.dataset.tab && b.dataset.tab === v.tab)));
  $('#fab').hidden = !!v.sinFab;
}

export function ir(nombre, params = {}) {
  if (!NAV.vistas[nombre]) return;
  NAV.actual = nombre; NAV.params = params;
  pintar();
  window.scrollTo(0, 0);
}

// Crea un gráfico Chart.js con colores acordes al tema y lo registra para destruirlo al cambiar de vista.
export function graf(id, cfg) {
  const cv = document.getElementById(id);
  if (!cv || !window.Chart) return null;
  const css = getComputedStyle(document.documentElement);
  Chart.defaults.color = css.getPropertyValue('--tx2').trim() || '#566873';
  Chart.defaults.borderColor = css.getPropertyValue('--brd').trim() || '#dfe6ea';
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  const ch = new Chart(cv, { ...cfg, options: { responsive: true, maintainAspectRatio: false, animation: { duration: 250 }, ...(cfg.options || {}) } });
  NAV.charts.push(ch);
  return ch;
}
