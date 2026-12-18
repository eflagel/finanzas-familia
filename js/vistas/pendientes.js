// pendientes.js (vista) — movimientos programados que todavía no se registraron.
// No tocan ningún saldo: solo se ven acá, en el aviso de débitos, en Inicio y en el Presupuesto. Al registrar una cuota
// se crea el movimiento real (y recién ahí cambia el saldo de la cuenta).
import { S, porId, bajaPendientes, recuperarPendientes, yaRegistrada } from '../store.js';
import * as C from '../calc.js';
import { hoy, mesDe, difDias, fmtMonto, fmtFecha, fmtMesLargo, fmtDiaLargo, esc, stamp } from '../util.js';
import { registrar, ir, pintar } from '../nav.js';
import { ico, avatar, hoja, acciones, confirmar, toast, descargar } from '../ui.js';
import { abrirFormMov } from './formmov.js';
import { abiertos, desdeAqui, estadoSerie, etiquetaCuota, textoSerie } from '../pendientes.js';
import { csvPendientes } from '../exportar.js';

const FP = { tipo: '', cuando: '' };
let limite = 60;
const TIPOS = [['', 'Todos'], ['G', 'Gastos'], ['I', 'Ingresos'], ['T', 'Transferencias']];
const CUANDO = [['', 'Todo'], ['v', 'Vencidos'], ['30', '30 días'], ['90', '3 meses']];

// ---------- Selector «Registrados | Pendientes» (se muestra arriba en las dos pantallas) ----------
export function conmutador(actual) {
  const h = hoy(), ab = abiertos(S.db), venc = ab.filter(p => p.fecha < h).length;
  return `<div class="conmuta"><button class="${actual === 'movimientos' ? 'on' : ''}" data-act="cm-ir" data-v="movimientos">Registrados</button>
    <button class="${actual === 'pendientes' ? 'on' : ''}" data-act="cm-ir" data-v="pendientes">Pendientes${ab.length ? ` <span class="chip ${venc ? 'err' : ''}">${ab.length}</span>` : ''}</button></div>`;
}

// ---------- Una cuota como fila (la usan esta pantalla, el aviso de débitos y Inicio) ----------
function cuando(p, h) {
  const n = difDias(p.fecha, h);
  if (n === 0) return { t: 'Vence hoy', clase: 'warn' };
  if (n < 0) return { t: n === -1 ? 'Venció ayer' : `Venció hace ${-n} días`, clase: 'err' };
  if (n === 1) return { t: 'Mañana', clase: '' };
  if (n <= 7) return { t: `En ${n} días`, clase: '' };
  return null;
}
export function datosFila(p, idx) {
  const c = idx.cuentas.get(p.conceptoId), f = idx.cuentas.get(p.cuentaId), d = idx.cuentas.get(p.destinoId);
  const prov = idx.proveedores.get(p.proveedorId), ben = idx.beneficiarios.get(p.beneficiarioId), mi = idx.miembros.get(C.miembroDe(idx, p));
  const tit = p.detalle || (p.tipo === 'T' ? 'Transferencia' : c?.nombre || '(sin concepto)');
  const sub = [];
  if (p.tipo === 'T') sub.push(`${esc(f?.nombre || '?')} → ${esc(d?.nombre || '?')}`);
  else { if (p.detalle && c) sub.push(esc(c.nombre)); sub.push(esc(f?.nombre || '?')); }
  if (prov) sub.push(esc(prov.nombre)); if (ben) sub.push('➜ ' + esc(ben.nombre));
  const signo = p.tipo === 'I' ? '+' : p.tipo === 'G' ? '-' : '';
  let imp = `${signo}${fmtMonto(p.importe, f?.moneda)}`;
  if (p.tipo === 'T' && d && d.moneda !== f?.moneda) imp += `<div class="small muted">→ ${fmtMonto(p.importeDestino, d.moneda)}</div>`;
  return { tit, sub, imp, cls: p.tipo === 'I' ? 'ing' : p.tipo === 'G' ? 'gas' : 'tra', ic: p.tipo === 'G' ? 'gasto' : p.tipo === 'I' ? 'ingreso' : 'transf', mi };
}
// act: acción del clic; sin act la fila es un bloque (para poner botones debajo, como en el aviso de débitos).
export function filaPendiente(p, idx, h = hoy(), act = 'pe-abrir') {
  const x = datosFila(p, idx), w = cuando(p, h), q = etiquetaCuota(p), chips = [];
  if (w) chips.push(`<span class="chip ${w.clase}">${w.t}</span>`);
  if (p.debito) chips.push(`<span class="chip" title="${p.auto ? 'Se registra solo al llegar la fecha' : 'Al llegar la fecha te avisamos para que lo confirmes'}">${ico('reloj', 12)} Débito${p.auto ? ' automático' : ' directo'}</span>`);
  const cuerpo = `<span class="tipoic ${p.tipo}">${ico(x.ic, 18)}</span>
    <span class="grow"><div class="tit">${esc(x.tit)}</div>
      <div class="sub"><span><b>${fmtDiaLargo(p.fecha)}</b>${q ? ` · cuota ${q}` : ''} · ${x.sub.join(' · ')}</span>${x.mi ? avatar(x.mi, true) : ''}</div>${chips.length ? `<div class="sub chips">${chips.join('')}</div>` : ''}</span>
    <span class="imp ${x.cls}">${x.imp}</span>`;
  return act ? `<button class="fila" data-act="${act}" data-id="${esc(p.id)}">${cuerpo}</button>` : `<div class="fila sin-clic">${cuerpo}</div>`;
}

