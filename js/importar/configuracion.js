// configuracion.js — lo que es propio de cada familia y viaja en la tabla «reglas» de su base (nunca en el código):
// qué cuenta de fondos corresponde a cada extracto, qué nombres son de la familia, cómo se imputa cada concepto del recibo de
// sueldo, qué cuentas usar para devoluciones o inversiones, y los datos que los extractos no traen (capital de un plazo fijo anterior).
// Cada registro de la tabla tiene un `tipo`:
//   regla      patrón de texto → cuenta (la mayoría; las usa MotorReglas)       fuente    { src, cuenta4, moneda?, cuenta }
//   propia     { rx } nombres del titular y de la familia                         rol       { rol, cuenta }  ·  rol «empleador»: { contraparte, ctipo }
//   concepto   { cod? | rx?, cuenta } cómo imputar cada concepto de un recibo      apertura  { cuenta, inicial? | final? }
//   pfprevio   { fid, fecha, capital } plazo fijo constituido antes de la carga    reemplazar { rx } movimientos manuales que se reemplazan
import { MotorReglas, normTexto } from './reglas.js';

export const ROLES = {
  sueldo: '3.01.01', aguinaldo: '3.01.03', intereses: '3.02.02', devolucion: '3.03.01', inversiones: '1.04.01', efectivo: '1.01.01',
};

export function leerConfig(reglas = []) {
  const vivas = (reglas || []).filter(r => r && !r._d);
  const de = t => vivas.filter(r => (r.tipo || 'regla') === t);
  const cfg = { motor: new MotorReglas(vivas), fuentes: new Map(), propia: null, roles: { ...ROLES }, empleador: null, conceptos: [], aperturas: new Map(), pfPrevios: [], reemplazar: [], errores: [] };
  const rx = (txt, donde) => { try { return new RegExp(txt); } catch { cfg.errores.push(`${donde}: patrón inválido`); return null; } };

  for (const r of de('fuente')) cfg.fuentes.set(`${r.src}:${r.cuenta4 || ''}${r.moneda ? '|' + r.moneda : ''}`, r.cuenta);
  const nombres = de('propia').map(r => r.rx).filter(Boolean);
  if (nombres.length) cfg.propia = rx(nombres.join('|'), 'Nombres propios');
  for (const r of de('rol')) { if (r.rol === 'empleador') cfg.empleador = { nombre: r.contraparte || '', tipo: r.ctipo || 'B' }; else cfg.roles[r.rol] = r.cuenta; }
  for (const r of de('concepto').sort((a, b) => (a.orden ?? 1e9) - (b.orden ?? 1e9))) {
    cfg.conceptos.push({ cod: r.cod ? String(r.cod) : '', rx: r.rx ? rx(r.rx, 'Concepto de recibo') : null, cuenta: r.cuenta, tipo: r.tipoRecibo || '' });
  }
  for (const r of de('apertura')) cfg.aperturas.set(r.cuenta, { inicial: r.inicial ?? null, final: r.final ?? null });
  for (const r of de('pfprevio')) cfg.pfPrevios.push({ fid: r.fid, fecha: r.fecha, capital: Number(r.capital) });
  for (const r of de('reemplazar')) { const x = r.rx && rx(r.rx, 'Reemplazar'); if (x) cfg.reemplazar.push(x); }
  return cfg;
}

// Cuenta de fondos que corresponde a una línea: por fuente y moneda (tarjetas con una cuenta por moneda) o solo por fuente.
export function codigoDeFondo(cfg, l) {
  const k = `${l.src}:${l.cuenta4 || ''}`;
  return cfg.fuentes.get(`${k}|${l.moneda}`) ?? cfg.fuentes.get(k) ?? null;
}

// Cuenta para un concepto de recibo (null si ninguna regla lo contempla). `it` = { cod, desc }.
export function cuentaDeConcepto(cfg, it, tipoRecibo) {
  const t = normTexto(it.desc || '');
  for (const c of cfg.conceptos) {
    if (c.tipo && c.tipo !== tipoRecibo) continue;
    if (c.cod ? c.cod === String(it.cod) : (c.rx && c.rx.test(t))) return c.cuenta;
  }
  return null;
}
