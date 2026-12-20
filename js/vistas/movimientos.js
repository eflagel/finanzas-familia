// movimientos.js — registro de movimientos (estilo "registro de cuenta" de Money) con filtros.
import { S, vivos, config, monedasEnUso } from '../store.js';
import * as C from '../calc.js';
import { hoy, mesDe, addMeses, primerDia, ultimoDia, fmtMonto, fmtDiaLargo, fmtMesLargo, fmtFecha, esc, stamp } from '../util.js';
import { registrar, ir, pintar } from '../nav.js';
import { ico, avatar, hoja, opciones, acciones, formularios, valores, descargar, toast, campo, selectorCampo } from '../ui.js';
import { abrirFormMov, optsConceptos } from './formmov.js';
import { conmutador } from './pendientes.js';
import { csvMovimientos } from '../exportar.js';

const base = () => ({ modo: 'mes', ym: mesDe(hoy()), desde: '', hasta: '', tipo: '', cuentaId: '', miembroId: '', conceptoId: '', rubroId: '', proveedorId: '', beneficiarioId: '', texto: '', conciliado: '' });
export let FM = base();
let limite = 200;

// Desde otras vistas (reportes, maestros): abre Movimientos con un filtro.
export function verMovimientos(filtro = {}) {
  FM = { ...base(), modo: filtro.desde || filtro.hasta ? 'rango' : 'todo', ...filtro }; limite = 200; ir('movimientos');
}
function rango() {
  if (FM.modo === 'mes') return { desde: primerDia(FM.ym), hasta: ultimoDia(FM.ym) };
  if (FM.modo === 'rango') return { desde: FM.desde, hasta: FM.hasta };
  return {};
}
function filtroActual() {
  const f = { ...rango(), tipo: FM.tipo, cuentaId: FM.cuentaId, miembroId: FM.miembroId, conceptoId: FM.conceptoId, rubroId: FM.rubroId, proveedorId: FM.proveedorId, beneficiarioId: FM.beneficiarioId, texto: FM.texto };
  if (FM.conciliado !== '') f.conciliado = FM.conciliado === '1';
  return f;
}
export const movimientosFiltrados = () => C.filtrarMov(S.db, C.indices(S.db), filtroActual());

function chipsActivos(idx) {
  const c = [];
  const add = (k, t) => c.push(`<button class="chip on" data-act="mv-quitar" data-k="${k}">${esc(t)} ${ico('x', 12)}</button>`);
  if (FM.cuentaId) add('cuentaId', idx.cuentas.get(FM.cuentaId)?.nombre || 'Cuenta');
  if (FM.miembroId) add('miembroId', C.nombreMiembro(idx, FM.miembroId === '-' ? '' : FM.miembroId));
  if (FM.rubroId) add('rubroId', 'Rubro: ' + (FM.rubroId === '-' ? 'sin concepto' : idx.cuentas.get(FM.rubroId)?.nombre));
  if (FM.conceptoId) add('conceptoId', FM.conceptoId === '-' ? 'Sin concepto' : idx.cuentas.get(FM.conceptoId)?.nombre || 'Concepto');
  if (FM.proveedorId) add('proveedorId', FM.proveedorId === '-' ? 'Sin proveedor' : idx.proveedores.get(FM.proveedorId)?.nombre || 'Proveedor');
  if (FM.beneficiarioId) add('beneficiarioId', FM.beneficiarioId === '-' ? 'Sin beneficiario' : idx.beneficiarios.get(FM.beneficiarioId)?.nombre || 'Beneficiario');
  if (FM.conciliado !== '') add('conciliado', FM.conciliado === '1' ? 'Conciliados' : 'No conciliados');
  return c.join('');
}

