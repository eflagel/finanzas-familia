// reglas.js — motor de clasificación de movimientos: del texto del extracto a la cuenta del Plan (o a una transferencia).
// El motor es genérico. Las reglas (patrones, comercios, personas, cuentas propias) son DATOS PRIVADOS de cada familia: viven en la
// tabla «reglas» de su base y no forman parte del código. Una regla dice:
//   rx | clave   patrón sobre el texto normalizado («contraparte | tipo del banco») o clave exacta de una contraparte desconocida
//   sentido      'entra' | 'sale' | ''      moneda  'ARS' | 'USD' | ''      src  fuente exacta o con prefijo ('SAN*')
//   cuit         CUIT de la contraparte      importe  monto exacto (en valor absoluto)
//   cuenta       código del Plan ('4.05.02'), o 'T:código' = transferencia a esa cuenta propia, o 'T:?' = transferencia sin par conocido
//   contraparte  proveedor/beneficiario sugerido   conf  'A' | 'M' | 'B'   nota   texto para el usuario
// El primer patrón que coincide gana; las reglas del usuario y las aprendidas van antes que las de base.
import { colapsar } from './normalizar.js';
import { ES_TARJETA } from './lineas.js';

const PREF = /^(merpago|mercpago|mercadopago|mp|payu|dlo|dlocal|epagos|paypal|sumup|zettle|en tienda fisica|www)[*. ]+/i;

