// cruces.js — lo que aparece en dos fuentes a la vez y por eso no es un gasto ni un ingreso:
//   · transferencias entre cuentas propias (la salida de una cuenta es la entrada de otra),
//   · pagos de tarjeta (el débito del banco y el pago que figura en el resumen),
//   · compra de dólares (débito en pesos y crédito en dólares), plazos fijos y fondos comunes,
//   · depósitos de haberes contra el recibo de sueldo, y operaciones anuladas por una devolución.
// Es puro (sin DOM): recibe las líneas de lineas.js y devuelve qué líneas forman cada grupo.
import { diasEntre } from './normalizar.js';
import { ES_TARJETA } from './lineas.js';

const BANCOS = new Set(['SAN_ARS', 'SAN_USD', 'PAT_ARS', 'PAT_USD', 'CRE_ARS', 'MP_ARS']);
const TRANSF_SAN = new Set(['transferencia inmediata', 'transferencia realizada', 'transferencia recibida', 'transferencia no gravada',
  'transf recibida cvu mismo titular', 'credito transferencia por internet', 'transferencia ctas mobile banking']);
const minus = s => String(s ?? '').toLowerCase();
const sinAcentos = s => minus(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

function esTransf(m) {
  const s = m.src, t = m.tipo || '';
  if (s.startsWith('SAN')) return TRANSF_SAN.has(minus(t));
  if (s.startsWith('PAT')) return t.startsWith('TRANSFERENCIA');
  if (s.startsWith('CRE')) return t.startsWith('Transf') || t.startsWith('Credito Inmediato');
  if (s.startsWith('MP')) return t.startsWith('Transferencia') || t.startsWith('Devolución de transferencia');
  return false;
}
// El pago de sueldos al personal doméstico desde Credicoop es un gasto: nunca una transferencia propia.
const esPagoHaberes = m => m.src.startsWith('CRE') && minus(m.tipo).includes('haberes');

// `propia`: expresión (RegExp) con los nombres del titular y de la familia cuyas cuentas están en el plan.
// Es un dato privado de cada familia (viene de las reglas), no del código.
export const hintPropia = (m, propia) => !!propia && propia.test(minus((m.ent || '') + ' ' + (m.det || '')));
// Santander, Credicoop y Mercado Pago dicen a quién va o de quién viene el dinero; Patagonia no. Si el texto nombra a alguien
// que no es de la familia, la línea no puede ser una transferencia entre cuentas propias.
const nombraAOtro = (m, propia) => !m.src.startsWith('PAT') && !hintPropia(m, propia);

const dif = (a, b) => Math.abs(diasEntre(a.fecha, b.fecha));
const cerca = (a, b, tol = 0.011) => Math.abs(a - b) < tol;

// ------------------------------------------------------------------------------------------------ 1) cuentas propias
export function emparejarPropias(lineas, propia) {
  const cand = lineas.filter(m => BANCOS.has(m.src) && esTransf(m) && !esPagoHaberes(m));
  const salidas = cand.filter(m => m.importe < 0), entradas = cand.filter(m => m.importe > 0);
  const pares = [];
  for (const s of salidas) for (const e of entradas) {
    if (e.fid === s.fid || e.moneda !== s.moneda) continue;
    if (Math.abs(Math.abs(e.importe) - Math.abs(s.importe)) > 0.011) continue;
    const dd = dif(e, s);
    if (dd > 3) continue;
    if (nombraAOtro(s, propia) || nombraAOtro(e, propia)) continue;
    const hs = hintPropia(s, propia), he = hintPropia(e, propia);
    if (!(hs || he)) continue;
    pares.push({ pen: dd + (hs && he ? 0 : 1), dd, s: s.i, e: e.i });
  }
  pares.sort((a, b) => a.pen - b.pen || a.dd - b.dd || a.s - b.s || a.e - b.e);
  const usado = new Set(), out = [];
  for (const p of pares) {
    if (usado.has(p.s) || usado.has(p.e)) continue;
    usado.add(p.s); usado.add(p.e);
    out.push({ s: p.s, e: p.e, dd: p.dd });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ 2) pagos de tarjeta
const MARCA = { VISAPAT: 'visa', MASTERPAT: 'master', VISASAN: 'visa', AMEXSAN: 'amex', MCMP: 'mp' };
// Marca que nombra el banco en el débito (vacía si no la dice: puede ser cualquiera de las tarjetas del mismo banco).
function marcaDeDebito(m) {
  const t = sinAcentos(m.tipo);
  if (/amex|american/.test(t)) return 'amex';
  if (/visa/.test(t)) return 'visa';
  if (/master/.test(t)) return 'master';
  return '';
}
const esDebitoTarjeta = m => (m.src.startsWith('PAT') && /^(PAGO (VISA|MASTERCARD) ELECTRONICO|TARJETA CREDITO (VISA|MASTERCARD))/.test(m.tipo))
  || (m.src.startsWith('SAN') && /^pago (de )?tarjeta de credito/.test(sinAcentos(m.tipo)));
// ¿Este débito del banco puede pagar esta tarjeta? Misma entidad, misma marca (si el banco la dice) y, en el Santander, mismo titular.
function puedePagar(deb, tarjeta) {
  if (tarjeta === 'VISAPAT' || tarjeta === 'MASTERPAT') return deb.src.startsWith('PAT');
  if (tarjeta === 'VISASAN' || tarjeta === 'AMEXSAN') return deb.src.startsWith('SAN');
  return false;
}

// Tarjetas que puede pagar un débito del banco, entre las que se le pasan ({ src, bancoFid }): misma entidad, misma marca
// (si el banco la dice) y, en el Santander, mismo titular. Sirve para los débitos que no figuran en ningún resumen cargado.
export function tarjetasQuePaga(deb, tarjetas) {
  const marca = marcaDeDebito(deb);
  return tarjetas.filter(t => puedePagar(deb, t.src)
    && !(t.bancoFid && deb.src.startsWith('SAN') && deb.cuenta4 !== t.bancoFid.split(':')[1])
    && (!marca || marca === MARCA[t.src]));
}

// grupos de pagos del resumen: (fuente, cierre, fecha) con lo que se pagó en pesos y en dólares
function gruposDePago(lineas) {
  const gr = new Map();
  for (const m of lineas) {
    if (!ES_TARJETA.has(m.src) || m.tipo !== 'pago') continue;
    const k = `${m.fid}|${m.cierre}|${m.fecha}`;
    let g = gr.get(k);
    if (!g) gr.set(k, g = { k, fid: m.fid, src: m.src, bancoFid: m.bancoFid || null, cierre: m.cierre, fecha: m.fecha, ars: 0, usd: 0, lineasARS: [], lineasUSD: [], tcs: [] });
    if (m.moneda === 'ARS') { g.ars += -m.importe; g.lineasARS.push(m.i); } else { g.usd += -m.importe; g.lineasUSD.push(m.i); }
    const mt = /tc\s*(\d+(?:[.,]\d+)?)/i.exec(m.det || '');
    if (mt) g.tcs.push(Number(mt[1].replace(/\./g, '').replace(',', '.')));
  }
  for (const g of gr.values()) { g.ars = Math.round(g.ars * 100) / 100; g.usd = Math.round(g.usd * 100) / 100; }
  return [...gr.values()].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.k < b.k ? -1 : 1));
}

