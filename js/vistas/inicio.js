// inicio.js — panel principal: resumen del mes, saldos, gráficos, últimos movimientos y presupuesto.
import { S, config, guardarAjustes } from '../store.js';
import * as C from '../calc.js';
import { hoy, mesDe, primerDia, ultimoDia, addMeses, mesesEntre, fmtMonto, fmtMes, fmtMesLargo, esc, cmpCodigo, fmtPct, difDias } from '../util.js';
import { registrar, ir, pintar } from '../nav.js';
import { ico, acciones, cambios, toast, opciones } from '../ui.js';
import { torta, leyenda, barras, COL_ING, COL_GAS } from '../graficos.js';
import { verMovimientos, filaMovimiento } from './movimientos.js';
import { abiertos, idMov } from '../pendientes.js';
import { filaPendiente } from './pendientes.js';
import { verPresupuesto } from './presupuesto.js';

const hay = () => S.db.movimientos.some(m => !m._d);

// Mes que muestra Inicio: null = el mes en curso (acompaña al reloj); si no, el mes que la persona eligió («AAAA-MM»).
let sel = null;
const mesVista = () => { const act = mesDe(hoy()); return sel && sel < act ? sel : act; };
const capital = s => s.charAt(0).toUpperCase() + s.slice(1);
const nomMes = ym => fmtMesLargo(ym).split(' ')[0];   // «diciembre»

// Encabezado del resumen: flechas, nombre del mes (al tocarlo se elige otro) y el período que se está sumando.
function encabezadoMes(doc, ym, act, mon) {
  const min = C.primerMes(doc) || act, lista = mesesEntre(min < ym ? min : ym, act).reverse();
  return `<div class="mes-nav cen"><button class="icono" data-act="ini-mes" data-d="-1" aria-label="Mes anterior"${ym <= min ? ' disabled' : ''}>${ico('izq')}</button>
    <label class="mes-pick"><b>${esc(capital(fmtMesLargo(ym)))}</b>${ico('abajo', 16)}<select data-chg="ini-mes-sel" aria-label="Elegir mes">${opciones(lista.map(x => ({ v: x, t: capital(fmtMesLargo(x)) })), ym)}</select></label>
    <button class="icono" data-act="ini-mes" data-d="1" aria-label="Mes siguiente"${ym >= act ? ' disabled' : ''}>${ico('der')}</button></div>
    <div class="mes-sub small muted"><div>${ym === act ? '<span class="chip">Mes en curso</span> ' : ''}Del 1 al ${Number(ultimoDia(ym).slice(8))} de ${esc(nomMes(ym))}${ym === act ? '' : ` · <button class="lnk" data-act="ini-mes-hoy">Ir a ${esc(nomMes(act))}</button>`}</div>
      <div>Ingresos y gastos registrados en ${esc(mon)}, sin transferencias</div></div>`;
}

