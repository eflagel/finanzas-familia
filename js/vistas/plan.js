// plan.js — plan de cuentas: fondos, tarjetas, rubros de ingresos y de gastos (con sus conceptos).
import { S, vivos, porId, alta, modificar, baja, usoDe, siguienteCodigo } from '../store.js';
import * as C from '../calc.js';
import { esc, cmpCodigo, fmtMonto, parseMonto, MONEDAS, stamp, norm } from '../util.js';
import { registrar, pintar } from '../nav.js';
import { ico, hoja, confirmar, toast, acciones, formularios, cambios, valores, campo, selectorCampo, descargar, opciones, avatar, colorMiembro } from '../ui.js';
import { csvPlan } from '../exportar.js';

let inactivas = false, hAct = null;
const TITULO = { A: 'Fondos (efectivo, bancos, billeteras)', P: 'Tarjetas y deudas', I: 'Ingresos', G: 'Egresos y gastos' };
const COLOR = { A: 'tra', P: 'neg', I: 'ing', G: 'gas' };

function arbol() {
  const idx = C.indices(S.db), sal = C.saldos(S.db, idx), hijos = new Map();
  for (const c of S.db.cuentas) { if (c._d || (!inactivas && c.activo === false)) continue; const k = c.padre || ''; if (!hijos.has(k)) hijos.set(k, []); hijos.get(k).push(c); }
  for (const l of hijos.values()) l.sort((a, b) => cmpCodigo(a.codigo, b.codigo));
  // El dueño y el plazo marcados en un rubro valen para lo que hay adentro (salvo que la cuenta tenga el suyo).
  const nodo = (c, nivel) => {
    const hs = hijos.get(c.id) || [], grupo = !c.imputable;
    const fondo = C.esFondo(c) && c.imputable, s = fondo ? sal.get(c.id) || 0 : null;
    const dueno = C.duenoExplicito(idx, c), plazo = C.plazoDe(idx, c);   // lo propio o, si no hay, lo del rubro
    const m = dueno ? idx.miembros.get(dueno) : null;
    const fila = `<button class="fila${grupo ? ' grupo' : ''}${m ? ' dueno' : ''}" style="padding-left:${4 + nivel * 16}px${m ? `;--mc:${colorMiembro(m)}` : ''}" data-act="plan-editar" data-id="${esc(c.id)}"${m ? ` title="Dueño: ${esc(m.nombre)}${c.miembroId ? '' : ' (del rubro)'}"` : ''}>
      <span class="small muted nowrap" style="min-width:52px">${esc(c.codigo)}</span>
      <span class="grow"><span class="tit">${esc(c.nombre)}</span>${c.activo === false ? ' <span class="chip">inactiva</span>' : ''}${fondo ? ` <span class="chip">${c.moneda}</span>` : ''}${C.esFondo(c) && plazo === 'L' ? ' <span class="chip">largo plazo</span>' : ''}</span>
      ${m ? avatar(m, true) : ''}
      ${fondo ? `<span class="imp ${s < 0 ? 'neg' : ''}">${fmtMonto(s, c.moneda)}</span>` : ''}
      ${grupo ? `<span class="icono" data-act="plan-nuevo" data-padre="${esc(c.id)}" title="Agregar dentro de este rubro" role="button">${ico('plus', 18)}</span>` : ''}</button>`;
    return fila + hs.map(h => nodo(h, nivel + 1)).join('');
  };
  return (hijos.get('') || []).map(r => `<div class="card" style="padding:6px 8px"><div class="row" style="padding:8px 6px"><h3 class="grow" style="margin:0">${esc(r.codigo)} · ${TITULO[r.tipo] || esc(r.nombre)}</h3>
      <button class="btn chico suave" data-act="plan-nuevo" data-padre="${esc(r.id)}" data-grupo="1">${ico('plus', 14)} Nuevo rubro</button></div>
      <div class="lista">${(hijos.get(r.id) || []).map(h => nodo(h, 0)).join('') || '<div class="vacio small">Vacío</div>'}</div></div>`).join('');
}

registrar('plan', {
  titulo: 'Plan de cuentas', tab: 'mas',
  render() {
    const leyenda = vivos('miembros').filter(m => m.activo !== false).sort(C.ordenMiembros)
      .map(m => `<span class="chip"><i class="punto" style="background:${colorMiembro(m)}"></i>${esc(m.nombre)}</span>`).join('');
    return `<p class="muted small" style="margin-top:0">Estructura de rubros y conceptos. Toca una cuenta para editarla; usa ＋ para agregar conceptos dentro de un rubro. Los <b>fondos</b> (efectivo, bancos, tarjetas) son las cuentas donde se mueve el dinero.
    Cada cuenta toma el color de su <b>miembro dueño</b> (si no tiene, es del Grupo Familiar y se ve sin color).</p>
    <div class="row wrap mb" style="gap:6px">${leyenda}</div>
    <div class="row mb"><label class="chk grow" style="margin:0"><input type="checkbox" data-chg="plan-inactivas"${inactivas ? ' checked' : ''}> Mostrar inactivas</label>
    <button class="btn chico" data-act="plan-exportar">${ico('descarga', 14)} Exportar</button></div>${arbol()}`;
  },
});