// Saldo acumulado de una cuenta después de cada movimiento (como el registro de Money).
function saldosCorridos(cuentaId) {
  const cta = S.db.cuentas.find(c => c.id === cuentaId); if (!cta) return null;
  let s = cta.saldoInicial || 0; const out = new Map();
  const todos = S.db.movimientos.filter(m => !m._d && (m.cuentaId === cuentaId || m.destinoId === cuentaId)).sort(C.cmpMovAsc);
  for (const m of todos) {
    if (m.tipo === 'I') s += m.importe; else if (m.tipo === 'G') s -= m.importe;
    else if (m.cuentaId === cuentaId) s -= m.importe; else s += m.importeDestino ?? m.importe;
    out.set(m.id, Math.round(s * 100) / 100);
  }
  return out;
}

function fila(m, idx, corr, monCorr) {
  const c = idx.cuentas.get(m.conceptoId), f = idx.cuentas.get(m.cuentaId), d = idx.cuentas.get(m.destinoId);
  const prov = idx.proveedores.get(m.proveedorId), ben = idx.beneficiarios.get(m.beneficiarioId), mi = idx.miembros.get(C.miembroDe(idx, m));
  const tit = m.detalle || (m.tipo === 'T' ? 'Transferencia' : c?.nombre || '(sin concepto)');
  const sub = [];
  if (m.tipo === 'T') sub.push(`${esc(f?.nombre || '?')} → ${esc(d?.nombre || '?')}`);
  else { if (m.detalle && c) sub.push(esc(c.nombre)); sub.push(esc(f?.nombre || '?')); }
  if (prov) sub.push(esc(prov.nombre)); if (ben) sub.push('➜ ' + esc(ben.nombre));
  const signo = m.tipo === 'I' ? '+' : m.tipo === 'G' ? '-' : '';
  const cls = m.tipo === 'I' ? 'ing' : m.tipo === 'G' ? 'gas' : 'tra';
  let imp = `${signo}${fmtMonto(m.importe, f?.moneda)}`;
  if (m.tipo === 'T' && d && d.moneda !== f?.moneda) imp += `<div class="small muted">→ ${fmtMonto(m.importeDestino, d.moneda)}</div>`;
  if (corr && corr.has(m.id)) imp += `<div class="small muted">saldo ${fmtMonto(corr.get(m.id), monCorr)}</div>`;
  const ic = m.tipo === 'G' ? 'gasto' : m.tipo === 'I' ? 'ingreso' : 'transf';
  return `<button class="fila" data-act="mv-editar" data-id="${esc(m.id)}">
    <span class="tipoic ${m.tipo}">${ico(ic, 18)}</span>
    <span class="grow"><div class="tit">${esc(tit)}${m.conciliado ? ` <span class="ing" title="Conciliado">${ico('check', 14)}</span>` : ''}</div>
      <div class="sub">${sub.join(' · ')}${mi ? ' ' + avatar(mi) : ''}</div></span>
    <span class="imp ${cls}">${imp}</span></button>`;
}

export const filaMovimiento = (m, idx) => fila(m, idx, null);

function resumen(idx, movs) {
  const monedas = [...new Set(movs.filter(m => m.tipo !== 'T').map(m => C.monedaMov(idx, m)))];
  if (!monedas.length) return '';
  return `<div class="card">${monedas.map(mo => { const t = C.totales(idx, movs, mo);
    return `<div class="row wrap" style="justify-content:space-between;gap:6px 14px"><b>${mo}</b><span class="ing num">Ingresos ${fmtMonto(t.ingresos, mo)}</span><span class="gas num">Gastos ${fmtMonto(t.gastos, mo)}</span><b class="num ${t.neto < 0 ? 'neg' : ''}">Neto ${fmtMonto(t.neto, mo)}</b></div>`; }).join('')}</div>`;
}

