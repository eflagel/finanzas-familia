// maestros.js — maestros de proveedores, beneficiarios y miembros familiares.
import { S, vivos, porId, alta, modificar, baja, usoDe, guardarAjustes, colorLibre } from '../store.js';
import * as C from '../calc.js';
import { esc, norm, cuitValido, fmtCuit } from '../util.js';
import { registrar, pintar } from '../nav.js';
import { ico, hoja, confirmar, toast, acciones, formularios, cambios, valores, campo, selectorCampo, areaCampo, avatar, infoBtn, COLORES } from '../ui.js';
import { INFO_BENEFICIARIOS } from '../textos.js';
import { optsConceptos } from './formmov.js';
import { verMovimientos } from './movimientos.js';

const PARENTESCOS = ['Titular', 'Cónyuge / pareja', 'Hijo/a', 'Padre / madre', 'Otro familiar', 'Otro'];
const TIPOS_BEN = ['Persona', 'Familiar', 'Empresa', 'Institución', 'Estado', 'Otro'];
const COLOR_NOM = ['Verde azulado', 'Azul', 'Naranja', 'Violeta', 'Rosa', 'Verde', 'Ámbar', 'Gris'];
const CFG = {
  proveedores: {
    titulo: 'Proveedores', uno: 'Proveedor', icono: 'tienda', clave: 'proveedorId', campos: ['cuit', 'telefono', 'email', 'domicilio', 'conceptoId', 'notas'],
    ayuda: 'Comercios y empresas a las que les compras o pagas servicios (supermercado, luz, colegio…).',
    sub: r => [r.cuit ? 'CUIT ' + fmtCuit(r.cuit) : '', r.telefono].filter(Boolean).join(' · '),
  },
  beneficiarios: {
    titulo: 'Beneficiarios', uno: 'Beneficiario', icono: 'usuario', clave: 'beneficiarioId', campos: ['tipo', 'documento', 'telefono', 'email', 'cbu', 'conceptoId', 'notas'],
    ayuda: 'Personas o entidades que reciben (o aportan) dinero: personal doméstico, familiares, instituciones, el Estado (impuestos), empleador, deudores y acreedores…',
    info: INFO_BENEFICIARIOS,
    sub: r => [r.tipo, r.documento, r.telefono].filter(Boolean).join(' · '),
  },
  miembros: {
    titulo: 'Miembros familiares', uno: 'Miembro', icono: 'usuarios', clave: 'miembroId', campos: ['parentesco', 'email', 'color'],
    ayuda: 'Integrantes de la familia. Cada gasto o ingreso puede asignarse a un miembro para analizar quién gasta qué. El Grupo Familiar representa a toda la familia: es el dueño de lo que no se asigna a una persona.',
    sub: r => [r.parentesco, r.email].filter(Boolean).join(' · '),
  },
};
const BUS = {}; let inactivos = false;

function conteos(tabla) {
  const k = CFG[tabla].clave, m = new Map();
  if (tabla === 'miembros') { const idx = C.indices(S.db); for (const x of S.db.movimientos) if (!x._d) { const id = C.miembroDe(idx, x); m.set(id, (m.get(id) || 0) + 1); } return m; }
  for (const x of S.db.movimientos) if (!x._d && x[k]) m.set(x[k], (m.get(x[k]) || 0) + 1);
  return m;
}
const cuentasDe = id => S.db.cuentas.filter(c => !c._d && c.miembroId === id).length;
function lista(tabla) {
  const cfg = CFG[tabla], q = norm(BUS[tabla] || ''), cnt = conteos(tabla);
  const rows = S.db[tabla].filter(r => !r._d && (inactivos || r.activo !== false) && (!q || norm(r.nombre + ' ' + cfg.sub(r)).includes(q)))
    .sort((a, b) => C.ordenMiembros(a, b) || a.nombre.localeCompare(b.nombre, 'es'));
  if (!rows.length) return `<div class="vacio">${q ? 'Sin resultados.' : `Aún no hay ${cfg.titulo.toLowerCase()}.`}<br><span class="small">${cfg.ayuda}</span></div>`;
  return rows.map(r => `<button class="fila" data-act="mae-editar" data-t="${tabla}" data-id="${esc(r.id)}">
    ${tabla === 'miembros' ? avatar(r) : `<span class="tipoic">${ico(cfg.icono, 18)}</span>`}
    <span class="grow"><div class="tit">${esc(r.nombre)}${r.activo === false ? ' <span class="chip">inactivo</span>' : ''}${tabla === 'miembros' && r.id === S.aj.yo ? ' <span class="chip on">este dispositivo</span>' : ''}</div>
    <div class="sub">${esc(cfg.sub(r))}</div></span>
    ${tabla === 'miembros' && cuentasDe(r.id) ? `<span class="chip">${cuentasDe(r.id)} cuenta(s)</span>` : ''}<span class="chip">${cnt.get(r.id) || 0} mov.</span></button>`).join('');
}

