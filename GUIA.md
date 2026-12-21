# Finanzas Familia — Guía de puesta en marcha

Registra ingresos, gastos y transferencias de tu familia, con plan de cuentas (cada cuenta puede tener su dueño), proveedores, beneficiarios, miembros, presupuesto, tipos de cambio, reportes (incluido el patrimonio valuado en pesos, por miembro y por plazo) y gráficos. La base de datos vive en **tu OneDrive** y la comparten tus familiares. Se instala en Android, Windows y iPhone.

## Antes de empezar

**Qué es.** Es una aplicación web instalable (PWA), no un archivo `.apk`. Se instala desde Chrome con un toque, queda con su ícono, abre a pantalla completa y sigue funcionando sin internet: lo que cargues se sube a OneDrive cuando vuelva la conexión. La misma app sirve en Android, Windows e iPhone.

**Qué necesitas** (una sola vez, unos 30 minutos desde una PC):

- Una cuenta de Microsoft **personal** (outlook.com, hotmail.com o live.com; incluye OneDrive gratis). Se recomienda no usar la del trabajo.
- Una cuenta gratuita de GitHub (o de Netlify) para publicar la app en una dirección `https://`.
- Un registro gratuito de la app en Microsoft (paso 2), para que pueda conectarse a tu OneDrive.

Cada familiar solo necesita su propia cuenta de Microsoft personal (gratis; si solo tiene Gmail, puede crear una cuenta de Microsoft usando ese mismo correo).

---

## Paso 1 — Publicar la app (GitHub Pages)

1. Descomprime `finanzas-familia.zip` en tu PC. Verás `index.html`, `config.js`, `sw.js` y las carpetas `js`, `css`, `lib` e `icons`.
2. Crea tu cuenta en **github.com** y elige un nombre de usuario (por ejemplo `familiaperez`).
3. Arriba a la derecha: **+ → New repository**. Nombre: `finanzas`. Marca **Public**. Toca **Create repository**.
4. En la página del repositorio toca el enlace **uploading an existing file**. Arrastra **el contenido** de la carpeta descomprimida (los archivos y las carpetas, no la carpeta contenedora) y toca **Commit changes**. Comprueba que en el repositorio se vean `index.html` y las carpetas `js`, `css`, `lib` e `icons`.
5. Entra en **Settings → Pages**. En *Build and deployment* elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`, y toca **Save**.
6. Espera uno o dos minutos y recarga: arriba aparece la dirección de tu app, por ejemplo `https://familiaperez.github.io/finanzas/`. **Anótala tal cual, con la barra final.**

*Alternativa:* en **app.netlify.com/drop** puedes arrastrar la carpeta y te da una dirección `https://….netlify.app/` (crea una cuenta gratuita para que no caduque). Sirve cualquier hosting estático con `https://`.

## Paso 2 — Registrar la app en Microsoft (gratis)

Esto le da a tu app un «ID de aplicación» para pedirte permiso de usar tu OneDrive. No cuesta nada.

1. Entra en **entra.microsoft.com** con tu cuenta personal de Microsoft. Si te ofrece crear un «directorio predeterminado», acéptalo. Si te pide una cuenta o suscripción de Azure, crea la gratuita en *azure.microsoft.com/free* (Microsoft puede pedir verificar tu identidad); registrar aplicaciones no tiene costo.
2. Ve a **Entra ID → App registrations → New registration** (Registros de aplicaciones → Nuevo registro).
3. **Name:** `Finanzas Familia`.
4. **Supported account types:** elige la opción que dice *Any Entra ID Tenant + Personal Microsoft accounts* (cualquier directorio + cuentas personales de Microsoft).
5. **Redirect URI:** en el desplegable elige la plataforma **Single-page application (SPA)** y escribe la dirección del paso 1, **idéntica y con la barra final** (`https://familiaperez.github.io/finanzas/`). Toca **Register**.
6. En la pantalla *Overview* copia el valor **Application (client) ID** (Id. de aplicación): es un código como `1a2b3c4d-….`.

No hace falta crear secretos ni configurar permisos: la app los pide al iniciar sesión.

> Si registraste la dirección como «Web» por error: en la app de Microsoft, **Authentication → Add a platform → Single-page application**, y vuelve a agregar la dirección ahí.

## Paso 3 — Poner el ID en la app

1. En GitHub abre tu repositorio y el archivo **`config.js`**. Toca el lápiz (*Edit this file*).
2. En la línea `clientId: ''` pega tu ID entre las comillas: `clientId: '1a2b3c4d-….'`. Toca **Commit changes**.
3. Espera uno o dos minutos. Así ni tú ni tu familia tendrán que escribir el ID en ningún dispositivo.

*(Sin editar el archivo también se puede: **Más → Ajustes → Configuración de Microsoft**, pegando el ID. Pero habría que hacerlo en cada dispositivo propio. Los familiares lo reciben solos dentro del enlace de invitación.)*

## Paso 4 — Instalar y crear tu base (en tu Android)

1. En **Chrome** abre la dirección de tu app. Toca el menú ⋮ → **Instalar app** (o *Agregar a la pantalla principal*). También aparece **Más → Ajustes → Instalar la app**.
2. Abre la app desde su ícono. Toca **Empezar desde cero**, escribe tu nombre y el del hogar (por ejemplo «Casa Pérez») y la moneda principal. Se crea un plan de cuentas inicial que puedes cambiar a gusto.
3. En *Inicio* toca **Configurar OneDrive** (o **Más → Ajustes**) y luego **Guardar mi base en OneDrive**. Inicia sesión con tu cuenta de Microsoft y acepta los permisos.
4. Al volver a la app, el indicador de arriba a la derecha dice **Al día**. En tu OneDrive aparece la carpeta `FinanzasFamilia` con el archivo `finanzas.json`.

## Paso 5 — Invitar a tu familia

1. En tu app: **Más → Ajustes → Invitar a un familiar → Crear enlace de invitación**, y luego **WhatsApp** (o *Copiar mensaje* / *Compartir…*).
2. Tu familiar abre el enlace en su celular y toca **Continuar con Microsoft**. Inicia sesión con **su** cuenta y acepta los permisos.
3. Elige quién es en la lista (o **Soy otra persona** si todavía no existe) y listo: ve los mismos datos, y lo que cargue queda a su nombre.
4. Que instale la app para tener su ícono: menú ⋮ → **Instalar app**, o **Más → Ajustes → Instalar la app**. Si la instala antes de entrar con el enlace, la app instalada normalmente recuerda la invitación; si no, que toque **Me invitó un familiar** y pegue el mensaje.

**iPhone / iPad.** Abre el enlace en **Safari**, toca *Compartir* → **Agregar a pantalla de inicio**. Como la app instalada en iPhone guarda sus datos aparte de Safari, ábrela desde el ícono, toca **Me invitó un familiar** y **pega el mensaje de invitación** completo.

**Si quieres más control** sobre quién entra: en la app de OneDrive comparte la carpeta `FinanzasFamilia` con **Personas específicas** (sus correos, con permiso para editar), copia ese enlace y pégalo en *Invitar a un familiar → O usar un enlace de OneDrive que ya tengas → Armar invitación*.

## Paso 6 — Usarla en Windows (y en otras PC)

