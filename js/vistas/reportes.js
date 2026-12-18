// reportes.js — reportes y gráficos: análisis por variable, evolución mensual, cuadro concepto × mes y saldos.
import { S, config, monedasEnUso, vivos } from '../store.js';
import * as C from '../calc.js';
import { hoy, mesDe, primerDia, ultimoDia, addMeses, mesesEntre, fmtMonto, fmtNum, fmtMes, fmtPct, fmtMesLargo, fmtFecha, fmtTasa, esc, csv, stamp, cmpCodigo, r2 } from '../util.js';
import { registrar, pintar, ir } from '../nav.js';
import { ico, acciones, cambios, descargar, toast, opciones, avatar, colorMiembro } from '../ui.js';
import { torta, leyenda, barras, lineas, COL_ING, COL_GAS, COL_NETO } from '../graficos.js';
import { verMovimientos } from './movimientos.js';
import { abrirCotizacion, autoCotizaciones } from './cambio.js';
import { repMayor, elegirCuentas } from './mayor.js';

const RP = { rep: 'variable', periodo: 'mes', desde: '', hasta: '', moneda: '', miembroId: '', cuentaId: '', medida: 'G', dim: 'rubro', fechaPat: '', duenoPat: '' };
const REPS = [['variable', 'Por variable'], ['mensual', 'Mes a mes'], ['cuadro', 'Concepto × mes'], ['saldos', 'Saldos'], ['patrimonio', 'Patrimonio'], ['mayor', 'Mayor']];
const PERIODOS = [['mes', 'Este mes'], ['mes-ant', 'Mes anterior'], ['3m', 'Últimos 3 meses'], ['6m', 'Últimos 6 meses'], ['12m', 'Últimos 12 meses'], ['anio', 'Este año'], ['anio-ant', 'Año anterior'], ['todo', 'Todo el historial'], ['rango', 'Personalizado…']];
const DIMS = [['rubro', 'Rubro'], ['concepto', 'Concepto'], ['miembro', 'Miembro de la familia'], ['proveedor', 'Proveedor'], ['beneficiario', 'Beneficiario'], ['cuenta', 'Cuenta de fondos'], ['mes', 'Mes'], ['dia', 'Día de la semana']];
const TORTA = ['rubro', 'miembro', 'cuenta'];
let ult = null; // último resultado para exportar

function rango() {
  const h = hoy(), ym = mesDe(h), y = h.slice(0, 4);
  const mm = n => [primerDia(addMeses(ym, n)), ultimoDia(ym)];
  switch (RP.periodo) {
    case 'mes': return [primerDia(ym), ultimoDia(ym)];
    case 'mes-ant': { const a = addMeses(ym, -1); return [primerDia(a), ultimoDia(a)]; }
    case '3m': return mm(-2); case '6m': return mm(-5); case '12m': return mm(-11);
    case 'anio': return [`${y}-01-01`, `${y}-12-31`];
    case 'anio-ant': return [`${y - 1}-01-01`, `${y - 1}-12-31`];
    default: {
      const fs = S.db.movimientos.filter(m => !m._d).map(m => m.fecha).sort();
      const a = fs[0] || primerDia(ym), b = fs[fs.length - 1] || ultimoDia(ym);
      return RP.periodo === 'rango' ? [RP.desde || a, RP.hasta || b] : [a, b];
    }
  }
}
const mesesDel = (d, h) => mesesEntre(mesDe(d), mesDe(h)).slice(-36);
const sel = (k, items, v, extra = '') => `<select data-chg="rp-f" data-k="${k}" ${extra}>${opciones(items.map(([a, b]) => ({ v: a, t: b })), v)}</select>`;
const opcMiembros = vacio => [['', vacio], ...[...vivos('miembros')].sort(C.ordenMiembros).map(m => [m.id, m.nombre])];
const dimNombre = () => DIMS.find(d => d[0] === RP.dim)[1];
const medNombre = () => (RP.medida === 'G' ? 'Gastos' : 'Ingresos');

