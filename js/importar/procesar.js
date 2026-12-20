// procesar.js — de un PDF a un «documento» con sus movimientos normalizados y los controles de saldo.
// Todo ocurre en el dispositivo: el archivo no sale de él. Un documento puede traer varias fuentes (cuenta en pesos y en dólares,
// tarjetas de crédito dentro del resumen de cuenta…). Cada fuente se identifica por src + últimos 4 dígitos de la cuenta.
import { leerPdf } from './pdf.js';
import { detectarDocumento, textoSeguro, ult4 } from './detectar.js';
import { leerSantander, controlarSantander } from './lector-santander.js';
import { leerTarjetasSantander, controlarVisaSantander } from './lector-visa-santander.js';
import { leerPatagonia, controlarPatagonia } from './lector-patagonia.js';
import { leerCredicoop, controlarCredicoop } from './lector-credicoop.js';
import { leerMercadoPago, controlarMercadoPago } from './lector-mp.js';
import { leerTarjetaPatagonia, controlarTarjetaPatagonia } from './lector-tarjeta-pat.js';
import { leerMcMercadoPago, controlarMcMercadoPago } from './lector-mc-mp.js';
import { leerRecibo, controlarRecibo } from './lector-recibo.js';
import { normSantander, normPatagonia, normCredicoop, normMercadoPago, normTarjetaPatagonia, normMcMercadoPago, normTarjetasSantander, srcTarjetaSantander } from './normalizar.js';

// Estados de un documento: ok (leído y con los saldos controlados), con_problemas (leído pero algún control no cierra),
// omitido (se reconoce pero no corresponde cargarlo: anterior al inicio, repetido…), no_reconocido, error.
function fuente(src, cuenta4, movs, extra = {}) {
  const f = { src, cuenta4: cuenta4 || null, moneda: extra.moneda ?? null, ini: null, fin: null, desde: null, hasta: null, resumen: null, ...extra, movs };
  for (const m of movs) { m.cuenta4 = f.cuenta4; m.fid = `${src}:${f.cuenta4 || ''}`; if (extra.bancoFid) m.bancoFid = extra.bancoFid; }
  return f;
}

const maxFecha = movs => movs.reduce((a, m) => (m.fecha > a ? m.fecha : a), '');
const minFecha = movs => movs.reduce((a, m) => (!a || m.fecha < a ? m.fecha : a), '');

// Lo anterior al inicio de la carga no se importa (solo cuenta para los saldos iniciales). Se puede volver a evaluar con otra fecha
// sin releer el PDF: el estado que salió de la lectura queda guardado en `estadoLectura`.
export function aplicarDesde(doc, desde) {
  if (doc.estadoLectura === undefined) { doc.estadoLectura = doc.estado; doc.notaLectura = doc.nota; }
  doc.estado = doc.estadoLectura; doc.nota = doc.notaLectura;
  if (!desde || (doc.estado !== 'ok' && doc.estado !== 'con_problemas')) return doc;
  const anterior = doc.recibo ? (doc.recibo.periodo + '-31') < desde : (doc.fuentes.length && doc.fuentes.every(f => (f.hasta || '') && f.hasta < desde));
  if (anterior) { doc.estado = 'omitido'; doc.nota = 'Es anterior al inicio de la carga (' + desde + '): no se importa.'; }
  return doc;
}

