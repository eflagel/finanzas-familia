// Configuración de Finanzas Familia.
// Si lo deseas, completa "clientId" ANTES de publicar la app: así tus familiares no tendrán que cargarlo.
// (También puede cargarse desde la propia app: Más > Ajustes > OneDrive, o llega solo en el enlace de invitación.)
window.FF_CONFIG = {
  version: '1.4.1',
  // ID de aplicación (cliente) que Microsoft te da al registrar la app (ver GUIA.md, paso 2).
  clientId: '93e8df7b-e813-4542-ac3e-5251cd7e2bad',
  // Tipo de cuentas Microsoft aceptadas. "common" permite cuentas personales (Outlook/Hotmail) y de trabajo/escuela.
  authority: 'https://login.microsoftonline.com/common',
  graph: 'https://graph.microsoft.com/v1.0',
  // Dónde se guarda la base en OneDrive.
  carpeta: 'FinanzasFamilia',
  archivo: 'finanzas.json',
};
