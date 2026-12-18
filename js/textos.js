// textos.js — textos de ayuda que se muestran en más de una pantalla (nota "i" y Manual).

// Beneficiarios: una sola lista para destinatarios de transferencias, deudores y acreedores.
export const INFO_BENEFICIARIOS = `Aquí cargas a cualquier persona o entidad con la que muevas dinero y que no sea un proveedor. Todos van bajo el mismo título:
• Destinatarios de transferencias.
• Deudores: quienes te deben dinero a ti.
• Acreedores: a quienes les debes dinero tú.

Para llevar los préstamos, crea en el Plan de cuentas «Créditos otorgados» (en Fondos) y «Préstamos tomados» (en Tarjetas y deudas). Registra cada préstamo y cada devolución como una transferencia, eligiendo aquí al beneficiario. Los intereses o las deudas incobrables se cargan aparte, como ingreso o gasto.`;

// Cuotas (renta) y movimientos pendientes.
export const INFO_CUOTAS = `Programa un movimiento que se repite: un alquiler, una cuota, un sueldo, una suscripción. Indicas la fecha de la primera cuota, cuántas son y cada cuánto se repiten.
• Las cuotas quedan en «Pendientes», de la más cercana a la más lejana. Mientras estén ahí no modifican ningún saldo.
• Cuando llega el momento, tocas «Registrar»: recién ahí se crea el gasto, ingreso o transferencia y afecta la cuenta.
• El Presupuesto sí cuenta lo pendiente del mes, para que veas cuánto ya tienes comprometido.`;

// Débito directo: lo cobra solo el banco o la tarjeta en la fecha (seguros, suscripciones, pago total de la tarjeta).
export const INFO_DEBITO = `Márcalo para lo que cobra solo el banco o la tarjeta en cada fecha: un seguro que se carga a la tarjeta, una suscripción, el pago total de la tarjeta que se descuenta del banco.
• Con solo esta casilla, el día del vencimiento la app te avisa para que confirmes el débito (puedes corregir el importe antes de confirmar).
• Si además marcas «Registrarlo automáticamente», lo registra sola con la fecha del vencimiento, sin preguntar.
• El aviso y el registro automático ocurren cuando abres la app o vuelves a ella: la app no puede avisarte con el teléfono bloqueado.
• Mientras no se confirme o se registre, no modifica ningún saldo.`;

// Mayor de cuentas (Reportes).
export const INFO_MAYOR = `Es el detalle de una o varias cuentas, movimiento por movimiento, como un libro mayor: arranca con el saldo inicial (lo que había antes de la fecha Desde), suma o resta cada movimiento y termina con el saldo final a la fecha Hasta.
• Fondos, tarjetas y deudas: el Debe es lo que suma al saldo (entra dinero, o se paga una deuda) y el Haber lo que resta (sale dinero, o se compra con la tarjeta). Lo que se debe figura en negativo, igual que en el resto de la app.
• Gastos: lo gastado va al Debe. Ingresos: lo cobrado va al Haber. En ambos el saldo es el total acumulado, en positivo.
• Los fondos arrastran toda su historia, empezando por el saldo inicial de la cuenta. Los gastos y los ingresos empiezan en cero al comienzo del período, salvo que elijas acumularlos desde el principio del año o del historial.
• La columna «Cuenta» es la otra cara del movimiento: en un fondo, el concepto (o la otra cuenta, si es una transferencia); en un gasto o un ingreso, el fondo con el que se pagó o se cobró.
• Solo cuentan los movimientos registrados: las cuotas pendientes no aparecen hasta que las registras.
Toca un movimiento para verlo o corregirlo.`;
