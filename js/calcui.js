// calcui.js — conecta calculo.js con los campos de importe: todo <input data-calc="monto|tasa"> calcula al escribir.
//  · al escribir un operador, debajo del campo aparece "= resultado";
//  · al salir del campo, con Enter o con "=", la cuenta se reemplaza por su resultado;
//  · en el celular una barra sobre el teclado ofrece + − × ÷ ( ) = (el teclado numérico no trae esos signos).
// Va en el documento (delegación de eventos), así que funciona con cualquier formulario que se abra después.
import { esExpresion, evaluar, resolver } from './calculo.js';
import { fmtNum, fmtTasa } from './util.js';

const SIMBOLOS = [['+', 'Sumar'], ['−', 'Restar'], ['×', 'Multiplicar'], ['÷', 'Dividir'], ['(', 'Abrir paréntesis'], [')', 'Cerrar paréntesis'], ['=', 'Calcular']];
const esCampo = el => !!el && !!el.matches && el.matches('input[data-calc]');
const modoDe = inp => (inp.dataset.calc === 'tasa' ? 'tasa' : 'monto');
const aviso = inp => (inp.nextElementSibling && inp.nextElementSibling.classList.contains('calc-res') ? inp.nextElementSibling : null);

function mostrar(inp, texto, error = false) {
  let r = aviso(inp);
  if (!texto) { if (r) r.remove(); return; }
  if (!r) { r = document.createElement('small'); r.className = 'calc-res'; r.setAttribute('aria-live', 'polite'); inp.insertAdjacentElement('afterend', r); }
  r.textContent = texto; r.classList.toggle('err', error);
}

// Resultado provisorio mientras se escribe (si la cuenta está a medias no se avisa de ningún error todavía).
function previa(inp) {
  const modo = modoDe(inp), t = inp.value;
  if (!esExpresion(t)) return mostrar(inp, '');
  const v = evaluar(t, modo);
  return mostrar(inp, Number.isNaN(v) ? '' : `= ${modo === 'tasa' ? fmtTasa(v) : fmtNum(v)}`);
}

// Reemplaza la cuenta por su resultado. Devuelve false si no se puede calcular (y lo avisa debajo del campo).
export function resolverCampo(inp) {
  const t = inp.value, r = resolver(t, modoDe(inp));
  if (r === null) { mostrar(inp, 'No se puede calcular: revisa la cuenta', true); inp.setAttribute('aria-invalid', 'true'); return false; }
  inp.removeAttribute('aria-invalid');
  if (r !== t) { inp.value = r; inp.dispatchEvent(new Event('input', { bubbles: true })); }
  mostrar(inp, '');
  return true;
}
// Quita los resultados provisorios de un formulario (por ejemplo, al vaciarlo para cargar otro movimiento).
export function limpiarCalculo(raiz) { raiz.querySelectorAll('.calc-res').forEach(e => e.remove()); raiz.querySelectorAll('input[aria-invalid]').forEach(e => e.removeAttribute('aria-invalid')); }

// ---------- Barra de signos (solo en pantallas táctiles) ----------
let barra = null, activo = null, vigilante = 0;
const tactil = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

function crearBarra() {
  barra = document.createElement('div'); barra.className = 'calc-bar'; barra.hidden = true;
  barra.setAttribute('role', 'toolbar'); barra.setAttribute('aria-label', 'Signos para calcular');
  barra.innerHTML = SIMBOLOS.map(([s, t]) => `<button type="button" data-s="${s}" aria-label="${t}">${s}</button>`).join('');
  // Tocar la barra no debe sacarle el foco al campo: así el teclado sigue abierto.
  barra.addEventListener('mousedown', e => e.preventDefault());
  barra.addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (b && activo) insertar(activo, b.dataset.s); });
  document.body.appendChild(barra);
  const vv = window.visualViewport;
  if (vv) { vv.addEventListener('resize', ubicar); vv.addEventListener('scroll', ubicar); }
}
function insertar(inp, s) {
  if (s === '=') { resolverCampo(inp); }
  else {
    const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? a;
    inp.setRangeText(s, a, b, 'end');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  }
  if (document.activeElement !== inp) inp.focus({ preventScroll: true });
}
// La barra queda justo arriba del teclado: la distancia entre el borde de la pantalla y el borde visible.
function ubicar() {
  if (!barra || barra.hidden) return;
  const vv = window.visualViewport;
  barra.style.bottom = (vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0) + 'px';
}
function mostrarBarra(inp) {
  if (!tactil()) return;
  if (!barra) crearBarra();
  activo = inp; barra.hidden = false; ubicar();
  clearInterval(vigilante); vigilante = setInterval(() => { if (!esCampo(document.activeElement)) ocultarYa(); }, 700);
  setTimeout(() => { ubicar(); despejar(inp); }, 320);
}
// Si la barra tapa el campo (o su resultado), se desplaza la hoja para que quede a la vista.
function despejar(inp) {
  if (!barra || barra.hidden) return;
  const el = inp.closest('label') || inp, r = el.getBoundingClientRect(), b = barra.getBoundingClientRect();
  if (r.bottom > b.top - 6) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function ocultarYa() { if (barra) barra.hidden = true; activo = null; clearInterval(vigilante); vigilante = 0; }
function ocultarLuego() { setTimeout(() => { if (!esCampo(document.activeElement)) ocultarYa(); }, 150); }

// ---------- Eventos ----------
document.addEventListener('input', e => {
  const inp = e.target; if (!esCampo(inp)) return;
  inp.removeAttribute('aria-invalid');
  if (/=\s*$/.test(inp.value)) { inp.value = inp.value.replace(/\s*=+\s*$/, ''); resolverCampo(inp); return; }   // "=" al final: calcula ya
  previa(inp);
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !esCampo(e.target)) return;
  if (esExpresion(e.target.value)) { e.preventDefault(); resolverCampo(e.target); }   // Enter calcula; el siguiente Enter guarda
});
document.addEventListener('focusin', e => { if (esCampo(e.target)) { previa(e.target); mostrarBarra(e.target); } });
document.addEventListener('focusout', e => { if (esCampo(e.target)) { resolverCampo(e.target); ocultarLuego(); } });
