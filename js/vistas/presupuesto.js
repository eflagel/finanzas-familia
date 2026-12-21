// presupuesto.js — presupuesto mensual por concepto de gasto y comparación con lo real.
import { S, vivos, porId, alta, modificar, baja, config, monedasEnUso } from '../store.js';
import * as C from '../calc.js';
import { esc, fmtMonto, fmtMesLargo, hoy, mesDe, addMeses, parseMonto, fmtPct, cmpCodigo, MONEDAS } from '../util.js';
import { registrar, pintar, ir } from '../nav.js';
import { ico, hoja, confirmar, toast, acciones, formularios, cambios, valores, campo, selectorCampo } from '../ui.js';
import { optsConceptos } from './formmov.js';
import { resolver } from '../calculo.js';
import { verMovimientos } from './movimientos.js';

let ym = mesDe(hoy()), moneda = null, hAct = null;
// Abre Presupuesto en el mes indicado (por ejemplo, el que se estaba mirando en Inicio).
export function verPresupuesto(mes) { if (mes) ym = mes; ir('presupuesto'); }
const mon = () => moneda || config().monedaBase || 'ARS';
const clase = p => (p > 100 ? 'mal' : p >= 80 ? 'med' : '');

registrar('presupuesto', {
  titulo: 'Presupuesto', tab: 'mas',
  render() {
    const idx = C.indices(S.db), m = mon(), r = C.presupuestoVsReal(S.db, idx, ym, m), monedas = monedasEnUso();
    // «Pendiente» = cuotas programadas del mes que todavía no se registraron: ya comprometen el presupuesto aunque no hayan salido de la cuenta.
    const proy = r.real + r.pendiente, pct = r.presupuesto ? (proy / r.presupuesto) * 100 : 0, pctR = r.presupuesto ? (r.real / r.presupuesto) * 100 : 0;
    const barra = (real, pend, cl) => {
      const a = Math.min(100, real), b = Math.max(0, Math.min(100 - a, pend));
      return `<div class="barra mt${b > 0 ? ' dos' : ''}"><i class="${cl}" style="width:${a}%"></i>${b > 0 ? `<i class="pend ${cl}" style="width:${b}%"></i>` : ''}</div>`;
    };
    const filas = r.filas.map(f => `<button class="fila" data-act="pre-editar" data-id="${esc(f.id)}"><span class="grow"><div class="row"><span class="tit grow">${esc(f.nombre)}</span><span class="small num ${f.difProy < 0 ? 'neg' : 'muted'}">${fmtMonto(f.proyectado, m)} / ${fmtMonto(f.presupuesto, m)}</span></div>
      ${barra(f.pct, f.pctProy - f.pct, clase(f.pctProy))}
      <div class="small muted">${f.pendiente ? `Registrado ${fmtMonto(f.real, m)} + pendiente ${fmtMonto(f.pendiente, m)} · ` : ''}${f.difProy >= 0 ? `Quedan ${fmtMonto(f.difProy, m)}` : `Excedido en ${fmtMonto(-f.difProy, m)}`} · ${fmtPct(f.pctProy)}</div></span></button>`).join('');
    const sinP = r.sinPresupuesto || r.sinPresupuestoPend;
    return `<div class="mes-nav"><button class="icono" data-act="pre-mes" data-d="-1">${ico('izq')}</button><b>${fmtMesLargo(ym)}</b><button class="icono" data-act="pre-mes" data-d="1">${ico('der')}</button></div>
    ${monedas.length > 1 ? `<div class="pills">${monedas.map(x => `<button class="${x === m ? 'on' : ''}" data-act="pre-moneda" data-v="${x}">${x}</button>`).join('')}</div>` : ''}
    <div class="card"><div class="row"><b class="grow">Presupuesto del mes</b><span class="num">${fmtMonto(proy, m)} de ${fmtMonto(r.presupuesto, m)}</span></div>
      ${barra(pctR, pct - pctR, clase(pct))}
      ${r.pendiente ? `<p class="small muted" style="margin:8px 0 0">Registrado ${fmtMonto(r.real, m)} + pendiente ${fmtMonto(r.pendiente, m)} (cuotas programadas que todavía no registraste).</p>` : ''}
      ${sinP ? `<p class="small muted" style="margin:8px 0 0">Gastos sin presupuesto asignado: ${fmtMonto(r.sinPresupuesto, m)}${r.sinPresupuestoPend ? ` + pendiente ${fmtMonto(r.sinPresupuestoPend, m)}` : ''}</p>` : ''}
      ${r.ingresosPend ? `<p class="small muted" style="margin:8px 0 0">Ingresos pendientes del mes: <span class="ing num">${fmtMonto(r.ingresosPend, m)}</span></p>` : ''}
      ${r.totalPend || r.ingresosPend ? `<div class="mt"><button class="lnk" data-act="cm-ir" data-v="pendientes">Ver los pendientes</button></div>` : ''}</div>
    <div class="row mb"><span class="muted small grow">Define cuánto planeas gastar por mes en cada concepto; se compara con lo registrado y con lo pendiente.</span><button class="btn pri" data-act="pre-nuevo">${ico('plus', 16)} Agregar</button></div>
    <div class="card lista" style="padding:4px 10px">${filas || '<div class="vacio">Aún no hay presupuestos. Agrega un concepto con su monto mensual.</div>'}</div>`;
  },
});

