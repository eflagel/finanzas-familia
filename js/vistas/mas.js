// mas.js — menú "Más": maestros, plan de cuentas, presupuesto y ajustes.
import { S, config } from '../store.js';
import * as N from '../nube.js';
import { registrar } from '../nav.js';
import { ico } from '../ui.js';
import { esc } from '../util.js';

const ITEMS = [
  ['plan', 'Plan de cuentas', 'libro', 'Fondos, tarjetas, ingresos y gastos'],
  ['pendientes', 'Pendientes', 'reloj', 'Cuotas y débitos que todavía no se registraron'],
  ['presupuesto', 'Presupuesto', 'meta', 'Cuánto planeas gastar por concepto'],
  ['cambio', 'Tipos de cambio', 'divisa', 'Cotización de cada moneda por fecha'],
  ['proveedores', 'Proveedores', 'tienda', 'A quién le compras o le pagas'],
  ['beneficiarios', 'Beneficiarios', 'usuario', 'Quién recibe tus pagos o transferencias'],
  ['miembros', 'Miembros de la familia', 'usuarios', 'Quiénes cargan y gastan'],
  ['ajustes', 'Ajustes, OneDrive y copias', 'ajustes', ''],
];

registrar('mas', {
  titulo: 'Más', tab: 'mas', sinFab: true,
  render() {
    const et = N.etiqueta();
    return `<div class="card"><div class="lista">${ITEMS.map(([v, t, i, d]) => `<button class="fila" data-act="ir" data-v="${v}"><span class="tipoic">${ico(i, 20)}</span>
      <span class="grow"><div class="tit">${t}</div>${d ? `<div class="sub">${d}</div>` : ''}</span>${ico('der', 18)}</button>`).join('')}</div></div>
      <p class="muted small center">${esc(config().hogar || '')} · ${esc(et.texto)} · v${esc(window.FF_CONFIG?.version || '')}${S.aj.cuentaEmail ? '<br>' + esc(S.aj.cuentaEmail) : ''}</p>`;
  },
});
