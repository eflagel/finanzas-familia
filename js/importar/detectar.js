// detectar.js — reconoce qué es cada PDF por su contenido (no por el nombre del archivo) y de qué cuenta o tarjeta es.
// Tipos: SAN (resumen de cuenta del Santander, con las tarjetas de crédito que traiga adentro), PAT (estado de cuentas del Patagonia),
// CRE (movimientos del Credicoop), MP (cuenta de Mercado Pago), VISAPAT / MASTERPAT (resúmenes de tarjeta del Patagonia),
// MCMP (tarjeta Mastercard de Mercado Pago), RECIBO (recibo de haberes) o DESCONOCIDO.
// De cada cuenta o tarjeta solo se guardan los últimos 4 dígitos del número: nunca el número completo.

export const digitos = s => String(s ?? '').replace(/\D/g, '');
export const ult4 = s => digitos(s).slice(-4) || null;

// Enmascara las secuencias largas de dígitos de un texto (nombres de archivo con el número de cuenta, CUIT, CBU…).
export function textoSeguro(s) {
  return String(s ?? '').replace(/\b\d{2}-\d{8}-\d\b/g, '«CUIT»').replace(/\d{7,}/g, '…');
}

export function detectarDocumento(paginas) {
  const t1 = (paginas[0] || []).join('\n');
  const todo = paginas.map(p => p.join('\n')).join('\n');
  let m;
  if (/Mi resumen de cuenta/i.test(t1) && (m = /Cuenta\s+(\d{3}-\d{6}\/\d)/.exec(t1))) return { tipo: 'SAN', cuenta4: ult4(m[1]) };
  if (/DETALLE DE MOVIMIENTOS/.test(t1) && /Saldo disponible/.test(t1) && (m = /\b(CA|CC)\s+(\$|U\$S)\s+(\d{3}-\d{6}\/\d)/.exec(t1))) return { tipo: 'CRE', cuenta4: ult4(m[3]), moneda: m[2] === '$' ? 'ARS' : 'USD' };
  if (/RESUMEN DE CUENTA EN PESOS/i.test(t1) && (m = /CVU:\s*(\d{8,})/.exec(t1))) return { tipo: 'MP', cuenta4: ult4(m[1]) };
  if (/ESTADO DE CUENTAS UNIFICADO/.test(todo) && (m = /CLIENTE N[°º]?:\s*(\d+)/.exec(todo))) return { tipo: 'PAT', cuenta4: ult4(m[1]) };
  if (/CIERRE ACTUAL:/.test(t1) && /TITULAR DE CUENTA:/.test(t1)) {
    const cta = /N DE CUENTA:\s*(\d+)/.exec(t1);
    const master = /RESUMEN NRO\.:[^\n]*\bMC\d+/.test(t1) || /MASTER/.test((paginas[0] || []).slice(0, 3).join(' '));
    return { tipo: master ? 'MASTERPAT' : 'VISAPAT', cuenta4: cta ? ult4(cta[1]) : null };
  }
  if (/Este es tu resumen de/i.test(t1) && /Tarjeta de cr[ée]dito/i.test(t1) && /Fecha de cierre/i.test(t1)) return { tipo: 'MCMP', cuenta4: null };
  if (/PER[ÍI]ODO ABONADO/.test(t1) && /Recibo de haberes/i.test(t1) && /(Total neto\s*:|SUELDO NETO)/i.test(t1)) return { tipo: 'RECIBO', cuenta4: null };
  return { tipo: 'DESCONOCIDO', cuenta4: null };
}

export const NOMBRE_TIPO = {
  SAN: 'Santander · cuenta', PAT: 'Patagonia · cuentas', CRE: 'Credicoop · cuenta', MP: 'Mercado Pago · cuenta',
  VISAPAT: 'Visa Patagonia', MASTERPAT: 'Mastercard Patagonia', MCMP: 'Mastercard Mercado Pago', VISASAN: 'Visa Santander', AMEXSAN: 'American Express Santander',
  RECIBO: 'Recibo de haberes', DESCONOCIDO: 'No reconocido',
};