1. Abre la dirección de tu app en **Edge** o **Chrome**. Toca el ícono de instalar (⊕) en la barra de direcciones, o el menú ⋯ → **Aplicaciones → Instalar este sitio como aplicación**. Queda en el menú Inicio y puedes anclarla a la barra de tareas.
2. **En tu propia PC:** toca **Ya la usé en otro dispositivo mío**, inicia sesión con tu cuenta de Microsoft y elige tu nombre. Se descargan tus datos desde OneDrive.
3. **En la PC de un familiar:** abre el enlace de invitación, igual que en el celular.

En pantallas anchas la app muestra un menú lateral; en el celular, una barra inferior.

---

## Cómo se usa

- **Inicio:** el resumen del mes con **Ingresos**, **Gastos** y **Resultado** (ingresos menos gastos), el presupuesto y los gráficos. Arriba figura el mes que estás viendo, por ejemplo *Diciembre 2026*, con el período que suma (*Del 1 al 31 de diciembre*) y la marca **Mes en curso**. Suma solo lo que está **registrado**, en tu moneda base y sin transferencias entre cuentas ni cuotas pendientes de registrar: por eso un mes cuyos extractos todavía no cargaste puede mostrar menos gastos de los reales. Con las flechas pasas al mes anterior o al siguiente; tocando el nombre del mes eliges cualquiera, y el enlace **Ir a diciembre** (el nombre del mes en curso) te devuelve al mes actual. El mes elegido cambia los tres totales, el presupuesto y los gráficos (el de los últimos 6 meses termina en ese mes); los saldos, los últimos movimientos y los pendientes cercanos no cambian. Al abrir la app siempre empieza en el mes en curso.
- **Botón +** (abajo a la derecha): nuevo gasto, ingreso o transferencia entre cuentas. Se registra importe, fecha, cuenta, concepto, detalle, comprobante, proveedor, beneficiario y miembro de la familia. Proveedores y beneficiarios nuevos se crean al escribirlos. En los campos de importe puedes escribir cuentas (por ejemplo `1500+250*2`): ver *Calculadora en los montos*.
- **Movimientos:** lista por fecha con búsqueda y filtros; toca uno para editarlo o eliminarlo (los eliminados van a la **Papelera**, en Ajustes, y se pueden recuperar).
- **Más → Plan de cuentas:** árbol de rubros y conceptos de fondos (efectivo, bancos, billeteras, tarjetas y deudas), ingresos y gastos. Puedes agregar, renombrar y desactivar. Cada cuenta puede tener un **miembro dueño** y, si es de fondos, un **plazo** (corto o largo): ver *Dueños y plazos*.
- **Más → Proveedores / Beneficiarios / Miembros:** los maestros que se usan al cargar movimientos. En *Beneficiarios* una nota ⓘ explica cómo cargar deudores y acreedores (ver *Beneficiarios: destinatarios, deudores y acreedores*). En *Miembros* figura siempre el **Grupo Familiar**, que representa a toda la familia.
- **Reportes:** *Por variable* (rubro, concepto, proveedor, beneficiario, miembro o cuenta, con gráfico y detalle), *Mes a mes*, *Concepto × mes*, *Saldos*, *Patrimonio* (todas tus cuentas valuadas en pesos, con subtotales por plazo, liquidez y solvencia) y *Mayor* (el detalle de las cuentas que elijas, movimiento por movimiento, con saldo inicial, debe, haber y saldo final: ver *El Mayor de cuentas*). Todos, salvo el *Mayor*, se pueden filtrar por miembro, y *Mes a mes* y *Patrimonio* muestran además cómo se reparte entre los miembros. Cada uno se exporta a Excel.
- **Pendientes** (el selector **Registrados | Pendientes**, arriba de *Movimientos*, y también *Más → Pendientes*): cuotas y débitos programados que todavía no se registraron. No tocan ningún saldo hasta que los registras: ver *Cuotas y movimientos pendientes*.
- **Importar extractos** (el botón de subir arriba de *Movimientos*, o *Más → Ajustes → Importar extractos (PDF)*): carga de una vez los movimientos de los PDF de tus bancos, tarjetas y recibos de sueldo, y los imputa a tu Plan de cuentas. Ver *Importar extractos de bancos y tarjetas*.
- **Presupuesto:** monto mensual por concepto, comparado con lo realmente gastado **más lo que tienes pendiente de registrar** en ese mes.
- **Más → Tipos de cambio:** la cotización de cada moneda por fecha, cargada a mano o traída de Google Finanzas (ver la sección siguiente).
- Varias monedas (por ejemplo ARS y USD): en los saldos y reportes cada una se muestra por separado, sin conversión. Para verlas todas en pesos usa **Reportes → Patrimonio**.

## Calculadora en los montos

Los campos donde se escribe un monto aceptan **cuentas**: **Importe** (al cargar un movimiento), **Importe que ingresa** (en una transferencia entre monedas distintas), **Monto mensual** (en el presupuesto) y la **cotización** de un tipo de cambio. No hay que abrir nada: en cuanto escribes un signo, el campo empieza a calcular y muestra el resultado debajo (por ejemplo, `= 2.000,00`).

- **Signos:** `+` suma, `−` (o `-`) resta, `×` (o `x`, `*`) multiplica, `÷` (o `/`) divide, y los **paréntesis** agrupan: `(1200+300)*2`. Multiplicar y dividir se resuelven antes que sumar y restar.
- **Números:** se escriben igual que en cualquier importe: `1.234,56`, `1234,56` o `1234.56`.
- **El resultado reemplaza a la cuenta** al salir del campo, al tocar Enter, al escribir `=` o al guardar. Si la cuenta no se puede resolver (por ejemplo, un paréntesis sin cerrar o una división por cero), la app lo avisa y no guarda hasta que la corrijas.
- **En el celular** el teclado numérico no trae `+ − × ÷ ( )`, así que al tocar uno de estos campos aparece sobre el teclado una barra con esos signos y el `=`. En la PC escribes directamente con el teclado.
- El resultado se redondea a **2 decimales** en los importes y a **6** en las cotizaciones.
- El **Saldo inicial** de una cuenta no calcula: se escribe como un número.

## Beneficiarios: destinatarios, deudores y acreedores

En **Más → Beneficiarios** va todo aquel con quien muevas dinero y no sea un proveedor, bajo un mismo título:

- **Destinatarios de transferencias:** una persona, una institución, el Estado.
- **Deudores:** quienes te deben dinero a ti.
- **Acreedores:** a quienes les debes dinero tú.

El *tipo* del beneficiario (Persona, Familiar, Empresa, Institución, Estado u Otro) es solo una etiqueta para ordenarlos; **Estado** sirve, por ejemplo, para los impuestos. En la app, el símbolo **ⓘ** (junto a *Beneficiario*, al cargar un movimiento, y en la lista de Beneficiarios) muestra esta misma nota: en la PC, pasa el mouse por encima; en el celular, tócalo.

**Cómo llevar los préstamos**