// ---------- Lista ----------
function filtradas() {
  const h = hoy();
  return abiertos(S.db).filter(p => {
    if (FP.tipo && p.tipo !== FP.tipo) return false;
    if (FP.cuando === 'v') return p.fecha < h;
    if (FP.cuando === '30') return difDias(p.fecha, h) <= 30;          // incluye lo vencido: es lo que primero hay que atender
    if (FP.cuando === '90') return difDias(p.fecha, h) <= 92;
    return true;
  });
}
function grupos(lista, h) {
  const out = [], venc = lista.filter(p => p.fecha < h);
  if (venc.length) out.push({ clave: 'v', titulo: 'Vencidos', items: venc, venc: true });
  for (const p of lista.filter(x => x.fecha >= h)) {
    let g = out[out.length - 1];
    const ym = mesDe(p.fecha);
    if (!g || g.clave !== ym) { g = { clave: ym, titulo: fmtMesLargo(ym), items: [] }; out.push(g); }
    g.items.push(p);
  }
  return out;
}
const lineaTotales = (tot, sep = ' · ') => Object.entries(tot).map(([mo, t]) => [t.G ? `Gastos ${fmtMonto(t.G, mo)}` : '', t.I ? `Ingresos ${fmtMonto(t.I, mo)}` : ''].filter(Boolean).join(sep)).filter(Boolean).join(' · ');

function resumen(idx, lista, h) {
  const tot = C.totalesPendientes(idx, lista), venc = lista.filter(p => p.fecha < h).length;
  const filas = Object.entries(tot).map(([mo, t]) => `<div class="row wrap mt" style="justify-content:space-between;gap:4px 14px"><b>${mo}</b>${t.I ? `<span class="ing num">Ingresos ${fmtMonto(t.I, mo)}</span>` : ''}${t.G ? `<span class="gas num">Gastos ${fmtMonto(t.G, mo)}</span>` : ''}${t.T ? `<span class="tra num">Transferencias ${fmtMonto(t.T, mo)}</span>` : ''}</div>`).join('');
  return `<div class="card"><div class="row wrap" style="justify-content:space-between"><b>${lista.length} pendiente${lista.length === 1 ? '' : 's'}</b>${venc ? `<span class="chip err">${venc} vencido${venc === 1 ? '' : 's'}</span>` : ''}</div>${filas}
    <div class="small muted mt">No modifican ningún saldo hasta que los registres. Sí cuentan en el Presupuesto.</div></div>`;
}