registrar('reportes', {
  titulo: 'Reportes', tab: 'reportes',
  render() {
    const doc = S.db, idx = C.indices(doc), monedas = monedasEnUso();
    if (RP.rep === 'patrimonio') {
      ult = null;
      const pills = REPS.map(([v, t]) => `<button class="${RP.rep === v ? 'on' : ''}" data-act="rp-tipo" data-v="${v}">${t}</button>`).join('');
      try { return `<div class="pills">${pills}</div>` + repPatrimonio(idx); } catch (e) { console.error(e); return `<div class="pills">${pills}</div><div class="aviso err">No se pudo generar el reporte.</div>`; }
    }
    if (RP.rep === 'mayor') {
      const [desde, hasta] = rango();
      const pills = REPS.map(([v, t]) => `<button class="${RP.rep === v ? 'on' : ''}" data-act="rp-tipo" data-v="${v}">${t}</button>`).join('');
      // Desde y Hasta siempre a la vista: si se cambia una fecha, el período pasa a ser personalizado.
      const fechas = `<div class="filtros">${sel('periodo', PERIODOS, RP.periodo)}
        <label class="campo" style="margin-bottom:0"><span>Desde</span><input type="date" data-chg="rp-mayor-f" data-k="desde" value="${esc(desde)}"></label>
        <label class="campo" style="margin-bottom:0"><span>Hasta</span><input type="date" data-chg="rp-mayor-f" data-k="hasta" value="${esc(hasta)}"></label></div>`;
      ult = null;
      try { const r = repMayor(idx, desde, hasta); ult = r.filas ? { filas: r.filas } : null; return `<div class="pills">${pills}</div>${fechas}${r.html}`; }
      catch (e) { console.error(e); return `<div class="pills">${pills}</div>${fechas}<div class="aviso err">No se pudo generar el reporte.</div>`; }
    }
    if (!RP.moneda || !monedas.includes(RP.moneda)) RP.moneda = config().monedaBase || monedas[0];
    const [desde, hasta] = rango();
    const movs = C.filtrarMov(doc, idx, { desde, hasta, miembroId: RP.rep === 'saldos' ? '' : RP.miembroId, cuentaId: RP.cuentaId });
    const fondos = vivos('cuentas').filter(c => C.esFondo(c) && c.imputable).sort((a, b) => cmpCodigo(a.codigo, b.codigo));
    const pills = REPS.map(([v, t]) => `<button class="${RP.rep === v ? 'on' : ''}" data-act="rp-tipo" data-v="${v}">${t}</button>`).join('');
    const filtros = `<div class="filtros">${sel('periodo', PERIODOS, RP.periodo)}
      ${monedas.length > 1 ? sel('moneda', monedas.map(m => [m, m]), RP.moneda) : ''}
      ${sel('miembroId', opcMiembros('Todos los miembros'), RP.miembroId)}
      ${sel('cuentaId', [['', 'Todas las cuentas'], ...fondos.map(c => [c.id, c.nombre])], RP.cuentaId)}</div>
      ${RP.periodo === 'rango' ? `<div class="filtros"><label class="campo"><span>Desde</span><input type="date" data-chg="rp-f" data-k="desde" value="${esc(RP.desde)}"></label><label class="campo"><span>Hasta</span><input type="date" data-chg="rp-f" data-k="hasta" value="${esc(RP.hasta)}"></label></div>` : ''}
      ${RP.rep === 'variable' ? `<div class="filtros">${sel('medida', [['G', 'Gastos'], ['I', 'Ingresos']], RP.medida)}${sel('dim', DIMS, RP.dim)}</div>` : ''}
      ${RP.rep === 'cuadro' ? `<div class="filtros">${sel('medida', [['G', 'Gastos'], ['I', 'Ingresos']], RP.medida)}</div>` : ''}`;
    const cab = `<div class="pills">${pills}</div>${filtros}<p class="muted small" style="margin:0 0 10px">${fmtFecha(desde)} al ${fmtFecha(hasta)} · ${RP.moneda}${movs.length ? '' : ' · sin movimientos en este período'}</p>`;
    ult = null;
    try {
      const cuerpo = { variable: repVariable, mensual: repMensual, cuadro: repCuadro, saldos: repSaldos }[RP.rep](idx, movs, desde, hasta);
      return cab + cuerpo;
    } catch (e) { console.error(e); return cab + '<div class="aviso err">No se pudo generar el reporte.</div>'; }
  },
  montar() { ult?.montar?.(); if (RP.rep === 'patrimonio') autoCotizaciones(); },
});

// Desde el plan de cuentas: abre el Mayor de esa cuenta.
export function verMayor(cuentaId) { RP.rep = 'mayor'; elegirCuentas([cuentaId]); ir('reportes'); }

const exportar = () => `<button class="btn chico" data-act="rp-exportar">${ico('descarga', 14)} Exportar a Excel</button>`;
const vacio = '<div class="card vacio">No hay datos para mostrar con estos filtros.</div>';