// Empareja cada pago del resumen con un débito del banco: en dólares, en pesos, o pesos y dólares juntos a una cotización.
// Cada par dice qué cubre: leg 'USD' (los dólares), 'ARS' (los pesos) o 'ALL' (los dos con un solo débito, a la cotización tc).
export function emparejarTarjetas(lineas) {
  const debitos = lineas.filter(m => BANCOS.has(m.src) && m.importe < 0 && esDebitoTarjeta(m));
  const usado = new Set(), pares = [], sinDebito = [];
  const libres = (g, cond) => debitos.filter(b => !usado.has(b.i) && puedePagar(b, g.src)
    && !(g.bancoFid && b.src.startsWith('SAN') && b.cuenta4 !== g.bancoFid.split(':')[1])
    && (!marcaDeDebito(b) || marcaDeDebito(b) === MARCA[g.src]) && dif(b, g) <= 3 && cond(b));
  const masCerca = (g, lst) => lst.sort((x, y) => dif(x, g) - dif(y, g) || x.i - y.i)[0];
  for (const g of gruposDePago(lineas)) {
    const { ars, usd } = g;
    const hecho = { ARS: false, USD: false };
    const reg = (leg, modo, b, extra = {}) => {
      usado.add(b.i);
      const lineasDe = leg === 'USD' ? g.lineasUSD : leg === 'ARS' ? g.lineasARS : [...g.lineasARS, ...g.lineasUSD];
      pares.push({ g: g.k, leg, modo, banco: b.i, lineas: lineasDe, ars: leg === 'USD' ? 0 : ars, usd: leg === 'ARS' ? 0 : usd, fid: g.fid, ...extra });
    };
    // a) dólares contra la cuenta en dólares
    if (usd > 0) {
      const c = masCerca(g, libres(g, b => b.moneda === 'USD' && cerca(-b.importe, usd)));
      if (c) { reg('USD', 'USD', c); hecho.USD = true; }
    }
    // b) dólares pagados en pesos: débito en pesos = pesos + dólares × cotización (con 2 decimales como máximo)
    if (usd > 0 && !hecho.USD) {
      let mejor = null;
      for (const b of libres(g, b => b.moneda === 'ARS')) {
        const tc = (-b.importe - ars) / usd;
        if (tc > 600 && tc < 3000 && Math.abs(tc * 100 - Math.round(tc * 100)) < 0.02) {
          const d = dif(b, g);
          if (!mejor || d < mejor.d || (d === mejor.d && b.i < mejor.b.i)) mejor = { d, b, tc };
        }
      }
      if (mejor) { reg('ALL', 'ARS+USD', mejor.b, { tc: Math.round(mejor.tc * 10000) / 10000 }); hecho.USD = hecho.ARS = true; }
    }
    // c) pesos contra la cuenta en pesos
    if (ars > 0 && !hecho.ARS) {
      const c = masCerca(g, libres(g, b => b.moneda === 'ARS' && cerca(-b.importe, ars)));
      if (c) { reg('ARS', 'ARS', c); hecho.ARS = true; }
    }
    // d) pesos y dólares pagados con un solo débito en dólares: débito = dólares + pesos ÷ cotización (la cotización la dice el resumen)
    if (usd > 0 && ars > 0 && !hecho.USD && !hecho.ARS && g.tcs.length) {
      const tc = g.tcs[0];
      const c = masCerca(g, libres(g, b => b.moneda === 'USD' && cerca(-b.importe, usd + ars / tc, 0.02)));
      if (c) { reg('ALL', 'USD+ARS', c, { tc }); hecho.USD = hecho.ARS = true; }
    }
    for (const mon of ['ARS', 'USD']) {
      const monto = mon === 'ARS' ? ars : usd;
      if (monto > 0 && !hecho[mon]) sinDebito.push({ g: g.k, fid: g.fid, fecha: g.fecha, cierre: g.cierre, moneda: mon, monto, lineas: mon === 'ARS' ? g.lineasARS : g.lineasUSD });
    }
  }
  const debitosSinResumen = debitos.filter(b => !usado.has(b.i)).map(b => b.i);
  return { pares, sinDebito, debitosSinResumen };
}