// `leido` = resultado de leerPdf(). `op`: { anio (para la Mastercard de Mercado Pago), desde ('AAAA-MM-DD'), lastModified }.
export function analizarDocumento(nombre, leido, op = {}) {
  const doc = { nombre, nombreSeguro: textoSeguro(nombre), tipo: 'DESCONOCIDO', estado: 'ok', cuenta4: null, fuentes: [], recibo: null, controles: [], avisos: [], nota: '' };
  try {
    const { paginas, crudo, texto } = leido;
    const lineas = texto.split('\n');
    const d = detectarDocumento(paginas);
    doc.tipo = d.tipo;
    doc.cuenta4 = d.cuenta4;
    switch (d.tipo) {
      case 'SAN': {
        const r = leerSantander(lineas);
        const movs = normSantander(r, nombre);
        doc.controles.push(...controlarSantander(r));
        doc.avisos.push(...r.avisos);
        for (const mon of ['ARS', 'USD']) {
          const lst = movs.filter(m => m.moneda === mon);
          if (r[mon].ini === null && !lst.length) continue;
          doc.fuentes.push(fuente('SAN_' + mon, d.cuenta4, lst, { moneda: mon, ini: r[mon].ini, fin: r[mon].fin, desde: r.desde, hasta: r.hasta }));
        }
        for (const p of leerTarjetasSantander(lineas)) {
          const lst = normTarjetasSantander([p], nombre);
          for (const x of controlarVisaSantander(p)) doc.controles.push(`${p.producto}: ${x}`);
          doc.avisos.push(...p.avisos);
          // la tarjeta se paga desde la cuenta de este mismo PDF: así no se mezclan las tarjetas de dos titulares
          doc.fuentes.push(fuente(srcTarjetaSantander(p.producto), p.cuenta4, lst, {
            bancoFid: 'SAN_ARS:' + d.cuenta4, hasta: p.cierre, resumen: { cierre: p.cierre, vence: p.vence, saldo_ant: p.saldo_ant, total: p.total, pago_minimo: p.pago_minimo, tarjetas: p.tarjetas, producto: p.producto },
          }));
        }
        break;
      }
      case 'PAT': {
        const r = leerPatagonia(lineas);
        const movs = normPatagonia(r, nombre);
        doc.controles.push(...controlarPatagonia(r));
        doc.avisos.push(...r.avisos);
        const hasta = /\bAL\s+(\d{2})\/(\d{2})\/(\d{2})\b/.exec((paginas.flat().find(l => /ESTADO DE CUENTAS UNIFICADO/.test(l))) || '');
        const monedas = new Set();
        for (const c of Object.values(r.cuentas)) {
          if (monedas.has(c.moneda)) { doc.avisos.push('Hay dos cuentas en ' + c.moneda + ' en el mismo estado: se leen juntas.'); continue; }
          monedas.add(c.moneda);
          const lst = movs.filter(m => m.moneda === c.moneda);
          doc.fuentes.push(fuente('PAT_' + c.moneda, d.cuenta4, lst, { moneda: c.moneda, ini: c.ini, fin: c.fin, desde: null, hasta: hasta ? `20${hasta[3]}-${hasta[2]}-${hasta[1]}` : maxFecha(lst) || null }));
        }
        break;
      }
      case 'CRE': {
        const r = leerCredicoop(lineas);
        doc.controles.push(...controlarCredicoop(r));
        doc.avisos.push(...r.avisos);
        doc.fuentes.push(fuente('CRE_ARS', d.cuenta4, normCredicoop(r, nombre), { moneda: 'ARS', ini: r.ini, fin: r.fin, desde: r.desde, hasta: r.hasta }));
        break;
      }
      case 'MP': {
        const r = leerMercadoPago(crudo);
        doc.controles.push(...controlarMercadoPago(r));
        doc.avisos.push(...r.avisos);
        const lst = normMercadoPago(r, nombre);
        doc.fuentes.push(fuente('MP_ARS', d.cuenta4, lst, { moneda: 'ARS', ini: r.ini, fin: r.fin, desde: minFecha(lst) || null, hasta: maxFecha(lst) || null, periodo: r.periodo }));
        break;
      }
      case 'VISAPAT':
      case 'MASTERPAT': {
        const r = leerTarjetaPatagonia(lineas);
        doc.controles.push(...controlarTarjetaPatagonia(r));
        doc.avisos.push(...r.avisos);
        doc.fuentes.push(fuente(d.tipo, d.cuenta4, normTarjetaPatagonia(r, d.tipo, nombre), {
          hasta: r.cierre, resumen: { cierre: r.cierre, vence: r.vence, cierre_ant: r.cierre_ant, saldo_ant: r.saldo_ant, saldo: r.saldo, tarjetas: Object.keys(r.tarjetas) },
        }));
        break;
      }
      case 'MCMP': {
        const ma = /resumen-tarjeta-mercado-pago-(\d{4})-(\d{2})/.exec(nombre);
        const anio = op.anio ?? (ma ? +ma[1] : (op.lastModified ? new Date(op.lastModified).getFullYear() : null));
        if (!ma && !op.anio) doc.avisos.push('El nombre del archivo no indica el año del resumen: se usó el año en que se guardó el archivo.');
        const r = leerMcMercadoPago(lineas, { anio });
        doc.controles.push(...controlarMcMercadoPago(r));
        doc.avisos.push(...r.avisos);
        doc.fuentes.push(fuente('MCMP', null, normMcMercadoPago(r, nombre), { hasta: r.cierre, resumen: { cierre: r.cierre, vence: r.vence, saldo_ant: r.saldo_ant, total: r.total } }));
        break;
      }
      case 'RECIBO': {
        const r = leerRecibo(crudo, paginas);
        if (!r) { doc.estado = 'error'; doc.nota = 'No se pudo leer el recibo de haberes.'; break; }
        doc.recibo = r;
        doc.controles.push(...controlarRecibo(r));
        break;
      }
      default:
        doc.estado = 'no_reconocido';
        doc.nota = 'No se reconoce este PDF como un extracto, un resumen de tarjeta ni un recibo de haberes.';
    }
    if (doc.estado === 'ok') {
      const total = doc.fuentes.reduce((a, f) => a + f.movs.length, 0);
      if (d.tipo !== 'RECIBO' && !total && !doc.fuentes.some(f => f.ini != null || f.resumen)) { doc.estado = 'error'; doc.nota = 'No se encontraron movimientos en el PDF.'; }
      else if (doc.controles.length) doc.estado = 'con_problemas';
    }
    aplicarDesde(doc, op.desde);
  } catch (e) {
    doc.estado = 'error';
    doc.nota = 'No se pudo leer: ' + (e && e.message ? e.message : e);
  }
  return doc;
}

// Lee un archivo (ArrayBuffer o Uint8Array) con pdf.js y lo analiza.
export async function procesarArchivo({ nombre, datos, lastModified }, pdfjs, op = {}) {
  let leido;
  try { leido = await leerPdf(datos, pdfjs); }
  catch (e) { return { nombre, nombreSeguro: textoSeguro(nombre), tipo: 'DESCONOCIDO', estado: 'error', cuenta4: null, fuentes: [], recibo: null, controles: [], avisos: [], nota: 'No es un PDF legible.' }; }
  return analizarDocumento(nombre, leido, { lastModified, ...op });
}

export { ult4 };
