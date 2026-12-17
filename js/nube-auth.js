// nube-auth.js — inicio de sesión con Microsoft (OAuth 2.0: código de autorización + PKCE).
// No hay servidor propio: la app habla directo con Microsoft. Los tokens quedan solo en este dispositivo.
import { S, guardarAjustes } from './store.js';
import { sha256b64u } from './util.js';

const CFG = () => window.FF_CONFIG || {};
export const SCOPES = 'Files.ReadWrite.All offline_access openid profile email';
const TOK = 'ff.tok', OA = 'ff.oauth', SIL = 'ff.silent';

export class ErrAuth extends Error {
  constructor(msg, codigo = 'auth') { super(msg); this.name = 'ErrAuth'; this.codigo = codigo; }
}

export const clientId = () => String(S.aj.clientId || CFG().clientId || '').trim();
export const authority = () => String(S.aj.dev?.authority || CFG().authority || 'https://login.microsoftonline.com/common').replace(/\/$/, '');
export const graphBase = () => String(S.aj.dev?.graph || CFG().graph || 'https://graph.microsoft.com/v1.0').replace(/\/$/, '');

// Dirección de la app (sin index.html, sin parámetros ni #). Es la "URI de redirección" que se registra en Microsoft.
export function urlApp() {
  const u = new URL(location.href);
  u.search = ''; u.hash = '';
  u.pathname = u.pathname.replace(/index\.html$/, '');
  if (!u.pathname.endsWith('/')) u.pathname += '/';       // la app siempre vive en una carpeta: la dirección registrada en Microsoft termina en «/»
  return u.toString();
}

const leer = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const escribir = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); } };

export const sesion = () => leer(TOK);
export const haySesion = () => !!sesion()?.refresh;
export const cuentaActual = () => sesion()?.cuenta || null;
export function cerrarSesion() { escribir(TOK, null); escribir(OA, null); guardarAjustes({ reauth: false }, true); }

const aleatorio = n => {
  const a = crypto.getRandomValues(new Uint8Array(n)); let s = '';
  a.forEach(x => { s += String.fromCharCode(x); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const claims = jwt => {
  try {
    const b = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b + '='.repeat((4 - (b.length % 4)) % 4)), c => c.charCodeAt(0))));
  } catch { return null; }
};

// Va a la página de Microsoft. Al terminar vuelve a esta misma dirección con ?code=... (ver procesarRetorno).
// `vuelta` es lo que la app debe seguir haciendo al regresar (crear la base, unirse con una invitación, etc.).
export async function iniciarSesion({ silencioso = false, vuelta = null } = {}) {
  const cid = clientId();
  if (!cid) throw new Error('Falta el ID de aplicación de Microsoft. Cárgalo en Más > Ajustes > OneDrive.');
  const verifier = aleatorio(48), state = aleatorio(18);
  const p = new URLSearchParams({
    client_id: cid, response_type: 'code', redirect_uri: urlApp(), response_mode: 'query',
    scope: SCOPES, state, code_challenge: await sha256b64u(verifier), code_challenge_method: 'S256',
  });
  const pista = cuentaActual()?.email || S.aj.cuentaEmail;
  if (pista) p.set('login_hint', pista);
  if (silencioso) { p.set('prompt', 'none'); escribir(SIL, Date.now()); } else if (!pista) p.set('prompt', 'select_account');
  escribir(OA, { state, verifier, redirect: urlApp(), t: Date.now(), silencioso, vuelta });
  location.assign(`${authority()}/oauth2/v2.0/authorize?${p}`);
}
export const silenciosoReciente = () => Date.now() - (Number(leer(SIL)) || 0) < 10 * 60e3;

async function pedirToken(extra) {
  const cuerpo = new URLSearchParams({ client_id: clientId(), scope: SCOPES, ...extra });
  let r;
  try { r = await fetch(`${authority()}/oauth2/v2.0/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: cuerpo }); }
  catch { const e = new Error('Sin conexión con Microsoft'); e.codigo = 'red'; throw e; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status >= 500) { const e = new Error('Microsoft no responde en este momento'); e.codigo = 'red'; throw e; }
    throw new ErrAuth(String(j.error_description || j.error || `Error ${r.status}`).split(/\r|\n/)[0], j.error || 'auth');
  }
  return j;
}

function guardarSesion(t) {
  const previa = sesion() || {};
  const c = t.id_token ? claims(t.id_token) : null;
  const cuenta = c ? { nombre: c.name || '', email: c.preferred_username || c.email || '', id: c.oid || c.sub || '' } : previa.cuenta;
  escribir(TOK, { access: t.access_token, refresh: t.refresh_token || previa.refresh, exp: Date.now() + (Number(t.expires_in) || 3600) * 1000, cuenta });
  guardarAjustes({ cuentaEmail: cuenta?.email || S.aj.cuentaEmail || '', cuentaNombre: cuenta?.nombre || S.aj.cuentaNombre || '', reauth: false }, true);
}

// Se llama al abrir la app: si la página viene de Microsoft (?code=&state=) completa el inicio de sesión.
// Devuelve null si no era un retorno, o { ok, vuelta, ... }.
export async function procesarRetorno() {
  const q = new URLSearchParams(location.search);
  if (!q.has('state') || !(q.has('code') || q.has('error'))) return null;
  const g = leer(OA);
  const limpiar = () => { try { history.replaceState(history.state, '', urlApp()); } catch { /* nada */ } };
  if (!g || g.state !== q.get('state')) { limpiar(); return null; }
  escribir(OA, null); limpiar();
  if (q.has('error')) {
    const e = q.get('error');
    const pideInteraccion = ['login_required', 'interaction_required', 'consent_required', 'account_selection_required'].includes(e);
    if (pideInteraccion) guardarAjustes({ reauth: true }, true);
    return { ok: false, error: e, descripcion: (q.get('error_description') || '').split(/\r|\n/)[0], silencioso: !!g.silencioso && pideInteraccion, vuelta: g.vuelta };
  }
  try {
    guardarSesion(await pedirToken({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: g.redirect, code_verifier: g.verifier }));
    return { ok: true, vuelta: g.vuelta };
  } catch (e) { return { ok: false, error: e.codigo || 'token', descripcion: e.message, vuelta: g.vuelta }; }
}

let renovando = null;
export function invalidarAcceso() { const s = sesion(); if (s) escribir(TOK, { ...s, exp: 0 }); }
// Devuelve un token de acceso vigente (lo renueva solo). Lanza ErrAuth si hay que volver a iniciar sesión.
export async function tokenAcceso() {
  const s = sesion();
  if (!s?.refresh) throw new ErrAuth('Todavía no iniciaste sesión en Microsoft.', 'sin-sesion');
  if (s.access && s.exp - Date.now() > 90e3) return s.access;
  if (!renovando) {
    renovando = (async () => {
      try { const t = await pedirToken({ grant_type: 'refresh_token', refresh_token: s.refresh }); guardarSesion(t); return t.access_token; }
      catch (e) {
        if (e instanceof ErrAuth) { guardarAjustes({ reauth: true }, true); throw new ErrAuth('Hay que volver a conectar la cuenta de Microsoft.', 'reauth'); }
        throw e;
      } finally { renovando = null; }
    })();
  }
  return renovando;
}
