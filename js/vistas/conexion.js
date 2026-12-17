// conexion.js — pasos con pantalla para conectar OneDrive, invitar familiares y elegir "quién soy".
import { S, guardarAjustes, vivos, alta, colorLibre } from '../store.js';
import { GRUPO_ID } from '../merge.js';
import * as N from '../nube.js';
import { hoja, confirmar, aviso, toast, ico, acciones, formularios, valores, campo, selectorCampo, copiar, avatar } from '../ui.js';
import { esc } from '../util.js';

const PARENTESCOS = ['Titular', 'Cónyuge / pareja', 'Hijo/a', 'Padre / madre', 'Otro familiar', 'Otro'];

// ---------- Conectar ----------
// modo: 'crear' (subir la base de este dispositivo a mi OneDrive), 'abrir' (traer mi base de OneDrive) o 'unirse' (enlace de un familiar).
export async function conectar(modo, datos = {}) {
  if (!N.auth.clientId()) throw new Error('Falta el ID de aplicación de Microsoft (Más > Ajustes > OneDrive).');
  const vuelta = { accion: modo, ...datos };
  if (!(await N.asegurarSesion(vuelta))) return 'redirigiendo';
  return continuar(vuelta);
}

export async function continuar(v) {
  switch (v?.accion) {
    case 'crear': {
      const { arch } = await N.buscarBasePropia();
      if (!arch) { await N.crearBaseEnNube(); toast('Listo: la base quedó en tu OneDrive'); return 'creada'; }
      const usar = await confirmar({
        titulo: 'Ya hay una base en tu OneDrive',
        texto: 'Encontré <b>FinanzasFamilia / finanzas.json</b>. Si es la tuya, lo mejor es usarla: se unirá con los datos de este dispositivo sin perder nada.',
        ok: 'Usarla y unir los datos',
      });
      if (!usar) return 'cancelado';
      const r = await N.abrirBasePropia(); avisoResultado(r); return 'unida';
    }
    case 'abrir': { const r = await N.abrirBasePropia(); avisoResultado(r); return 'abierta'; }
    case 'unirse': { const r = await N.unirseConEnlace(v.link); avisoResultado(r); return 'unida'; }
    default: return N.sincronizar();
  }
}
function avisoResultado(r) {
  if (r && r.ok === false && r.motivo !== 'offline') throw new Error(N.estado.msg || 'No se pudo sincronizar con OneDrive.');
  toast('Conectado a OneDrive');
}

// Continúa lo que quedó pendiente al volver de la página de Microsoft.
export async function procesarVuelta(retorno) {
  if (!retorno) return;
  if (!retorno.ok) {
    if (retorno.silencioso) return;                 // renovación silenciosa que no se pudo: queda el aviso "Reconectar"
    await aviso('No se pudo iniciar sesión', esc(retorno.descripcion || 'Microsoft canceló el inicio de sesión.') + '<br><br>Puedes intentarlo de nuevo desde Más > Ajustes > OneDrive.');
    return;
  }
  const v = retorno.vuelta;
  if (!v || v.accion === 'sync') return;
  const h = hoja({ titulo: 'Conectando con OneDrive', clase: 'chica', cuerpo: `<p class="center muted" style="padding:14px 0">${ico('refrescar', 28).replace('class="ico"', 'class="ico spin"')}<br>Un momento…</p>` });
  try { await continuar(v); }
  catch (e) { console.error(e); await h.cerrar(); await aviso('No se pudo conectar', esc(e.message || 'Ocurrió un error inesperado.')); return; }
  await h.cerrar();
}

