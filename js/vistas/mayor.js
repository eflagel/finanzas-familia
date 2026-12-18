// mayor.js (vista) — Mayor de cuentas, dentro de Reportes: se eligen las cuentas y se ve cada una con su saldo inicial,
// los movimientos del período con su debe, su haber y el saldo acumulado, y el saldo final. Los cálculos están en ../mayor.js.
import { S, guardarAjustes } from '../store.js';
import * as C from '../calc.js';
import { mayor, hojasDe, sumable, filasMayor, tituloMov, ACUMULA } from '../mayor.js';
import { esc, fmtNum, fmtMonto, fmtFecha, norm, cmpCodigo, r2 } from '../util.js';
import { pintar } from '../nav.js';
import { ico, hoja, acciones, cambios, infoBtn, avatar, opciones } from '../ui.js';
import { INFO_MAYOR } from '../textos.js';
import { TIPOS_CUENTA } from '../seed.js';

const MY = { ids: null, acumula: 'periodo', lim: 300 };   // cuentas elegidas, desde cuándo acumulan los gastos e ingresos, filas que se muestran por cuenta
const PASO = 300;
let hSel = null, tmp = new Set();

function cargar() {
  if (MY.ids) return;
  MY.ids = Array.isArray(S.aj.mayorIds) ? S.aj.mayorIds.filter(x => typeof x === 'string') : [];
  MY.acumula = ACUMULA.some(a => a[0] === S.aj.mayorAcum) ? S.aj.mayorAcum : 'periodo';
}
const guardar = () => guardarAjustes({ mayorIds: MY.ids, mayorAcum: MY.acumula }, true);   // se recuerda en este dispositivo

// Desde otras pantallas (el plan de cuentas): abre el Mayor con esa cuenta.
export function elegirCuentas(ids) { cargar(); MY.ids = hojasDe(C.indices(S.db), ids).map(c => c.id); MY.lim = PASO; guardar(); }

const neg = n => (n < 0 ? ' neg' : '');

function textoAcumula(desde) {
  if (MY.acumula === 'todo') return 'El saldo acumula desde el principio.';
  if (MY.acumula === 'anio') return `El saldo acumula desde el 01/01/${(desde || '').slice(0, 4) || 'del año'}.`;
  return desde ? `El saldo acumula desde el ${fmtFecha(desde)}.` : 'El saldo acumula desde el principio.';
}

function filaHtml(idx, f) {
  const m = f.m, contra = idx.cuentas.get(f.contraId)?.nombre || '(sin cuenta)';
  const cta = contra + (f.otro ? ` (${fmtMonto(f.otro.importe, f.otro.moneda)})` : '');
  const ben = idx.beneficiarios.get(m.beneficiarioId)?.nombre || '', prov = idx.proveedores.get(m.proveedorId)?.nombre || '';
  const mi = idx.miembros.get(C.miembroDe(idx, m));
  const extra = [prov, m.comprobante ? `Comp. ${m.comprobante}` : ''].filter(Boolean).map(esc).join(' · ');
  const monto = fmtNum(f.lado === 'D' ? f.debe : f.haber);
  return `<button class="my-fila" data-act="mv-editar" data-id="${esc(m.id)}"><span class="m-fecha">${fmtFecha(f.fecha)}</span>`
    + `<span class="m-mov"><b>${esc(tituloMov(idx, m))}</b>${m.conciliado ? ` <span class="ing" title="Conciliado">${ico('check', 13)}</span>` : ''}${mi ? ' ' + avatar(mi, true) : ''}${extra ? `<small class="m-extra">${extra}</small>` : ''}</span>`
    + `<span class="m-meta"><span class="m-cta">${esc(cta)}</span><span class="m-ben">${esc(ben)}</span></span>`
    + `<span class="m-debe num">${f.lado === 'D' ? monto : ''}</span><span class="m-haber num">${f.lado === 'H' ? monto : ''}</span>`
    + `<span class="m-saldo num${neg(f.saldo)}">${fmtNum(f.saldo)}</span></button>`;
}

