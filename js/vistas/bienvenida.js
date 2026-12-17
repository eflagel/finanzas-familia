// bienvenida.js — primera pantalla: crear la base, unirse a la de la familia o abrir la propia desde otro dispositivo.
import { crearBaseNueva, guardarAjustes } from '../store.js';
import * as N from '../nube.js';
import { acciones, formularios, valores, campo, selectorCampo, toast } from '../ui.js';
import { esc, MONEDAS } from '../util.js';
import { conectar } from './conexion.js';

const BV = { paso: 'inicio', inv: null };
let alTerminar = () => {};
export const cuandoTermine = fn => { alTerminar = fn; };
const el = () => document.getElementById('bienvenida');

export function mostrarBienvenida({ paso = 'inicio', inv = null } = {}) {
  document.getElementById('app').hidden = true;
  el().hidden = false;
  BV.paso = paso; BV.inv = inv;
  pintar();
}
export function ocultarBienvenida() { el().hidden = true; el().innerHTML = ''; }

const pedirClientId = () => !N.auth.clientId() && !BV.inv?.c;
// `opcional`: al pegar una invitación, el ID suele venir dentro del enlace; solo hace falta escribirlo si no vino.
const campoClientId = (opcional = false) => pedirClientId() ? `<label class="campo"><span>ID de aplicación de Microsoft${opcional ? ' (solo si tu invitación no lo incluye)' : ' *'}</span>
  <input name="cid" ${opcional ? '' : 'required'} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" autocomplete="off" spellcheck="false"><small>Te lo da la persona que configuró la app (ver la guía, paso 2).</small></label>` : '';
const volver = '<button type="button" class="lnk" data-act="bv-ir" data-v="inicio">‹ Volver</button>';

const PASOS = {
  inicio: () => `<p class="lema">Ingresos, gastos y transferencias de toda la familia, en un solo lugar.</p>
    <button class="card opcion" data-act="bv-ir" data-v="nueva"><b>Empezar desde cero</b><br><span class="muted">Eres la primera persona de la familia en usar la app.</span></button>
    <button class="card opcion" data-act="bv-ir" data-v="invitado"><b>Me invitó un familiar</b><br><span class="muted">Pega el enlace de invitación y trabaja sobre la misma base.</span></button>
    <button class="card opcion" data-act="bv-ir" data-v="mia"><b>Ya la usé en otro dispositivo mío</b><br><span class="muted">Trae tu base desde tu OneDrive.</span></button>
    <p class="muted small center mt">Funciona sin conexión. Tus datos se guardan en este dispositivo y, si lo configuras, en tu OneDrive.</p>`,

  nueva: () => `<form data-form="bv-nueva" class="card">${volver}
    <h3 class="mt">Tu hogar</h3>
    ${campo({ label: 'Nombre del hogar', name: 'hogar', valor: 'Mi hogar', req: true, attrs: 'maxlength="40"' })}
    ${campo({ label: 'Tu nombre', name: 'nombre', req: true, attrs: 'maxlength="40" autocomplete="given-name"' })}
    ${selectorCampo({ label: 'Moneda principal', name: 'moneda', items: MONEDAS.map(m => ({ v: m, t: m })), valor: 'ARS' })}
    <p class="muted small">Se carga un plan de cuentas listo para usar (lo puedes cambiar). Después podrás guardar todo en OneDrive e invitar a tu familia.</p>
    <button class="btn pri bloque">Crear</button></form>`,

  invitado: () => `<form data-form="bv-invitado" class="card">${volver}
    <h3 class="mt">${BV.inv ? `Te invitaron a «${esc(BV.inv.h || 'la base familiar')}»` : 'Invitación'}</h3>
    ${BV.inv ? '<p class="muted">Inicia sesión con tu cuenta de Microsoft para abrir la base compartida.</p>'
      : '<label class="campo"><span>Enlace o código de invitación *</span><textarea name="codigo" rows="3" required placeholder="Pega aquí el enlace que te enviaron"></textarea></label>'}
    ${campoClientId(!BV.inv)}
    <button class="btn pri bloque">Continuar con Microsoft</button></form>`,

  mia: () => `<form data-form="bv-mia" class="card">${volver}
    <h3 class="mt">Abrir mi base</h3>
    <p class="muted">Inicia sesión con la <b>misma cuenta de Microsoft</b> con la que creaste la base. Se traerán tus datos desde OneDrive.</p>
    ${campoClientId()}
    <button class="btn pri bloque">Continuar con Microsoft</button></form>`,
};

function pintar() {
  el().innerHTML = `<div class="bv"><img src="icons/icon-192.png" alt=""><h1>Finanzas Familia</h1>${PASOS[BV.paso]()}</div>`;
  el().querySelector('input,textarea')?.focus({ preventScroll: true });
}

acciones({ 'bv-ir': e => { BV.paso = e.dataset.v; BV.inv = BV.paso === 'invitado' ? BV.inv : null; if (BV.paso !== 'invitado') guardarAjustes({ invPend: null }, true); pintar(); } });

function fijarClientId(v, inv) {
  const cid = String(v.cid || inv?.c || '').trim();
  if (!cid && !N.auth.clientId()) throw new Error('Falta el ID de aplicación de Microsoft. Pídele a quien te invitó el enlace completo, o escribe el ID.');
  if (cid) { if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cid)) throw new Error('El ID de aplicación no tiene el formato correcto (son 32 caracteres separados por guiones).'); guardarAjustes({ clientId: cid }, true); }
}

formularios({
  'bv-nueva': f => {
    const v = valores(f), nombre = (v.nombre || '').trim();
    if (!nombre) return toast('Escribe tu nombre', 'err');
    crearBaseNueva({ hogar: (v.hogar || '').trim() || 'Mi hogar', nombre, monedaBase: v.moneda || 'ARS' });
    alTerminar();
  },
  'bv-invitado': async f => {
    const v = valores(f);
    const inv = BV.inv || N.leerInvitacion(v.codigo);
    if (!inv) throw new Error('No reconozco ese enlace. Pídele a tu familiar que te lo envíe de nuevo.');
    fijarClientId(v, inv);
    const r = await conectar('unirse', { link: inv.l, hogar: inv.h });
    if (r !== 'redirigiendo') alTerminar();
  },
  'bv-mia': async f => {
    fijarClientId(valores(f), null);
    const r = await conectar('abrir');
    if (r !== 'redirigiendo') alTerminar();
  },
});