function abrirPres(conceptoId) {
  const p = conceptoId ? S.db.presupuestos.find(x => !x._d && x.conceptoId === conceptoId && (x.moneda || 'ARS') === mon()) : null;
  const usados = new Set(S.db.presupuestos.filter(x => !x._d && (x.moneda || 'ARS') === mon()).map(x => x.conceptoId));
  const sel = optsConceptos('G', conceptoId).replace(/<option value="([^"]+)"/g, (s, v) => (usados.has(v) && v !== conceptoId ? `<option value="${v}" disabled` : s));
  const cuerpo = `<form id="f-pre" data-form="pre" autocomplete="off"><input type="hidden" name="presId" value="${esc(p?.id || '')}">
    <label class="campo"><span>Concepto de gasto</span><select name="conceptoId" ${p ? 'disabled' : ''}>${sel}</select></label>
    ${campo({ label: `Monto mensual (${mon()})`, name: 'importe', valor: p ? String(p.importe).replace('.', ',') : '', attrs: 'inputmode="decimal" data-calc="monto" placeholder="0,00"' })}</form>`;
  hAct = hoja({ titulo: p ? 'Editar presupuesto' : 'Nuevo presupuesto', cuerpo, clase: 'chica',
    pie: `${p ? `<button class="btn peligro" data-act="pre-borrar" data-id="${esc(p.id)}">Quitar</button><button class="btn" data-act="pre-ver" data-id="${esc(p.conceptoId)}">Ver gastos</button>` : ''}<button class="btn pri" type="submit" form="f-pre">Guardar</button>` });
}
formularios({
  pre: async f => {
    const v = valores(f), txtImp = resolver(v.importe, 'monto'), importe = parseMonto(txtImp ?? ''), conceptoId = v.conceptoId || f.conceptoId.value;
    if (!conceptoId) return toast('Elige un concepto', 'err');
    if (txtImp === null) return toast('No se puede calcular el monto: revisa la cuenta', 'err');
    if (!(importe > 0)) return toast('Ingresa un monto mayor a cero', 'err');
    if (v.presId) modificar('presupuestos', v.presId, { importe }); else alta('presupuestos', { conceptoId, importe, moneda: mon() });
    toast('Guardado'); await hAct?.cerrar();
  },
});
acciones({
  'pre-mes': el => { ym = addMeses(ym, Number(el.dataset.d)); pintar(); },
  'pre-moneda': el => { moneda = el.dataset.v; pintar(); },
  'pre-nuevo': () => abrirPres(),
  'pre-editar': el => abrirPres(el.dataset.id),
  'pre-borrar': async el => { baja('presupuestos', el.dataset.id); toast('Presupuesto quitado'); await hAct?.cerrar(); },
  'pre-ver': async el => { await hAct?.cerrar(); const [y, m] = ym.split('-').map(Number); verMovimientos({ conceptoId: el.dataset.id, tipo: 'G', desde: `${ym}-01`, hasta: `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` }); },
});
void vivos; void porId; void confirmar; void cambios; void selectorCampo; void MONEDAS; void cmpCodigo;