function lista() {
  const idx = C.indices(S.db), movs = movimientosFiltrados();
  const corr = FM.cuentaId ? saldosCorridos(FM.cuentaId) : null;
  const monCorr = FM.cuentaId ? idx.cuentas.get(FM.cuentaId)?.moneda : undefined;
  if (!movs.length) return `${resumen(idx, movs)}<div class="vacio">No hay movimientos con estos filtros.<br><button class="btn suave mt" data-act="nuevo-mov">${ico('plus', 16)} Registrar el primero</button></div>`;
  let html = '', dia = '';
  for (const m of movs.slice(0, limite)) {
    if (m.fecha !== dia) { dia = m.fecha; html += `<div class="dia"><span>${fmtDiaLargo(dia)}</span></div>`; }
    html += fila(m, idx, corr, monCorr);
  }
  if (movs.length > limite) html += `<div class="center mt"><button class="btn" data-act="mv-mas">Mostrar más (${movs.length - limite} restantes)</button></div>`;
  return resumen(idx, movs) + `<div class="card lista" style="padding:4px 10px">${html}</div>`;
}

registrar('movimientos', {
  titulo: 'Movimientos', tab: 'movimientos',
  render() {
    const idx = C.indices(S.db);
    const nav = FM.modo === 'mes'
      ? `<div class="mes-nav"><button class="icono" data-act="mv-mes" data-d="-1" aria-label="Mes anterior">${ico('izq')}</button><b>${fmtMesLargo(FM.ym)}</b><button class="icono" data-act="mv-mes" data-d="1" aria-label="Mes siguiente">${ico('der')}</button></div>`
      : `<div class="mes-nav"><b>${FM.modo === 'todo' ? 'Todo el historial' : `${FM.desde ? fmtFecha(FM.desde) : '…'} al ${FM.hasta ? fmtFecha(FM.hasta) : '…'}`}</b><button class="lnk" data-act="mv-modo-mes">Ver por mes</button></div>`;
    const pills = [['', 'Todos'], ['G', 'Gastos'], ['I', 'Ingresos'], ['T', 'Transferencias']].map(([v, t]) => `<button class="${FM.tipo === v ? 'on' : ''}" data-act="mv-tipo" data-v="${v}">${t}</button>`).join('');
    return `${conmutador('movimientos')}${nav}<div class="pills">${pills}</div>
      <div class="row mb"><label class="grow" style="position:relative"><input id="mv-q" type="search" placeholder="Buscar por detalle, proveedor, concepto…" value="${esc(FM.texto)}" style="padding-left:36px"><span style="position:absolute;left:10px;top:11px;color:var(--tx2)">${ico('buscar', 18)}</span></label>
      <button class="btn" data-act="mv-filtros" aria-label="Filtros">${ico('filtro', 18)}</button><button class="btn" data-act="mv-exportar" aria-label="Exportar a Excel" title="Exportar a Excel (CSV)">${ico('descarga', 18)}</button><button class="btn" data-act="imp-abrir" aria-label="Importar extractos" title="Importar extractos de bancos y tarjetas (PDF)">${ico('subir', 18)}</button></div>
      <div class="row wrap mb" style="gap:6px">${chipsActivos(idx)}</div><div id="mv-lista">${lista()}</div>`;
  },
  montar(root) {
    const q = root.querySelector('#mv-q');
    let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { FM.texto = q.value; limite = 200; document.getElementById('mv-lista').innerHTML = lista(); }, 200); });
  },
});

