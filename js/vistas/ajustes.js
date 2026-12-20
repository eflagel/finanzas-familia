// ajustes.js — hogar, OneDrive, copias de seguridad, instalación y datos de este dispositivo.
import { S, config, modificarConfig, guardarAjustes, vivos, recuperar, kvBorrarTodo } from '../store.js';
import * as N from '../nube.js';
import * as C from '../calc.js';
import { estadisticas, GRUPO_ID } from '../merge.js';
import { registrar, pintar } from '../nav.js';
import { ico, hoja, confirmar, aviso, acciones, formularios, cambios, valores, toast, copiar, descargar, opciones } from '../ui.js';
import { esc, MONEDAS, fmtFecha, fmtMonto, stamp, simbolo } from '../util.js';
import { conectar, abrirInvitar } from './conexion.js';
import { seccionRespaldos, hace } from './respaldos.js';
import { csvMovimientos } from '../exportar.js';
import { abiertos } from '../pendientes.js';

const UA = navigator.userAgent;
const iOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const android = /Android/.test(UA), windows = /Windows/.test(UA);
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

registrar('ajustes', {
  titulo: 'Ajustes', tab: 'mas', sinFab: true,
  render() { return [seccionNube(), seccionHogar(), seccionRespaldos(), seccionInstalar(), seccionDatos(), seccionAcerca()].join(''); },
});

// ---------- OneDrive ----------
function configMicrosoft() {
  const cid = N.auth.clientId(), uri = N.auth.urlApp();
  return `<details class="mas" ${cid ? '' : 'open'}><summary>Configuración de Microsoft (técnico)</summary>
    <label class="campo"><span>ID de aplicación (Client ID)</span><input data-chg="aj-cid" value="${esc(S.aj.clientId || '')}" placeholder="${esc(window.FF_CONFIG?.clientId || 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx')}" autocomplete="off" spellcheck="false"><small>Es el código que Microsoft te da al registrar la app (guía, paso 2).</small></label>
    <label class="campo"><span>Dirección de redirección (debe estar registrada en Microsoft)</span><input readonly value="${esc(uri)}" onfocus="this.select()"></label>
    <button class="btn chico" data-act="copiar-txt" data-txt="${esc(uri)}">${ico('copiar', 14)} Copiar dirección</button></details>`;
}
function seccionNube() {
  const ref = S.aj.ref;
  if (!ref) {
    return `<div class="card"><h3>OneDrive · base compartida</h3>
      <p class="muted" style="margin-top:0">Guarda la base en OneDrive para tener copia automática y compartirla con tu familia: cada uno entra desde su celular o PC con su cuenta de Microsoft.</p>
      ${N.auth.clientId() ? '' : `<div class="aviso">${ico('alerta', 20)}<div>Falta el <b>ID de aplicación de Microsoft</b>. Cárgalo abajo, en «Configuración de Microsoft».</div></div>`}
      <button class="btn pri bloque mb" data-act="nube-crear">${ico('nube', 18)} Guardar mi base en OneDrive</button>
      <button class="btn bloque mb" data-act="nube-abrir">Abrir la base que ya tengo en OneDrive</button>
      <button class="btn bloque mb" data-act="nube-unirse">Unirme con una invitación</button>${configMicrosoft()}</div>`;
  }
  const et = N.etiqueta(), cuenta = N.auth.cuentaActual();
  const alerta = S.aj.reauth || N.estado.fase === 'reauth'
    ? `<div class="aviso">${ico('alerta', 20)}<div class="grow"><b>Hay que volver a conectar tu cuenta.</b><br>Microsoft pide confirmar la sesión cada tanto. Tus datos siguen guardados en este dispositivo.<div class="mt"><button class="btn pri chico" data-act="nube-reconectar">Reconectar</button></div></div></div>`
    : N.estado.fase === 'error' ? `<div class="aviso err">${ico('alerta', 20)}<div class="grow">${esc(N.estado.msg)}${S.aj.errorRef === '404' && ref.propio ? '<div class="mt"><button class="btn chico" data-act="nube-resubir">Volver a subir los datos de este dispositivo</button></div>' : ''}</div></div>` : '';
  return `<div class="card"><h3>OneDrive · base compartida</h3>${alerta}
    <div class="kv"><span>Estado</span><span class="chip ${et.clase === 'err' ? 'err' : et.clase === 'ok' ? 'on' : et.clase === 'local' ? '' : 'warn'}">${esc(et.texto)}</span></div>
    <div class="kv"><span>Cuenta</span><span>${esc(cuenta?.email || S.aj.cuentaEmail || '—')}</span></div>
    <div class="kv"><span>Archivo</span><span>${esc(window.FF_CONFIG?.carpeta || 'FinanzasFamilia')} / ${esc(ref.n || 'finanzas.json')}${ref.propio ? '' : ' <span class="chip">compartido</span>'}</span></div>
    <div class="kv"><span>Última sincronización</span><span>${esc(hace(S.aj.ult))}</span></div>
    <div class="row wrap mt"><button class="btn suave" data-act="nube-sync">${ico('refrescar', 16)} Sincronizar ahora</button>
    <button class="btn" data-act="nube-invitar">${ico('usuarios', 16)} Invitar a un familiar</button>
    <button class="btn" data-act="nube-desconectar">Desconectar</button></div>${configMicrosoft()}</div>`;
}