function repVariable(idx, movs, desde, hasta) {
  const ag = C.agrupar(idx, movs, { medida: RP.medida, dim: RP.dim, moneda: RP.moneda }), m = RP.moneda;
  if (!ag.filas.length) return vacio;
  if (RP.dim === 'miembro') ag.filas.forEach(f => { f.color = colorMiembro(idx.miembros.get(f.clave)); });   // cada miembro conserva su color
  const t = TORTA.includes(RP.dim), vertical = RP.dim === 'mes' || RP.dim === 'dia';
  const alto = vertical || t ? '' : `style="height:${Math.max(220, Math.min(12, ag.filas.length) * 30 + 50)}px"`;
  let leg = '';
  ult = {
    filas: [[`${medNombre()} por ${dimNombre().toLowerCase()}`, RP.moneda], ['Detalle', 'Total', '% del total', 'Cantidad', 'Promedio'], ...ag.filas.map(f => [f.nombre, f.total, Number(f.pct.toFixed(2)), f.n, f.prom]), ['TOTAL', ag.total, 100, ag.n, '']],
    montar() {
      if (t) { const top = torta('g-rep', ag.filas, m, 8); document.getElementById('g-leg').innerHTML = leyenda(top, m); }
      else if (vertical) barras('g-rep', ag.filas.map(f => f.nombre), [{ label: medNombre(), data: ag.filas.map(f => f.total), color: RP.medida === 'G' ? COL_GAS : COL_ING }], m);
      else { const top = ag.filas.slice(0, 12); barras('g-rep', top.map(f => f.nombre), [{ label: medNombre(), data: top.map(f => f.total), color: RP.medida === 'G' ? COL_GAS : COL_ING }], m, { horizontal: true }); }
    },
  };
  leg = t ? '<div id="g-leg"></div>' : '';
  const filas = ag.filas.map(f => `<tr class="${RP.dim === 'dia' ? '' : 'click'}" ${RP.dim === 'dia' ? '' : `data-act="rp-drill" data-clave="${esc(f.clave)}"`}><td>${esc(f.nombre)}</td><td class="num">${fmtNum(f.total)}</td><td class="num">${fmtPct(f.pct)}</td><td class="num">${f.n}</td><td class="num">${fmtNum(f.prom)}</td></tr>`).join('');
  return `<div class="card"><div class="row mb"><h3 class="grow" style="margin:0">${medNombre()} por ${dimNombre().toLowerCase()}</h3>${exportar()}</div>
    <div class="row mb"><span class="muted">Total</span><b class="num ${RP.medida === 'G' ? 'gas' : 'ing'}" style="font-size:20px">${fmtMonto(ag.total, m)}</b><span class="muted small">${ag.n} movimientos</span></div>
    <div class="graf" ${alto}><canvas id="g-rep"></canvas></div>${leg}</div>
    <div class="card"><div class="tabla-wrap"><table class="tabla"><thead><tr><th>${dimNombre()}</th><th>Total (${m})</th><th>%</th><th>Cant.</th><th>Promedio</th></tr></thead><tbody>${filas}
    <tr class="tot"><td>Total</td><td class="num">${fmtNum(ag.total)}</td><td class="num">100%</td><td class="num">${ag.n}</td><td></td></tr></tbody></table></div>
    <p class="small muted" style="margin-bottom:0">Toca una fila para ver los movimientos que la componen.</p></div>`;
}

function repMensual(idx, movs, desde, hasta) {
  const m = RP.moneda, meses = mesesDel(desde, hasta), r = C.resumenMeses(idx, movs, m, meses);
  if (!r.some(x => x.ingresos || x.gastos)) return vacio;
  const T = r.reduce((a, x) => ({ i: a.i + x.ingresos, g: a.g + x.gastos }), { i: 0, g: 0 });
  ult = {
    filas: [['Ingresos y gastos mes a mes', m], ['Mes', 'Ingresos', 'Gastos', 'Resultado', '% ahorro'], ...r.map(x => [fmtMes(x.mes), x.ingresos, x.gastos, x.neto, x.ingresos ? Number(((x.neto / x.ingresos) * 100).toFixed(1)) : '']), ['TOTAL', T.i, T.g, T.i - T.g, T.i ? Number((((T.i - T.g) / T.i) * 100).toFixed(1)) : '']],
    montar: () => barras('g-rep', meses.map(fmtMes), [{ label: 'Ingresos', data: r.map(x => x.ingresos), color: COL_ING }, { label: 'Gastos', data: r.map(x => x.gastos), color: COL_GAS }, { label: 'Resultado', data: r.map(x => x.neto), color: COL_NETO, tipo: 'line' }], m),
  };
  const rm = C.resultadoPorMiembro(idx, movs, m), verPorMiembro = !RP.miembroId && rm.filas.length > 1;
  if (verPorMiembro) ult.filas.push([], ['Resultado por miembro', m], ['Miembro', 'Ingresos', 'Gastos', 'Resultado'], ...rm.filas.map(x => [x.nombre, x.ingresos, x.gastos, x.neto]), ['TOTAL', rm.ingresos, rm.gastos, rm.neto]);
  const filasM = rm.filas.map(x => `<button class="fila" style="padding:9px 4px" data-act="rp-miembro" data-id="${esc(x.clave)}"><span class="grow"><div class="tit"><i class="punto" style="background:${colorMiembro(idx.miembros.get(x.clave))}"></i>${esc(x.nombre)}</div>
    <div class="sub"><span>Ingresos <b class="ing">${fmtNum(x.ingresos)}</b></span><span>Gastos <b class="gas">${fmtNum(x.gastos)}</b></span></div></span><span class="imp ${x.neto < 0 ? 'neg' : ''}">${fmtNum(x.neto)}</span></button>`).join('');
  const bloqueMiembros = verPorMiembro ? `<div class="card"><h3>Resultado por miembro</h3><div class="lista">${filasM}</div>
    <div class="row" style="padding:8px 4px 2px;border-top:2px solid var(--tx2);margin-top:6px"><span class="grow"><b>Total</b><div class="small muted" style="display:flex;gap:6px;flex-wrap:wrap"><span>Ingresos <b class="ing">${fmtNum(rm.ingresos)}</b></span><span>Gastos <b class="gas">${fmtNum(rm.gastos)}</b></span></div></span><b class="num ${rm.neto < 0 ? 'neg' : ''}">${fmtNum(rm.neto)}</b></div>
    <p class="small muted" style="margin:8px 0 0">Valores en ${esc(m)}. El resultado es ingresos menos gastos. Cada movimiento va al miembro que se anotó; si no tiene, al dueño del concepto o de la cuenta, y si nadie lo tiene, al Grupo Familiar. Toca un miembro para ver sus movimientos.</p></div>` : '';
  const filas = r.map(x => `<tr class="click" data-act="rp-mes" data-mes="${x.mes}"><td>${fmtMes(x.mes)}</td><td class="num ing">${fmtNum(x.ingresos)}</td><td class="num gas">${fmtNum(x.gastos)}</td><td class="num ${x.neto < 0 ? 'neg' : ''}">${fmtNum(x.neto)}</td><td class="num">${x.ingresos ? fmtPct((x.neto / x.ingresos) * 100) : '–'}</td></tr>`).join('');
  return `<div class="card"><div class="row mb"><h3 class="grow" style="margin:0">Ingresos y gastos mes a mes</h3>${exportar()}</div><div class="graf alto"><canvas id="g-rep"></canvas></div></div>
    <div class="card"><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Mes</th><th>Ingresos</th><th>Gastos</th><th>Resultado</th><th>% ahorro</th></tr></thead><tbody>${filas}
    <tr class="tot"><td>Total</td><td class="num ing">${fmtNum(T.i)}</td><td class="num gas">${fmtNum(T.g)}</td><td class="num ${T.i - T.g < 0 ? 'neg' : ''}">${fmtNum(T.i - T.g)}</td><td class="num">${T.i ? fmtPct(((T.i - T.g) / T.i) * 100) : '–'}</td></tr></tbody></table></div></div>${bloqueMiembros}`;
}

