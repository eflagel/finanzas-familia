// normalizar.js — lleva la salida de cada lector a una lista común de movimientos «normalizados».
// Movimiento normalizado: { src, fecha, importe, moneda, tipo, ent, sentido, det, ref, k, doc, ... }
//   src      fuente lógica: SAN_ARS, SAN_USD, PAT_ARS, PAT_USD, CRE_ARS, MP_ARS, VISAPAT, MASTERPAT, MCMP, VISASAN
//   tipo     cómo lo llama el banco («Transferencia recibida», «COMPRA», …)
//   ent      contraparte o comercio tal como figura en el extracto (puede ser '')
//   importe  con signo: positivo entra a la cuenta, negativo sale (en tarjetas: positivo = consumo / deuda que sube)
import { numAr } from './util.js';

export const colapsar = s => String(s ?? '').replace(/\s+/g, ' ').trim();
export const lim = (s, n = 90) => colapsar(s).slice(0, n);
const dia = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000;
export const diasEntre = (a, b) => Math.round(dia(a) - dia(b));

// ---------------------------------------------------------------------------------------------- Santander
export function normSantander(res, doc = '') {
  const out = [];
  for (const mon of ['ARS', 'USD']) {
    res[mon].movs.forEach((mv, k) => {
      const det = lim(mv.detalle, 200);
      const tipo = mv.tipo_banco;
      let ent = '', sentido = '';
      let m = /^(.*?) - tarj nro/.exec(det);
      if (m) ent = m[1];
      m = /^(A|De) (.*?)\s*\//.exec(det);
      if (m) { sentido = m[1]; ent = m[2].trim(); }
      // el depósito de sueldo trae el número de operación pegado al empleador: «250101001EMPRESA EJEMPLO SA CUIT 3000…»
      if (tipo === 'Acreditacion de haberes') ent = det.replace(/^\d+/, '').replace(/\s+cuit\b.*$/i, '').trim();
      out.push({ src: 'SAN_' + mon, fecha: mv.fecha, importe: mv.importe, moneda: mon, tipo, ent: colapsar(ent), sentido, det, ref: mv.comprobante, doc, k });
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- Patagonia
export function normPatagonia(r, doc = '') {
  const out = [];
  const compras = [...r.compras];
  const recib = r.transf_recibidas.map(x => ({ ...x, usada: false }));
  const envi = r.transf_enviadas.map(x => ({ ...x, usada: false }));
  const dbau = r.debitos_auto.map(x => ({ ...x, usada: false }));
  const usados = new Set();
  for (const c of Object.values(r.cuentas)) {
    const src = 'PAT_' + c.moneda;
    c.movs.forEach((mv, k) => {
      const tipo = mv.concepto;
      let ent = '', det = '';
      if (tipo.startsWith('COMPRAS PATAGONIA')) {
        for (let i = 0; i < compras.length; i++) {
          const cp = compras[i];
          if (usados.has(i) || cp.moneda !== c.moneda) continue;
          if (Math.abs(Math.abs(cp.importe) - Math.abs(mv.importe)) < 0.011 && Math.abs(diasEntre(cp.fecha, mv.fecha)) <= 4) {
            ent = cp.comercio;
            det = 'tarj ' + cp.tarjeta + ' ref ' + cp.ref;
            usados.add(i);
            break;
          }
        }
      } else if (tipo.startsWith('TRANSFERENCIA')) {
        const lista = mv.importe > 0 ? recib : envi;
        for (const x of lista) {
          if (x.usada) continue;
          const nums = x.texto.match(/\d[\d.]*,\d{2}/g) || [];
          const vals = nums.map(n => (n.includes('.') ? numAr(n) : parseFloat(n.replace(',', '.'))));
          if (vals.some(v => Math.abs(v - Math.abs(mv.importe)) < 0.011) && Math.abs(diasEntre(x.fecha, mv.fecha)) <= 4) {
            x.usada = true;
            det = x.texto;
            const m = /^(.*?)\s+(VARIOS|\d{3,})/.exec(x.texto);
            ent = (m ? m[1] : x.texto.slice(0, 20)).trim();
            break;
          }
        }
      } else if (tipo.startsWith('DEBITO AUTOMATICO')) {
        for (const x of dbau) {
          if (x.usada) continue;
          if (x.importe !== null && Math.abs(x.importe - Math.abs(mv.importe)) < 0.011 && Math.abs(diasEntre(x.fecha, mv.fecha)) <= 4) {
            x.usada = true;
            det = x.texto;
            ent = x.texto.split(/\s\d{6,}|\s\d{11}/)[0].replace(/\s+/g, ' ').trim();
            break;
          }
        }
      } else if (tipo.startsWith('PLAZO FIJO') || tipo.startsWith('DEPOSITO A PLAZO')) {
        det = 'plazo fijo';
      }
      out.push({ src, fecha: mv.fecha, importe: mv.importe, moneda: c.moneda, tipo: tipo.replace(/\s+/g, ' '), ent: colapsar(ent), sentido: '', det: lim(det, 200), ref: '', doc, k });
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- Credicoop
export function normCredicoop(res, doc = '') {
  return res.movs.map((m, k) => {
    const conc = m.concepto;
    let tipo = conc.split(/\s+(?:Cuenta:|Cuit\/l:|Operacion:|VISA-|CABAL-)|\s\d{6,}|-VAR-/)[0].trim();
    tipo = tipo.replace(/\s+Titular$/, ' Titular');
    const resto = conc.slice(tipo.length).trim();
    let ent = '';
    let mm = /Cuenta:[\d-]+\s+(.+)$/.exec(resto);
    if (mm) ent = mm[1].trim();
    mm = /(?:-VAR-|\d-)\s*([A-ZÁÉÍÓÚ][A-ZÁÉÍÓÚ ]+)$/.exec(resto);
    if (!ent && mm) ent = mm[1].trim();
    return { src: 'CRE_ARS', fecha: m.fecha, importe: m.importe, moneda: 'ARS', tipo, ent: colapsar(ent), sentido: '', det: lim(conc, 200), ref: m.comprobante, doc, k };
  });
}

// ---------------------------------------------------------------------------------------------- Mercado Pago (cuenta)
const RE_TIPO_MP = /^(Transferencia enviada|Transferencia recibida|Pago con QR|Rendimientos|Dinero retirado|Dinero reservado|Pago Tarjeta de crédito|Devolución de transferencia enviada|Devolución de transferencia|Pago de suscripción|Pago de servicios|Compra|Ingreso de dinero|Pago)\s*(.*)$/;

export function normMercadoPago(res, doc = '') {
  return res.movs.map((m, k) => {
    const d = m.descripcion;
    const mt = RE_TIPO_MP.exec(d);
    let tipo, ent;
    if (mt) { tipo = mt[1]; ent = mt[2]; } else { tipo = d ? d.split(' ')[0] : ''; ent = d; }
    if (tipo === 'Dinero retirado' || tipo === 'Dinero reservado') { tipo = tipo + ' ' + ent; ent = ''; }
    return { src: 'MP_ARS', fecha: m.fecha, importe: m.importe, moneda: 'ARS', tipo: tipo.trim(), ent: colapsar(ent), sentido: '', det: lim(d, 200), ref: m.operacion, doc, k };
  });
}

// ---------------------------------------------------------------------------------------------- Tarjetas del Banco Patagonia
const RE_CARGO = /IIBB|IVA|DB\.RG|DEV\.IMP|SELLOS|INTERES|COMIS|DB IVA|IMP DE|IMPUESTO/;

// src: 'VISAPAT' o 'MASTERPAT'. Importe positivo = consumo (la deuda sube); negativo = pago o devolución.
export function normTarjetaPatagonia(res, src, doc = '') {
  const out = [];
  res.movs.forEach((m, k) => {
    const det = m.detalle;
    for (const [mon, key] of [['ARS', 'ars'], ['USD', 'usd']]) {
      const v = m[key];
      if (v === null || v === undefined || Math.abs(v) < 0.001) continue;
      let tipo = 'consumo';
      if (det.startsWith('SU PAGO')) tipo = 'pago';
      else if (RE_CARGO.test(det.toUpperCase())) tipo = 'impuesto/cargo';
      out.push({ src, fecha: m.fecha, importe: v, moneda: mon, tipo, ent: det, sentido: '', det: lim(det, 200), ref: m.comprobante || '', doc, k,
        cuota: m.cuota, tarjeta: m.tarjeta, titular_tarjeta: m.titular_tarjeta, cierre: res.cierre, vence: res.vence });
    }
  });
  return out;
}

// ---------------------------------------------------------------------------------------------- Mastercard de Mercado Pago
export function normMcMercadoPago(res, doc = '') {
  return res.movs.map((m, k) => {
    const tipo = m.seccion.startsWith('Pagos') ? 'pago' : (m.seccion.startsWith('Consumos') ? 'consumo' : 'impuesto/cargo');
    return { src: 'MCMP', fecha: m.fecha, importe: m.importe, moneda: 'ARS', tipo, ent: m.detalle, sentido: '', det: m.detalle, ref: m.operacion || '', doc, k,
      cuota: m.cuota, cierre: res.cierre, vence: res.vence };
  });
}

// ---------------------------------------------------------------------------------------------- Tarjetas del Santander (dentro del PDF de la cuenta)
// Una por producto: la Visa es 'VISASAN' y la American Express 'AMEXSAN'. cuentaTarjeta = últimos 4 dígitos de la cuenta de la tarjeta.
export function srcTarjetaSantander(producto) { return /american express/i.test(producto) ? 'AMEXSAN' : /visa/i.test(producto) ? 'VISASAN' : 'TCSAN'; }

export function normTarjetasSantander(productos, doc = '') {
  const out = [];
  for (const res of productos || []) {
    const src = srcTarjetaSantander(res.producto);
    res.movs.forEach((m, k) => out.push({
      src, fecha: m.fecha, importe: m.importe, moneda: m.moneda,
      // «Pago anterior y devoluciones» trae los pagos («Tu pago en pesos») y también créditos del banco (bonificaciones, devoluciones de impuestos)
      tipo: m.seccion === 'pagos' ? (/^tu pago/i.test(m.detalle) ? 'pago' : 'credito') : m.seccion === 'impuestos' ? 'impuesto/cargo' : 'consumo',
      ent: m.detalle, sentido: '', det: m.detalle, ref: m.comprobante || '', doc, k, cuota: m.cuota,
      tarjeta: m.tarjeta ?? (res.tarjetas.length === 1 ? res.tarjetas[0] : null), cuentaTarjeta: res.cuenta4, cierre: res.cierre, vence: res.vence,
    }));
  }
  return out;
}
