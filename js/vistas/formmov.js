// formmov.js — formulario de gastos, ingresos y transferencias.
// El mismo formulario sirve para: cargar un movimiento, programarlo en cuotas («renta»), y registrar o editar una cuota pendiente.
import { S, vivos, porId, alta, modificar, baja, recuperar, buscarOCrear, guardarAjustes, altaPendientes, modificarPendientes, registrarPendiente, yaRegistrada } from '../store.js';
import * as C from '../calc.js';
import { hoy, fechaValida, parseMonto, esc, cmpCodigo, fmtFecha, fmtMonto, diaSemana, DIAS, r2 } from '../util.js';
import { hoja, toast, confirmar, aviso, opciones, acciones, formularios, valores, infoBtn } from '../ui.js';
import { resolver } from '../calculo.js';
import { limpiarCalculo } from '../calcui.js';
import { INFO_BENEFICIARIOS, INFO_CUOTAS, INFO_DEBITO } from '../textos.js';
import { FRECUENCIAS, frecuencia, porMeses, ORDINALES, DIAS_SEM, MAX_CUOTAS, generarFechas, repartir } from '../recurrencia.js';
import { crearSerie, desdeAqui, datosParaRegistrar, etiquetaCuota, idPend, CAMPOS_EDITABLES } from '../pendientes.js';
import { ir, NAV } from '../nav.js';

const TXT = { G: ['Pagado desde', 'Concepto del gasto'], I: ['Depositado en', 'Concepto del ingreso'], T: ['Desde la cuenta', ''] };
let h = null; // hoja abierta