// ---------- Invitar a un familiar ----------
export function abrirInvitar() {
  if (!S.aj.ref) return aviso('Primero conecta OneDrive', 'Para invitar a tu familia, antes hay que guardar la base en OneDrive.');
  const propio = !!S.aj.ref.propio;
  hoja({
    titulo: 'Invitar a un familiar', clase: 'ancha',
    cuerpo: `<p>Genera un enlace y envíalo por WhatsApp. Quien lo abra podrá instalar la app y trabajar sobre <b>la misma base</b>.</p>
      <div class="aviso">${ico('alerta', 20)}<div>Quien tenga el enlace podrá ver y modificar los datos. Envíalo solo a tu familia.</div></div>
      ${propio ? `<button class="btn pri bloque mb" data-act="inv-crear">${ico('enlace', 18)} Crear enlace de invitación</button>` : ''}
      <details class="mas" ${propio ? '' : 'open'}><summary>${propio ? 'O usar un enlace de OneDrive que ya tengas' : 'Usar un enlace de OneDrive'}</summary>
        <p class="muted small">En la app de OneDrive: carpeta <b>FinanzasFamilia</b> > Compartir > elige «Personas específicas» (o «Cualquier persona») con permiso para editar > copiar enlace.</p>
        <label class="campo"><span>Enlace de OneDrive</span><input name="lnk" placeholder="https://1drv.ms/…" autocomplete="off"></label>
        <button class="btn" data-act="inv-pegar">Armar invitación</button></details>
      <div data-inv></div>`,
  });
}
function mostrarInvitacion(cuerpo, enlaceOneDrive) {
  const url = N.enlaceInvitacion(enlaceOneDrive), hogar = S.db?.config?.hogar || 'la familia';
  const texto = `Te invito a usar Finanzas Familia (${hogar}). Abre este enlace, instala la app e inicia sesión con tu cuenta de Microsoft:\n${url}\n\n(En iPhone: instala la app desde Safari y, al abrirla, elige «Me invitó un familiar» y pega este mensaje.)`;
  const puedeCompartir = typeof navigator.share === 'function';
  cuerpo.querySelector('[data-inv]').innerHTML = `<div class="card mt"><h3>Enlace de invitación</h3>
    <pre class="cod" data-url>${esc(url)}</pre>
    <div class="row wrap"><button class="btn suave" data-act="copiar-txt" data-txt="${esc(texto)}">${ico('copiar', 16)} Copiar mensaje</button>
    ${puedeCompartir ? `<button class="btn suave" data-act="compartir-txt" data-txt="${esc(texto)}">Compartir…</button>` : ''}
    <a class="btn suave" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(texto)}">WhatsApp</a></div></div>`;
}

acciones({
  'inv-crear': async el => {
    el.disabled = true;
    try { mostrarInvitacion(el.closest('.hoja-cuerpo'), await N.crearEnlaceDeEdicion()); }
    catch (e) { toast(e.message || 'No se pudo crear el enlace', 'err'); }
    finally { el.disabled = false; }
  },
  'inv-pegar': el => {
    const c = el.closest('.hoja-cuerpo'), v = c.querySelector('[name=lnk]').value.trim();
    if (!/^https?:\/\//i.test(v)) return toast('Pega el enlace completo de OneDrive', 'err');
    mostrarInvitacion(c, v);
  },
  'copiar-txt': el => copiar(el.dataset.txt),
  'compartir-txt': async el => { try { await navigator.share({ title: 'Finanzas Familia', text: el.dataset.txt }); } catch { /* cancelado */ } },
});

// ---------- ¿Quién soy? ----------
let hojaYo = null;
export function elegirYo() {
  if (hojaYo) return Promise.resolve(false);
  return new Promise(res => {
    const ms = vivos('miembros').filter(m => m.activo !== false && m.id !== GRUPO_ID);
    hojaYo = hoja({
      titulo: '¿Quién eres?',
      cuerpo: `<p class="muted">Elige tu nombre: así cada registro queda a nombre de quien lo cargó.</p><div class="lista">
        ${ms.map(m => `<button class="fila" data-act="yo-elegir" data-id="${esc(m.id)}">${avatar(m)}<span class="grow tit">${esc(m.nombre)}</span><span class="muted small">${esc(m.parentesco || '')}</span></button>`).join('')}
        <button class="fila" data-act="yo-nuevo"><span class="tipoic">${ico('plus', 18)}</span><span class="grow tit">Soy otra persona</span></button></div>`,
      onCerrar: () => { hojaYo = null; res(!!S.aj.yo); },
    });
  });
}
acciones({
  'yo-elegir': el => { guardarAjustes({ yo: el.dataset.id }); hojaYo?.cerrar(); },
  'yo-nuevo': () => {
    if (!hojaYo) return;
    hojaYo.cuerpo.innerHTML = `<form data-form="yo-nuevo">${campo({ label: 'Tu nombre', name: 'nombre', req: true, attrs: 'autocomplete="given-name" maxlength="40"' })}
      ${selectorCampo({ label: 'Parentesco', name: 'parentesco', items: PARENTESCOS.map(t => ({ v: t, t })), valor: 'Otro familiar' })}
      <button class="btn pri bloque">Continuar</button></form>`;
    hojaYo.cuerpo.querySelector('input')?.focus();
  },
});
formularios({
  'yo-nuevo': f => {
    const v = valores(f), nombre = (v.nombre || '').trim();
    if (!nombre) return toast('Escribe tu nombre', 'err');
    const m = alta('miembros', { nombre, parentesco: v.parentesco || 'Otro familiar', color: colorLibre(), activo: true });
    guardarAjustes({ yo: m.id }); hojaYo?.cerrar();
  },
});
