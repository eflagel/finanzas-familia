// maestros.js — proveedores y beneficiarios que aparecen en los extractos: se reconocen primero por CUIT/CUIL y después por
// nombre, para no duplicar los que la persona ya cargó; solo se crean los que una regla nombra o los que traen CUIT con nombre.
// Cuando el extracto trae el CUIT y el maestro no lo tiene, se lo agrega. Todo es puro: devuelve registros, no toca la base.
import { hash } from './lineas.js';
import { cuitValido, formatoCuit, esPersona, normTexto } from './reglas.js';

const sinAcentos = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Las mismas palabras en otro orden o con otra puntuación son el mismo nombre («PÉREZ, Juan» = «Juan Pérez»).
export const claveNombre = s => sinAcentos(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
const soloDigitos = s => String(s ?? '').replace(/\D/g, '');
const cuitDe = s => { const d = soloDigitos(s); return d.length === 11 && cuitValido(d) ? d : ''; };

export class Maestros {
  constructor(db, ms) {
    this.ms = ms;
    this.nuevos = { proveedores: [], beneficiarios: [] };
    this.cambiados = new Map();                       // 'tabla|id' → registro modificado (con el CUIT agregado)
    this.existe = { proveedores: new Map(), beneficiarios: new Map() };      // todos los ids, también los eliminados
    this.vivos = { proveedores: new Map(), beneficiarios: new Map() };
    this.porCuit = new Map();                         // cuit → { tabla, r }
    this.porNombre = new Map();                       // 'tabla|clave' → r
    for (const t of ['proveedores', 'beneficiarios']) {
      for (const r of db[t] || []) {
        if (r._d && r.deshecho) continue;             // dado de baja al deshacer una importación: se puede volver a crear
        this.existe[t].set(r.id, r);
        if (r._d) continue;
        this.vivos[t].set(r.id, r);
        const c = cuitDe(t === 'proveedores' ? r.cuit : r.documento);
        if (c && !this.porCuit.has(c)) this.porCuit.set(c, { tabla: t, r });
        const k = claveNombre(r.nombre);
        if (k && !this.porNombre.has(t + '|' + k)) this.porNombre.set(t + '|' + k, r);
      }
    }
  }

  // El maestro que ya tiene ese CUIT (para reconocer a la contraparte aunque el extracto no diga su nombre).
  porCuitDe(cuit) { return this.porCuit.get(cuitDe(cuit)) || null; }

  // Devuelve { tabla, id } del maestro que corresponde, creándolo si hace falta; null si no hay con qué (sin nombre ni CUIT conocido).
  // tipo: 'P' proveedor, 'B' beneficiario (si no se dice, las personas son beneficiarios y los comercios proveedores).
  asegurar({ nombre = '', cuit = '', tipo = '', crear = true }) {
    const c = cuitDe(cuit), k = claveNombre(nombre);
    const porC = c ? this.porCuit.get(c) : null;
    if (porC) return { tabla: porC.tabla, id: porC.r.id };
    if (!k) return null;
    for (const t of ['proveedores', 'beneficiarios']) {
      const r = this.porNombre.get(t + '|' + k);
      if (!r) continue;
      if (c) this.agregarCuit(t, r, c);
      return { tabla: t, id: r.id };
    }
    if (!crear) return null;
    const persona = tipo ? tipo === 'B' : esPersona(normTexto(nombre));
    const t = persona || tipo === 'B' ? 'beneficiarios' : 'proveedores';
    const id = (t === 'proveedores' ? 'p:' : 'b:') + hash('maestro|' + k);
    if (this.existe[t].has(id)) return this.vivos[t].has(id) ? { tabla: t, id } : null;     // lo eliminó la persona: no se vuelve a crear
    const base = { id, nombre: String(nombre).trim(), activo: true, telefono: '', email: '', conceptoId: '', notas: '' };
    const r = t === 'proveedores' ? { ...base, cuit: c ? formatoCuit(c) : '', domicilio: '' }
      : { ...base, tipo: esPersona(normTexto(nombre)) ? 'Persona' : 'Empresa', documento: c ? formatoCuit(c) : '', cbu: '' };
    this.nuevos[t].push(r);
    this.existe[t].set(id, r); this.vivos[t].set(id, r);
    this.porNombre.set(t + '|' + k, r);
    if (c) this.porCuit.set(c, { tabla: t, r });
    return { tabla: t, id };
  }

  // Un maestro que ya existía y no tenía el CUIT: se le agrega (el cambio entra como registro modificado).
  agregarCuit(tabla, r, c) {
    const campo = tabla === 'proveedores' ? 'cuit' : 'documento';
    if (cuitDe(r[campo]) || String(r[campo] || '').trim()) return;           // ya tiene un dato: no se pisa
    const nuevo = this.nuevos[tabla].find(x => x.id === r.id);
    if (nuevo) { nuevo[campo] = formatoCuit(c); this.porCuit.set(c, { tabla, r }); return; }
    const k = tabla + '|' + r.id;
    const m = this.cambiados.get(k) || { ...r };
    m[campo] = formatoCuit(c); m._u = this.ms;
    this.cambiados.set(k, m);
    this.porCuit.set(c, { tabla, r: m });
  }

  registros() {
    const cam = t => [...this.cambiados.entries()].filter(([k]) => k.startsWith(t + '|')).map(([, v]) => v);
    return { proveedores: [...this.nuevos.proveedores, ...cam('proveedores')], beneficiarios: [...this.nuevos.beneficiarios, ...cam('beneficiarios')] };
  }
}