function bloqueHtml(idx, b, desde, hasta) {
  const c = b.cuenta, rubro = c.padre ? idx.cuentas.get(c.padre) : null, fondo = C.esFondo(c);
  const kpi = (t, v) => `<div><span>${t}</span><b class="num${neg(v)}">${fmtMonto(v, b.moneda)}</b></div>`;
  const ini = `<div class="my-fila ini"><span class="m-fecha"></span><span class="m-mov"><b>Saldo inicial</b></span><span class="m-meta"><span class="m-cta">${desde ? `antes del ${fmtFecha(desde)}` : 'al empezar'}</span><span class="m-ben"></span></span>`
    + `<span class="m-debe"></span><span class="m-haber"></span><span class="m-saldo num${neg(b.inicial)}">${fmtNum(b.inicial)}</span></div>`;
  const fin = `<div class="my-fila fin"><span class="m-fecha"></span><span class="m-mov"><b>Saldo final</b></span><span class="m-meta"><span class="m-cta">${hasta ? `al ${fmtFecha(hasta)}` : 'a hoy'}</span><span class="m-ben"></span><span class="m-tot">Debe ${fmtNum(b.debe)} · Haber ${fmtNum(b.haber)}</span></span>`
    + `<span class="m-debe tot">${fmtNum(b.debe)}</span><span class="m-haber tot">${fmtNum(b.haber)}</span><span class="m-saldo num${neg(b.final)}">${fmtNum(b.final)}</span></div>`;
  const filas = b.filas.slice(0, MY.lim).map(f => filaHtml(idx, f)).join('');
  const mas = b.filas.length > MY.lim ? `<div class="center" style="padding:10px"><button class="btn chico" data-act="my-mas">Mostrar más (${b.filas.length - MY.lim} restantes)</button></div>` : '';
  const sin = b.filas.length ? '' : '<div class="small muted center" style="padding:12px">Sin movimientos en este período.</div>';
  return `<div class="card my-bloque"><div class="row" style="align-items:flex-start;margin-bottom:6px"><span class="grow"><h3 style="margin:0">${esc(c.codigo)} · ${esc(c.nombre)}</h3>
      <div class="small muted" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:2px"><span>${esc(TIPOS_CUENTA[c.tipo] || '')}${rubro && rubro.padre ? ` · ${esc(rubro.nombre)}` : ''}</span><span class="chip">${esc(b.moneda)}</span>${c.activo === false ? '<span class="chip">inactiva</span>' : ''}</div></span></div>
    <div class="my-kpis">${kpi('Saldo inicial', b.inicial)}${kpi('Debe', b.debe)}${kpi('Haber', b.haber)}${kpi('Saldo final', b.final)}</div>
    ${fondo ? '' : `<p class="small muted" style="margin:0 0 6px">${textoAcumula(desde)}</p>`}
    <div class="my-lista"><div class="my-cab"><span>Fecha</span><span>Movimiento</span><span>Cuenta</span><span>Beneficiario</span><span class="r">Debe</span><span class="r">Haber</span><span class="r">Saldo</span></div>
      ${ini}${filas}${sin}${mas}${fin}</div></div>`;
}

function resumenHtml(activos) {
  const monedas = new Set(activos.map(b => b.moneda)), una = monedas.size === 1;
  const filas = activos.map(b => `<tr><td>${esc(b.cuenta.nombre)}${una ? '' : ` <span class="chip">${esc(b.moneda)}</span>`}</td><td class="num${neg(b.inicial)}">${fmtNum(b.inicial)}</td><td class="num">${fmtNum(b.debe)}</td><td class="num">${fmtNum(b.haber)}</td><td class="num${neg(b.final)}"><b>${fmtNum(b.final)}</b></td></tr>`).join('');
  let total = '';
  if (sumable(activos)) {
    const s = k => activos.reduce((a, b) => r2(a + b[k]), 0);
    total = `<tr class="tot"><td>Total</td><td class="num${neg(s('inicial'))}">${fmtNum(s('inicial'))}</td><td class="num">${fmtNum(s('debe'))}</td><td class="num">${fmtNum(s('haber'))}</td><td class="num${neg(s('final'))}">${fmtNum(s('final'))}</td></tr>`;
  }
  return `<div class="card"><h3>Resumen${una ? ` (${esc([...monedas][0])})` : ''}</h3><div class="tabla-wrap"><table class="tabla my-res"><thead><tr><th>Cuenta</th><th>Saldo inicial</th><th>Debe</th><th>Haber</th><th>Saldo final</th></tr></thead><tbody>${filas}${total}</tbody></table></div></div>`;
}