1. En el **Plan de cuentas** crea **Créditos otorgados** (en *Fondos*: lo que te deben) y **Préstamos tomados** (en *Tarjetas y deudas*: lo que debes). Si ya hay un saldo, cárgalo como saldo inicial; en *Préstamos tomados* va con signo negativo.
2. Cada préstamo y cada devolución se registran como una **transferencia** entre una de tus cuentas y la cuenta de préstamos, eligiendo al **beneficiario**. Por ejemplo, prestas 50.000 a Luis: transferencia de *Efectivo* a *Créditos otorgados*, beneficiario Luis; cuando te devuelve, la transferencia va al revés. Si te prestan dinero, es una transferencia de *Préstamos tomados* a tu cuenta; al devolverlo, al revés.
3. Los **intereses** y las **deudas incobrables** no son transferencias: se cargan aparte, como ingreso o como gasto.

El saldo de cada una de esas cuentas es lo que te deben en total o lo que debes en total. Para ver el detalle de una persona, filtra los **Movimientos** por ese beneficiario.

## Dueños y plazos: las cuentas de cada miembro

No todo es de la familia entera: cada uno tiene su tarjeta, su billetera o su computadora. Por eso cada cuenta del Plan puede tener un **dueño**, y cada cuenta de fondos, un **plazo**.

**Miembro (dueño).** En **Más → Plan de cuentas**, al crear o editar una cuenta (o un rubro) eliges el **Miembro (dueño)**.

- Si no eliges a nadie, la cuenta es del **Grupo Familiar**: un miembro especial que representa a toda la familia. Existe siempre (la app lo crea sola, y no se puede eliminar ni desactivar; solo puedes cambiarle el color).
- Si lo marcas en un **rubro**, vale para todas las cuentas de adentro, salvo las que tengan su propio dueño. La lista de dueños de una cuenta dentro de un rubro con dueño ofrece la opción «Igual que…» para volver a heredarlo.
- Para darle una tarjeta o una cuenta a otro miembro (por ejemplo, una extensión para un hijo), crea una cuenta aparte y asígnale su dueño.
- En el Plan, cada cuenta se ve con el **color de su dueño** (una franja y un fondo suave), y arriba hay una leyenda. Las del Grupo Familiar se ven sin color. El color de cada miembro se elige en **Más → Miembros**.

**A quién se le atribuye cada movimiento.** Al cargar un movimiento nuevo, el campo *Miembro de la familia* se completa solo con el dueño del concepto o, si no tiene, el de la cuenta de fondos; si ninguno tiene dueño, con quien usa ese dispositivo. Puedes cambiarlo a mano. Si lo dejas vacío («Según la cuenta»), el movimiento se atribuye al dueño de la cuenta o, si no lo hay, al Grupo Familiar. Los reportes por miembro usan este dato.

Los movimientos que ya estaban cargados **conservan el miembro que tenían**: cambiar el dueño de una cuenta no los reasigna. Para corregir uno, edítalo y elige otro miembro.

**Plazo.** Las cuentas de fondos (activos y deudas) tienen un plazo, que se elige en el Plan:

- **Corto plazo (corriente):** dinero que usarás, o deudas que pagarás, dentro de más o menos un año. Es lo que se asume si no eliges nada.
- **Largo plazo (no corriente):** ahorros e inversiones que no tocarás para cancelar deudas cercanas, y deudas que vencen más adelante.

El plazo también se puede marcar en un **rubro** y vale para lo que hay adentro. Sirve para leer el patrimonio por horizonte de tiempo (ver *Reporte de patrimonio*).

## Tipos de cambio y patrimonio

Para ver todo lo que tienes en una sola moneda, la app guarda una **tabla de cotizaciones por fecha**: cuántos pesos vale una unidad de cada moneda en un día determinado. Con esa tabla, el reporte **Patrimonio** suma el saldo de todas tus cuentas valuado a la cotización del día que elijas. La moneda base es la principal de tu hogar (por ejemplo ARS) y no necesita cotización.

### Cargar las cotizaciones a mano

1. Entra en **Más → Tipos de cambio** y toca **Nueva cotización** (si falta alguna, el reporte de patrimonio ofrece un botón **Cargar cotización de USD**).
2. Elige la **moneda**, la **fecha** y cuántos pesos vale **una unidad** (por ejemplo `1.250,50` para 1 USD; se admiten hasta 6 decimales).
3. Guarda. Hay una cotización por moneda y por día: si ya existía una para ese día, la app te avisa y la reemplaza. Si el valor es muy distinto al de la cotización más cercana, te pide confirmarlo, por si sobra o falta un cero.

La tabla vive en la base compartida: tu familia ve las mismas cotizaciones.

### Reporte de patrimonio

En **Reportes → Patrimonio** elige el día, o usa los atajos **Hoy**, **Cierre del mes anterior** y **Cierre del año anterior**. Verás los saldos de todas las cuentas valuados en pesos:

- Cada moneda se valúa con la **última cotización cargada hasta ese día**, nunca con una posterior. Cada cuenta en moneda extranjera muestra qué cotización se usó, de qué fecha y cuántos días antes.
- Si una moneda con saldo no tiene ninguna cotización hasta ese día, **la app no inventa una**: esas cuentas quedan fuera del total, marcadas como «sin cotización», con un botón para cargarla.
- Efectivo, bancos y billeteras son **activos**; las tarjetas y deudas son **pasivos** y, como se cargan con saldo negativo, figuran restando: **Patrimonio neto = Activos + Pasivos**.
- Activos y pasivos se agrupan por **plazo** (ver *Dueños y plazos*): cada grupo muestra su **subtotal** y luego viene el **total**. El patrimonio neto también se lee con un subtotal por plazo (corto y largo) y el total general.
- **Liquidez y solvencia** (una tabla debajo, con las fórmulas a la vista): el *capital de trabajo* es activos a corto plazo menos pasivos a corto plazo; la *liquidez* es activos a corto plazo ÷ pasivos a corto plazo; la *solvencia* es patrimonio neto ÷ pasivos totales. Si no hay deudas a corto plazo (o ninguna deuda), en lugar del cociente figura «sin deudas».
- **Por miembro:** el selector **Dueño** limita el reporte a las cuentas de un miembro. La lista **Patrimonio por miembro** muestra cuánto del patrimonio neto corresponde a cada uno, con un gráfico del reparto (los saldos negativos no se grafican: se aclaran debajo). Tocar un miembro filtra por él; **Ver todas** quita el filtro.
- Al final hay un resumen por moneda y un gráfico de cómo se reparten los activos. **Exportar a Excel** baja el detalle, con las columnas Plazo y Dueño, los subtotales, los cocientes y el reparto por miembro.

**Ingresos y egresos por miembro.** En **Reportes → Mes a mes**, si hay más de un miembro con movimientos, la tarjeta **Resultado por miembro** muestra los ingresos, los gastos y el resultado de cada uno (las transferencias no cuentan). Tocar un miembro abre sus movimientos. Con el selector **Todos los miembros** de cualquier reporte ves solo lo de la persona que elijas.

### Traer las cotizaciones de Google Finanzas (opcional)

Google Finanzas **no ofrece una conexión directa** para aplicaciones. La vía oficial es la función `GOOGLEFINANCE` de **Google Sheets**: armas una hoja tuya que calcula las cotizaciones, la **publicas como CSV** y la app lee ese enlace. Lo que cargaste a mano nunca se pisa.

**La fórmula** (es una sola línea; la vas a pegar en el paso 3):

