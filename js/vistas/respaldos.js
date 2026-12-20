// respaldos.js — copias de seguridad (archivo local y OneDrive) y restauración.
import { S, config, guardarAjustes } from '../store.js';
import * as N from '../nube.js';
import { estadisticas } from '../merge.js';
import { leerCambios, planearCambios, describirPlan } from '../cambios.js';
import { pintar } from '../nav.js';
import { ico, hoja, confirmar, aviso, acciones, cambios, descargar, toast } from '../ui.js';
import { esc, fmtFecha } from '../util.js';

export const hace = ms => {
  if (!ms) return 'nunca';
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 45) return 'hace instantes';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return `hace ${Math.round(s / 86400)} días`;
};
const hora = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
function nombreAmigable(n) {
  const m = /^finanzas-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})\d{2}-?(.*)\.json$/i.exec(n);
  if (!m) return n;
  const etiqueta = { auto: 'automática', manual: 'manual', 'antes-de-restaurar': 'antes de restaurar', 'antes-de-importar': 'antes de importar' }[m[6]] || m[6];
  return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}${etiqueta ? ' · ' + etiqueta : ''}`;
}
const resumen = d => { const e = estadisticas(d); return `${e.movimientos} movimientos, ${e.cuentas} cuentas, ${e.miembros} miembros`; };

export function seccionRespaldos() {
  const nube = N.puedeRespaldarEnNube();
  const ult = Date.parse(config().ultimoRespaldo || '') || 0;
  return `<div class="card"><h3>Copias de seguridad</h3>
    <p class="muted small" style="margin-top:0">Tus datos ya viven en OneDrive y en este dispositivo. Las copias sirven para volver atrás si algo se borra o se carga mal.</p>
    <div class="row wrap">
      <button class="btn" data-act="resp-descargar">${ico('descarga', 16)} Descargar copia</button>
      <label class="btn" style="margin:0">${ico('subir', 16)} Restaurar desde archivo<input type="file" accept=".json,application/json" data-chg="resp-archivo" hidden></label>
      <label class="btn" style="margin:0">${ico('subir', 16)} Importar cambios<input type="file" accept=".json,application/json" data-chg="resp-cambios" hidden></label>
    </div>
    <p class="muted small" style="margin:8px 0 0">«Restaurar» deja todo como estaba en la copia. «Importar cambios» solo suma o corrige lo que trae un archivo de cambios y no elimina nada.</p>
    ${nube ? `<div class="row wrap mt"><button class="btn" data-act="resp-nube">${ico('nube', 16)} Guardar copia en OneDrive</button><button class="btn" data-act="resp-lista">Ver copias en OneDrive</button></div>
      <label class="chk mt"><input type="checkbox" data-chg="resp-auto" ${S.aj.respAuto === false ? '' : 'checked'}> Copia automática una vez por semana</label>
      <p class="muted small" style="margin:0">Última copia automática: ${ult ? fmtFecha(new Date(ult).toISOString().slice(0, 10)) : 'todavía ninguna'}. Se guardan las 15 más recientes en la carpeta «Respaldos» de OneDrive.</p>`
    : (S.aj.ref ? '<p class="muted small mt" style="margin-bottom:0">Las copias en OneDrive las guarda quien creó la base (este dispositivo solo tiene acceso al archivo).</p>' : '')}
  </div>`;
}

async function confirmarRestaurar(copia, origen) {
  const ok = await confirmar({
    titulo: 'Restaurar copia', ok: 'Restaurar', peligro: true,
    texto: `<b>${esc(origen)}</b><br>${esc(resumen(copia))}.<br><br>El contenido actual será reemplazado por el de la copia, <b>en todos los dispositivos de la familia</b>. Antes se guarda una copia del estado actual por si te arrepientes.`,
  });
  if (!ok) return;
  await N.restaurarCopia(copia);
  toast('Copia restaurada');
  pintar();
}

// Vista previa de «Importar cambios»: qué se agrega, qué se corrige y qué no se importa (con el motivo).
const htmlPlan = (plan, origen) => `<b>${esc(origen)}</b>${plan.descripcion ? '<br>' + esc(plan.descripcion) : ''}`
  + describirPlan(plan).map(s => `<br><br><b>${esc(s.titulo)}</b>${s.lineas.map(l => '<br>· ' + esc(l)).join('')}`).join('');

let hojaLista = null;
acciones({
  'resp-descargar': () => {
    const { nombre, texto } = N.textoRespaldoLocal();
    descargar(nombre, texto, 'application/json;charset=utf-8');
    toast('Copia descargada');
  },
  'resp-nube': async el => {
    el.disabled = true;
    try { await N.respaldoNube('manual'); toast('Copia guardada en OneDrive'); } finally { el.disabled = false; }
  },
  'resp-lista': async () => {
    const h = hojaLista = hoja({ titulo: 'Copias en OneDrive', cuerpo: '<p class="center muted" style="padding:16px">Buscando…</p>', onCerrar: () => { hojaLista = null; } });
    try {
      const l = await N.listarRespaldosNube();
      h.cuerpo.innerHTML = l.length
        ? `<div class="lista">${l.map(r => `<div class="fila" style="cursor:default"><div class="grow"><div class="tit">${esc(nombreAmigable(r.nombre))}</div><div class="sub">${Math.max(1, Math.round(r.tam / 1024))} KB</div></div><button class="btn chico" data-act="resp-rest-nube" data-d="${esc(r.d)}" data-i="${esc(r.i)}" data-n="${esc(nombreAmigable(r.nombre))}">Restaurar</button></div>`).join('')}</div>`
        : '<p class="vacio">Todavía no hay copias en OneDrive.</p>';
    } catch (e) { h.cuerpo.innerHTML = `<p class="vacio">${esc(e.message || 'No se pudo leer la carpeta de copias.')}</p>`; }
  },
  'resp-rest-nube': async el => {
    const copia = await N.leerRespaldoNube({ d: el.dataset.d, i: el.dataset.i });
    await hojaLista?.cerrar();
    await confirmarRestaurar(copia, 'Copia del ' + el.dataset.n);
  },
});

cambios({
  'resp-archivo': async el => {
    const f = el.files?.[0]; el.value = '';
    if (!f) return;
    let copia;
    try { copia = N.leerDoc(await f.text()); } catch (e) { return aviso('No se pudo leer la copia', esc(e.message)); }
    await confirmarRestaurar(copia, f.name);
  },
  'resp-cambios': async el => {
    const f = el.files?.[0]; el.value = '';
    if (!f) return;
    let cambios;
    try { cambios = leerCambios(await f.text()); } catch (e) { return aviso('No se pudo leer el archivo', esc(e.message)); }
    const plan = planearCambios(S.db, cambios);
    if (!plan.total) return aviso('No hay nada para importar', htmlPlan(plan, f.name) + '<br><br>No se cambió nada.');
    const ok = await confirmar({
      titulo: 'Importar cambios', ok: 'Importar',
      texto: htmlPlan(plan, f.name) + '<br><br>No se elimina nada. Antes se guarda una copia del estado actual por si te arrepientes, y los cambios llegan a todos los dispositivos de la familia.',
    });
    if (!ok) return;
    const hecho = await N.importarCambios(cambios);
    toast(hecho.total === 1 ? 'Se importó 1 cambio' : `Se importaron ${hecho.total} cambios`);
    pintar();
  },
  'resp-auto': el => guardarAjustes({ respAuto: el.checked }, true),
});