for (const tabla of Object.keys(CFG)) {
  const cfg = CFG[tabla];
  registrar(tabla, {
    titulo: cfg.titulo, tab: 'mas',
    render() {
      return `<p class="muted small" style="margin-top:0">${cfg.ayuda}${cfg.info ? ' ' + infoBtn(cfg.info, cfg.titulo) : ''}</p>
      <div class="row mb"><label class="grow" style="position:relative"><input type="search" id="mae-q" data-t="${tabla}" placeholder="Buscar…" value="${esc(BUS[tabla] || '')}" style="padding-left:36px"><span style="position:absolute;left:10px;top:11px;color:var(--tx2)">${ico('buscar', 18)}</span></label>
      <button class="btn pri" data-act="mae-nuevo" data-t="${tabla}">${ico('plus', 16)} Nuevo</button></div>
      <label class="chk"><input type="checkbox" data-chg="mae-inactivos"${inactivos ? ' checked' : ''}> Mostrar inactivos</label>
      <div class="card lista" id="mae-lista" style="padding:4px 10px">${lista(tabla)}</div>`;
    },
    montar(root) {
      const q = root.querySelector('#mae-q'); let t;
      q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { BUS[tabla] = q.value; document.getElementById('mae-lista').innerHTML = lista(tabla); }, 150); });
    },
  });
}

function formCampos(tabla, r) {
  if (tabla === 'proveedores') return `${campo({ label: 'CUIT', name: 'cuit', valor: r.cuit, attrs: 'inputmode="numeric" placeholder="20-12345678-6"' })}
    ${campo({ label: 'Teléfono', name: 'telefono', valor: r.telefono, tipo: 'tel' })}${campo({ label: 'Correo electrónico', name: 'email', valor: r.email, tipo: 'email' })}
    ${campo({ label: 'Domicilio', name: 'domicilio', valor: r.domicilio })}
    <label class="campo"><span>Concepto de gasto habitual</span><select name="conceptoId">${optsConceptos('G', r.conceptoId, 'Ninguno')}</select><small>Se sugiere automáticamente al elegir este proveedor.</small></label>
    ${areaCampo({ label: 'Notas', name: 'notas', valor: r.notas })}`;
  if (tabla === 'beneficiarios') return `<p class="muted small" style="margin:0 0 8px">Aquí también van los deudores y los acreedores. ${infoBtn(INFO_BENEFICIARIOS, 'Beneficiarios')}</p>
    ${selectorCampo({ label: 'Tipo', name: 'tipo', items: TIPOS_BEN.map(t => ({ v: t, t })), valor: r.tipo || 'Persona' })}
    ${campo({ label: 'CUIT / CUIL / DNI', name: 'documento', valor: r.documento })}${campo({ label: 'Teléfono', name: 'telefono', valor: r.telefono, tipo: 'tel' })}
    ${campo({ label: 'Correo electrónico', name: 'email', valor: r.email, tipo: 'email' })}${campo({ label: 'CBU / alias (opcional)', name: 'cbu', valor: r.cbu })}
    <label class="campo"><span>Concepto habitual</span><select name="conceptoId">${optsConceptos('G', r.conceptoId, 'Ninguno')}${optsConceptos('I', r.conceptoId, null)}</select></label>
    ${areaCampo({ label: 'Notas', name: 'notas', valor: r.notas })}`;
  const color = selectorCampo({ label: 'Color', name: 'color', items: COLORES.map((c, i) => ({ v: i, t: COLOR_NOM[i] })), valor: r.id ? (r.color || 0) : colorLibre() });
  if (r.id === C.GRUPO_ID) return `${color}<p class="muted small">Representa a toda la familia: es el dueño de las cuentas y los gastos que no se asignan a una persona. No se puede eliminar.</p>`;
  return `${selectorCampo({ label: 'Parentesco', name: 'parentesco', items: PARENTESCOS.map(t => ({ v: t, t })), valor: r.parentesco || 'Otro familiar' })}
    ${campo({ label: 'Cuenta Microsoft / correo (opcional)', name: 'email', valor: r.email, tipo: 'email' })}
    ${color}
    <label class="chk"><input type="checkbox" name="soyYo" value="1"${r.id && r.id === S.aj.yo ? ' checked' : ''}> Soy yo (usar este miembro en este dispositivo)</label>`;
}