```
=IFERROR(LET(moneda_base; UPPER(TRIM(Parametros!$B$1)); desde_fecha; TODAY()-Parametros!$B$2; lista_monedas; FILTER(ARRAYFORMULA(UPPER(TRIM(Parametros!$A$5:$A$20))); ARRAYFORMULA(TRIM(Parametros!$A$5:$A$20))<>""); todo; REDUCE(HSTACK("";"";""); lista_monedas; LAMBDA(acumulado; moneda; IFERROR(LET(par; "CURRENCY:"&moneda&moneda_base; crudo; IFERROR(GOOGLEFINANCE(par; "close"; desde_fecha; TODAY(); "DAILY"); GOOGLEFINANCE(par; "close"; desde_fecha; TODAY()-1; "DAILY")); datos; FILTER(crudo; ISNUMBER(INDEX(crudo;;1)); ISNUMBER(INDEX(crudo;;2))); fechas; INDEX(datos;;1); tasas; ARRAYFORMULA(ROUND(INDEX(datos;;2)*1000000; 0)); VSTACK(acumulado; ARRAYFORMULA(HSTACK(YEAR(fechas)&"-"&TEXT(MONTH(fechas); "00")&"-"&TEXT(DAY(fechas); "00"); IF(ISNUMBER(fechas); moneda; ""); INT(tasas/1000000)&"."&TEXT(MOD(tasas; 1000000); "000000"))))); acumulado))); FILTER(todo; INDEX(todo;;2)<>"")); "")
```

Para cada moneda de tu lista pide a `GOOGLEFINANCE` el cierre diario de los últimos días y arma una fila por moneda y día: la fecha como `AAAA-MM-DD`, el código de la moneda y cuánto vale **una unidad** en la moneda base, con punto decimal y 6 decimales. Todo se escribe como texto, para que no dependa de la configuración regional de la hoja. Está escrita con `;` entre argumentos, como pide una hoja en español. Si tu hoja usa otra configuración regional (por ejemplo Estados Unidos) y marca «Error de análisis de fórmula», reemplaza cada `;` por `,`.

1. Entra en **sheets.google.com** y crea una hoja nueva con dos pestañas con estos nombres exactos: `Parametros` y `Cotizaciones`.
2. En `Parametros` escribe la moneda base en **B1** (`ARS`, la misma de tu app), los días de historial en **B2** (`400`) y, desde **A5** hacia abajo, un código de moneda por fila (`USD`, `EUR`, etc.; las monedas de tus cuentas).
3. En `Cotizaciones` escribe `fecha`, `moneda` y `tasa` en **A1**, **B1** y **C1**. Selecciona **A2**, haz clic en la barra de fórmulas y pega la fórmula de arriba. Llena sola las filas de abajo: no escribas nada ahí.
4. Entra en **Archivo → Compartir → Publicar en la web**. En la primera lista elige la pestaña **Cotizaciones** (no «Todo el documento») y en la segunda **Valores separados por comas (.csv)**. Toca **Publicar** y copia el enlace.
5. En la app entra en **Más → Tipos de cambio → Configurar**, pega el enlace y toca **Guardar y actualizar**. El enlace se guarda en la base compartida: se hace una sola vez y sirve para toda la familia.
6. Desde ahí se actualiza sola: al abrir la app (si pasaron más de 12 horas desde la última vez), al entrar en *Tipos de cambio* o en *Patrimonio*, y cuando tocas **Actualizar**.

**Ten en cuenta**

- **Qué cotización es.** La de Google Finanzas para USD/ARS es el tipo de cambio de mercado (oficial), no el MEP, el blue ni el de tu tarjeta o banco. Si usas otro, cárgalo a mano: lo cargado a mano tiene prioridad y nunca se pisa. Si editas una cotización que vino de Google, pasa a ser manual.
- **El enlace publicado lo puede leer cualquiera que lo tenga.** No es fácil de adivinar, pero tampoco es secreto. Usa una hoja **solo para cotizaciones**, sin datos tuyos. Para cortarlo: *Archivo → Compartir → Publicar en la web → Dejar de publicar*; las cotizaciones que ya se cargaron en la app se conservan.
- **No es instantáneo ni está garantizado.** Google tarda unos minutos en reflejar cambios en el enlace publicado, `GOOGLEFINANCE` a veces demora o falla un rato (la hoja puede mostrar `#N/A` o quedar vacía; suele corregirse al recalcular, y si no, espera unos minutos y recarga la hoja) y Google puede cambiar o limitar la función sin aviso. Para que la hoja se renueve aunque no la abras: *Archivo → Configuración → Cálculo → Recálculo: Al cambiar y cada hora*.
- **Cuántas cotizaciones se guardan.** Con 400 días de historial, la primera vez entran unas 400 por moneda; después, una nueva por día. Si prefieres menos, baja el número de **B2**.
- **Si no se puede leer el enlace** (sin conexión, o el navegador lo bloquea), la app lo avisa y no pierde nada. En la misma pantalla hay una alternativa, **Importar a mano**: pega el contenido de la pestaña `Cotizaciones` o elige un archivo `.csv` (con esa pestaña abierta: *Archivo → Descargar → Valores separados por comas*).

## Cuotas y movimientos pendientes

Para lo que se repite o ya sabes que va a pasar (el alquiler, un seguro, un sueldo, el pago de una tarjeta) puedes **programar movimientos en cuotas**. Quedan en la lista de **Pendientes**, ordenados de la fecha más cercana a la más lejana, y **no modifican ningún saldo**. Cuando llega el momento, tú los **registras**, y recién ahí afectan la cuenta. En cambio, el **Presupuesto** sí los cuenta, para que veas cuánto tienes comprometido.

### Programar las cuotas

1. Toca **+** (o **Programar cuotas**, dentro de Pendientes) y completa el movimiento como siempre: tipo (gasto, ingreso o transferencia), importe, cuenta, concepto y lo demás.
2. Marca **En cuotas (renta)** (el símbolo **ⓘ** explica lo mismo). Se agregan estos datos:
   - **Fecha de la primera cuota:** puede ser futura (o ya pasada: esa cuota queda como vencida).
   - **Cantidad de cuotas:** un número entero, desde 1 (una sola) hasta 500 por vez.
   - **Se repite:** diaria, semanal, **quincenal** (cada 15 días), mensual, bimestral, trimestral, cuatrimestral, semestral o anual.
   - **Fecha de cada cuota** (solo en las frecuencias por meses): la regla para elegir el día (tabla siguiente).
   - **El importe de arriba es:** *el de cada cuota*, o *el total a repartir*; con el total, la app lo divide en partes iguales sin perder centavos (lo que sobra se suma a las últimas cuotas).
3. Debajo aparece una **vista previa** (cuántas cuotas, desde y hasta cuándo, cada importe y el total). Toca **Programar cuotas**.

| Regla (frecuencias por meses) | Qué hace |
|---|---|
| **El mismo día** | El mismo número de día todos los meses. Si un mes no lo tiene (el 31 en abril, el 29 en febrero), usa el último día de ese mes, y el mes siguiente vuelve al número original. |
| **El último día del mes** | 31, 30, 28 o 29, según el mes. |
| **El primer / el último día hábil** | De lunes a viernes. **La app no conoce los feriados.** |
| **El primer, segundo, tercer, cuarto o último** *lunes, martes… domingo* | Por ejemplo, «el primer lunes del mes». |

