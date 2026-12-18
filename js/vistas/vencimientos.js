// vencimientos.js — débitos directos que llegaron a su fecha.
//  · Los marcados «Registrarlo automáticamente al vencer» se registran solos (con la fecha programada) y quedan avisados en Inicio.
//  · Los demás abren un aviso para confirmar, corregir (Editar) u omitir cada uno.
// Esta app no tiene servidor: no puede avisar ni registrar con la app cerrada. La revisión corre al abrir la app (después de la
// primera sincronización), al volver a ella, cuando cambian los datos y cuando cambia el día.
import { S, guardarAjustes, onCambio, baja, bajaPendientes, recuperarPendientes, registrarCuotas } from '../store.js';
import * as C from '../calc.js';
import { hoy, esc } from '../util.js';
import { hoja, hojasAbiertas, acciones, toast } from '../ui.js';
import { vencimientos, idMov, registrable } from '../pendientes.js';
import { filaPendiente } from './pendientes.js';
import { abrirFormMov } from './formmov.js';

let aviso = null, interno = false, listo = false, enCurso = false, timer = 0, diaVisto = '';

// «Más tarde»: este dispositivo no vuelve a avisar de esos débitos hasta mañana (siguen en Pendientes, como vencidos).
const aplazados = () => { const a = S.aj.vencAplazado; return a && a.dia === hoy() ? new Set(a.ids || []) : new Set(); };
function aplazar(ids) {
  const a = aplazados(); ids.forEach(id => a.add(id));
  guardarAjustes({ vencAplazado: { dia: hoy(), ids: [...a] } }, true);
}
const porAvisar = () => { const ap = aplazados(); return vencimientos(S.db, hoy()).avisar.filter(p => !ap.has(p.id)); };
const pendiente = id => S.db.pendientes.find(x => x.id === id && !x._d);

// ---------- El aviso ----------
const pista = (p, idx, h) => C.pistaDeuda(S.db, idx, p, h);
function cuerpoAviso(lista) {
  const idx = C.indices(S.db), h = hoy();
  return `<p class="muted small" style="margin-top:0">Llegó la fecha de ${lista.length === 1 ? 'este débito directo' : 'estos débitos directos'}. Al confirmarlo se registra y afecta el saldo de la cuenta; si el importe cambió, corrígelo con «Editar».</p>
    ${lista.map(p => {
      const ok = registrable(S.db, p);
      return `<div class="av-item">${filaPendiente(p, idx, h, null)}
        ${p.auto && !ok ? '<div class="small neg" style="padding:0 4px 6px">Debía registrarse solo, pero la cuenta o el concepto ya no existe. Usa «Editar» para completar los datos.</div>' : ''}
        ${pista(p, idx, h) ? `<div class="small muted" style="padding:0 4px 6px">${esc(pista(p, idx, h))}</div>` : ''}
        <div class="row wrap av-acc">${ok ? `<button class="btn chico pri" data-act="av-conf" data-id="${esc(p.id)}">Confirmar</button>` : ''}<button class="btn chico" data-act="av-edit" data-id="${esc(p.id)}">Editar</button><button class="btn chico peligro" data-act="av-omit" data-id="${esc(p.id)}" title="No se registra esta cuota">Omitir</button></div></div>`;
    }).join('')}`;
}
function pintarAviso() {
  if (!aviso) return;
  const lista = porAvisar();
  if (!lista.length) { cerrarAviso(); return; }
  aviso.cuerpo.innerHTML = cuerpoAviso(lista);
  const regs = lista.filter(p => registrable(S.db, p)).length;
  aviso.$('.hoja-pie').innerHTML = `<button class="btn" data-act="av-luego">Más tarde</button>${regs > 1 ? `<button class="btn pri" data-act="av-todos">Confirmar todos (${regs})</button>` : ''}`;
}
async function cerrarAviso() {
  if (!aviso) return;
  const a = aviso; aviso = null; interno = true;
  const fin = a.cerrar(); interno = false;       // onCerrar corre de forma síncrona dentro de cerrar()
  await fin;
}
function abrirAviso() {
  aviso = hoja({
    titulo: 'Débitos para confirmar', cuerpo: '', pie: '<span></span>',
    // Cerrarlo de cualquier otra forma (X, tocar afuera, botón atrás) es lo mismo que «Más tarde».
    onCerrar: () => { if (!interno) { aplazar(porAvisar().map(p => p.id)); } aviso = null; },
  });
  pintarAviso();
}