const fondos = sel => vivos('cuentas').filter(c => C.esFondo(c) && c.imputable && (c.activo !== false || c.id === sel)).sort((a, b) => cmpCodigo(a.codigo, b.codigo));
export function optsFondos(sel, excluir) {
  const f = fondos(sel);
  const g = (tipo, t) => { const l = f.filter(c => c.tipo === tipo && c.id !== excluir); return l.length ? `<optgroup label="${t}">${l.map(c => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.nombre)} (${c.moneda})</option>`).join('')}</optgroup>` : ''; };
  return g('A', 'Fondos') + g('P', 'Tarjetas y deudas');
}
export function optsConceptos(tipo, sel, vacio = 'Elegir concepto…') {
  const idx = C.indices(S.db), grupos = new Map();
  const lista = vivos('cuentas').filter(c => c.tipo === tipo && c.imputable && (c.activo !== false || c.id === sel)).sort((a, b) => cmpCodigo(a.codigo, b.codigo));
  for (const c of lista) {
    const r = C.ancestro(idx, c, 2), k = r?.id || '-';
    if (!grupos.has(k)) grupos.set(k, { n: !r || r.id === c.id ? 'Otros' : r.nombre, items: [] });
    grupos.get(k).items.push(c);
  }
  return (vacio === null ? '' : `<option value="">${esc(vacio)}</option>`) + [...grupos.values()].map(g => `<optgroup label="${esc(g.n)}">${g.items.map(c => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('')}</optgroup>`).join('');
}
const nombres = t => vivos(t).filter(r => r.activo !== false).map(r => `<option value="${esc(r.nombre)}">`).join('');
const numTxt = n => (n || n === 0 ? String(n).replace('.', ',') : '');

// ---------- Cuotas (renta): textos y lectura de lo que se eligió ----------
const mayus = t => t.charAt(0).toUpperCase() + t.slice(1);
const num = s => { const t = String(s ?? '').trim(); return /^\d+$/.test(t) ? Number(t) : NaN; };
const abrev = iso => `${DIAS[diaSemana(iso)].slice(0, 3)} ${fmtFecha(iso)}`;
const textoDia = fecha => {
  const d = Number((fecha || '').slice(8, 10));
  return !d ? 'El mismo día de cada mes' : d > 28 ? `El mismo día (el ${d}; si el mes es más corto, el último)` : `El mismo día (el ${d} de cada mes)`;
};
// «el segundo miércoles»: qué número de miércoles del mes es esa fecha (el quinto cuenta como el último).
const ordenDe = fecha => { const n = Math.ceil(Number((fecha || '').slice(8, 10)) / 7); return n >= 5 ? -1 : Math.max(1, n); };
const modoCuotas = f => (f.enCuotas?.checked ? (f.modoImp.value === 'total' ? 'total' : 'cuota') : '');

// Débito directo: la casilla y, si se marca, «registrarlo solo». Sirve al programar cuotas y al editar una cuota pendiente.
function bloqueDebito(p = {}) {
  return `<label class="chk"><input type="checkbox" name="debito" value="1"${p.debito ? ' checked' : ''} disabled> Débito directo: lo cobra solo el banco o la tarjeta ${infoBtn(INFO_DEBITO, 'Débito directo')}</label>
    <label class="chk sub-chk" id="w-auto" hidden><input type="checkbox" name="auto" value="1"${p.auto ? ' checked' : ''} disabled> Registrarlo automáticamente al llegar la fecha</label>
    <p class="small muted" id="n-debito" hidden>Si no lo marcas, ese día te aviso para que lo confirmes (y puedas corregir el importe).</p>`;
}

function bloqueCuotas(d) {
  const regla = [['dia', textoDia(d.fecha)], ['ultimo', 'El último día del mes'], ['habil1', 'El primer día hábil del mes (lunes a viernes)'], ['habilU', 'El último día hábil del mes (lunes a viernes)'],
    ['nesimo', 'Un día de la semana: el primer lunes, el último viernes…']];
  return `<label class="chk" id="w-cuotas"><input type="checkbox" name="enCuotas" value="1"> En cuotas (renta): programar varias fechas ${infoBtn(INFO_CUOTAS, 'Cuotas y pendientes')}</label>
    <div id="b-cuotas" class="bloque-cuotas" hidden>
      <div class="grid g2">
        <label class="campo"><span>Cantidad de cuotas</span><input name="nCuotas" inputmode="numeric" maxlength="3" value="12" disabled></label>
        <label class="campo"><span>Se repite</span><select name="frec" disabled>${opciones(FRECUENCIAS.map(x => ({ v: x.id, t: x.nombre })), 'mes')}</select></label>
      </div>
      <label class="campo" id="w-regla" hidden><span>Fecha de cada cuota</span><select name="regla" disabled>${opciones(regla.map(([v, t]) => ({ v, t })), 'dia')}</select></label>
      <div class="grid g2" id="w-nesimo" hidden>
        <label class="campo"><span>Cuál</span><select name="nOrd" disabled>${opciones(ORDINALES.map(o => ({ v: o.v, t: mayus(o.t) })), ordenDe(d.fecha))}</select></label>
        <label class="campo"><span>Día de la semana</span><select name="nDow" disabled>${opciones(DIAS_SEM.map((t, i) => ({ v: i, t: mayus(t) })), diaSemana(d.fecha))}</select></label>
      </div>
      <label class="campo"><span>El importe de arriba es</span><select name="modoImp" disabled>${opciones([{ v: 'cuota', t: 'El de cada cuota' }, { v: 'total', t: 'El total (se reparte entre las cuotas)' }], 'cuota')}</select></label>
      ${bloqueDebito()}
      <p id="vista-cuotas" class="vista-cuotas" aria-live="polite"></p>
    </div>`;
}

// Lo elegido en el formulario, listo para generarFechas / crearSerie.
function leerSerie(v) {
  const frec = v.frec, meses = porMeses(frec);
  const regla = !meses ? { t: 'dia' } : v.regla === 'nesimo' ? { t: 'nesimo', n: Number(v.nOrd), dow: Number(v.nDow) } : { t: v.regla || 'dia' };
  return { frec, regla, cuotas: num(v.nCuotas), modo: v.modoImp === 'total' ? 'total' : 'cuota' };
}
const armarSerie = (v, dat) => crearSerie({ base: dat, inicio: v.fecha, ...leerSerie(v) });

export function abrirFormMov({ id, tipo = 'G', datos = {}, pend = null, accion = '', cuotas = false } = {}) {
  const ed = id ? porId('movimientos', id) : null;
  const pe = !ed && pend && (accion === 'registrar' || accion === 'editar') ? pend : null;   // una cuota pendiente que se registra o se edita
  const d = ed ? { ...ed }
    : pe ? { ...datosParaRegistrar(pe), fecha: accion === 'registrar' && pe.fecha > hoy() ? hoy() : pe.fecha }
      : { tipo, fecha: hoy(), cuentaId: S.aj.ultCuenta || '', miembroId: S.aj.yo || '', ...datos };
  if (!d.cuentaId || !porId('cuentas', d.cuentaId) || porId('cuentas', d.cuentaId)._d) d.cuentaId = fondos()[0]?.id || '';
  const prov = porId('proveedores', d.proveedorId), ben = porId('beneficiarios', d.beneficiarioId);
  // Miembro sugerido: el dueño del concepto o de la cuenta (si lo tienen); si no, quien usa este dispositivo.
  // Solo en movimientos nuevos y mientras nadie lo cambie a mano.
  const idx0 = C.indices(S.db), porDefecto = S.aj.yo || '';
  const duenoDe = (cuentaId, conceptoId) => C.duenoExplicito(idx0, idx0.cuentas.get(conceptoId)) || C.duenoExplicito(idx0, idx0.cuentas.get(cuentaId));
  let tocado = !!ed || !!pe || datos.miembroId !== undefined;
  if (!tocado) d.miembroId = duenoDe(d.cuentaId, d.conceptoId) || porDefecto;
  let ordenTocado = false;
  const miembros = [...vivos('miembros')].filter(m => m.activo !== false || m.id === d.miembroId).sort(C.ordenMiembros);
  const radio = ['G:Gasto', 'I:Ingreso', 'T:Transferencia'].map(x => { const [v, t] = x.split(':'); return `<label><input type="radio" name="tipo" value="${v}"${d.tipo === v ? ' checked' : ''}>${t}</label>`; }).join('');
  const etq = pe ? etiquetaCuota(pe) : '';
  const nSig = pe && accion === 'editar' ? desdeAqui(S.db, pe).length - 1 : 0;
  const nota = !pe ? '' : `<p class="nota-cuota">${accion === 'registrar'
    ? `Programado para el <b>${fmtFecha(pe.fecha)}</b>${etq ? ` · cuota ${etq}` : ''}. Al registrarlo se suma o se descuenta en la cuenta y deja de estar pendiente.${C.pistaDeuda(S.db, C.indices(S.db), pe, hoy()) ? ' ' + esc(C.pistaDeuda(S.db, C.indices(S.db), pe, hoy())) : ''}`
    : `Programado para el <b>${fmtFecha(pe.fecha)}</b>${etq ? ` · cuota ${etq}` : ''}. Todavía no afecta ningún saldo.`}</p>`;
  const cuerpo = `<form id="f-mov" data-form="mov" autocomplete="off" novalidate>
    <input type="hidden" name="movId" value="${esc(id || '')}"><input type="hidden" name="pendId" value="${esc(pe?.id || '')}"><input type="hidden" name="accion" value="${esc(pe ? accion : '')}">
    ${nota}
    <div class="seg">${radio}</div>
    <label class="campo"><span id="l-importe">Importe</span><input class="importe-grande num" name="importe" inputmode="decimal" data-calc="monto" placeholder="0,00" value="${esc(numTxt(d.importe))}"></label>
    <label class="campo"><span id="l-fecha">${pe ? (accion === 'registrar' ? 'Fecha del movimiento' : 'Fecha de esta cuota') : 'Fecha'}</span><input type="date" name="fecha" value="${esc(d.fecha)}"></label>
    ${ed || pe ? '' : bloqueCuotas(d)}
    <label class="campo"><span id="l-cuenta">Cuenta</span><select name="cuentaId">${optsFondos(d.cuentaId)}</select></label>
    <label class="campo" data-solo="T"><span>Hacia la cuenta</span><select name="destinoId">${optsFondos(d.destinoId, d.cuentaId)}</select></label>
    <label class="campo" id="w-impdest" hidden><span id="l-impdest">Importe que ingresa</span><input name="importeDestino" inputmode="decimal" data-calc="monto" value="${esc(numTxt(d.importeDestino))}"></label>
    <label class="campo" data-solo="G,I"><span id="l-conc">Concepto</span><select name="conceptoId" data-tipo="${d.tipo === 'I' ? 'I' : 'G'}">${optsConceptos(d.tipo === 'I' ? 'I' : 'G', d.conceptoId)}</select></label>
    <label class="campo"><span>Detalle</span><input name="detalle" value="${esc(d.detalle || '')}" placeholder="Opcional" maxlength="140"></label>
    <label class="campo" data-solo="G"><span>Proveedor</span><input name="proveedor" list="dl-prov" value="${esc(prov?.nombre || '')}" placeholder="Escribe para buscar o crear nuevo"></label>
    <label class="campo" data-solo="G,I,T"><span><span id="l-ben">Beneficiario</span> ${infoBtn(INFO_BENEFICIARIOS, 'Beneficiarios')}</span><input name="beneficiario" list="dl-ben" value="${esc(ben?.nombre || '')}" placeholder="Opcional"></label>
    <label class="campo"><span>Miembro de la familia</span><select name="miembroId">${opciones(miembros.map(m => ({ v: m.id, t: m.nombre })), d.miembroId, 'Según la cuenta (o Grupo Familiar)')}</select></label>
    <details class="mas"${d.comprobante || d.notas ? ' open' : ''}><summary>Más datos</summary>
      <label class="campo" data-solo-mov><span>Nº de comprobante</span><input name="comprobante" value="${esc(d.comprobante || '')}"></label>
      <label class="campo"><span>Notas</span><textarea name="notas" rows="2">${esc(d.notas || '')}</textarea></label>
      <label class="chk" data-solo-mov><input type="checkbox" name="conciliado" value="1"${d.conciliado ? ' checked' : ''}> Conciliado con el resumen del banco / tarjeta</label>
    </details>
    ${pe && accion === 'editar' ? bloqueDebito(pe) : ''}
    ${nSig > 0 ? `<label class="chk"><input type="checkbox" name="aplicarSig" value="1"> Aplicar estos cambios (menos la fecha) también a las ${nSig} cuota${nSig > 1 ? 's' : ''} siguiente${nSig > 1 ? 's' : ''}</label>` : ''}
    <datalist id="dl-prov">${nombres('proveedores')}</datalist><datalist id="dl-ben">${nombres('beneficiarios')}</datalist>
  </form>`;
  const pie = (ed ? '<button type="button" class="btn peligro" data-act="mov-eliminar">Eliminar</button><button type="button" class="btn" data-act="mov-duplicar">Duplicar</button>'
    : pe ? '' : '<button type="button" class="btn" data-act="mov-otro">Guardar y nuevo</button>')
    + `<button type="submit" form="f-mov" class="btn pri" id="b-guardar">${pe ? (accion === 'registrar' ? 'Registrar' : 'Guardar') : 'Guardar'}</button>`;
  h = hoja({ titulo: ed ? 'Editar movimiento' : pe ? (accion === 'registrar' ? `Registrar ${etq ? 'cuota ' + etq : 'pendiente'}` : `Editar ${etq ? 'cuota ' + etq : 'pendiente'}`) : 'Nuevo movimiento', cuerpo, pie, onCerrar: () => { h = null; } });
  const f = h.$('form');
  aplicarTipo(f);
  if (ed || pe) aplicarSoloMov(f, !!pe && accion === 'editar');
  if (pe && accion === 'editar') aplicarDebito(f, true);
  const sugerirMiembro = () => {
    if (tocado) return;
    const pre = duenoDe(f.cuentaId.value, f.tipo.value === 'T' ? '' : f.conceptoId.value);
    f.miembroId.value = pre && [...f.miembroId.options].some(o => o.value === pre) ? pre : porDefecto;
  };
  f.addEventListener('change', e => {
    const n = e.target.name;
    if (n === 'miembroId') tocado = true;
    else if (n === 'tipo') { aplicarTipo(f); sugerirMiembro(); }
    else if (n === 'cuentaId') { const dv = f.destinoId.value; f.destinoId.innerHTML = optsFondos(dv, f.cuentaId.value); actualizarMoneda(f); sugerirMiembro(); }
    else if (n === 'destinoId') actualizarMoneda(f);
    else if (n === 'conceptoId') sugerirMiembro();
    if (n === 'debito' || n === 'auto') { aplicarDebito(f, f.enCuotas ? f.enCuotas.checked : true); if (f.enCuotas?.checked) vistaCuotas(f); }
    if (!f.enCuotas) return;
    if (n === 'nOrd' || n === 'nDow') ordenTocado = true;
    if (n === 'fecha' && !ordenTocado && fechaValida(f.fecha.value)) { f.nOrd.value = String(ordenDe(f.fecha.value)); f.nDow.value = String(diaSemana(f.fecha.value)); }
    if (['enCuotas', 'frec', 'regla', 'nOrd', 'nDow', 'modoImp', 'fecha', 'cuentaId', 'destinoId', 'tipo'].includes(n)) aplicarCuotas(f);
  });
  f.addEventListener('input', e => {
    if (e.target.name === 'proveedor') { sugerirConcepto(f); sugerirMiembro(); }
    if (f.enCuotas?.checked && ['importe', 'importeDestino', 'nCuotas', 'fecha'].includes(e.target.name)) vistaCuotas(f);
  });
  if (cuotas && f.enCuotas) { f.enCuotas.checked = true; aplicarCuotas(f); }
  if (!ed && !pe) setTimeout(() => f.importe.focus(), 250);
  return h;
}

function aplicarTipo(f) {
  const t = f.tipo.value;
  f.querySelectorAll('[data-solo]').forEach(el => {
    const on = el.dataset.solo.split(',').includes(t);
    el.hidden = !on; el.querySelectorAll('input,select').forEach(i => { i.disabled = !on; });
  });
  document.getElementById('l-cuenta').textContent = TXT[t][0];
  if (t !== 'T') {
    document.getElementById('l-conc').textContent = TXT[t][1];
    const sel = f.conceptoId;
    if (sel.dataset.tipo !== t) { sel.innerHTML = optsConceptos(t, ''); sel.dataset.tipo = t; }
  }
  document.getElementById('l-ben').textContent = t === 'I' ? 'Origen del ingreso (beneficiario)' : t === 'T' ? 'Beneficiario de la transferencia' : 'Beneficiario';
  actualizarMoneda(f);
}
function actualizarMoneda(f) {
  const t = f.tipo.value, o = porId('cuentas', f.cuentaId.value), dest = porId('cuentas', f.destinoId.value), modo = modoCuotas(f);
  const de = modo === 'total' ? 'Importe total' : modo === 'cuota' ? 'Importe de cada cuota' : 'Importe';
  document.getElementById('l-importe').textContent = de + (o ? ` (${o.moneda})` : '');
  const w = document.getElementById('w-impdest');
  const dif = t === 'T' && o && dest && o.moneda !== dest.moneda;
  w.hidden = !dif; w.querySelector('input').disabled = !dif;
  if (dif) document.getElementById('l-impdest').textContent = `${modo === 'total' ? 'Importe total' : modo === 'cuota' ? 'Importe de cada cuota' : 'Importe'} que ingresa (${dest.moneda})`;
}
function sugerirConcepto(f) {
  if (f.tipo.value !== 'G' || f.conceptoId.value) return;
  const p = buscarOCrear('proveedores', f.proveedor.value, {}, false);
  if (p?.reg.conceptoId && [...f.conceptoId.options].some(o => o.value === p.reg.conceptoId)) f.conceptoId.value = p.reg.conceptoId;
}

// El comprobante y la conciliación son del movimiento real: una cuota programada todavía no los tiene.
function aplicarSoloMov(f, ocultar) {
  f.querySelectorAll('[data-solo-mov]').forEach(el => { el.hidden = ocultar; el.querySelectorAll('input,select').forEach(i => { i.disabled = ocultar; }); });
}
const mostrar = (id, on) => { const el = document.getElementById(id); if (el) { el.hidden = !on; el.querySelectorAll('input,select').forEach(i => { i.disabled = !on; }); } };

// «Registrarlo automáticamente» solo aparece si es un débito directo; sin eso no hay nada que enviar.
function aplicarDebito(f, activo) {
  if (!f.debito) return;
  f.debito.disabled = !activo;
  const deb = activo && f.debito.checked;
  mostrar('w-auto', deb);
  const n = document.getElementById('n-debito'); if (n) n.hidden = !(deb && !f.auto.checked);
}

// Muestra u oculta lo de las cuotas según la casilla, la frecuencia y la regla elegidas, y refresca la vista previa.
function aplicarCuotas(f) {
  const on = !!f.enCuotas?.checked, b = document.getElementById('b-cuotas'); if (!b) return;
  b.hidden = !on; b.querySelectorAll('input,select').forEach(i => { i.disabled = !on; });
  const meses = on && porMeses(f.frec.value);
  mostrar('w-regla', meses); mostrar('w-nesimo', meses && f.regla.value === 'nesimo');
  f.regla.options[0].textContent = textoDia(f.fecha.value);
  aplicarSoloMov(f, on);
  aplicarDebito(f, on);
  document.getElementById('l-fecha').textContent = on ? 'Fecha de la primera cuota' : 'Fecha';
  h?.$('[data-act="mov-otro"]')?.toggleAttribute('hidden', on);
  document.getElementById('b-guardar').textContent = on ? 'Programar cuotas' : 'Guardar';
  actualizarMoneda(f);
  if (on) vistaCuotas(f);
}

// «12 cuotas mensuales · de $ 1.000,00 · desde lun 11/01/2027 hasta vie 10/12/2027», o qué falta completar.
function vistaCuotas(f) {
  const el = document.getElementById('vista-cuotas'); if (!el) return;
  const v = valores(f), s = leerSerie(v), err = t => { el.classList.add('err'); el.textContent = t; };
  el.classList.remove('err');
  if (!Number.isInteger(s.cuotas) || s.cuotas < 1) return err('Indica cuántas cuotas son (un número entero, desde 1).');
  if (s.cuotas > MAX_CUOTAS) return err(`Como máximo ${MAX_CUOTAS} cuotas por vez.`);
  if (!fechaValida(v.fecha)) return err('Elige la fecha de la primera cuota.');
  const fechas = generarFechas({ inicio: v.fecha, frec: s.frec, cuotas: s.cuotas, regla: s.regla });
  if (fechas.length !== s.cuotas) return err('No se pueden calcular las fechas con esos datos.');
  const mon = porId('cuentas', v.cuentaId)?.moneda || 'ARS';
  const txt = resolver(v.importe, 'monto'), imp = txt === null ? 0 : parseMonto(txt);
  const partes = [], n = s.cuotas, fr = frecuencia(s.frec);
  if (!fr) return err('Elige cada cuánto se repite.');
  partes.push(n === 1 ? `<b>1 movimiento pendiente</b> para el ${abrev(fechas[0])}.` : `<b>${n} cuotas ${fr.plural}</b>, desde el <b>${abrev(fechas[0])}</b> hasta el <b>${abrev(fechas[n - 1])}</b>.`);
  if (n > 2) partes.push(`Fechas: ${(n <= 6 ? fechas : [...fechas.slice(0, 3), '…', fechas[n - 1]]).map(x => (x === '…' ? x : fmtFecha(x).slice(0, 5))).join(', ')}.`);
  if (imp > 0) {
    const montos = s.modo === 'total' ? repartir(imp, n) : Array(n).fill(r2(imp));
    if (!montos.length) return err('El total es muy chico para repartirlo en tantas cuotas.');
    const min = Math.min(...montos), max = Math.max(...montos), total = r2(montos.reduce((a, b) => a + b, 0));
    partes.push((min === max ? `Cada cuota: <b>${fmtMonto(min, mon)}</b>.` : `Cada cuota: de <b>${fmtMonto(min, mon)}</b> a <b>${fmtMonto(max, mon)}</b> (los centavos que sobran van a las últimas).`) + (n > 1 ? ` Total: <b>${fmtMonto(total, mon)}</b>.` : ''));
  }
  const pasadas = fechas.filter(x => x <= hoy()).length;
  if (v.debito && v.auto) partes.push(`Débito directo automático: se registra solo al llegar cada fecha${pasadas ? `; ${pasadas === 1 ? 'la cuota con fecha de hoy o anterior se registrará' : `las ${pasadas} cuotas con fecha de hoy o anterior se registrarán`} ahora mismo` : ''}.`);
  else if (v.debito) partes.push(`Débito directo: al llegar cada fecha se te avisa para que lo confirmes${pasadas ? ` (${pasadas === 1 ? 'una ya llegó' : `${pasadas} ya llegaron`}: se te avisa apenas guardes)` : ''}.`);
  else if (fechas[0] < hoy()) partes.push('La primera cuota ya pasó: quedará como vencida en Pendientes.');
  if (!v.debito || !v.auto) partes.push('Mientras estén pendientes no afectan ningún saldo; las registras tú cuando corresponda.');
  else partes.push('Hasta que se registren, no afectan ningún saldo.');
  el.innerHTML = partes.join(' ');
}

function guardarForm(f, { nuevo = false } = {}) {
  const v = valores(f), tipo = v.tipo, txtImp = resolver(v.importe, 'monto');   // una cuenta a medio resolver ("100+50") se calcula acá
  if (txtImp === null) { toast('No se puede calcular el importe: revisa la cuenta', 'err'); f.importe.focus(); return false; }
  const importe = parseMonto(txtImp);
  if (!(importe > 0)) { toast('Ingresa un importe mayor a cero', 'err'); f.importe.focus(); return false; }
  if (!fechaValida(v.fecha)) { toast('La fecha no es válida', 'err'); return false; }
  if (!v.cuentaId) { toast('Falta la cuenta de fondos. Crea una en Más > Plan de cuentas.', 'err'); return false; }
  const dat = {
    tipo, fecha: v.fecha, cuentaId: v.cuentaId, importe, detalle: (v.detalle || '').trim(), comprobante: (v.comprobante || '').trim(),
    notas: (v.notas || '').trim(), miembroId: v.miembroId || '', conciliado: !!v.conciliado,
    destinoId: '', importeDestino: null, conceptoId: '', proveedorId: '', beneficiarioId: '',
  };
  if (tipo === 'T') {
    if (!v.destinoId) { toast('Elige la cuenta de destino', 'err'); return false; }
    if (v.destinoId === v.cuentaId) { toast('El origen y el destino deben ser distintos', 'err'); return false; }
    dat.destinoId = v.destinoId;
    const o = porId('cuentas', v.cuentaId), d = porId('cuentas', v.destinoId);
    if (o.moneda !== d.moneda) {
      const txtDest = resolver(v.importeDestino, 'monto');
      if (txtDest === null) { toast('No se puede calcular el importe que ingresa: revisa la cuenta', 'err'); return false; }
      const imp = parseMonto(txtDest);
      if (!(imp > 0)) { toast(`Indica el importe que ingresa en ${d.moneda}`, 'err'); return false; }
      dat.importeDestino = imp;
    } else dat.importeDestino = importe;
  } else {
    if (!v.conceptoId) { toast('Elige un concepto', 'err'); return false; }
    dat.conceptoId = v.conceptoId;
  }
  if (v.enCuotas || v.accion === 'editar') { dat.debito = !!v.debito; dat.auto = !!(v.debito && v.auto); }     // solo en cuotas programadas
  // Todo lo que puede fallar se revisa antes de crear proveedores o beneficiarios nuevos.
  if (v.enCuotas) { const r = armarSerie(v, dat); if (r.error) { toast(r.error, 'err'); return false; } }
  if (v.accion === 'registrar' && yaRegistrada(v.pendId)) {
    aviso('Ya está registrada', 'Esta cuota ya se registró (quizás desde otro dispositivo). Búscala en Movimientos.'); h?.cerrar(); return false;
  }
  if (v.accion === 'editar' && !porId('pendientes', v.pendId)) { toast('Esta cuota ya no existe', 'err'); h?.cerrar(); return false; }
  if (tipo === 'G' && (v.proveedor || '').trim()) {
    const r = buscarOCrear('proveedores', v.proveedor, { conceptoId: v.conceptoId });
    dat.proveedorId = r.reg.id; if (r.nuevo) toast(`Proveedor nuevo: ${r.reg.nombre}`);
  }
  if ((v.beneficiario || '').trim()) {
    const r = buscarOCrear('beneficiarios', v.beneficiario, tipo === 'T' ? {} : { conceptoId: v.conceptoId });
    dat.beneficiarioId = r.reg.id; if (r.nuevo) toast(`Beneficiario nuevo: ${r.reg.nombre}`);
  }
  guardarAjustes({ ultCuenta: dat.cuentaId }, true);
  if (v.enCuotas) {
    const { filas } = armarSerie(v, dat);
    altaPendientes(filas);
    toast(filas.length === 1 ? 'Se programó 1 pendiente' : `Se programaron ${filas.length} cuotas`, { accion: 'Ver', fn: () => ir('pendientes'), ms: 6000 });
    h?.cerrar(); return true;
  }
  if (v.accion === 'registrar') { registrarPendiente(v.pendId, dat); toast('Registrado'); h?.cerrar(); return true; }
  if (v.accion === 'editar') {
    const p = porId('pendientes', v.pendId), campos = Object.fromEntries(CAMPOS_EDITABLES.map(c => [c, dat[c]]));
    modificarPendientes([p.id], { ...campos, fecha: v.fecha });
    if (v.aplicarSig) modificarPendientes(desdeAqui(S.db, p).filter(x => x.id !== p.id).map(x => x.id), campos);
    toast('Cuota guardada'); h?.cerrar(); return true;
  }
  if (v.movId) modificar('movimientos', v.movId, dat); else alta('movimientos', dat);
  if (nuevo) {
    ['importe', 'importeDestino', 'detalle', 'proveedor', 'beneficiario', 'comprobante', 'notas'].forEach(n => { if (f[n]) f[n].value = ''; });
    f.conciliado.checked = false; limpiarCalculo(f); f.importe.focus(); toast('Guardado. Puedes cargar otro.');
  } else { toast('Movimiento guardado'); h?.cerrar(); }
  return true;
}

formularios({ mov: f => guardarForm(f) });
acciones({
  'mov-otro': el => guardarForm(el.closest('.hoja').querySelector('form'), { nuevo: true }),
  'mov-eliminar': async el => {
    const id = el.closest('.hoja').querySelector('[name=movId]').value, deCuota = !!idPend(id);
    const texto = 'Se eliminará este movimiento y los saldos se recalcularán.' + (deCuota ? ' Viene de una cuota programada, que volverá a quedar pendiente (si ya no la necesitas, elimínala desde Pendientes).' : '');
    if (!await confirmar({ titulo: 'Eliminar movimiento', texto, ok: 'Eliminar', peligro: true })) return;
    baja('movimientos', id);
    await h?.cerrar();
    toast('Movimiento eliminado', { accion: 'Deshacer', fn: () => recuperar('movimientos', id), ms: 6000 });
  },
  'mov-duplicar': async el => {
    const f = el.closest('.hoja').querySelector('form'); const m = porId('movimientos', f.movId.value);
    await h?.cerrar();
    abrirFormMov({ tipo: m.tipo, datos: { ...m, id: undefined, fecha: hoy(), conciliado: false } });
  },
  'nuevo-mov': () => abrirFormMov({ cuotas: NAV.actual === 'pendientes' }),      // desde Pendientes, el botón + programa cuotas
});