function lista() {
  const idx = C.indices(S.db), h = hoy(), todas = abiertos(S.db), ls = filtradas();
  if (!todas.length) return `<div class="vacio">No hay movimientos pendientes.<br>Programa un alquiler, un seguro o un sueldo en cuotas y quedará aquí, sin tocar tus saldos y sumando al Presupuesto.<br><button class="btn suave mt" data-act="pe-programar">${ico('plus', 16)} Programar cuotas</button></div>`;
  if (!ls.length) return `<div class="vacio">No hay pendientes con este filtro.</div>`;
  let html = '', n = 0;
  for (const g of grupos(ls, h)) {
    if (n >= limite) break;
    const tot = lineaTotales(C.totalesPendientes(idx, g.items));
    html += `<div class="dia${g.venc ? ' venc' : ''}"><span>${esc(g.titulo)}</span><span class="muted" style="text-transform:none;font-weight:600;text-align:right">${esc(tot)}</span></div>`;
    for (const p of g.items) { if (n++ >= limite) break; html += filaPendiente(p, idx, h); }
  }
  if (ls.length > limite) html += `<div class="center mt"><button class="btn" data-act="pe-mas">Mostrar más (${ls.length - limite} restantes)</button></div>`;
  return resumen(idx, ls, h) + `<div class="card lista" style="padding:4px 10px">${html}</div>`;
}

registrar('pendientes', {
  titulo: 'Pendientes', tab: 'movimientos',
  render() {
    const t = TIPOS.map(([v, x]) => `<button class="${FP.tipo === v ? 'on' : ''}" data-act="pe-tipo" data-v="${v}">${x}</button>`).join('');
    const w = CUANDO.map(([v, x]) => `<button class="${FP.cuando === v ? 'on' : ''}" data-act="pe-cuando" data-v="${v}">${x}</button>`).join('');
    return `${conmutador('pendientes')}<div class="pills">${t}</div><div class="pills">${w}</div>
      <div class="row wrap mb"><button class="btn suave" data-act="pe-programar">${ico('plus', 16)} Programar cuotas</button><button class="btn" data-act="pe-csv" aria-label="Exportar a Excel" title="Exportar a Excel (CSV)">${ico('descarga', 18)}</button>
      <a class="lnk" href="GUIA.html#cuotas-y-movimientos-pendientes" target="_blank" rel="noopener">${ico('ayuda', 15)} Cómo funciona</a></div>
      <div id="pe-lista">${lista()}</div>`;
  },
});

// ---------- Detalle de una cuota ----------
let hDet = null;
function cuerpoDetalle(p, idx) {
  const c = idx.cuentas.get(p.conceptoId), f = idx.cuentas.get(p.cuentaId), d = idx.cuentas.get(p.destinoId);
  const prov = idx.proveedores.get(p.proveedorId), ben = idx.beneficiarios.get(p.beneficiarioId);
  const es = estadoSerie(S.db, p.serie), h = hoy(), w = cuando(p, h);
  const kv = (a, b) => (b || b === 0 ? `<div class="kv"><span>${a}</span><span>${b}</span></div>` : '');
  const TIPO = { G: 'Gasto', I: 'Ingreso', T: 'Transferencia' };
  const imp = fmtMonto(p.importe, f?.moneda) + (p.tipo === 'T' && d && d.moneda !== f?.moneda ? ` → ${fmtMonto(p.importeDestino, d.moneda)}` : '');
  const serie = (p.total || 1) > 1 ? `cuota ${p.nro} de ${p.total} · ${esc(textoSerie(p))}${es.total ? ` · quedan ${es.abiertas}` : ''}` : '';
  const deb = p.debito ? (p.auto ? 'Sí · se registra solo al llegar la fecha' : 'Sí · al llegar la fecha se te avisa para confirmarlo') : '';
  const sig = desdeAqui(S.db, p).length - 1;
  return `${yaRegistrada(p.id) ? '<div class="nota-cuota">Esta cuota ya se registró: está en Movimientos.</div>' : ''}
    ${kv('Fecha', `${fmtDiaLargo(p.fecha)} · ${fmtFecha(p.fecha)}${w ? ` <span class="chip ${w.clase}">${w.t}</span>` : ''}`)}
    ${kv('Tipo', TIPO[p.tipo])}${kv('Importe', `<b class="num">${imp}</b>`)}${kv(p.tipo === 'G' ? 'Pagado desde' : p.tipo === 'I' ? 'Depositado en' : 'Desde', esc(f?.nombre || '?'))}${kv('Hacia', p.tipo === 'T' ? esc(d?.nombre || '?') : '')}
    ${kv('Concepto', c ? esc(c.nombre) : '')}${kv('Detalle', esc(p.detalle || ''))}${kv('Proveedor', prov ? esc(prov.nombre) : '')}${kv('Beneficiario', ben ? esc(ben.nombre) : '')}
    ${kv('Miembro', esc(C.nombreMiembro(idx, C.miembroDe(idx, p))))}${kv('Serie', serie)}${kv('Débito directo', deb)}${kv('Notas', esc(p.notas || ''))}
    <div class="row wrap mt" style="gap:8px"><button class="btn chico peligro" data-act="pe-quitar" data-id="${esc(p.id)}">Eliminar esta cuota</button>
      ${sig > 0 ? `<button class="btn chico peligro" data-act="pe-quitar-sig" data-id="${esc(p.id)}">Eliminar esta y las ${sig} siguientes</button>` : ''}</div>`;
}
function abrirDetalle(id) {
  const p = porId('pendientes', id); if (!p || p._d) return toast('Esta cuota ya no existe', 'err');
  const idx = C.indices(S.db), reg = yaRegistrada(id);
  hDet = hoja({
    titulo: (p.total || 1) > 1 ? `Pendiente · cuota ${etiquetaCuota(p)}` : 'Pendiente', cuerpo: cuerpoDetalle(p, idx),
    pie: reg ? '' : `<button class="btn" data-act="pe-editar" data-id="${esc(id)}">Editar</button><button class="btn pri" data-act="pe-registrar" data-id="${esc(id)}">Registrar</button>`,
    onCerrar: () => { hDet = null; },
  });
}