function abrirMaestro(tabla, id) {
  const cfg = CFG[tabla], r = id ? porId(tabla, id) : {}, esGrupo = tabla === 'miembros' && id === C.GRUPO_ID;
  const cuerpo = `<form id="f-mae" data-form="mae" autocomplete="off">
    <input type="hidden" name="tabla" value="${tabla}"><input type="hidden" name="regId" value="${esc(id || '')}">
    ${campo({ label: 'Nombre', name: 'nombre', valor: r.nombre, req: true, attrs: 'maxlength="80"' })}${formCampos(tabla, r)}
    ${esGrupo ? '<input type="hidden" name="activo" value="1">' : `<label class="chk"><input type="checkbox" name="activo" value="1"${r.activo !== false ? ' checked' : ''}> Activo (aparece al cargar movimientos)</label>`}</form>`;
  const pie = (id ? `${esGrupo ? '' : `<button class="btn peligro" data-act="mae-borrar" data-t="${tabla}" data-id="${esc(id)}">Eliminar</button>`}<button class="btn" data-act="mae-ver" data-t="${tabla}" data-id="${esc(id)}">Ver movimientos</button>` : '')
    + '<button class="btn pri" type="submit" form="f-mae">Guardar</button>';
  const h = hoja({ titulo: id ? `Editar ${cfg.uno.toLowerCase()}` : `Nuevo ${cfg.uno.toLowerCase()}`, cuerpo, pie });
  hAct = h; if (!id) setTimeout(() => h.$('[name=nombre]').focus(), 250);
}
let hAct = null;

formularios({
  mae: async f => {
    const v = valores(f), tabla = v.tabla, id = v.regId, cfg = CFG[tabla], nombre = (v.nombre || '').trim();
    if (!nombre) return toast('Falta el nombre', 'err');
    if (S.db[tabla].some(x => !x._d && x.id !== id && norm(x.nombre) === norm(nombre))) return toast('Ya existe uno con ese nombre', 'err');
    if (tabla === 'proveedores' && v.cuit?.trim() && !cuitValido(v.cuit)
      && !await confirmar({ titulo: 'CUIT dudoso', texto: 'El CUIT no pasa la verificación del dígito final. ¿Guardar igual?', ok: 'Guardar igual' })) return;
    const esGrupo = tabla === 'miembros' && id === C.GRUPO_ID;
    const dat = { nombre, activo: esGrupo ? true : !!v.activo };
    for (const k of (esGrupo ? ['color'] : cfg.campos)) dat[k] = k === 'color' ? Number(v[k] || 0) : (v[k] || '').trim();
    let reg;
    if (id) reg = modificar(tabla, id, dat); else reg = alta(tabla, dat);
    if (tabla === 'miembros' && v.soyYo) guardarAjustes({ yo: reg.id });
    toast('Guardado'); await hAct?.cerrar();
  },
});
acciones({
  'mae-nuevo': el => abrirMaestro(el.dataset.t),
  'mae-editar': el => abrirMaestro(el.dataset.t, el.dataset.id),
  'mae-ver': async el => { const k = CFG[el.dataset.t].clave; await hAct?.cerrar(); verMovimientos({ [k]: el.dataset.id }); },
  'mae-borrar': async el => {
    const { t, id } = el.dataset, n = usoDe(t, id), nom = porId(t, id)?.nombre;
    if (t === 'miembros' && id === C.GRUPO_ID) return toast('El Grupo Familiar no se puede eliminar.', 'err');
    if (t === 'miembros' && id === S.aj.yo) return toast('Este miembro es el de este dispositivo; elige otro antes de eliminarlo.', 'err');
    if (n > 0) {
      if (!await confirmar({ titulo: 'Desactivar', texto: `<b>${esc(nom)}</b> figura en ${n} movimiento(s), así que no se elimina: se desactiva y deja de ofrecerse, sin perder el historial.`, ok: 'Desactivar' })) return;
      modificar(t, id, { activo: false }); toast('Desactivado');
    } else {
      if (!await confirmar({ titulo: 'Eliminar', texto: `¿Eliminar <b>${esc(nom)}</b>?`, ok: 'Eliminar', peligro: true })) return;
      baja(t, id); toast('Eliminado');
    }
    await hAct?.cerrar();
  },
});
cambios({ 'mae-inactivos': el => { inactivos = el.checked; pintar(); } });
void vivos;