// ------------------------------------------------------------------------------------------------ 3) compra de dólares (Santander)
export function emparejarDolares(lineas) {
  const ars = lineas.filter(m => m.src === 'SAN_ARS' && m.tipo === 'Debito por compra de dolares');
  const usd = lineas.filter(m => m.src === 'SAN_USD' && m.tipo === 'Acreditacion compra de dolares');
  const pares = [], sinPar = [], usado = new Set();
  for (const a of ars) {
    const mt = /u\$s ([\d.,]+) a \$ ([\d.,]+)/.exec(a.det || '');
    const monto = mt ? Number(mt[1].replace(/\./g, '').replace(',', '.')) : null;
    const u = usd.find(x => !usado.has(x.i) && x.cuenta4 === a.cuenta4 && x.fecha === a.fecha && monto !== null && cerca(x.importe, monto));
    if (u) { usado.add(u.i); pares.push({ ars: a.i, usd: u.i, cotizacion: mt ? Number(mt[2].replace(/\./g, '').replace(',', '.')) : null }); }
    else sinPar.push(a.i);
  }
  for (const u of usd) if (!usado.has(u.i)) sinPar.push(u.i);
  return { pares, sinPar };
}

// ------------------------------------------------------------------------------------------------ 4) plazos fijos y fondos comunes
// Constitución = sale plata; vencimiento = entra capital más interés. El vencimiento se asocia con la constitución abierta más
// antigua cuyo capital sea menor y razonablemente cercano (hasta un 6 % de interés).
export function emparejarPlazosFijos(lineas) {
  const out = [];
  const fuentes = new Map();
  for (const m of lineas) {
    const pf = (m.src === 'CRE_ARS' && /Plazo Fijo/.test(m.tipo)) || (m.src === 'PAT_ARS' && /PLAZO FIJO/.test(m.tipo));
    if (!pf) continue;
    if (!fuentes.has(m.fid)) fuentes.set(m.fid, []);
    fuentes.get(m.fid).push(m);
  }
  for (const [fid, lst] of fuentes) {
    lst.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.importe - b.importe) || a.i - b.i);
    const abiertos = [];
    for (const m of lst) {
      if (m.importe < 0) { abiertos.push(m); continue; }
      const c = abiertos.find(o => o.importe && m.importe / -o.importe > 0 && m.importe / -o.importe < 1.06 && m.importe > -o.importe);
      if (c) {
        abiertos.splice(abiertos.indexOf(c), 1);
        out.push({ fid, cons: c.i, venc: m.i, principal: -c.importe, interes: Math.round((m.importe + c.importe) * 100) / 100 });
      } else out.push({ fid, cons: null, venc: m.i, principal: null, interes: null });
    }
    for (const o of abiertos) out.push({ fid, cons: o.i, venc: null, principal: -o.importe, interes: null });
  }
  return out;
}