La **primera cuota** es la primera fecha que cumple la regla a partir de la fecha de inicio que elegiste: si empiezas el 20 de diciembre con «el primer lunes del mes», la primera cuota cae en el primer lunes de enero.

### Registrar, editar y eliminar

- **Registrar:** toca la cuota y luego **Registrar**. Se abre el formulario con los datos cargados, para que corrijas lo que haga falta (por ejemplo, el importe real). La fecha que propone es la programada si ya llegó, o la de hoy si todavía es futura. Al guardar se crea el movimiento y la cuota sale de Pendientes.
- **El estado se deduce del movimiento:** si eliminas el movimiento registrado, la cuota **vuelve a Pendientes**; si eliminas la cuota después de registrarla, el movimiento queda como está.
- **Editar:** cambia solo esa cuota, o marca **Aplicar estos cambios (menos la fecha) también a las cuotas siguientes**.
- **Eliminar:** esa cuota, o **esa y las siguientes** (las ya registradas no se tocan). Durante unos segundos queda un botón **Deshacer**.
- **Filtros y Excel:** en Pendientes puedes filtrar por tipo y por plazo (vencidos, 30 días, 3 meses) y exportar la lista a Excel (CSV).

### El Presupuesto con lo pendiente

En **Presupuesto**, cada concepto muestra *registrado + pendiente* del mes y cuánto queda, y la barra tiene un tramo **rayado** para lo pendiente. Los **ingresos pendientes** se muestran aparte, y las **transferencias** pendientes no se cuentan (no son un gasto). Funciona también para meses futuros: es la manera de ver cuánto está ya comprometido antes de que llegue el mes.

### Débito directo

Es para lo que cobra solo el banco o la tarjeta: un seguro que se carga cada mes en una tarjeta de crédito (un gasto), o el **pago total de la tarjeta** a su vencimiento, que se descuenta de una cuenta del banco (una transferencia del banco a la tarjeta). Al programar las cuotas, marca **Débito directo**:

- **Solo con esa casilla**, el día del vencimiento la app **te avisa**. Aparece *Débitos para confirmar* con cada cuota y tres botones: **Confirmar** (se registra con la fecha del vencimiento), **Editar** (para corregir el importe antes de registrar) y **Omitir** (esa cuota no se registra). Abajo hay **Confirmar todos** y **Más tarde**; *Más tarde* (o cerrar el aviso) lo deja para el día siguiente, y mientras tanto las cuotas siguen en Pendientes como vencidas.
- **Si además marcas «Registrarlo automáticamente al vencer»**, la app lo registra sola, con la fecha programada, y te avisa en **Inicio** («Se registró solo…», con el botón *Entendido*). Si después eliminas ese movimiento, no vuelve a registrarse solo (la cuota queda en Pendientes).
- **Si el importe cambia cada mes**, como en el pago total de una tarjeta, conviene **no** marcar el registro automático: al llegar el aviso, usa **Editar**, escribe el importe del resumen y registra.

**Un límite importante.** Esta app no tiene un servidor propio, así que **no puede avisarte ni registrar nada mientras está cerrada**. El aviso y el registro automático ocurren **cuando abres la app o vuelves a ella** (y a medianoche, si la dejas abierta). Si pasan varios días sin abrirla, al abrirla se registran todas las cuotas automáticas que vencieron, cada una con la fecha que le correspondía, y las que piden confirmación aparecen juntas en el aviso.

**Con varios dispositivos.** Al abrir la app, primero se sincroniza con OneDrive (si hay conexión) y recién después se revisan los vencimientos. Si de todos modos dos celulares registran a la vez el mismo débito (o uno lo confirma mientras el otro está sin conexión), al sincronizar queda **un solo** movimiento.

## El Mayor de cuentas

Es el detalle de una o varias cuentas, movimiento por movimiento, como el libro mayor de la contabilidad: arranca con el **saldo inicial** (lo que había antes de la fecha *Desde*), muestra cada movimiento con su **Debe** y su **Haber**, y va acumulando el saldo hasta llegar al **saldo final** a la fecha *Hasta*.

### Cómo verlo

1. Entra en **Reportes → Mayor**. Elige el período en el selector (este mes, el mes anterior, este año, todo el historial…) o escribe las fechas **Desde** y **Hasta**: al tocar una fecha, el período pasa a *Personalizado*.
2. Toca **Elegir cuentas**. Marca cuentas sueltas o un rubro entero (por ejemplo, todos los *Bancos*); el buscador filtra por nombre o por código. Después toca **Ver el Mayor**. También hay un atajo, **Todos los fondos y tarjetas**.
3. Otra forma de llegar: en **Más → Plan de cuentas**, abre una cuenta y toca **Ver Mayor**.

La app recuerda, en ese dispositivo, las cuentas que elegiste.

### Qué muestra

De cada cuenta, una tarjeta con el **saldo inicial**, el total del **Debe**, el total del **Haber** y el **saldo final**, y debajo la lista de movimientos con **Fecha**, **Movimiento**, **Cuenta**, **Beneficiario**, **Debe**, **Haber** y **Saldo** (el saldo acumulado después de cada movimiento). También figuran el proveedor, el comprobante, el miembro y una marca ✓ si el movimiento está conciliado. En la PC se ve como una tabla con esas columnas; en el celular, cada movimiento ocupa dos o tres renglones. Si elegiste varias cuentas, arriba aparece un **Resumen** con una fila por cuenta, y una fila de **Total** cuando todas son del mismo tipo (fondos y tarjetas, gastos, o ingresos) y de la misma moneda.

- La columna **Cuenta** es la otra cara del movimiento. En un fondo, es el concepto (el gasto o el ingreso) o la otra cuenta, si fue una transferencia; en un gasto o un ingreso, es el fondo con el que se pagó o se cobró. En una transferencia entre monedas se agrega lo que entró del otro lado (por ejemplo, *US$ 100,00*).
- **Toca un movimiento** para verlo o corregirlo; el Mayor se actualiza solo.
- Con más de 300 movimientos en una cuenta se muestran de a 300, con el botón **Mostrar más**. El saldo final siempre cuenta todos.
- **Exportar a Excel** baja el mismo detalle, con una fila por movimiento, una de saldo inicial y una de totales y saldo final por cada cuenta.
- Las cuentas elegidas que no tuvieron movimientos ni saldo en el período no abren una tarjeta: se nombran en una línea aparte.

### Debe y Haber

| Cuenta | Debe | Haber | Saldo |
|---|---|---|---|
| **Fondos** (efectivo, bancos, billeteras, inversiones) | entra dinero | sale dinero | lo que hay |
| **Tarjetas y deudas** | pagas la deuda | compras con la tarjeta | lo que se debe, **en negativo**, igual que en el resto de la app |
| **Gastos** | lo gastado | — | el total gastado, en positivo |
| **Ingresos** | — | lo cobrado | el total cobrado, en positivo |

### Saldo inicial y acumulado