function repCuadro(idx, movs, desde, hasta) {
  const meses = mesesDel(desde, hasta), p = C.pivot(idx, movs, RP.medida, RP.moneda, meses);
  if (!p.filas.length) return vacio;
  ult = { filas: [[`${medNombre()} por concepto y mes`, RP.moneda], ['Código', 'Concepto', ...meses.map(fmtMes), 'Total'], ...p.filas.map(f => [f.codigo, (f.nivel === 2 ? '   ' : '') + f.nombre, ...f.valores, f.total]), ['', 'TOTAL', ...p.totales, p.total]] };
  const z = v => (v ? fmtNum(v) : '–');
  const filas = p.filas.map(f => `<tr class="r${f.nivel}${f.nivel === 2 ? ' click' : ''}" ${f.nivel === 2 ? `data-act="rp-concepto" data-id="${esc(f.id)}"` : ''}><td>${esc(f.nombre)}</td>${f.valores.map(v => `<td class="num">${z(v)}</td>`).join('')}<td class="num"><b>${fmtNum(f.total)}</b></td></tr>`).join('');
  return `<div class="card"><div class="row mb"><h3 class="grow" style="margin:0">${medNombre()} por concepto y mes</h3>${exportar()}</div>
    <div class="tabla-wrap"><table class="tabla"><thead><tr><th>Concepto</th>${meses.map(x => `<th>${fmtMes(x)}</th>`).join('')}<th>Total</th></tr></thead><tbody>${filas}
    <tr class="tot"><td>Total</td>${p.totales.map(v => `<td class="num">${z(v)}</td>`).join('')}<td class="num">${fmtNum(p.total)}</td></tr></tbody></table></div></div>`;
}

function repSaldos(idx) {
  const m = RP.moneda, hoyYm = mesDe(hoy()), [d, h] = rango();
  let meses = mesesDel(d, h).filter(x => x <= hoyYm);
  if (meses.length < 3) meses = mesesEntre(addMeses(hoyYm, -11), hoyYm); // la evolución necesita varios meses para ser útil
  const cuentas = S.db.cuentas.filter(c => !c._d && C.esFondo(c) && c.imputable && c.moneda === m && (!RP.cuentaId || c.id === RP.cuentaId) && (!RP.miembroId || C.duenoDe(idx, c) === RP.miembroId));
  if (!cuentas.length) return vacio;
  const ev = C.evolucionSaldos(S.db, idx, meses), actual = C.saldos(S.db, idx);
  const tot = ev.map(e => cuentas.reduce((s, c) => s + (e.saldos.get(c.id) || 0), 0));
  const top = [...cuentas].sort((a, b) => Math.abs(actual.get(b.id) || 0) - Math.abs(actual.get(a.id) || 0)).slice(0, 5);
  const PAL = ['#2563eb', '#c2410c', '#7c3aed', '#be185d', '#ca8a04'];
  const total = cuentas.reduce((s, c) => s + (actual.get(c.id) || 0), 0);
  ult = {
    filas: [['Saldos de cuentas', m], ['Cuenta', 'Saldo actual'], ...cuentas.map(c => [c.nombre, actual.get(c.id) || 0]), ['TOTAL', total], [], ['Evolución al cierre de cada mes'], ['Mes', 'Total', ...top.map(c => c.nombre)], ...meses.map((x, i) => [fmtMes(x), tot[i], ...top.map(c => ev[i].saldos.get(c.id) || 0)])],
    montar: () => lineas('g-rep', meses.map(fmtMes), [{ label: 'Total', data: tot, color: '#0f766e' }, ...top.map((c, i) => ({ label: c.nombre, data: ev.map(e => e.saldos.get(c.id) || 0), color: PAL[i] }))], m),
  };
  const filas = cuentas.sort((a, b) => cmpCodigo(a.codigo, b.codigo)).map(c => `<tr class="click" data-act="rp-cuenta" data-id="${esc(c.id)}"><td>${esc(c.nombre)}${c.tipo === 'P' ? ' <span class="chip">deuda</span>' : ''}${C.duenoExplicito(idx, c) ? ' ' + avatar(idx.miembros.get(C.duenoExplicito(idx, c)), true) : ''}</td><td class="num ${(actual.get(c.id) || 0) < 0 ? 'neg' : ''}">${fmtNum(actual.get(c.id) || 0)}</td></tr>`).join('');
  return `<div class="card"><div class="row mb"><h3 class="grow" style="margin:0">Evolución del saldo (cierre de cada mes)</h3>${exportar()}</div><div class="graf alto"><canvas id="g-rep"></canvas></div></div>
    <div class="card"><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Cuenta</th><th>Saldo actual (${m})</th></tr></thead><tbody>${filas}<tr class="tot"><td>Patrimonio neto</td><td class="num ${total < 0 ? 'neg' : ''}">${fmtNum(total)}</td></tr></tbody></table></div></div>`;
}

