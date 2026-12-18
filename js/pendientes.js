// pendientes.js — movimientos programados («renta», cuotas) que todavía no ocurrieron (puro, sin DOM ni almacenamiento).
//
// Cada cuota es un registro de la tabla «pendientes»; no es un movimiento, así que no toca ningún saldo ni reporte
// salvo el Presupuesto. Una cuota está «registrada» cuando existe un movimiento vivo con id 'r:' + id de la cuota:
//  · si dos dispositivos la registran a la vez, la fusión de cambios junta los dos movimientos en uno solo;
//  · si ese movimiento se elimina, la cuota vuelve a quedar pendiente sin tocar nada más;
//  · si se elimina la cuota después de registrarla, el movimiento queda tal cual (ya es un hecho).
//
// Débito directo (seguros, el pago total de la tarjeta…): lo cobra solo el banco o la tarjeta en la fecha. Una cuota marcada
// `debito` no se pasa a Registrados sin que la persona lo sepa: al llegar la fecha la app avisa para que la confirme; si además
// está marcada `auto`, se registra sola (una única vez: `autoHecho` evita que, si después se elimina ese movimiento, vuelva a registrarse).
import { generarFechas, repartir, frecuencia, porMeses, textoRegla, nombreFrecuencia, MAX_CUOTAS } from './recurrencia.js';
import { uid, r2, fechaValida } from './util.js';

export const idMov = pid => 'r:' + pid;
export const idPend = movId => (typeof movId === 'string' && movId.startsWith('r:') ? movId.slice(2) : null);

// Ids de las cuotas que ya tienen su movimiento (vivo).
export function registradas(doc) {
  const s = new Set();
  for (const m of doc.movimientos || []) { if (m._d) continue; const p = idPend(m.id); if (p) s.add(p); }
  return s;
}

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
// De la más cercana a la más lejana; en un mismo día, por serie y número de cuota.
export const porFecha = (a, b) => cmp(a.fecha, b.fecha) || cmp(a.serie || '', b.serie || '') || (a.nro || 0) - (b.nro || 0) || cmp(a.id, b.id);

// Cuotas vivas y sin registrar, ordenadas por fecha. Son las que alimentan la lista de Pendientes y el Presupuesto.
export function abiertos(doc) {
  const reg = registradas(doc);
  return (doc.pendientes || []).filter(p => !p._d && !reg.has(p.id)).sort(porFecha);
}

// Esta cuota y las siguientes de su serie (sin registrar), para editar o eliminar «de acá en adelante».
export function desdeAqui(doc, p) {
  if (!p.serie) return [p];
  return abiertos(doc).filter(x => x.serie === p.serie && (x.nro || 0) >= (p.nro || 0));
}

// Estado de una serie: cuántas cuotas tiene, cuántas se registraron, cuántas siguen pendientes y cuál es la próxima.
export function estadoSerie(doc, serie) {
  const reg = registradas(doc);
  const todas = (doc.pendientes || []).filter(p => !p._d && p.serie === serie).sort(porFecha);
  const abiertas = todas.filter(p => !reg.has(p.id));
  return { total: todas.length, registradas: todas.length - abiertas.length, abiertas: abiertas.length, proxima: abiertas[0] || null };
}

export const vencida = (p, hoy) => p.fecha < hoy;
export const etiquetaCuota = p => ((p.total || 1) > 1 ? `${p.nro}/${p.total}` : '');

// «Mensual · el primer lunes», «Quincenal»… para mostrar de qué serie viene una cuota (vacío si es una sola).
export function textoSerie(p) {
  if (!p.frec || (p.total || 1) < 2) return '';
  const f = nombreFrecuencia(p.frec);
  return p.regla && p.regla.t !== 'dia' ? `${f} · ${textoRegla(p.regla)}` : f;
}

const CAMPOS = ['tipo', 'cuentaId', 'conceptoId', 'destinoId', 'proveedorId', 'beneficiarioId', 'detalle', 'notas', 'miembroId'];
const BANDERAS = ['debito', 'auto'];