// Fondos comunes del Santander: lo que se rescata hasta el capital suscripto es capital; el resto, rendimiento.
export function repartirFondos(lineas) {
  const porFuente = new Map();
  for (const m of lineas) if (m.src === 'SAN_ARS' && /fondos comunes/.test(m.tipo || '')) {
    if (!porFuente.has(m.fid)) porFuente.set(m.fid, []);
    porFuente.get(m.fid).push(m);
  }
  const out = [];
  for (const [fid, lst] of porFuente) {
    lst.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.importe - b.importe) || a.i - b.i);
    let princ = 0;
    for (const m of lst) {
      if (m.importe < 0) { princ += -m.importe; out.push({ fid, i: m.i, tipo: 'suscripcion', capital: -m.importe, rendimiento: 0 }); }
      else {
        const rend = Math.max(0, m.importe - princ), sale = Math.min(princ, m.importe);
        princ -= sale;
        out.push({ fid, i: m.i, tipo: 'rescate', capital: Math.round(sale * 100) / 100, rendimiento: Math.round(rend * 100) / 100 });
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ 5) haberes contra recibos
const DEPOSITOS = new Set(['Acreditacion de haberes', 'Pago haberes interbanking interna', 'Credito transferencia por internet']);
// recibos: [{ id, periodo, tipo, neto, fecha_pago }] (ya sin repetidos). Un depósito puede ser de otro titular: se compara por monto y fecha.
export function emparejarHaberes(lineas, recibos) {
  const dep = lineas.filter(m => m.src === 'SAN_ARS' && DEPOSITOS.has(m.tipo) && m.importe > 0);
  const usado = new Set(), pares = [], sinDeposito = [];
  for (const r of recibos) {
    const c = dep.filter(d => !usado.has(d.i) && cerca(d.importe, r.neto) && Math.abs(diasEntre(d.fecha, r.fecha_pago)) <= 6)
      .sort((x, y) => Math.abs(diasEntre(x.fecha, r.fecha_pago)) - Math.abs(diasEntre(y.fecha, r.fecha_pago)) || x.i - y.i);
    if (c.length) { usado.add(c[0].i); pares.push({ recibo: r.id, deposito: c[0].i, dias: diasEntre(c[0].fecha, r.fecha_pago) }); }
    else sinDeposito.push(r.id);
  }
  return { pares, sinDeposito, depositosSinRecibo: dep.filter(d => !usado.has(d.i)).map(d => d.i) };
}

// ------------------------------------------------------------------------------------------------ 6) operaciones anuladas
// Mercado Pago: una transferencia enviada y su devolución (mismo importe, misma contraparte, hasta 45 días) no cambian nada.
export function emparejarAnuladas(lineas, norm) {
  const mp = lineas.filter(m => m.src === 'MP_ARS');
  const dev = mp.filter(m => norm(m.tipo).startsWith('devolucion de transferencia')).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0) || a.i - b.i);
  const usado = new Set(), out = [];
  for (const d of dev) {
    const cp = norm(d.ent || d.det).slice(0, 14);
    const cand = mp.filter(m => !usado.has(m.i) && m !== d && m.fecha <= d.fecha && Math.abs(m.importe + d.importe) < 0.005
      && norm(m.tipo).startsWith('transferencia') && (norm(m.ent || m.det).slice(0, 14) === cp || !cp) && diasEntre(d.fecha, m.fecha) <= 45);
    if (cand.length) {
      const o = cand.reduce((a, b) => (b.fecha > a.fecha ? b : a));
      usado.add(o.i); usado.add(d.i);
      out.push({ a: o.i, b: d.i });
    }
  }
  return out;
}