// Patrimonio: saldo de todas las cuentas valuado en la moneda base a la cotización vigente en la fecha elegida.
function repPatrimonio(idx) {
  const b = config().monedaBase || 'ARS', fecha = RP.fechaPat || hoy();
  if (RP.duenoPat && !idx.miembros.has(RP.duenoPat)) RP.duenoPat = '';
  const p = C.patrimonio(S.db, idx, fecha, b, { miembroId: RP.duenoPat });
  const dueno = RP.duenoPat ? idx.miembros.get(RP.duenoPat) : null;
  const hayMiembros = vivos('miembros').length > 1;
  const filtros = `<div class="filtros"><label class="campo" style="margin-bottom:0"><span>Valuado al día</span><input type="date" data-chg="rp-f" data-k="fechaPat" value="${esc(RP.fechaPat || fecha)}"></label>
    ${hayMiembros ? `<label class="campo" style="margin-bottom:0"><span>Dueño</span>${sel('duenoPat', opcMiembros('Todos los miembros'), RP.duenoPat)}</label>` : ''}</div>
    <div class="pills"><button data-act="rp-pat-fecha" data-v="hoy">Hoy</button><button data-act="rp-pat-fecha" data-v="mes">Cierre del mes anterior</button><button data-act="rp-pat-fecha" data-v="anio">Cierre del año anterior</button></div>`;
  if (!p.filas.length) return filtros + vacio;
  const conSaldo = p.filas.filter(f => f.saldo !== 0), sinSaldo = p.filas.filter(f => f.saldo === 0);
  const textoCot = f => {
    if (f.moneda === b) return '';
    if (f.tasa == null) return '<span class="chip warn">sin cotización</span>';
    return `${fmtMonto(f.saldo, f.moneda)} × ${fmtTasa(f.tasa)} <br><span class="muted">Cotización del ${fmtFecha(f.fechaCot)}${f.dias > 0 ? ` (${f.dias} ${f.dias === 1 ? 'día' : 'días'} antes)` : ''}</span>`;
  };
  const fila = f => {
    const dm = f.duenoMarcado ? idx.miembros.get(f.duenoMarcado) : null;
    return `<button class="fila${dm ? ' dueno' : ''}" style="padding:9px 6px${dm ? `;--mc:${colorMiembro(dm)}` : ''}" data-act="rp-cuenta" data-id="${esc(f.id)}"><span class="grow"><div class="tit">${esc(f.nombre)}${f.moneda !== b ? ` <span class="chip">${esc(f.moneda)}</span>` : ''}${f.activa ? '' : ' <span class="chip">inactiva</span>'}${dm && !dueno ? ' ' + avatar(dm, true) : ''}</div>
    ${f.moneda !== b ? `<div class="sub">${textoCot(f)}</div>` : ''}</span>
    <span class="imp ${(f.valor ?? 0) < 0 ? 'neg' : ''}">${f.valor == null ? '–' : fmtMonto(f.valor, b)}</span></button>`;
  };
  const rot = t => `<div class="small muted" style="margin:16px 4px 2px;font-weight:700;letter-spacing:.05em;text-transform:uppercase">${t}</div>`;
  const banda = (t, v, nota = '') => `<div class="row" style="padding:7px 8px;margin-top:6px;background:var(--sub);border-radius:8px"><span class="grow"><b>${t}</b>${nota ? ` <span class="small muted">${nota}</span>` : ''}</span><b class="num ${v < 0 ? 'neg' : ''}">${fmtMonto(v, b)}</b></div>`;
  const total = (t, v, grande = false) => `<div class="row" style="padding:${grande ? '12px 8px 2px' : '8px 8px 2px'};border-top:${grande ? 2 : 1}px solid ${grande ? 'var(--tx2)' : 'var(--brd)'};margin-top:6px"><b class="grow">${t}</b><b class="num ${v < 0 ? 'neg' : ''}"${grande ? ' style="font-size:18px"' : ''}>${fmtMonto(v, b)}</b></div>`;
  const bloque = (tipo, titulo) => {
    const fs = conSaldo.filter(f => f.tipo === tipo); if (!fs.length) return '';
    const tramo = (z, nombre) => {
      const gs = fs.filter(f => f.plazo === z); if (!gs.length) return '';
      return `${banda(nombre, tipo === 'A' ? p.plazos[z].activos : p.plazos[z].pasivos)}<div class="lista">${gs.map(fila).join('')}</div>`;
    };
    return `${rot(titulo)}${tramo('C', 'Corto plazo')}${tramo('L', 'Largo plazo')}${total(`Total ${titulo.toLowerCase()}`, tipo === 'A' ? p.activos : p.pasivos)}`;
  };
  const faltan = p.sinCotizacion.map(s => `<div class="aviso"><span>${ico('alerta', 20)}</span><div class="grow"><b>Falta la cotización de ${esc(s.moneda)} al ${fmtFecha(fecha)}.</b><br>Esas cuentas no se suman al total${s.posterior ? ` (la primera cargada es del ${fmtFecha(s.posterior)})` : ''}.
    <div class="mt"><button class="btn chico pri" data-act="rp-pat-cotizar" data-m="${esc(s.moneda)}">Cargar cotización de ${esc(s.moneda)}</button></div></div></div>`).join('');
  const kpis = `<div class="grid g3 mb"><div class="kpi"><span>Activos</span><b class="num">${fmtMonto(p.activos, b)}</b></div>
    <div class="kpi"><span>Pasivos (tarjetas y deudas)</span><b class="num ${p.pasivos < 0 ? 'neg' : ''}">${fmtMonto(p.pasivos, b)}</b></div>
    <div class="kpi"><span>Patrimonio neto</span><b class="num ${p.neto < 0 ? 'neg' : 'ing'}">${fmtMonto(p.neto, b)}</b></div></div>`;

  // Liquidez y solvencia (las fórmulas se ven en pantalla)
  const veces = v => `${fmtNum(v)} veces`;
  const Cp = p.plazos.C;
  const liqTxt = p.liquidez != null ? veces(p.liquidez) : '<span class="chip">sin deudas a corto plazo</span>';
  const solTxt = p.solvencia != null ? veces(p.solvencia) : '<span class="chip">sin deudas</span>';
  const lectura = [];
  if (p.liquidez != null) lectura.push(`Por cada ${fmtMonto(1, b)} que se debe a corto plazo hay ${fmtMonto(p.liquidez, b)} en activos a corto plazo.`);
  if (p.solvencia != null) lectura.push(`El patrimonio neto equivale a ${fmtNum(p.solvencia)} veces el total de las deudas.`);
  const ratios = `<div class="card"><h3>Liquidez y solvencia</h3>
    <div class="tabla-wrap"><table class="tabla"><tbody>
      <tr><td>Activos a corto plazo</td><td class="num">${fmtNum(Cp.activos)}</td></tr>
      <tr><td>Pasivos a corto plazo</td><td class="num ${Cp.pasivos < 0 ? 'neg' : ''}">${fmtNum(Cp.pasivos)}</td></tr>
      <tr><td><b>Capital de trabajo</b><br><span class="small muted">activos a corto plazo − pasivos a corto plazo</span></td><td class="num ${Cp.neto < 0 ? 'neg' : ''}"><b>${fmtNum(Cp.neto)}</b></td></tr>
      <tr><td><b>Liquidez</b><br><span class="small muted">activos a corto plazo ÷ pasivos a corto plazo</span></td><td class="num"><b>${liqTxt}</b></td></tr>
      <tr><td><b>Solvencia</b><br><span class="small muted">patrimonio neto ÷ pasivos totales</span></td><td class="num"><b>${solTxt}</b></td></tr>
    </tbody></table></div>
    <p class="small muted" style="margin:8px 0 0">Valores en ${esc(b)}. Liquidez mide si lo que se tiene a corto plazo cubre lo que se debe a corto plazo; solvencia compara todo el patrimonio con todas las deudas. ${lectura.join(' ')}</p></div>`;

  // Por miembro
  const filasM = p.porMiembro.map(o => `<button class="fila" style="padding:9px 4px" data-act="rp-dueno" data-id="${esc(o.clave)}"><span class="grow"><div class="tit"><i class="punto" style="background:${colorMiembro(idx.miembros.get(o.clave))}"></i>${esc(o.nombre)}</div>
    <div class="sub"><span>Activos ${fmtNum(o.activos)}</span><span>Pasivos ${fmtNum(o.pasivos)}</span>${o.pct != null ? `<span>${fmtPct(o.pct)} del total</span>` : ''}</div></span><span class="imp ${o.neto < 0 ? 'neg' : ''}">${fmtNum(o.neto)}</span></button>`).join('');
  const porMiembro = !dueno && p.porMiembro.length > 1 ? `<div class="card"><h3>Patrimonio por miembro</h3><div class="lista">${filasM}</div>
    <div class="row" style="padding:8px 4px 2px;border-top:2px solid var(--tx2);margin-top:6px"><span class="grow"><b>Total patrimonio neto</b><div class="small muted" style="display:flex;gap:6px;flex-wrap:wrap"><span>Activos ${fmtNum(p.activos)}</span><span>Pasivos ${fmtNum(p.pasivos)}</span></div></span><b class="num ${p.neto < 0 ? 'neg' : ''}">${fmtNum(p.neto)}</b></div>
    <p class="small muted" style="margin:8px 0 0">Valores en ${esc(b)}. Cada cuenta es de su dueño; lo que no tiene dueño queda en el Grupo Familiar. Toca un miembro para ver solo sus cuentas.</p></div>` : '';
  const positivos = p.porMiembro.filter(o => o.neto > 0), totPM = positivos.reduce((s2, o) => s2 + o.neto, 0), negativos = p.porMiembro.filter(o => o.neto < 0);
  const torPM = positivos.map(o => ({ nombre: o.nombre, total: o.neto, n: 1, pct: totPM ? (o.neto / totPM) * 100 : 0, color: colorMiembro(idx.miembros.get(o.clave)) }));

  // Composición de los activos por moneda (solo valores positivos)
  const pos = p.filas.filter(f => f.tipo === 'A' && f.valor > 0), totPos = pos.reduce((s2, f) => s2 + f.valor, 0), mapa = new Map();
  pos.forEach(f => mapa.set(f.moneda, (mapa.get(f.moneda) || 0) + f.valor));
  const comp = [...mapa.entries()].map(([m, v]) => ({ nombre: m, total: r2(v), n: 1, pct: totPos ? (v / totPos) * 100 : 0 })).sort((x, y) => y.total - x.total);
  const resumen = p.porMoneda.map(o => `<tr><td>${esc(o.moneda)}</td><td class="num">${fmtNum(o.saldo)}</td><td class="num">${o.moneda === b ? '–' : o.tasa == null ? '<span class="chip warn">falta</span>' : fmtTasa(o.tasa)}</td><td class="num">${o.falta ? '–' : fmtNum(o.valor)}</td></tr>`).join('');
  const nomPlazo = z => (z === 'L' ? 'Largo plazo' : 'Corto plazo');
  ult = {
    filas: [[`Patrimonio al ${fmtFecha(fecha)}${dueno ? ` · Dueño: ${dueno.nombre}` : ''}`, `Valuado en ${b}`],
      ['Tipo', 'Plazo', 'Cuenta', 'Dueño', 'Moneda', 'Saldo', 'Cotización', 'Fecha de la cotización', `Valuado en ${b}`],
      ...p.filas.map(f => [f.tipo === 'A' ? 'Activo' : 'Pasivo', nomPlazo(f.plazo), f.nombre, C.nombreMiembro(idx, f.miembroId), f.moneda, f.saldo, f.moneda === b ? 1 : (f.tasa ?? 'SIN COTIZACIÓN'), f.moneda === b ? '' : (f.fechaCot ? fmtFecha(f.fechaCot) : ''), f.valor ?? '']),
      [],
      ['', 'Corto plazo', 'Activos', '', '', '', '', '', p.plazos.C.activos], ['', 'Largo plazo', 'Activos', '', '', '', '', '', p.plazos.L.activos], ['', '', 'TOTAL ACTIVOS', '', '', '', '', '', p.activos],
      ['', 'Corto plazo', 'Pasivos', '', '', '', '', '', p.plazos.C.pasivos], ['', 'Largo plazo', 'Pasivos', '', '', '', '', '', p.plazos.L.pasivos], ['', '', 'TOTAL PASIVOS', '', '', '', '', '', p.pasivos],
      ['', 'Corto plazo', 'Patrimonio neto', '', '', '', '', '', p.plazos.C.neto], ['', 'Largo plazo', 'Patrimonio neto', '', '', '', '', '', p.plazos.L.neto], ['', '', 'PATRIMONIO NETO', '', '', '', '', '', p.neto],
      [], ['', '', 'Capital de trabajo (activos − pasivos a corto plazo)', '', '', '', '', '', p.plazos.C.neto],
      ['', '', 'Liquidez (activos ÷ pasivos a corto plazo)', '', '', '', '', '', p.liquidez ?? 'sin deudas a corto plazo'],
      ['', '', 'Solvencia (patrimonio neto ÷ pasivos totales)', '', '', '', '', '', p.solvencia ?? 'sin deudas'],
      ...(!dueno && p.porMiembro.length > 1 ? [[], ['Patrimonio por miembro', `Valuado en ${b}`], ['Dueño', 'Activos', 'Pasivos', 'Neto', '% del patrimonio neto'], ...p.porMiembro.map(o => [o.nombre, o.activos, o.pasivos, o.neto, o.pct == null ? '' : r2(o.pct)])] : [])],
    montar: () => {
      if (comp.length > 1 && document.getElementById('g-pat')) { const top = torta('g-pat', comp, b, 8); document.getElementById('g-pat-leg').innerHTML = leyenda(top, b); }
      if (torPM.length > 1 && document.getElementById('g-pm')) { const top = torta('g-pm', torPM, b, 8); document.getElementById('g-pm-leg').innerHTML = leyenda(top, b); }
    },
  };
  return `${filtros}${faltan}${kpis}
    <div class="card"><div class="row mb"><h3 class="grow" style="margin:0">Patrimonio al ${fmtFecha(fecha)}</h3>${exportar()}</div>
      ${dueno ? `<p class="small" style="margin:-4px 0 8px"><i class="punto" style="background:${colorMiembro(dueno)}"></i>Solo las cuentas de <b>${esc(dueno.nombre)}</b>. <button class="btn chico" data-act="rp-dueno" data-id="">Ver todas</button></p>` : ''}
      ${conSaldo.length ? '' : '<div class="vacio small">Todas las cuentas están en cero a esa fecha.</div>'}${bloque('A', 'Activos')}${bloque('P', 'Pasivos')}
      ${rot('Patrimonio neto')}${banda('Corto plazo', p.plazos.C.neto, 'activos − pasivos')}${banda('Largo plazo', p.plazos.L.neto, 'activos − pasivos')}${total('Total patrimonio neto', p.neto, true)}
      <p class="small muted" style="margin:8px 0 0">Valuado en ${esc(b)} con la última cotización cargada hasta el ${fmtFecha(fecha)}. Las tarjetas y deudas restan.${sinSaldo.length ? ` Sin saldo a esa fecha: ${sinSaldo.map(f => esc(f.nombre)).join(', ')}.` : ''}</p></div>
    ${ratios}${porMiembro}
    ${torPM.length > 1 && !dueno ? `<div class="card"><h3>Patrimonio neto por miembro</h3><div class="graf"><canvas id="g-pm"></canvas></div><div id="g-pm-leg"></div>${negativos.length ? `<p class="small muted" style="margin:8px 0 0">No se grafican los saldos negativos: ${negativos.map(o => `${esc(o.nombre)} ${fmtNum(o.neto)}`).join(', ')}.</p>` : ''}</div>` : ''}
    ${p.porMoneda.length > 1 ? `<div class="card"><h3>Resumen por moneda</h3><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Moneda</th><th>Saldo</th><th>Cotización</th><th>Valuado (${esc(b)})</th></tr></thead><tbody>${resumen}</tbody></table></div>
      <div class="row mt"><button class="btn chico" data-act="ir" data-v="cambio">${ico('divisa', 14)} Tipos de cambio</button></div></div>` : ''}
    ${comp.length > 1 ? `<div class="card"><h3>Activos por moneda (valuados en ${esc(b)})</h3><div class="graf"><canvas id="g-pat"></canvas></div><div id="g-pat-leg"></div></div>` : ''}`;
}