const parecido = v => String(v || '').trim();
cambios({
  'aj-cid': el => {
    const v = parecido(el.value);
    if (v && !UUID.test(v)) { toast('Ese ID no tiene el formato correcto', 'err'); return; }
    guardarAjustes({ clientId: v }, true); toast(v ? 'ID guardado' : 'ID borrado'); pintar();
  },
});
acciones({
  'nube-crear': () => conectar('crear'),
  'nube-abrir': async () => { if (!(await confirmar({ titulo: 'Abrir mi base', texto: 'Se traerá la base de tu OneDrive y se unirá con los datos de este dispositivo.', ok: 'Continuar' }))) return; await conectar('abrir'); },
  'nube-unirse': () => hoja({
    titulo: 'Unirme con una invitación', clase: 'chica',
    cuerpo: `<form data-form="nube-unirse"><label class="campo"><span>Enlace o código de invitación</span><textarea name="codigo" rows="3" required placeholder="Pega aquí el enlace que te enviaron"></textarea></label>
      <p class="muted small">Si este dispositivo ya tiene datos propios, se sumarán a la base compartida (no se pierde nada).</p><button class="btn pri bloque">Continuar con Microsoft</button></form>`,
  }),
  'nube-reconectar': () => N.auth.iniciarSesion({ vuelta: { accion: 'sync' } }),
  'nube-sync': async el => {
    el.disabled = true;
    try { const r = await N.sincronizar({ forzar: true }); if (r?.ok) toast('Sincronizado'); else if (r?.motivo === 'offline') toast('Sin conexión: se sincronizará cuando vuelva', 'err'); }
    finally { el.disabled = false; pintar(); }
  },
  'nube-invitar': () => abrirInvitar(),
  'nube-desconectar': async () => {
    if (!(await confirmar({ titulo: 'Desconectar OneDrive', texto: 'Este dispositivo dejará de sincronizar. Tus datos siguen guardados acá y el archivo en OneDrive no se borra. Podrás volver a conectarlo cuando quieras.', ok: 'Desconectar', peligro: true }))) return;
    N.desconectar({ cerrar: true }); toast('Desconectado'); pintar();
  },
  'nube-resubir': async () => {
    if (!(await confirmar({ titulo: 'Volver a subir los datos', texto: 'Se creará de nuevo el archivo en tu OneDrive con los datos de este dispositivo.', ok: 'Subir' }))) return;
    await N.reemplazarArchivoNube(); toast('Datos subidos'); pintar();
  },
});
formularios({
  'nube-unirse': async f => {
    const inv = N.leerInvitacion(valores(f).codigo);
    if (!inv) throw new Error('No reconozco ese enlace. Pídele a tu familiar que te lo envíe de nuevo.');
    if (inv.c && !N.auth.clientId()) guardarAjustes({ clientId: inv.c }, true);
    await conectar('unirse', { link: inv.l, hogar: inv.h });
  },
});

// ---------- Hogar ----------
function seccionHogar() {
  const c = config();
  return `<div class="card"><h3>Hogar y perfil</h3>
    <label class="campo"><span>Nombre del hogar</span><input data-chg="aj-hogar" value="${esc(c.hogar || '')}" maxlength="40"></label>
    <label class="campo"><span>Moneda principal</span><select data-chg="aj-moneda">${opciones(MONEDAS.map(m => ({ v: m, t: `${m} (${simbolo(m)})` })), c.monedaBase)}</select></label>
    <label class="campo" style="margin-bottom:0"><span>Este dispositivo es de</span><select data-chg="aj-yo">${opciones(vivos('miembros').filter(m => m.id !== GRUPO_ID).map(m => ({ v: m.id, t: m.nombre })), S.aj.yo, 'Elegir…')}</select></label></div>`;
}
cambios({
  'aj-hogar': el => { modificarConfig({ hogar: parecido(el.value) || 'Mi hogar' }); toast('Guardado'); },
  'aj-moneda': el => { modificarConfig({ monedaBase: el.value }); toast('Guardado'); },
  'aj-yo': el => { if (el.value) { guardarAjustes({ yo: el.value }); toast('Guardado'); } },
});

