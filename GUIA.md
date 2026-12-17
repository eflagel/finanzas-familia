# Finanzas Familia — Guía de puesta en marcha

Registra ingresos, gastos y transferencias de tu familia, con plan de cuentas, proveedores, beneficiarios, miembros, presupuesto, reportes y gráficos. La base de datos vive en **tu OneDrive** y la comparten tus familiares. Se instala en Android, Windows y iPhone.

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

- **Botón +** (abajo a la derecha): nuevo gasto, ingreso o transferencia entre cuentas. Se registra importe, fecha, cuenta, concepto, detalle, comprobante, proveedor, beneficiario y miembro de la familia. Proveedores y beneficiarios nuevos se crean al escribirlos.
- **Movimientos:** lista por fecha con búsqueda y filtros; toca uno para editarlo o eliminarlo (los eliminados van a la **Papelera**, en Ajustes, y se pueden recuperar).
- **Más → Plan de cuentas:** árbol de rubros y conceptos de fondos (efectivo, bancos, billeteras, tarjetas y deudas), ingresos y gastos. Puedes agregar, renombrar y desactivar.
- **Más → Proveedores / Beneficiarios / Miembros:** los maestros que se usan al cargar movimientos.
- **Reportes:** *Por variable* (rubro, concepto, proveedor, beneficiario, miembro o cuenta, con gráfico y detalle), *Mes a mes*, *Concepto × mes* y *Saldos*. Cada uno se exporta a Excel.
- **Presupuesto:** monto mensual por concepto, comparado con lo realmente gastado.
- Varias monedas (por ejemplo ARS y USD): cada una se muestra por separado, sin conversión.

## Copias de seguridad

- **Automática:** una vez por semana se guarda una copia en `FinanzasFamilia/Respaldos` de tu OneDrive (quedan las 15 más recientes). La genera el dispositivo de quien creó la base.
- **Manual** (*Más → Ajustes → Copias de seguridad*): **Descargar copia** (un archivo `.json` para guardar donde quieras), **Guardar copia en OneDrive**, **Ver copias…** (para restaurar una) y **Restaurar desde archivo**.
- Al restaurar, el contenido de **todos** los dispositivos pasa a ser el de la copia. Antes la app guarda una copia del estado actual, por si te arrepientes.

## Cómo se comparte la información

- Hay un solo archivo, `finanzas.json`, en tu OneDrive. Cada dispositivo guarda además una copia propia (por eso funciona sin internet).
- La app sincroniza unos segundos después de cada cambio, al abrirla o volver a ella, y cada minuto con la app abierta. Se baja el archivo, se **fusiona registro por registro** y se sube. Si dos personas cargan movimientos distintos, nunca se pisan; si cambian **el mismo** registro a la vez, queda el último cambio.
- Una vez por día, aproximadamente, Microsoft exige reconfirmar la sesión. La app lo intenta sola; si no puede, el indicador dice **Reconectar** (un toque, no se pierde nada).

## Seguridad

- No hay servidor intermedio: la app corre en tu dispositivo y habla directo con Microsoft. Los datos solo están en tu OneDrive y en los dispositivos de tu familia.
- La app pide el permiso *Files.ReadWrite.All* (leer y modificar archivos de OneDrive a los que tienes acceso), que es el que permite abrir una carpeta que otra persona te compartió. La app solo toca `FinanzasFamilia`.
- **El enlace de invitación es como una llave:** quien lo tenga puede ver y modificar la base. Envíalo solo a tu familia. Si se filtra: en OneDrive, carpeta `FinanzasFamilia` → **Administrar acceso** → elimina el enlace, y crea otro.
- Si pierdes un celular, deja de compartir la carpeta desde OneDrive (o cambia la contraseña de esa cuenta de Microsoft).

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

## Qué se probó y qué no

La lógica (fusión de cambios, cálculos, reportes) tiene pruebas automáticas, y la app completa se probó en un navegador, en celular y en PC: carga de movimientos, reportes, presupuesto, copias, instalación, modo sin conexión, dos dispositivos trabajando a la vez, invitación, vencimiento de sesión y modo oscuro.

La conexión con OneDrive se probó contra un Microsoft **simulado** que reproduce el protocolo oficial (inicio de sesión, carpetas, enlaces compartidos, control de versiones). **No pudo probarse contra Microsoft real**, así que la primera vez haz esta verificación de cinco minutos:

1. Inicia sesión y toca **Guardar mi base en OneDrive**: en OneDrive debe aparecer `FinanzasFamilia/finanzas.json` y el indicador debe decir **Al día**.
2. Invita a un familiar (o usa otra cuenta tuya): debe ver los mismos movimientos.
3. Carga un gasto en cada celular: en menos de un minuto debe verse en el otro (o toca el indicador para sincronizar ya).
4. Si algo no anda, mira la tabla anterior; el mensaje de error que aparece en pantalla indica el motivo.

## Para ir más lejos

- **APK o instalador de Windows:** en **pwabuilder.com** pones la dirección de tu app y genera un paquete para Android (APK) y otro para Windows. No hace falta: la instalación desde el navegador ya queda como una app más.
- **Actualizar la app:** reemplaza los archivos del repositorio por los de una versión nueva; los dispositivos la toman solos.