- En **fondos, tarjetas y deudas**, el saldo inicial es el de la cuenta (el que cargaste en el Plan) más todos los movimientos anteriores a *Desde*. Por eso, si *Hasta* es igual o posterior a la fecha del último movimiento, el saldo final coincide con el saldo actual que muestra la cuenta en *Reportes → Saldos*.
- Los **gastos y los ingresos** no tienen un saldo propio: por omisión, el Mayor empieza en cero el día *Desde*, de modo que el saldo final es el total del período, igual que en los demás reportes. Si prefieres otra cosa, al elegir una cuenta de gastos o de ingresos aparece el selector **Acumular**: *Solo el período elegido*, *Acumulado del año* o *Acumulado desde el principio*.
- Si una cuenta de gastos o de ingresos tuvo movimientos pagados o cobrados en dos monedas, se muestra en dos tarjetas, una por moneda.

### Lo que hay que saber

- Solo cuentan los movimientos **registrados**: las cuotas pendientes no figuran hasta que las registras.
- Una transferencia entre dos cuentas elegidas aparece en las dos, una vez en cada una, con el lado contrario.
- Los movimientos del mismo día van en el orden en que se cargaron.

## Importar extractos de bancos y tarjetas

Sirve para cargar de una vez los movimientos de los PDF que bajas del homebanking, en lugar de tipearlos: resúmenes de cuenta de **Santander, Banco Patagonia, Credicoop y Mercado Pago**, resúmenes de **tarjetas de crédito** y **recibos de sueldo**. Los archivos **se leen en tu dispositivo: no se envían a ningún servidor.** Lo único que se guarda y se comparte con tu familia son los movimientos que confirmes.

### Qué documentos reconoce

- **Santander:** el resumen de cuenta (pesos y dólares) y, dentro de él, las secciones de **tarjeta** (Visa y American Express).
- **Banco Patagonia:** el estado de cuentas unificado (pesos y dólares) y los resúmenes de tarjeta **Visa** y **Mastercard**.
- **Credicoop:** el resumen de caja de ahorro o cuenta corriente en pesos.
- **Mercado Pago:** el resumen de cuenta en pesos y el resumen de la tarjeta **Mastercard**.
- **Recibos de haberes** (recibos de sueldo).

Cualquier otro PDF figura como *No reconocido* y no se usa. Si un banco cambia el formato de su PDF y deja de reconocerse, hay que adaptar el lector: el resto sigue funcionando.

### Cómo se usa

1. Toca el botón de subir de **Movimientos** (o **Más → Ajustes → Importar extractos (PDF)**).
2. Toca **Elegir carpeta** (se leen todos los PDF de adentro) o **Elegir archivos**. En una PC también puedes soltar la carpeta o los archivos en la zona **O suelta aquí la carpeta o los PDF**.
3. Elige desde qué fecha cargar (**Cargar movimientos desde**, con el ⓘ que lo explica). Lo anterior no se carga, pero sí se usa para calcular el **saldo inicial** de cada cuenta, de modo que el saldo de la app coincida con el del extracto.
4. Revisa la vista previa (abajo, qué mirar) y toca **Importar**.

Puedes repetir el mismo paso todos los meses con la carpeta completa: **lo que ya se importó no se repite**, aunque cambies de nombre un archivo o lo vuelvas a elegir. Y lo que elimines a propósito no vuelve a aparecer.

### Rutina de todos los meses

1. Baja los PDF del mes (extractos de cuenta, resúmenes de tarjeta y recibo de sueldo) y déjalos en la misma carpeta de siempre.
2. Abre **Importar extractos** y elige esa carpeta. Solo se cargan los movimientos nuevos.
3. Mira **Saldos contra los extractos** (deben coincidir) y resuelve los grupos de **Para revisar**: la app recuerda lo que eliges, así que cada mes quedan menos.
4. Toca **Importar**. Si algo no te convence, tienes **Deshacer la importación**.

### Qué mirar en la vista previa

- **Saldos contra los extractos:** la app compara, cuenta por cuenta y extracto por extracto, el saldo que tendría con el que dice el banco. Si alguno no coincide, te lo muestra con la diferencia (por ejemplo, un movimiento que cargaste a mano y el banco no muestra).
- **Para revisar:** lo que la app no sabe a qué cuenta del Plan imputar. Se agrupa por comercio o persona, para resolverlo de una sola vez. Mientras no lo resuelvas, queda en las cuentas *Gastos a revisar* o *Ingresos a revisar*.
- **Extractos sin cuenta:** si un extracto es de una cuenta o tarjeta que la app no conoce, eliges a qué cuenta de tu Plan corresponde (una sola vez: queda guardado). Lo que no asignes no se importa.
- **Qué cambia:** cuántos movimientos se agregan, los saldos iniciales que se ajustan, los proveedores y beneficiarios nuevos, y los movimientos que habías cargado a mano y el extracto reemplaza o completa.

### Lo que la app resuelve sola

- Una **transferencia entre tus cuentas** figura en dos extractos (sale de una, entra en otra): se carga **una sola** transferencia, no un gasto y un ingreso.
- El **pago de una tarjeta** figura en el banco y en el resumen de la tarjeta: se carga una sola transferencia hacia la tarjeta.
- La **compra de dólares**, los **plazos fijos** y los **fondos comunes** (capital e intereses por separado) y el **sueldo** contra su recibo (bruto, descuentos y neto). Todo lo del recibo queda vinculado a tu empleador, que se reconoce por el CUIT del encabezado: si ya lo tienes en **Beneficiarios** (con su CUIT) se usa ese, y si no, se crea.
- En las **compras en cuotas** cuenta la fecha de la compra para la primera cuota, y la del cierre del resumen para las siguientes.
- Si ya cargaste a mano un movimiento que está en el extracto (mismo importe, fecha cercana), **no se duplica**: queda ese, y se marca como **conciliado** (con el tilde ✓).
- Si un proveedor o beneficiario ya existe (se reconoce por el **CUIT** y, si no, por el nombre), se usa ese y no se crea otro; si el extracto trae su CUIT y el maestro no lo tenía, se lo agrega.
- Todo lo que importa la app queda **conciliado** (el tilde ✓ en *Movimientos*). En **Filtros → Conciliación** puedes ver solo los conciliados o, al revés, los que no tienen el tilde: por ejemplo, un gasto que cargaste a mano y que ningún extracto confirmó.

### Enseñarle a la app: las reglas

Cada comercio o persona que ya sabes a qué cuenta va se resuelve con una **regla**. Las reglas son de tu familia: están en tu base (no en la app) y viajan con ella a todos los dispositivos.

- En **Para revisar**, elige la cuenta de cada grupo (y, si quieres, el nombre del proveedor o beneficiario). Al importar, la app **guarda una regla** y la próxima vez lo resuelve sola. Elegir otra cuenta para el mismo grupo cambia esa regla, no suma otra. Lo que no resuelvas se queda en *a revisar*.
- Para cargar de una vez muchas reglas (y las cuentas nuevas del Plan que necesitan), se usa **Importar cambios** con el archivo de cambios que te armen: ver *Copias de seguridad*.

### Después de importar: ordenar lo que quedó a revisar

Lo que la app no supo imputar quedó en los conceptos **Gastos a revisar** e **Ingresos a revisar**. Para ordenarlo:

1. En **Movimientos** toca **Filtros**, elige ese concepto (y, si quieres, un rango de fechas).
2. Toca cada movimiento y cambia su **concepto**; si corresponde, completa el **proveedor** o el **beneficiario**. Se corrige uno por uno.
3. Lo que reclasificaste sigue contando como importado: si vuelves a elegir la carpeta, **no se duplica**.