function filtrosForm() {
  const idx = C.indices(S.db);
  const fondos = vivos('cuentas').filter(c => C.esFondo(c) && c.imputable).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }));
  const rubros = vivos('cuentas').filter(c => (c.tipo === 'G' || c.tipo === 'I') && c.padre && !c.imputable);
  void idx;
  return `<form id="f-filtros" data-form="mv-filtros">
    ${selectorCampo({ label: 'Cuenta de fondos', name: 'cuentaId', items: fondos.map(c => ({ v: c.id, t: `${c.nombre} (${c.moneda})` })), valor: FM.cuentaId, vacio: 'Todas' })}
    ${selectorCampo({ label: 'Miembro de la familia', name: 'miembroId', items: [...vivos('miembros')].sort(C.ordenMiembros).map(m => ({ v: m.id, t: m.nombre })), valor: FM.miembroId, vacio: 'Todos' })}
    ${selectorCampo({ label: 'Rubro', name: 'rubroId', items: rubros.map(c => ({ v: c.id, t: c.nombre })), valor: FM.rubroId, vacio: 'Todos' })}
    <label class="campo"><span>Concepto</span><select name="conceptoId">${optsConceptos('G', FM.conceptoId, 'Todos')}${optsConceptos('I', FM.conceptoId, null)}</select></label>
    ${selectorCampo({ label: 'Proveedor', name: 'proveedorId', items: vivos('proveedores').map(p => ({ v: p.id, t: p.nombre })), valor: FM.proveedorId, vacio: 'Todos' })}
    ${selectorCampo({ label: 'Beneficiario', name: 'beneficiarioId', items: vivos('beneficiarios').map(p => ({ v: p.id, t: p.nombre })), valor: FM.beneficiarioId, vacio: 'Todos' })}
    ${selectorCampo({ label: 'Conciliación', name: 'conciliado', items: [{ v: '1', t: 'Solo conciliados' }, { v: '0', t: 'Solo no conciliados' }], valor: FM.conciliado, vacio: 'Todos' })}
    <div class="row">${campo({ label: 'Desde', name: 'desde', tipo: 'date', valor: FM.modo === 'rango' ? FM.desde : '', clase: 'grow' })}${campo({ label: 'Hasta', name: 'hasta', tipo: 'date', valor: FM.modo === 'rango' ? FM.hasta : '', clase: 'grow' })}</div>
    <small class="muted">Si eliges fechas, se ignora el selector de mes.</small></form>`;
}

formularios({
  'mv-filtros': async f => {
    const v = valores(f);
    Object.assign(FM, { cuentaId: v.cuentaId, miembroId: v.miembroId, rubroId: v.rubroId, conceptoId: v.conceptoId, proveedorId: v.proveedorId, beneficiarioId: v.beneficiarioId, conciliado: v.conciliado });
    if (v.desde || v.hasta) { FM.modo = 'rango'; FM.desde = v.desde; FM.hasta = v.hasta; }
    else if (FM.modo === 'rango') FM.modo = 'mes';
    limite = 200; await hFiltros?.cerrar(); pintar();
  },
});
let hFiltros = null;
acciones({
  'mv-editar': el => abrirFormMov({ id: el.dataset.id }),
  'mv-mes': el => { FM.ym = addMeses(FM.ym, Number(el.dataset.d)); limite = 200; pintar(); },
  'mv-modo-mes': () => { FM.modo = 'mes'; FM.ym = mesDe(hoy()); pintar(); },
  'mv-tipo': el => { FM.tipo = el.dataset.v; limite = 200; pintar(); },
  'mv-mas': () => { limite += 300; document.getElementById('mv-lista').innerHTML = lista(); },
  'mv-quitar': el => { FM[el.dataset.k] = ''; pintar(); },
  'mv-filtros': () => {
    hFiltros = hoja({ titulo: 'Filtros', cuerpo: filtrosForm(), pie: `<button class="btn" data-act="mv-limpiar">Limpiar</button><button class="btn pri" type="submit" form="f-filtros">Aplicar</button>`, onCerrar: () => { hFiltros = null; } });
  },
  'mv-limpiar': async () => { const m = FM.modo; FM = { ...base(), modo: m === 'rango' ? 'mes' : m, ym: FM.ym }; await hFiltros?.cerrar(); pintar(); },
  'mv-exportar': () => {
    const movs = movimientosFiltrados(); if (!movs.length) return toast('No hay movimientos para exportar', 'err');
    descargar(`movimientos-${stamp()}.csv`, csvMovimientos(S.db, movs), 'text/csv;charset=utf-8'); toast(`${movs.length} movimientos exportados`);
  },
});
void opciones; void config; void monedasEnUso;