function descendientes(id) { const out = new Set([id]); let n = -1; while (out.size !== n) { n = out.size; for (const c of S.db.cuentas) if (!c._d && out.has(c.padre)) out.add(c.id); } return out; }

// Opciones del desplegable "Miembro (dueño)". Si el rubro de adentro ya tiene dueño, la primera opción es "igual que el rubro".
function opcionesDueno(idx, padreId, actual) {
  const h = C.herenciaDe(idx, padreId, 'miembroId');
  const ms = [...vivos('miembros')].filter(m => m.activo !== false || m.id === actual).sort(C.ordenMiembros);
  const items = h
    ? [{ v: '', t: `Igual que «${h.de.nombre}» (${C.nombreMiembro(idx, h.valor)})` }, ...ms.map(m => ({ v: m.id, t: m.nombre }))]
    : [{ v: '', t: C.nombreMiembro(idx, C.GRUPO_ID) }, ...ms.filter(m => m.id !== C.GRUPO_ID).map(m => ({ v: m.id, t: m.nombre }))];
  return opciones(items, actual);
}
function opcionesPlazo(idx, padreId, actual) {
  const h = C.herenciaDe(idx, padreId, 'plazo'), corto = { v: 'C', t: 'Corto plazo (corriente)' }, largo = { v: 'L', t: 'Largo plazo (no corriente)' };
  const items = h ? [{ v: '', t: `Igual que «${h.de.nombre}» (${h.valor === 'L' ? 'largo' : 'corto'} plazo)` }, corto, largo] : [{ v: '', t: corto.t }, largo];
  return opciones(items, actual);
}

function abrirCuenta({ id, padre, grupo }) {
  const c = id ? porId('cuentas', id) : null;
  if (c && !c.padre) return toast('Los rubros principales no se editan.', 'err');
  const padreId = c ? c.padre : padre, p = porId('cuentas', padreId), tipo = c ? c.tipo : p.tipo;
  const desc = c ? descendientes(c.id) : new Set();
  const padres = vivos('cuentas').filter(x => x.tipo === tipo && !x.imputable && !desc.has(x.id)).sort((a, b) => cmpCodigo(a.codigo, b.codigo));
  const imputable = c ? c.imputable : !(grupo || !p.padre);
  const uso = c ? usoDe('cuentas', c.id) : 0, fondo = tipo === 'A' || tipo === 'P';
  const cuerpo = `<form id="f-cta" data-form="cta" autocomplete="off">
    <input type="hidden" name="ctaId" value="${esc(id || '')}"><input type="hidden" name="tipo" value="${tipo}">
    ${campo({ label: 'Nombre', name: 'nombre', valor: c?.nombre, req: true, attrs: 'maxlength="80"' })}
    <label class="campo"><span>Dentro de</span><select name="padre" data-chg="plan-padre">${padres.map(x => `<option value="${esc(x.id)}"${x.id === padreId ? ' selected' : ''}>${esc(x.codigo)} · ${esc(x.nombre)}</option>`).join('')}</select></label>
    ${campo({ label: 'Código', name: 'codigo', valor: c?.codigo || siguienteCodigo(padreId), req: true, attrs: 'inputmode="decimal"', ayuda: 'Ordena el plan. Ejemplo: 4.03.01' })}
    <label class="chk"><input type="checkbox" name="imputable" value="1" data-chg="plan-imputable"${imputable ? ' checked' : ''}> Acepta movimientos (desmarca si es un rubro que agrupa otras cuentas)</label>
    <div id="bloque-fondo" ${fondo && imputable ? '' : 'hidden'}>
      ${selectorCampo({ label: 'Moneda', name: 'moneda', items: MONEDAS.map(m => ({ v: m, t: m })), valor: c?.moneda || 'ARS', attrs: uso ? 'disabled' : '' })}
      ${campo({ label: 'Saldo inicial', name: 'saldoInicial', valor: c?.saldoInicial ? String(c.saldoInicial).replace('.', ',') : '', attrs: 'inputmode="decimal" placeholder="0,00"', ayuda: tipo === 'P' ? 'Para una deuda o tarjeta con saldo pendiente, ingrésalo con signo negativo (ej: -85000).' : 'Saldo con el que empiezas a usar la app.' })}
    </div>
    <label class="campo"><span>Miembro (dueño)</span><select name="miembroId">${opcionesDueno(C.indices(S.db), padreId, c?.miembroId || '')}</select>
      <small>Quién es el dueño o usuario principal. Los reportes y el patrimonio se pueden ver por miembro. Si no eliges a nadie, es del Grupo Familiar; en un rubro, vale para las cuentas de adentro.</small></label>
    ${fondo ? `<label class="campo"><span>Plazo</span><select name="plazo">${opcionesPlazo(C.indices(S.db), padreId, c?.plazo || '')}</select>
      <small>Corto plazo: dinero que usarás, o deudas que pagarás, dentro de más o menos un año. Largo plazo: ahorros e inversiones que no tocarás para cancelar deudas cercanas, y deudas que vencen más adelante. Sirve para comparar el patrimonio con el horizonte de tiempo.</small></label>` : ''}
    <label class="chk"><input type="checkbox" name="activo" value="1"${c?.activo !== false ? ' checked' : ''}> Activa</label></form>`;
  const pie = (c ? `<button class="btn peligro" data-act="plan-borrar" data-id="${esc(c.id)}">Eliminar</button>${C.esFondo(c) && c.imputable ? `<button class="btn" data-act="plan-ver" data-id="${esc(c.id)}">Ver registro</button>` : ''}<button class="btn" data-act="plan-mayor" data-id="${esc(c.id)}">Ver Mayor</button>` : '')
    + '<button class="btn pri" type="submit" form="f-cta">Guardar</button>';
  hAct = hoja({ titulo: c ? 'Editar cuenta' : (imputable ? 'Nuevo concepto' : 'Nuevo rubro'), cuerpo, pie });
  if (!c) setTimeout(() => hAct.$('[name=nombre]').focus(), 250);
}