Para no repetir este trabajo todos los meses, conviene resolver los grupos de **Para revisar** *antes* de tocar **Importar**: una sola elección corrige a todo el grupo y la app la recuerda como regla.

### Deshacer

Antes de importar, la app guarda una copia del estado actual. Al terminar tienes **Deshacer la importación**: todo vuelve a como estaba, también en los demás dispositivos de la familia (**si alguien cargó algo después de importar, se pierde**). Después de deshacer puedes volver a importar la misma carpeta y se carga todo de nuevo.

### Lo que hay que saber

- La app reconoce los PDF **por su contenido**, no por el nombre. Un PDF que no reconoce se lista como *No reconocido* y no se usa.
- Si falta un extracto en el medio (un mes sin cargar), la app avisa que un extracto no empalma con el siguiente. Si el primer extracto de una cuenta empieza después de la fecha elegida, avisa que el saldo inicial es el de esa fecha.
- Leer muchos PDF en un celular puede tardar más que en una PC; no cierres la pantalla hasta que termine.
- Nunca se guarda el número completo de una cuenta o tarjeta: solo los últimos cuatro dígitos.

## Copias de seguridad

- **Automática:** una vez por semana se guarda una copia en `FinanzasFamilia/Respaldos` de tu OneDrive (quedan las 15 más recientes). La genera el dispositivo de quien creó la base.
- **Manual** (*Más → Ajustes → Copias de seguridad*): **Descargar copia** (un archivo `.json` para guardar donde quieras), **Guardar copia en OneDrive**, **Ver copias…** (para restaurar una), **Restaurar desde archivo** e **Importar cambios**.
- Las copias incluyen las **cuotas pendientes**. Una copia hecha con una versión anterior no las tiene, así que al restaurarla las cuotas programadas desaparecen (la app guarda antes una copia del estado actual, por si te arrepientes).
- Al restaurar, el contenido de **todos** los dispositivos pasa a ser el de la copia. Antes la app guarda una copia del estado actual, por si te arrepientes.
- **Importar cambios** suma o corrige datos (por ejemplo, cuentas nuevas del Plan o reglas de importación de extractos) desde un archivo de cambios, **sin eliminar nada**. Antes de importar ves qué se agrega y qué se corrige, y la app guarda una copia del estado actual. Una cuenta que ya existe (mismo código, o mismo nombre en el mismo rubro) no se duplica, y si importas dos veces el mismo archivo, la segunda no cambia nada: la app avisa **No hay nada para importar**. Lo que ya tiene cambios más nuevos en tu base no se pisa: figura en **No se importan**, con el motivo. No es lo mismo que *Restaurar*: esa opción deja todo como estaba en la copia y elimina lo que no figura en ella.

## Cómo se comparte la información

- Hay un solo archivo, `finanzas.json`, en tu OneDrive. Cada dispositivo guarda además una copia propia (por eso funciona sin internet).
- La app sincroniza unos segundos después de cada cambio, al abrirla o volver a ella, y cada minuto con la app abierta. Se baja el archivo, se **fusiona registro por registro** y se sube. Si dos personas cargan movimientos distintos, nunca se pisan; si cambian **el mismo** registro a la vez, queda el último cambio.
- Una vez por día, aproximadamente, Microsoft exige reconfirmar la sesión. La app lo intenta sola; si no puede, el indicador dice **Reconectar** (un toque, no se pierde nada).

## Seguridad

- No hay servidor intermedio: la app corre en tu dispositivo y habla directo con Microsoft. Los datos solo están en tu OneDrive y en los dispositivos de tu familia.
- La app pide el permiso *Files.ReadWrite.All* (leer y modificar archivos de OneDrive a los que tienes acceso), que es el que permite abrir una carpeta que otra persona te compartió. La app solo toca `FinanzasFamilia`.
- **El enlace de invitación es como una llave:** quien lo tenga puede ver y modificar la base. Envíalo solo a tu familia. Si se filtra: en OneDrive, carpeta `FinanzasFamilia` → **Administrar acceso** → elimina el enlace, y crea otro.
- Si pierdes un celular, deja de compartir la carpeta desde OneDrive (o cambia la contraseña de esa cuenta de Microsoft).
- Si usas la hoja de cotizaciones de Google, la pestaña que publicas es legible para quien tenga el enlace: guarda ahí solo cotizaciones.

## Si algo falla

| Qué ves | Qué hacer |
|---|---|
| Microsoft muestra **AADSTS50011** (la dirección de respuesta no coincide) | La dirección registrada en el paso 2 debe ser idéntica a la de tu app: con `https://` y con barra final. En la app la ves en *Más → Ajustes → Configuración de Microsoft → Dirección de redirección*. |
| **AADSTS9002326** (solo se permite para «Single-Page Application») | La dirección quedó registrada como «Web». Agrégala en la plataforma **Single-page application (SPA)**. |
| **AADSTS700016** (aplicación no encontrada), o «the client does not exist or is not enabled for consumers» | El ID está mal copiado, o la app no admite cuentas personales (paso 2, punto 4). |
| **AADSTS65001** o pide permisos que no puede dar | Acepta la pantalla de permisos. Si usas una cuenta de trabajo, la organización puede bloquearlo: usa una cuenta personal. |
| El indicador dice **Reconectar** | Tócalo e inicia sesión. Es normal una vez al día. |
| «El archivo compartido ya no está disponible» | Se borró o dejó de compartirse. Crea una invitación nueva. |
| «No tiene permiso para modificar el archivo» | El enlace era de solo lectura. Invita de nuevo con un enlace de **edición**. |
| La app parece no actualizarse | Ciérrala y ábrela dos veces: se actualiza sola al volver a tener conexión. |
| Un familiar con Gmail no puede entrar | Debe crear una cuenta de Microsoft con ese correo (*account.microsoft.com*). |
| Al importar extractos, un PDF figura como **No reconocido** | Es de un banco o producto que la app no lee, o el banco cambió el formato. No se importa nada de ese archivo y no se pierde nada: esos movimientos se cargan a mano. |
| En **Saldos contra los extractos** un saldo no coincide | La vista previa muestra la diferencia, cuenta por cuenta y extracto por extracto. Suele ser un extracto que falta en el medio, un movimiento que cargaste a mano y el banco no muestra, o un primer extracto que empieza después de la fecha elegida. |
| Después de importar quedaron muchos movimientos en *Gastos a revisar* | Es lo normal la primera vez: ver *Después de importar: ordenar lo que quedó a revisar*. |

## Qué se probó y qué no

La lógica (fusión de cambios, cálculos, reportes) tiene pruebas automáticas, y la app completa se probó en un navegador, en celular y en PC: carga de movimientos, reportes, presupuesto, copias, instalación, modo sin conexión, dos dispositivos trabajando a la vez, invitación, vencimiento de sesión y modo oscuro.

La conexión con OneDrive se probó contra un Microsoft **simulado** que reproduce el protocolo oficial (inicio de sesión, carpetas, enlaces compartidos, control de versiones). **No pudo probarse contra Microsoft real**, así que la primera vez haz esta verificación de cinco minutos:

1. Inicia sesión y toca **Guardar mi base en OneDrive**: en OneDrive debe aparecer `FinanzasFamilia/finanzas.json` y el indicador debe decir **Al día**.
2. Invita a un familiar (o usa otra cuenta tuya): debe ver los mismos movimientos.
3. Carga un gasto en cada celular: en menos de un minuto debe verse en el otro (o toca el indicador para sincronizar ya).
4. Si algo no anda, mira la tabla anterior; el mensaje de error que aparece en pantalla indica el motivo.

**Calculadora, dueños y plazos (versión 1.2.0).** La lógica (cuentas dentro de los montos, dueño heredado desde el rubro, Grupo Familiar, plazos, liquidez, solvencia y reparto por miembro) tiene pruebas automáticas, y en el navegador se probó en PC y en un celular **simulado** (pantalla táctil). **No se probó en un celular real**: confirma que la barra de signos aparezca sobre tu teclado y que los signos se escriban bien. Una base creada con la versión anterior se abre sin problemas: se agrega sola el Grupo Familiar y los movimientos viejos siguen atribuidos a quien los cargó.

**Tipos de cambio, patrimonio y Google Finanzas.** La lógica (cotización vigente en una fecha, valuación del patrimonio, importación que no pisa lo manual) tiene pruebas automáticas. En el navegador se probó en celular y PC, con dos dispositivos compartiendo cotizaciones a través del OneDrive simulado y sin conexión. La lectura desde Google se probó contra una hoja publicada **simulada**, porque el entorno de pruebas no llega a *docs.google.com*. La fórmula sí se verificó en una hoja real de Google Sheets, que devolvió las filas `fecha, moneda, tasa` con datos reales de `GOOGLEFINANCE`. Lo que **no se probó** es el enlace publicado real conectado a la app. Verificación de dos minutos:

1. Publica la pestaña `Cotizaciones` como CSV y abre el enlace en el navegador: deben verse líneas como `2026-12-16,USD,1618.880000`.
2. En la app, **Más → Tipos de cambio → Configurar**, pega el enlace y toca **Guardar y actualizar**: debe decir cuántas cotizaciones nuevas entraron, y *Reportes → Patrimonio* debe valuar tus cuentas en dólares.

**Cuotas, pendientes y débito directo (versión 1.3.0).** La lógica (fechas de cada frecuencia y regla, reparto de centavos, estado deducido del movimiento, presupuesto con lo pendiente, copias, fusión entre dispositivos y qué débitos se avisan o se registran solos) tiene pruebas automáticas. En el navegador, en un celular **simulado** y en PC, se probó programar series, ordenarlas, registrarlas, editarlas y eliminarlas con *Deshacer*, el Presupuesto, el aviso de débitos (*Confirmar*, *Editar*, *Omitir*, *Más tarde*), el registro automático (también con varias cuotas vencidas a la vez y sin repetirse al recargar), el pago de una tarjeta como transferencia, la copia y su restauración, y **dos dispositivos** registrando a la vez el mismo débito a través del OneDrive simulado: queda un solo movimiento. **No se probó en un celular real ni contra Microsoft real**, y como la app no puede correr cerrada, conviene que la primera vez lo verifiques así:

1. Programa un débito directo automático con la fecha de ayer: al guardarlo debe registrarse solo y avisarte en Inicio.
2. Programa otro, sin el registro automático, con la fecha de hoy: debe saltar el aviso con *Confirmar*, *Editar* y *Omitir*.
3. Cierra la app y vuelve a abrirla: no debe duplicar nada.

**Mayor de cuentas (versión 1.3.0).** La lógica (saldo inicial y final iguales a los saldos de la app en distintos rangos de fechas, debe y haber de fondos, tarjetas, gastos e ingresos, transferencias entre monedas, acumulación, rubros enteros y exportación) tiene pruebas automáticas. En el navegador, en un celular **simulado**, en uno chico y en PC, se probó elegir cuentas (con búsqueda y rubros), cambiar fechas, ver el detalle y los totales, tocar un movimiento, el botón *Ver Mayor* del Plan, la exportación y que la elección se recuerde. **No se probó en un celular real.** Verificación de dos minutos:

1. En **Reportes → Mayor**, elige una cuenta de banco con movimientos y pon *Desde* el primer día del mes: el saldo inicial debe ser lo que tenía la cuenta el último día del mes anterior.
2. Con *Hasta* en hoy o más adelante (si no cargaste movimientos con fecha futura), el saldo final debe coincidir con el saldo actual de esa cuenta en **Reportes → Saldos**.
3. Toca **Exportar a Excel** y ábrelo: cada cuenta debe traer su saldo inicial, sus movimientos y una fila final de totales.

**Importar cambios e importar extractos (versión 1.4.0).** La lógica (lectura de cada tipo de PDF, reconocimiento de transferencias propias, pagos de tarjeta y compra de dólares, imputación con reglas, saldos iniciales, conciliación con lo cargado a mano, idempotencia, deshacer y volver a importar, reglas que viajan entre dispositivos) tiene pruebas automáticas con datos inventados, y los lectores se compararon contra una lectura independiente de extractos reales. En el navegador, en un celular **simulado** y en PC, se probó importar una carpeta completa de extractos reales de varios bancos y tarjetas, repetirla (no carga nada), deshacer, volver a importar y corregir un grupo *a revisar*. **No se probó en un celular real**, donde leer muchos PDF puede ser más lento. Verificación de cinco minutos:

1. Importa **un solo mes** de un banco: en *Saldos contra los extractos* debe decir que el saldo coincide.
2. Vuelve a elegir la misma carpeta: debe decir **0 movimientos nuevos**.
3. Elige la cuenta de un grupo de *Para revisar*, importa y repite: ese comercio ya no debe aparecer.
4. Toca **Deshacer la importación**: *Movimientos* debe quedar como antes.

## Para ir más lejos

- **APK o instalador de Windows:** en **pwabuilder.com** pones la dirección de tu app y genera un paquete para Android (APK) y otro para Windows. No hace falta: la instalación desde el navegador ya queda como una app más.
- **Actualizar la app:** reemplaza los archivos del repositorio por los de una versión nueva; los dispositivos la toman solos. **Conserva tu `config.js`**, que tiene tu ID de Microsoft: de la versión nueva solo cambia la línea `version`. La 1.1.0 agrega tipos de cambio y patrimonio. La 1.2.0 agrega cálculo dentro de los montos, dueño y plazo en las cuentas, el Grupo Familiar, el patrimonio con subtotales, liquidez y solvencia, y los reportes por miembro. La 1.3.0 agrega las cuotas (renta) y los movimientos pendientes, el débito directo con aviso o registro automático, el Presupuesto con lo pendiente y el Mayor de cuentas. La 1.4.0 agrega **Importar cambios** (sumar cuentas del Plan y reglas desde un archivo) e **Importar extractos** (cargar los PDF de bancos, tarjetas y recibos de sueldo). La 1.4.1 no cambia cómo funciona la app: actualiza esta guía con el importador de extractos (qué documentos reconoce, la rutina de todos los meses y cómo ordenar lo que queda a revisar). La 1.4.2 aclara en **Inicio** qué mes y qué período se está mirando (por ejemplo, *Diciembre 2026*, del 1 al 31) y permite elegir el mes anterior o cualquier otro con datos; la guía lo explica en «Cómo se usa».