// ---------- Instalar ----------
function seccionInstalar() {
  if (instalada()) return `<div class="card"><h3>Instalación</h3><p class="muted" style="margin:0">${ico('check', 16)} Estás usando la app instalada en este dispositivo.</p></div>`;
  const p = (t, abierto, txt) => `<details class="mas" ${abierto ? 'open' : ''}><summary>${t}</summary><div class="muted">${txt}</div></details>`;
  return `<div class="card"><h3>Instalar la app</h3>
    ${S.instalar ? `<button class="btn pri bloque mb" data-act="instalar">${ico('descarga', 18)} Instalar en este dispositivo</button>` : ''}
    ${p('Android (Chrome)', android, 'Abre este enlace en Chrome, toca el menú ⋮ y elige <b>Instalar app</b> (o «Agregar a la pantalla principal»).')}
    ${p('Windows (Edge o Chrome)', windows, 'Abre el enlace y toca el ícono de instalación (⊕) en la barra de direcciones, o el menú ⋯ > <b>Aplicaciones > Instalar este sitio como aplicación</b>.')}
    ${p('iPhone / iPad (Safari)', iOS, 'Abre el enlace en Safari, toca <b>Compartir</b> y elige <b>Agregar a pantalla de inicio</b>.')}</div>`;
}

// ---------- Datos ----------
function seccionDatos() {
  const e = estadisticas(S.db), borrados = S.db.movimientos.filter(m => m._d).length;
  const fila = (t, n) => `<div class="kv"><span>${t}</span><span>${n}</span></div>`;
  return `<div class="card"><h3>Datos</h3>${fila('Movimientos', e.movimientos)}${fila('Pendientes de registrar', abiertos(S.db).length)}${fila('Cuentas del plan', e.cuentas)}${fila('Proveedores', e.proveedores)}${fila('Beneficiarios', e.beneficiarios)}${fila('Miembros', e.miembros)}
    <div class="row wrap mt"><button class="btn" data-act="aj-csv">${ico('descarga', 16)} Exportar movimientos (Excel)</button>
    <button class="btn" data-act="imp-abrir">${ico('subir', 16)} Importar extractos (PDF)</button>
    <button class="btn" data-act="aj-papelera" ${borrados ? '' : 'disabled'}>${ico('trash', 16)} Papelera (${borrados})</button></div></div>`;
}
function seccionAcerca() {
  return `<div class="card"><h3>Acerca de</h3><div class="kv"><span>Versión</span><span>${esc(window.FF_CONFIG?.version || '')}</span></div>
    <div class="kv"><span>Base</span><span>${esc(S.db.id || '')}</span></div>
    <div class="row wrap mt"><button class="btn chico" data-act="aj-diag">Copiar información técnica</button><button class="btn chico peligro" data-act="aj-borrar">Borrar datos de este dispositivo</button></div></div>`;
}
acciones({
  'aj-csv': () => { const idx = C.indices(S.db), m = C.filtrarMov(S.db, idx, {}); descargar(`movimientos-${stamp()}.csv`, csvMovimientos(S.db, m), 'text/csv;charset=utf-8'); toast(`${m.length} movimientos exportados`); },
  'aj-papelera': () => {
    const idx = C.indices(S.db), l = S.db.movimientos.filter(m => m._d).sort((a, b) => (b._u || 0) - (a._u || 0)).slice(0, 60);
    hoja({
      titulo: 'Papelera', cuerpo: `<p class="muted small" style="margin-top:0">Movimientos eliminados. Recupéralos si fue un error.</p><div class="lista">${l.map(m => {
        const c = idx.cuentas.get(m.conceptoId), f = idx.cuentas.get(m.cuentaId);
        return `<div class="fila" style="cursor:default"><div class="grow"><div class="tit">${esc(c?.nombre || (m.tipo === 'T' ? 'Transferencia' : 'Movimiento'))} · ${fmtMonto(m.importe, f?.moneda)}</div><div class="sub">${fmtFecha(m.fecha)}${m.detalle ? ' · ' + esc(m.detalle) : ''}</div></div><button class="btn chico" data-act="aj-recuperar" data-id="${esc(m.id)}">Recuperar</button></div>`;
      }).join('')}</div>`,
    });
  },
  'aj-recuperar': el => { recuperar('movimientos', el.dataset.id); el.closest('.fila').remove(); toast('Movimiento recuperado'); },
  'aj-diag': () => copiar(JSON.stringify({ app: window.FF_CONFIG?.version, ua: UA, url: N.auth.urlApp(), ref: S.aj.ref ? { ...S.aj.ref, i: '…', d: '…', c: '…' } : null, fase: N.estado.fase, msg: N.estado.msg, sucio: !!S.aj.sucio, ult: S.aj.ult || 0, sesion: N.auth.haySesion(), stats: estadisticas(S.db) }, null, 1)),
  'aj-borrar': async () => {
    if (!(await confirmar({ titulo: 'Borrar datos de este dispositivo', peligro: true, ok: 'Borrar todo', texto: 'Se borrarán los datos guardados en este dispositivo y se cerrará la sesión de Microsoft. <b>Lo que está en OneDrive no se toca</b>: podrás volver a traerlo. Si aquí hay cambios que todavía no se subieron, se perderán.' }))) return;
    await kvBorrarTodo(); location.replace(N.auth.urlApp());
  },
});