formularios({
  cta: async f => {
    const v = valores(f), id = v.ctaId, nombre = (v.nombre || '').trim(), codigo = (v.codigo || '').trim();
    if (!nombre) return toast('Falta el nombre', 'err');
    if (!/^\d+(\.\d+)*$/.test(codigo)) return toast('El código debe ser numérico con puntos (ej: 4.03.01)', 'err');
    if (S.db.cuentas.some(x => !x._d && x.id !== id && x.codigo === codigo)) return toast('Ya existe una cuenta con ese código', 'err');
    if (S.db.cuentas.some(x => !x._d && x.id !== id && x.padre === v.padre && norm(x.nombre) === norm(nombre))) return toast('Ya hay una cuenta con ese nombre en este rubro', 'err');
    const imputable = !!v.imputable, tipo = v.tipo;
    if (id) {
      const hijos = S.db.cuentas.filter(x => !x._d && x.padre === id).length;
      if (imputable && hijos) return toast('Tiene cuentas dentro: no puede aceptar movimientos.', 'err');
      if (!imputable && usoDe('cuentas', id) - hijos > 0) return toast('Ya tiene movimientos: debe seguir aceptándolos.', 'err');
    }
    const dat = { nombre, codigo, padre: v.padre, tipo, imputable, activo: !!v.activo, miembroId: v.miembroId || '' };
    if (tipo === 'A' || tipo === 'P') dat.plazo = v.plazo || '';
    if ((tipo === 'A' || tipo === 'P') && imputable) {
      const s = v.saldoInicial ? parseMonto(v.saldoInicial) : 0;
      if (Number.isNaN(s)) return toast('El saldo inicial no es válido', 'err');
      dat.saldoInicial = s; if (v.moneda) dat.moneda = v.moneda;
    }
    if (id) modificar('cuentas', id, dat); else alta('cuentas', dat);
    toast('Guardado'); await hAct?.cerrar();
  },
});
acciones({
  'plan-editar': el => abrirCuenta({ id: el.dataset.id }),
  'plan-nuevo': el => { abrirCuenta({ padre: el.dataset.padre, grupo: !!el.dataset.grupo }); },
  'plan-exportar': () => descargar(`plan-de-cuentas-${stamp()}.csv`, csvPlan(S.db), 'text/csv;charset=utf-8'),
  'plan-ver': async el => { await hAct?.cerrar(); const { verMovimientos } = await import('./movimientos.js'); verMovimientos({ cuentaId: el.dataset.id }); },
  'plan-mayor': async el => { await hAct?.cerrar(); const { verMayor } = await import('./reportes.js'); verMayor(el.dataset.id); },
  'plan-borrar': async el => {
    const id = el.dataset.id, c = porId('cuentas', id), n = usoDe('cuentas', id);
    if (n > 0) {
      if (!await confirmar({ titulo: 'Desactivar cuenta', texto: `<b>${esc(c.nombre)}</b> tiene movimientos o cuentas dentro (${n}), así que no se elimina: se desactiva y deja de ofrecerse.`, ok: 'Desactivar' })) return;
      modificar('cuentas', id, { activo: false }); toast('Cuenta desactivada');
    } else {
      if (!await confirmar({ titulo: 'Eliminar cuenta', texto: `¿Eliminar <b>${esc(c.nombre)}</b>?`, ok: 'Eliminar', peligro: true })) return;
      baja('cuentas', id); toast('Cuenta eliminada');
    }
    await hAct?.cerrar();
  },
});
cambios({
  'plan-inactivas': el => { inactivas = el.checked; pintar(); },
  'plan-imputable': el => { const f = el.closest('form'); document.getElementById('bloque-fondo').hidden = !(el.checked && ['A', 'P'].includes(f.tipo.value)); },
  'plan-padre': el => {
    const f = el.closest('form'), idx = C.indices(S.db);
    if (!f.ctaId.value) f.codigo.value = siguienteCodigo(el.value);
    f.miembroId.innerHTML = opcionesDueno(idx, el.value, f.miembroId.value);
    if (f.plazo) f.plazo.innerHTML = opcionesPlazo(idx, el.value, f.plazo.value);
  },
});