// → { html, filas }: lo que se dibuja bajo los filtros de fecha de Reportes y lo que se exporta.
export function repMayor(idx, desde, hasta) {
  cargar();
  MY.ids = MY.ids.filter(id => { const c = idx.cuentas.get(id); return c && !c._d; });
  const sel = hojasDe(idx, MY.ids);
  const exportar = `<button class="btn chico" data-act="rp-exportar">${ico('descarga', 14)} Exportar a Excel</button>`;
  const titulo = `<div class="row mb"><h3 class="grow" style="margin:0">Mayor de cuentas ${infoBtn(INFO_MAYOR, 'Mayor de cuentas')}</h3>${sel.length ? exportar : ''}</div>`;
  if (!sel.length) {
    return { filas: null, html: `<div class="card">${titulo}<div class="vacio" style="padding:12px 6px">Elige las cuentas que quieres ver: fondos, tarjetas, ingresos o gastos. De cada una verás el saldo inicial, los movimientos con su debe y su haber, y el saldo final.
      <div class="row wrap mt" style="justify-content:center"><button class="btn pri" data-act="my-elegir">Elegir cuentas</button><button class="btn" data-act="my-fondos">Todos los fondos y tarjetas</button></div></div></div>` };
  }
  const MAX = 6;
  const chips = sel.slice(0, MAX).map(c => `<span class="chip on">${esc(c.nombre)}<button class="chip-x" data-act="my-quitar" data-id="${esc(c.id)}" aria-label="Quitar ${esc(c.nombre)}">${ico('x', 12)}</button></span>`).join('')
    + (sel.length > MAX ? `<span class="chip">+${sel.length - MAX} más</span>` : '');
  const acum = sel.some(c => !C.esFondo(c))
    ? `<label class="campo" style="margin:10px 0 0"><span>Gastos e ingresos: el saldo acumula…</span><select data-chg="my-acum">${opciones(ACUMULA.map(([v, t]) => ({ v, t })), MY.acumula)}</select></label>` : '';
  const cabecera = `<div class="card">${titulo}<div class="row wrap" style="gap:6px">${chips}</div>
    <div class="row wrap mt" style="gap:8px"><button class="btn chico suave" data-act="my-elegir">${ico('plus', 14)} Elegir cuentas</button><button class="btn chico" data-act="my-limpiar">Quitar todas</button></div>${acum}</div>`;

  const res = mayor(S.db, idx, { cuentas: MY.ids, desde, hasta, acumula: MY.acumula });
  if (res.error) return { filas: null, html: `${cabecera}<div class="aviso err"><span>${ico('alerta', 20)}</span><div class="grow">La fecha <b>Desde</b> es posterior a la fecha <b>Hasta</b>. Corrígelas para ver el Mayor.</div></div>` };
  const activos = res.bloques.filter(b => !b.vacio);
  const sinNada = [...new Set([...res.bloques.filter(b => b.vacio).map(b => b.cuenta.nombre), ...res.sinBloque.map(c => c.nombre)])];
  const nota = sinNada.length ? `<p class="small muted" style="margin:0 0 12px">Sin movimientos ni saldo en el período: ${sinNada.map(esc).join(', ')}.</p>` : '';
  if (!activos.length) return { filas: null, html: `${cabecera}<div class="card vacio">Las cuentas elegidas no tienen movimientos ni saldo en este período.${sinNada.length ? `<br><span class="small">${sinNada.map(esc).join(', ')}</span>` : ''}</div>` };
  return {
    filas: filasMayor(idx, res),
    html: `${cabecera}${activos.length > 1 ? resumenHtml(activos) : ''}${activos.map(b => bloqueHtml(idx, b, desde, hasta)).join('')}${nota}
      <p class="small muted" style="margin:0">Solo cuentan los movimientos registrados: las cuotas pendientes no figuran hasta que se registran. Toca un movimiento para verlo o corregirlo. <a class="lnk" href="GUIA.html#el-mayor-de-cuentas" target="_blank" rel="noopener">${ico('ayuda', 15)} Cómo funciona</a></p>`,
  };
}

