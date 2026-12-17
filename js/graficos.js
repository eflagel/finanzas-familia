// graficos.js — gráficos Chart.js reutilizables (torta, barras, líneas) con formato de importes.
import { graf } from './nav.js';
import { PALETA_GRAF } from './ui.js';
import { fmtMonto, fmtCorto } from './util.js';

export const COL_ING = '#15803d', COL_GAS = '#c2410c', COL_NETO = '#2563eb';

// Torta de las primeras `max` filas + "Otros". Devuelve las filas con color para armar la leyenda.
export function torta(id, filas, mon, max = 8) {
  const top = filas.slice(0, max).map(f => ({ ...f }));
  const resto = filas.slice(max);
  if (resto.length) top.push({ nombre: 'Otros', total: resto.reduce((s, f) => s + f.total, 0), n: resto.reduce((s, f) => s + f.n, 0), pct: resto.reduce((s, f) => s + f.pct, 0) });
  top.forEach((f, i) => { f.color = f.color || PALETA_GRAF[i % PALETA_GRAF.length]; });
  graf(id, {
    type: 'doughnut',
    data: { labels: top.map(f => f.nombre), datasets: [{ data: top.map(f => f.total), backgroundColor: top.map(f => f.color), borderWidth: 0 }] },
    options: { cutout: '62%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ` ${c.label}: ${fmtMonto(c.parsed, mon)}` } } } },
  });
  return top;
}
export const leyenda = (top, mon) => `<div class="lista">${top.map(f => `<div class="row" style="padding:5px 2px"><i style="width:12px;height:12px;border-radius:3px;background:${f.color};flex:none"></i><span class="grow" style="overflow:hidden;text-overflow:ellipsis">${f.nombre}</span><span class="num">${fmtMonto(f.total, mon)}</span><span class="muted small num" style="min-width:48px;text-align:right">${f.pct.toFixed(1).replace('.', ',')}%</span></div>`).join('')}</div>`;

// series: [{label, data, color, tipo?:'line'|'bar'}]
export function barras(id, etiquetas, series, mon, { horizontal = false, apilado = false } = {}) {
  graf(id, {
    type: 'bar',
    data: { labels: etiquetas, datasets: series.map(s => ({ type: s.tipo || 'bar', label: s.label, data: s.data, backgroundColor: s.color, borderColor: s.color, borderWidth: s.tipo === 'line' ? 2 : 0, borderRadius: s.tipo === 'line' ? 0 : 4, tension: .25, pointRadius: s.tipo === 'line' ? 3 : 0, order: s.tipo === 'line' ? 0 : 1 })) },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      plugins: { legend: { display: series.length > 1, position: 'bottom' }, tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${fmtMonto(horizontal ? c.parsed.x : c.parsed.y, mon)}` } } },
      scales: { [horizontal ? 'x' : 'y']: { stacked: apilado, ticks: { callback: v => fmtCorto(v) } }, [horizontal ? 'y' : 'x']: { stacked: apilado, grid: { display: false } } },
    },
  });
}
export function lineas(id, etiquetas, series, mon) {
  graf(id, {
    type: 'line',
    data: { labels: etiquetas, datasets: series.map(s => ({ label: s.label, data: s.data, borderColor: s.color, backgroundColor: s.color, borderWidth: 2, tension: .25, pointRadius: 3, fill: false })) },
    options: { plugins: { legend: { display: series.length > 1, position: 'bottom' }, tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${fmtMonto(c.parsed.y, mon)}` } } }, scales: { y: { ticks: { callback: v => fmtCorto(v) } }, x: { grid: { display: false } } } },
  });
}