registrar('inicio', {
  titulo: () => config().hogar || 'Inicio', tab: 'inicio',
  render() {
    const doc = S.db, idx = C.indices(doc), mon = config().monedaBase || 'ARS', act = mesDe(hoy()), ym = mesVista();
    const mes = C.filtrarMov(doc, idx, { desde: primerDia(ym), hasta: ultimoDia(ym) });
    const tot = C.totales(idx, mes, mon), sal = C.saldos(doc, idx);
    const fondos = doc.cuentas.filter(c => !c._d && C.esFondo(c) && c.imputable && c.activo !== false).sort((a, b) => cmpCodigo(a.codigo, b.codigo));
    const monedas = [...new Set(fondos.map(c => c.moneda))].sort((a, b) => (a === mon ? -1 : b === mon ? 1 : a.localeCompare(b)));

    let banners = '';
    if (!S.aj.ref && !(S.aj.noNube > Date.now())) banners += `<div class="aviso info">${ico('nube', 20)}<div class="grow"><b>Tus datos están solo en este dispositivo.</b><br>Conecta OneDrive para compartirlos con tu familia y tener copia de seguridad.<div class="row mt"><button class="btn chico pri" data-act="ir" data-v="ajustes">Configurar OneDrive</button><button class="btn chico" data-act="ini-luego-nube">Más tarde</button></div></div></div>`;
    if (S.instalar && !(S.aj.noInstalar > Date.now())) banners += `<div class="aviso info">${ico('descarga', 20)}<div class="grow"><b>Instala la app</b> en este dispositivo para abrirla como cualquier otra.<div class="row mt"><button class="btn chico pri" data-act="instalar">Instalar</button><button class="btn chico" data-act="ini-luego-inst">Ahora no</button></div></div></div>`;

    const kpis = encabezadoMes(doc, ym, act, mon) + `<div class="grid g3 mb"><div class="kpi"><span>Ingresos</span><b class="ing num">${fmtMonto(tot.ingresos, mon)}</b></div>
      <div class="kpi"><span>Gastos</span><b class="gas num">${fmtMonto(tot.gastos, mon)}</b></div>
      <div class="kpi"><span>Resultado</span><b class="num ${tot.neto < 0 ? 'neg' : 'ing'}">${fmtMonto(tot.neto, mon)}</b></div></div>`;

    const saldos = monedas.map(m => {
      const lst = fondos.filter(c => c.moneda === m), total = lst.reduce((s, c) => s + (sal.get(c.id) || 0), 0);
      return `<div class="card"><div class="row"><h3 class="grow" style="margin:0">Saldos en ${m}</h3><b class="num ${total < 0 ? 'neg' : ''}">${fmtMonto(total, m)}</b></div>
        <div class="lista mt">${lst.map(c => `<button class="fila" style="padding:8px 4px" data-act="ini-cuenta" data-id="${esc(c.id)}"><span class="grow">${esc(c.nombre)}${c.tipo === 'P' ? ' <span class="chip">deuda</span>' : ''}</span><span class="imp ${(sal.get(c.id) || 0) < 0 ? 'neg' : ''}">${fmtMonto(sal.get(c.id) || 0, m)}</span></button>`).join('')}</div></div>`;
    }).join('');

    const rec = C.filtrarMov(doc, idx, {}).slice(0, 6);
    const ultimos = `<div class="card"><div class="row"><h3 class="grow" style="margin:0">Últimos movimientos</h3><button class="lnk" data-act="ir" data-v="movimientos">Ver todos</button></div>
      <div class="lista mt">${rec.map(m => filaMovimiento(m, idx)).join('') || '<div class="vacio">Todavía no hay movimientos.<br><button class="btn suave mt" data-act="nuevo-mov">Registrar el primero</button></div>'}</div></div>`;

    const pr = C.presupuestoVsReal(doc, idx, ym, mon);
    const proy = pr.real + pr.pendiente, pct = pr.presupuesto ? (proy / pr.presupuesto) * 100 : 0;
    const presup = pr.filas.length ? `<div class="card"><div class="row"><h3 class="grow" style="margin:0">Presupuesto de ${fmtMesLargo(ym)}</h3><button class="lnk" data-act="ini-presup">Ver</button></div>
      <div class="row mt small"><span class="grow">${fmtMonto(proy, mon)} de ${fmtMonto(pr.presupuesto, mon)}</span><b>${fmtPct(pct)}</b></div>
      <div class="barra mt"><i class="${pct > 100 ? 'mal' : pct >= 80 ? 'med' : ''}" style="width:${Math.min(100, pct)}%"></i></div>
      ${pr.pendiente ? `<div class="small muted mt">Incluye ${fmtMonto(pr.pendiente, mon)} pendientes de registrar.</div>` : ''}
      ${pr.filas.filter(f => f.pctProy >= 80).sort((a, b) => b.pctProy - a.pctProy).slice(0, 3).map(f => `<div class="small mt ${f.pctProy > 100 ? 'neg' : 'muted'}">${f.pctProy > 100 ? 'Excedido' : 'Cerca del límite'}: ${esc(f.nombre)} (${fmtPct(f.pctProy)})</div>`).join('')}</div>` : '';

    // Pendientes: lo vencido y lo que vence en los próximos 7 días.
    const h = hoy(), prox = abiertos(doc).filter(p => difDias(p.fecha, h) <= 7);
    const pend = prox.length ? `<div class="card"><div class="row"><h3 class="grow" style="margin:0">Pendientes cercanos</h3><button class="lnk" data-act="ir" data-v="pendientes">Ver todos</button></div>
      <div class="lista mt">${prox.slice(0, 4).map(p => filaPendiente(p, idx, h)).join('')}</div>${prox.length > 4 ? `<div class="small muted mt">y ${prox.length - 4} más…</div>` : ''}</div>` : '';

    // Débitos directos que la app registró sola: se avisa hasta que la persona lo vea.
    const solos = (S.aj.avisoAuto?.ids || []).map(id => doc.movimientos.find(m => m.id === idMov(id) && !m._d)).filter(Boolean);
    if (solos.length) banners += `<div class="aviso info">${ico('reloj', 20)}<div class="grow"><b>Se ${solos.length === 1 ? 'registró solo 1 débito directo' : `registraron solos ${solos.length} débitos directos`}:</b><br>${solos.slice(0, 4).map(m => `${esc(m.detalle || idx.cuentas.get(m.conceptoId)?.nombre || (m.tipo === 'T' ? 'Transferencia' : 'Débito'))} · ${fmtMonto(m.importe, C.monedaMov(idx, m))}`).join('<br>')}${solos.length > 4 ? `<br>y ${solos.length - 4} más` : ''}
      <div class="row mt"><button class="btn chico" data-act="ini-auto-ok">Entendido</button><button class="btn chico suave" data-act="ir" data-v="movimientos">Ver movimientos</button></div></div></div>`;

    const graficos = hay() ? `<div class="grid g2d">
      <div class="card"><h3>Gastos de ${fmtMesLargo(ym)} por rubro</h3>${tot.gastos ? '<div class="graf"><canvas id="g-rubros"></canvas></div><div id="g-leyenda"></div>' : '<div class="vacio">Sin gastos este mes.</div>'}</div>
      <div class="card"><h3>Ingresos y gastos (últimos 6 meses)</h3><div class="graf"><canvas id="g-meses"></canvas></div></div></div>` : '';

    return banners + kpis + pend + `<div class="grid g2d"><div>${saldos}</div><div>${presup}${ultimos}</div></div>` + graficos;
  },
  montar() {
    const doc = S.db, idx = C.indices(doc), mon = config().monedaBase || 'ARS', ym = mesVista();
    if (!hay()) return;
    const mes = C.filtrarMov(doc, idx, { desde: primerDia(ym), hasta: ultimoDia(ym) });
    const ag = C.agrupar(idx, mes, { medida: 'G', dim: 'rubro', moneda: mon });
    if (ag.filas.length && document.getElementById('g-rubros')) {
      const top = torta('g-rubros', ag.filas, mon, 7);
      document.getElementById('g-leyenda').innerHTML = leyenda(top, mon);
    }
    const meses = mesesEntre(addMeses(ym, -5), ym);
    const r = C.resumenMeses(idx, C.filtrarMov(doc, idx, { desde: primerDia(meses[0]), hasta: ultimoDia(ym) }), mon, meses);
    barras('g-meses', meses.map(fmtMes), [{ label: 'Ingresos', data: r.map(x => x.ingresos), color: COL_ING }, { label: 'Gastos', data: r.map(x => x.gastos), color: COL_GAS }], mon);
  },
});

acciones({
  ir: el => ir(el.dataset.v),
  'ini-mes': el => {
    const d = Number(el.dataset.d), act = mesDe(hoy()), n = addMeses(mesVista(), d), min = C.primerMes(S.db);
    if (n > act || (d < 0 && min && n < min)) return;
    sel = n >= act ? null : n; pintar();
  },
  'ini-mes-hoy': () => { sel = null; pintar(); },
  'ini-presup': () => verPresupuesto(mesVista()),
  'ini-cuenta': el => verMovimientos({ cuentaId: el.dataset.id }),
  'ini-luego-nube': () => { guardarAjustes({ noNube: Date.now() + 7 * 864e5 }); toast('Te lo recordaré en una semana'); },
  'ini-luego-inst': () => guardarAjustes({ noInstalar: Date.now() + 14 * 864e5 }),
  'ini-auto-ok': () => guardarAjustes({ avisoAuto: null }),
});

cambios({
  'ini-mes-sel': el => {
    if (!/^\d{4}-\d{2}$/.test(el.value)) return;
    sel = el.value >= mesDe(hoy()) ? null : el.value; pintar();
  },
});