cambios({
  'rp-f': el => { RP[el.dataset.k] = el.value; if (el.dataset.k === 'periodo' && el.value !== 'rango') { RP.desde = ''; RP.hasta = ''; } pintar(); },
  'rp-mayor-f': el => { const [d, h] = rango(); RP.periodo = 'rango'; RP.desde = el.dataset.k === 'desde' ? el.value : d; RP.hasta = el.dataset.k === 'hasta' ? el.value : h; pintar(); },
});
acciones({
  'rp-tipo': el => { RP.rep = el.dataset.v; if (!['variable', 'mayor'].includes(RP.rep) && (RP.periodo === 'mes' || RP.periodo === 'mes-ant')) RP.periodo = '6m'; pintar(); },
  'rp-exportar': () => { if (!ult?.filas) return toast('No hay datos para exportar', 'err'); descargar(`reporte-${RP.rep}-${stamp()}.csv`, csv(ult.filas), 'text/csv;charset=utf-8'); },
  'rp-mes': el => verMovimientos({ desde: primerDia(el.dataset.mes), hasta: ultimoDia(el.dataset.mes), miembroId: RP.miembroId, cuentaId: RP.cuentaId }),
  'rp-miembro': el => { const [desde, hasta] = rango(); verMovimientos({ desde, hasta, miembroId: el.dataset.id, cuentaId: RP.cuentaId }); },
  'rp-dueno': el => { RP.duenoPat = el.dataset.id; pintar(); },
  'rp-concepto': el => { const [desde, hasta] = rango(); verMovimientos({ desde, hasta, tipo: RP.medida, conceptoId: el.dataset.id, miembroId: RP.miembroId, cuentaId: RP.cuentaId }); },
  'rp-cuenta': el => verMovimientos({ cuentaId: el.dataset.id }),
  'rp-pat-fecha': el => {
    const h = hoy(), v = el.dataset.v;
    RP.fechaPat = v === 'mes' ? ultimoDia(addMeses(mesDe(h), -1)) : v === 'anio' ? `${Number(h.slice(0, 4)) - 1}-12-31` : '';
    pintar();
  },
  'rp-pat-cotizar': el => abrirCotizacion({ moneda: el.dataset.m, fecha: RP.fechaPat || hoy() }),
  'rp-drill': el => {
    const [desde, hasta] = rango(), c = el.dataset.clave, f = { desde, hasta, tipo: RP.medida, miembroId: RP.miembroId, cuentaId: RP.cuentaId };
    const k = { rubro: 'rubroId', concepto: 'conceptoId', miembro: 'miembroId', proveedor: 'proveedorId', beneficiario: 'beneficiarioId', cuenta: 'cuentaId' }[RP.dim];
    if (k) f[k] = c; else if (RP.dim === 'mes') { f.desde = primerDia(c); f.hasta = ultimoDia(c); } else return;
    verMovimientos(f);
  },
});
void fmtMesLargo;