// Texto en minúsculas, sin acentos ni números largos (CUIT, CBU, cuentas): esos nunca se arrastran a una regla.
export function normTexto(s) {
  s = String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  s = s.replace(/\d{6,}/g, ' ');
  s = s.trim().replace(PREF, '');
  s = s.replace(/tarj\.? ?nro\.?/g, ' ');
  s = s.replace(/[^a-z&*+ .]+/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

export function limpio(s) {
  s = String(s ?? '').replace(/\d{6,}/g, '');
  s = s.replace(/\s*-?\s*tarj\.? ?nro\.? ?\d+/gi, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s.replace(/^[ \-/]+|[ \-/]+$/g, '');
}

// ---------------------------------------------------------------------------------------------- CUIT / CUIL
const RXC = /(?<!\d)(20|23|24|25|26|27|30|33|34)[-\s]?(\d{8})[-\s]?(\d)(?!\d)/g;
export function cuitValido(c) {
  const d = [...c].map(Number);
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const t = pesos.reduce((a, p, i) => a + p * d[i], 0);
  let v = 11 - (t % 11);
  if (v === 11) v = 0; else if (v === 10) v = 9;
  return v === d[10];
}
export const formatoCuit = c => `${c.slice(0, 2)}-${c.slice(2, 10)}-${c[10]}`;
export function cuitsEn(txt) {
  const out = [];
  for (const m of String(txt ?? '').matchAll(RXC)) { const c = m[1] + m[2] + m[3]; if (cuitValido(c)) out.push(c); }
  return out;
}
// CUIT de la contraparte: el primero válido que no sea del titular ni de un banco (los CUIT de bancos empiezan con 3050).
export function cuitDe(m, propio = '') {
  for (const k of ['ent', 'det', 'tipo']) for (const c of cuitsEn(m[k])) if (c !== propio && !c.startsWith('3050')) return c;
  return '';
}
// El CUIT del titular de una fuente es el que más se repite entre sus movimientos.
export function cuitPropio(movs) {
  const cnt = new Map();
  for (const m of movs) for (const k of ['ent', 'det', 'tipo']) for (const c of cuitsEn(m[k])) cnt.set(c, (cnt.get(c) || 0) + 1);
  let mejor = '', n = 0;
  for (const [c, v] of cnt) if (v > n) { n = v; mejor = c; }
  return mejor;
}

// ---------------------------------------------------------------------------------------------- texto del movimiento
const EMP = /\b(srl|s r l|s a|sa|sas|s a s|sociedad|sociedades|comercial|distribuidora|distrib|distribuciones|kiosco|hotel|bar|club|farmacia|libreria|ferreteria|taller|estacion|mercado|market|shop|store|tienda|outlet|center|centro|clinica|instituto|colegio|studio|group|grupo|viajes|turismo|express|servicios|service|cia|hnos|hermanos|padel|cafe|resto|pizzeria|panaderia|confiteria|verduleria|carniceria|lavadero|agencia|municipalidad|inmobiliaria|cooperativa|coop|mutual|fundacion|asociacion|federacion|instalaciones|consultora|estudio|veterinaria|optica|gimnasio|zona|deli|forno|chocolates|editorial|correo|southex|punto|funcional|rugby|duty|free|diablo|rojo)\b/;
export function esPersona(txt) {
  const pal = txt.split(' ').filter(Boolean);
  if (pal.length < 2 || pal.length > 5 || EMP.test(' ' + txt + ' ')) return false;
  return pal.every(p => /^[a-z.]+$/.test(p));
}

// Signo «de caja»: positivo = entra plata (en tarjetas, un consumo es un gasto: sale).
export const signoDe = m => (ES_TARJETA.has(m.src) ? -m.importe : m.importe);

// Textos derivados de un movimiento (se calculan una vez).
export function textos(m) {
  const ent = limpio(m.ent) || limpio(m.det);
  const tN = normTexto(m.tipo || '');
  const eN = normTexto(ent);
  return { ent, tN, eN, txt: (eN || normTexto(m.det)) + ' | ' + tN, base: eN || tN };
}
// Clave de una contraparte desconocida: las mismas palabras en otro orden o pegadas son el mismo patrón.
export function claveDe(m) {
  const { base } = textos(m);
  return base.split(' ').filter(Boolean).sort().join('').slice(0, 40).toUpperCase();
}

// ---------------------------------------------------------------------------------------------- motor
export const CTA_REVISAR = { gasto: '4.99.01', ingreso: '3.99.01' };
// Las cuentas «a revisar» son una por sentido: si entra plata va a ingresos a revisar y si sale, a gastos a revisar.
export function ajustarRevisar(cuenta, entra) {
  if (cuenta === CTA_REVISAR.gasto && entra) return CTA_REVISAR.ingreso;
  if (cuenta === CTA_REVISAR.ingreso && !entra) return CTA_REVISAR.gasto;
  return cuenta;
}

export class MotorReglas {
  constructor(reglas = []) {
    this.errores = [];
    // orden: las del usuario y las aprendidas primero; dentro de cada grupo, por «orden» y después por aparición
    const pri = r => (r.origen === 'usuario' ? 0 : r.origen === 'aprendida' ? 1 : 2);
    this.lista = reglas.filter(r => r && !r._d && (r.tipo || 'regla') === 'regla')
      .map((r, i) => ({ r, i })).sort((a, b) => pri(a.r) - pri(b.r) || (a.r.orden ?? 1e9) - (b.r.orden ?? 1e9) || a.i - b.i)
      .map(({ r }) => {
        let rx = null;
        if (r.rx) { try { rx = new RegExp(r.rx); } catch (e) { this.errores.push(`Regla «${r.canon || r.rx}»: patrón inválido`); } }
        return { r, rx };
      });
  }

  // Devuelve { cuenta, contraparte, conf, nota, canon, regla } o null si ninguna regla coincide.
  clasificar(m, ctx = {}) {
    const { txt } = ctx.txts || textos(m);
    const clave = ctx.clave ?? claveDe(m);
    const sentido = signoDe(m) > 0 ? 'entra' : 'sale';
    const cuit = ctx.cuit ?? '';
    for (const { r, rx } of this.lista) {
      if (r.src) { const s = r.src; if (s.endsWith('*') ? !m.src.startsWith(s.slice(0, -1)) : s !== m.src) continue; }
      if (r.sentido && r.sentido !== sentido) continue;
      if (r.moneda && r.moneda !== m.moneda) continue;
      if (r.importe != null && Math.abs(Math.abs(m.importe) - r.importe) > 0.005) continue;
      if (r.desde && m.fecha < r.desde) continue;
      if (r.hasta && m.fecha > r.hasta) continue;
      if (r.cuit && r.cuit !== cuit) continue;
      if (r.rx && !(rx && rx.test(txt))) continue;
      if (r.clave && r.clave !== clave) continue;
      if (!r.rx && !r.clave && !r.cuit && r.importe == null) continue;      // una regla sin condición no se aplica nunca
      return { cuenta: ajustarRevisar(r.cuenta || '', sentido === 'entra'), contraparte: r.contraparte || '', ctipo: r.ctipo || '', detalle: r.detalle || '', conf: r.conf || 'M', nota: r.nota || '', canon: r.canon || r.clave || r.rx, regla: r.id || null };
    }
    return null;
  }
}

// Nombre para mostrar: sin el prefijo del medio de pago («En Tienda Física Juan Pérez» → «Juan Pérez»).
export const nombreVisible = s => colapsar(String(s ?? '').replace(/^(merpago|mercpago|mercadopago|mp|payu|dlo|dlocal|epagos|paypal|sumup|zettle|en tienda f[ií]sica|www)[*. ]+/i, ''));

// «Juan PÉREZ» → «Juan Pérez»: mayúscula inicial en cada palabra (también después de un signo).
export const titulo = s => String(s ?? '').toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

// Decisión por defecto cuando ninguna regla coincide: cuenta «a revisar» y, si parece una persona, su nombre como contraparte.
// Patagonia informa solo el CUIT y el concepto en las transferencias: cada CUIT es una contraparte distinta.
export function porDefecto(m, ctx = {}) {
  const t = ctx.txts || textos(m);
  const cuit = ctx.cuit ?? '';
  const persona = esPersona(t.base) && (/transfer/.test(t.tN) || /^(SAN|PAT|CRE|MP)_/.test(m.src));
  const entra = signoDe(m) > 0;
  const res = {
    cuenta: entra ? CTA_REVISAR.ingreso : CTA_REVISAR.gasto, contraparte: persona && t.ent ? titulo(nombreVisible(t.ent)) : '', ctipo: persona ? 'B' : '', detalle: '', conf: 'B',
    nota: persona ? 'Persona: ¿qué concepto es?' : 'Comercio o concepto sin regla', canon: claveDe(m), regla: null, porDefecto: true, cuit: '',
  };
  if (cuit && m.src === 'PAT_ARS' && t.tN.startsWith('transferencia entre cuentas') && cuitsEn(m.ent).includes(cuit)) {
    const palabras = ((m.ent || '') + ' ' + (m.det || '')).toUpperCase().match(/[A-ZÁÉÍÓÚÑ]{4,}/g) || [];
    const concepto = palabras[0] || 'varios';
    res.canon = `Transferencia «${concepto.charAt(0).toUpperCase() + concepto.slice(1).toLowerCase()}» (sin nombre en el extracto)`;
    res.cuit = cuit;
    res.contraparte = '';
    res.nota = (['30', '33', '34'].includes(cuit.slice(0, 2)) ? 'Empresa' : 'Persona') + ': solo figura el CUIT; ¿quién es y qué concepto es?';
  }
  return res;
}