// Arma las cuotas de una serie. `base` es lo que se cargaría en un movimiento común (tipo, cuenta, concepto, importe…).
//  modo 'cuota': el importe es el de cada cuota. modo 'total': es el total y se reparte sin perder centavos.
// Devuelve { filas } listas para guardar, o { error } con un mensaje para mostrar tal cual.
export function crearSerie({ base, inicio, frec, cuotas, regla = { t: 'dia' }, modo = 'cuota' }, nuevoId = uid) {
  const n = Number(cuotas);
  if (!Number.isInteger(n) || n < 1) return { error: 'Indica cuántas cuotas son (un número entero, desde 1).' };
  if (n > MAX_CUOTAS) return { error: `Como máximo ${MAX_CUOTAS} cuotas por vez.` };
  if (!frecuencia(frec)) return { error: 'Elige cada cuánto se repite.' };
  if (!fechaValida(inicio)) return { error: 'Indica la fecha de la primera cuota.' };
  const importe = Number(base.importe), destino = Number(base.importeDestino) || 0;
  if (!(importe > 0)) return { error: 'Indica un importe mayor que cero.' };
  const fechas = generarFechas({ inicio, frec, cuotas: n, regla });
  if (fechas.length !== n) return { error: 'No se pudieron calcular las fechas con esos datos.' };
  let imp, dst;
  if (modo === 'total') {
    imp = repartir(importe, n);
    if (!imp.length) return { error: 'El total es muy chico para repartirlo en tantas cuotas (cada una tendría menos de un centavo).' };
    dst = destino ? repartir(destino, n) : null;
    if (destino && !dst.length) return { error: 'El importe de destino es muy chico para repartirlo en tantas cuotas.' };
  } else {
    imp = Array(n).fill(r2(importe)); dst = destino ? Array(n).fill(r2(destino)) : null;
  }
  const serie = nuevoId();
  const filas = fechas.map((fecha, i) => {
    const f = { id: nuevoId(), serie, nro: i + 1, total: n, fecha, frec };
    if (porMeses(frec)) f.regla = { ...regla };
    for (const c of CAMPOS) if (base[c] !== undefined && base[c] !== null && base[c] !== '') f[c] = base[c];
    f.importe = imp[i];
    if (dst) f.importeDestino = dst[i];
    if (base.debito) { f.debito = true; if (base.auto) f.auto = true; }                   // «auto» solo tiene sentido en un débito directo
    return f;
  });
  return { filas };
}

// Lo que se copia de una cuota al formulario de movimiento cuando se la registra.
export function datosParaRegistrar(p) {
  const d = {};
  for (const c of [...CAMPOS, 'importe', 'importeDestino']) if (p[c] !== undefined) d[c] = p[c];
  return d;
}

// Los campos que «esta y las siguientes» pueden cambiar a la vez (la fecha es de cada cuota y no se toca).
export const CAMPOS_EDITABLES = [...CAMPOS, 'importe', 'importeDestino', ...BANDERAS];

// El movimiento que resulta de registrar la cuota tal como está programada (con la fecha indicada o la de la cuota).
// Tiene la misma forma que el que arma el formulario de movimientos.
export function datosMovimiento(p, fecha = p.fecha) {
  const d = {
    tipo: p.tipo, fecha, cuentaId: p.cuentaId, importe: p.importe, detalle: p.detalle || '', comprobante: '', notas: p.notas || '',
    miembroId: p.miembroId || '', conciliado: false, destinoId: '', importeDestino: null, conceptoId: '', proveedorId: '', beneficiarioId: p.beneficiarioId || '',
  };
  if (p.tipo === 'T') { d.destinoId = p.destinoId || ''; d.importeDestino = p.importeDestino || p.importe; }
  else { d.conceptoId = p.conceptoId || ''; if (p.tipo === 'G') d.proveedorId = p.proveedorId || ''; }
  return d;
}

// ¿Se puede registrar sin que la persona complete nada? (las cuentas y el concepto siguen existiendo y el importe es válido)
export function registrable(doc, p) {
  const viva = id => !!id && (doc.cuentas || []).some(c => c.id === id && !c._d);
  if (!(p.importe > 0) || !viva(p.cuentaId)) return false;
  if (p.tipo === 'T') return viva(p.destinoId) && p.destinoId !== p.cuentaId;
  return viva(p.conceptoId);
}

// Débitos directos que ya llegaron a su fecha (hoy o antes) y siguen sin registrar:
//  · auto: los que se registran solos; avisar: los que esperan que la persona los confirme.
// Un débito que ya se registró solo una vez no se vuelve a tocar (si se eliminó ese movimiento, sigue a la vista en Pendientes).
export function vencimientos(doc, hoyIso) {
  const auto = [], avisar = [];
  for (const p of abiertos(doc)) {
    if (!p.debito || p.fecha > hoyIso || p.autoHecho) continue;
    (p.auto && registrable(doc, p) ? auto : avisar).push(p);
  }
  return { auto, avisar };
}