// ---------- Deshacer ----------
function conDeshacer(ids, msg) {
  toast(msg, { accion: 'Deshacer', ms: 6500, fn: () => { ids.forEach(id => baja('movimientos', idMov(id))); aplazar(ids); } });
}

// ---------- Revisión ----------
export function revisarEn(ms = 1200) { clearTimeout(timer); timer = setTimeout(revisar, ms); }
function revisar() {
  if (!listo || enCurso || !S.db || document.hidden) return;
  const app = document.getElementById('app');
  if (!app || app.hidden) return revisarEn(5000);                       // todavía en la bienvenida o eligiendo quién eres
  if (aviso) { pintarAviso(); return; }                                  // ya está abierto: solo se actualiza
  if (hojasAbiertas() > 0) return revisarEn(5000);                       // no se interrumpe un formulario abierto
  enCurso = true;
  try {
    const { auto } = vencimientos(S.db, hoy());
    if (auto.length) {
      const n = registrarCuotas(auto, { auto: true });
      const prev = S.aj.avisoAuto?.ids || [];
      guardarAjustes({ avisoAuto: { ids: [...new Set([...prev, ...auto.map(p => p.id)])] } }, true);
      if (n) toast(n === 1 ? 'Se registró 1 débito automático' : `Se registraron ${n} débitos automáticos`, { ms: 5000 });
    }
    if (porAvisar().length) abrirAviso();
  } catch (e) { console.error(e); } finally { enCurso = false; }
}

// Se llama una vez, al terminar el arranque (después de la primera sincronización): así este dispositivo no registra solo
// algo que otro ya registró y todavía no le llegó.
export function habilitarVencimientos() { listo = true; diaVisto = hoy(); revisarEn(300); }
export function iniciarVencimientos() {
  document.addEventListener('visibilitychange', () => { if (!document.hidden) revisarEn(2500); });
  onCambio(origen => { if (origen === 'datos' || origen === 'sync') revisarEn(1200); });
  setInterval(() => { const d = hoy(); if (listo && d !== diaVisto) { diaVisto = d; revisarEn(500); } }, 30e3);
}

acciones({
  'av-conf': el => {
    const p = pendiente(el.dataset.id); if (!p) return pintarAviso();
    if (!registrable(S.db, p)) return toast('Faltan datos: usa «Editar»', 'err');
    registrarCuotas([p]); conDeshacer([p.id], 'Registrado'); pintarAviso();
  },
  'av-todos': () => {
    const regs = porAvisar().filter(p => registrable(S.db, p)); if (!regs.length) return;
    registrarCuotas(regs); conDeshacer(regs.map(p => p.id), regs.length === 1 ? 'Registrado' : `${regs.length} débitos registrados`); pintarAviso();
  },
  'av-edit': async el => {
    const p = pendiente(el.dataset.id); if (!p) return pintarAviso();
    aplazar([p.id]); await cerrarAviso();
    abrirFormMov({ pend: p, accion: 'registrar', tipo: p.tipo });
    revisarEn(3000);                                                      // cuando se cierre el formulario vuelve el aviso con lo que falte
  },
  'av-omit': el => {
    const p = pendiente(el.dataset.id); if (!p) return pintarAviso();
    bajaPendientes([p.id]);
    toast('Cuota omitida: no se registrará', { accion: 'Deshacer', ms: 6500, fn: () => { recuperarPendientes([p.id]); aplazar([p.id]); } });
    pintarAviso();
  },
  'av-luego': async () => {
    aplazar(porAvisar().map(p => p.id)); await cerrarAviso();
    toast('Quedan en Pendientes. Te lo recordaré mañana', { ms: 4500 });
  },
});