const quitar = async (ids, texto, titulo) => {
  if (!await confirmar({ titulo, texto, ok: 'Eliminar', peligro: true })) return;
  bajaPendientes(ids); await hDet?.cerrar();
  toast(ids.length === 1 ? 'Cuota eliminada' : `${ids.length} cuotas eliminadas`, { accion: 'Deshacer', fn: () => recuperarPendientes(ids), ms: 6000 });
};

acciones({
  'cm-ir': el => ir(el.dataset.v),
  'pe-abrir': el => abrirDetalle(el.dataset.id),
  'pe-registrar': async el => { const p = porId('pendientes', el.dataset.id); if (!p) return; await hDet?.cerrar(); abrirFormMov({ pend: p, accion: 'registrar', tipo: p.tipo }); },
  'pe-editar': async el => { const p = porId('pendientes', el.dataset.id); if (!p) return; await hDet?.cerrar(); abrirFormMov({ pend: p, accion: 'editar', tipo: p.tipo }); },
  'pe-quitar': el => { const p = porId('pendientes', el.dataset.id); if (p) quitar([p.id], `Se elimina solo la cuota del ${fmtFecha(p.fecha)}. No afecta ningún saldo.`, 'Eliminar cuota'); },
  'pe-quitar-sig': el => {
    const p = porId('pendientes', el.dataset.id); if (!p) return;
    const ids = desdeAqui(S.db, p).map(x => x.id);
    quitar(ids, `Se eliminan esta cuota (${fmtFecha(p.fecha)}) y las ${ids.length - 1} siguientes que todavía no se registraron. Las ya registradas no se tocan.`, 'Eliminar cuotas');
  },
  'pe-programar': () => abrirFormMov({ cuotas: true }),
  'pe-tipo': el => { FP.tipo = el.dataset.v; limite = 60; pintar(); },
  'pe-cuando': el => { FP.cuando = el.dataset.v; limite = 60; pintar(); },
  'pe-mas': () => { limite += 120; pintar(); },
  'pe-csv': () => {
    const ls = filtradas(); if (!ls.length) return toast('No hay pendientes para exportar', 'err');
    descargar(`pendientes-${stamp()}.csv`, csvPendientes(S.db, ls), 'text/csv;charset=utf-8'); toast(`${ls.length} pendientes exportados`);
  },
});