// ---------- Elegir cuentas ----------
function arbol() {
  const hijos = new Map();
  for (const c of S.db.cuentas) { if (c._d) continue; const k = c.padre || ''; if (!hijos.has(k)) hijos.set(k, []); hijos.get(k).push(c); }
  for (const l of hijos.values()) l.sort((a, b) => cmpCodigo(a.codigo, b.codigo));
  const conHojas = c => c.imputable || (hijos.get(c.id) || []).some(conHojas);
  const nodo = c => {
    if (!conHojas(c)) return '';
    const txt = `${c.codigo} · ${c.nombre}`;
    if (c.imputable) {
      return `<label class="chk my-h" data-q="${esc(norm(txt))}"><input type="checkbox" data-chg="my-cta" value="${esc(c.id)}"${tmp.has(c.id) ? ' checked' : ''}><span class="grow">${esc(txt)}</span>`
        + `${C.esFondo(c) ? `<span class="chip">${esc(c.moneda || 'ARS')}</span>` : ''}${c.activo === false ? '<span class="chip">inactiva</span>' : ''}</label>`;
    }
    return `<div class="my-grp"><label class="chk my-g"><input type="checkbox" data-chg="my-grupo"><b class="grow">${esc(txt)}</b></label><div class="my-sub">${(hijos.get(c.id) || []).map(nodo).join('')}</div></div>`;
  };
  return (hijos.get('') || []).map(nodo).join('');
}
// Los rubros se marcan solos cuando están marcadas todas las cuentas de adentro (o a medias si solo algunas).
function refrescar() {
  if (!hSel) return;
  hSel.el.querySelectorAll('.my-grp').forEach(g => {
    const hs = [...g.querySelectorAll('input[data-chg=my-cta]')], on = hs.filter(i => i.checked).length, cb = g.querySelector(':scope > label > input');
    cb.checked = on > 0 && on === hs.length; cb.indeterminate = on > 0 && on < hs.length;
  });
  const n = hSel.$('#my-n'); if (n) n.textContent = String(tmp.size);
}
function filtrar(q) {
  const t = norm(q);
  hSel.el.querySelectorAll('label.my-h').forEach(l => { l.hidden = !!t && !l.dataset.q.includes(t); });
  hSel.el.querySelectorAll('.my-grp').forEach(g => { g.hidden = !g.querySelector('label.my-h:not([hidden])'); });
}
function abrirSelector() {
  cargar();
  tmp = new Set(hojasDe(C.indices(S.db), MY.ids).map(c => c.id));
  hSel = hoja({
    titulo: 'Elegir cuentas',
    cuerpo: `<div class="my-pick"><input id="my-q" type="search" placeholder="Buscar cuenta…" autocomplete="off"><p class="small muted" style="margin:6px 0 4px">Marca cuentas sueltas o un rubro entero.</p>${arbol()}</div>`,
    pie: '<button class="btn" data-act="my-sel-ninguna">Quitar todas</button><button class="btn pri" data-act="my-aplicar"><span>Ver el Mayor (<span id="my-n">0</span>)</span></button>',
    onCerrar: () => { hSel = null; },
  });
  hSel.$('#my-q').addEventListener('input', e => filtrar(e.target.value));
  refrescar();
}

cambios({
  'my-cta': el => { if (el.checked) tmp.add(el.value); else tmp.delete(el.value); refrescar(); },
  'my-grupo': el => {
    el.closest('.my-grp').querySelectorAll('input[data-chg=my-cta]').forEach(i => {
      if (i.closest('label').hidden) return;                       // lo que oculta la búsqueda no se toca
      i.checked = el.checked; if (el.checked) tmp.add(i.value); else tmp.delete(i.value);
    });
    refrescar();
  },
  'my-acum': el => { MY.acumula = el.value; guardar(); pintar(); },
});
acciones({
  'my-elegir': () => abrirSelector(),
  'my-fondos': () => { MY.ids = S.db.cuentas.filter(c => !c._d && C.esFondo(c) && c.imputable && c.activo !== false).map(c => c.id); MY.lim = PASO; guardar(); pintar(); },
  'my-quitar': el => { MY.ids = MY.ids.filter(id => id !== el.dataset.id); guardar(); pintar(); },
  'my-limpiar': () => { MY.ids = []; guardar(); pintar(); },
  'my-mas': () => { MY.lim += PASO; pintar(); },
  'my-sel-ninguna': () => { tmp.clear(); hSel?.el.querySelectorAll('input[data-chg=my-cta]').forEach(i => { i.checked = false; }); refrescar(); },
  'my-aplicar': async () => { MY.ids = [...tmp]; MY.lim = PASO; guardar(); await hSel?.cerrar(); pintar(); },
});
