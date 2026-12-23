// =============================================================================
// Tapar nombre, teléfono y email al leer un chat en la base (RGPD · R.6b, PL-09)
// =============================================================================
// Para arreglar una incidencia no hace falta saber quién es la clienta. Se tapa:
//   · lo que se sabe de ella: su ficha y lo que escribió en las herramientas
//     (nombre, email, teléfono), entero y palabra por palabra;
//   · cualquier cosa con forma de email o de teléfono, sea de quien sea;
//   · lo que sigue a «me llamo», «soy» o «mi nombre es».
// Puede tapar de más (una clienta que se llama Rosa); de menos, solo un nombre
// que ella escriba suelto y que no esté en su ficha ni en ninguna herramienta.
// =============================================================================

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
// Nueve cifras o más, juntas o separadas por espacios, puntos o guiones. Una
// fecha (2026-12-28) tiene ocho; una fecha con hora lleva una T o dos puntos.
const TELEFONO = /(?<![\p{L}\p{N}-])(?:\+|00)?\d(?:[ .()-]{0,2}\d){8,14}(?![\p{L}\p{N}-])/gu;
const PRESENTACION = /\b(me llamo|mi nombre es|soy)\s+((?:\p{Lu}[\p{L}'’-]*)(?:\s+(?:de las? |de los |de |del |la )?\p{Lu}[\p{L}'’-]*){0,3})/gu;
const PRESENTACION_SEGURA = /\b(me llamo|mi nombre es)\s+([\p{L}'’-]+)/giu;
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y']);

export interface Conocido {
  nombres: string[];
  otros: string[];
}

function sinTildes(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Lo que las herramientas dicen de la clienta, esté donde esté dentro de su entrada o su resultado. */
export function datosEnHerramientas(valor: unknown, dentro: Conocido = { nombres: [], otros: [] }, clave = ''): Conocido {
  if (typeof valor === 'string') {
    if (/^(nombre_clienta|clienta)$/.test(clave)) dentro.nombres.push(valor);
    else if (/^(email|telefono)$/.test(clave)) dentro.otros.push(valor);
  } else if (Array.isArray(valor)) {
    for (const v of valor) datosEnHerramientas(v, dentro, clave);
  } else if (valor && typeof valor === 'object') {
    const o = valor as Record<string, unknown>;
    // `nombre` también es el de un servicio: solo es de una persona junto a su teléfono o su email.
    if (typeof o.nombre === 'string' && ('telefono' in o || 'email' in o)) dentro.nombres.push(o.nombre);
    for (const [k, v] of Object.entries(o)) datosEnHerramientas(v, dentro, k);
  }
  return dentro;
}

/** La función que tapa cualquier texto de esa conversación. */
export function tapador(conocido: Conocido): (texto: string) => string {
  const palabras = new Set<string>();
  for (const n of conocido.nombres) {
    for (const p of n.split(/\s+/)) if (p.length >= 2 && !PARTICULAS.has(p.toLowerCase())) palabras.add(sinTildes(p));
  }
  const otros = conocido.otros.filter((o) => o.trim().length >= 4);
  return (texto) => {
    let t = texto;
    for (const o of otros) t = t.split(o).join('[tapado]');
    t = t
      .replace(EMAIL, '[email]')
      .replace(TELEFONO, '[teléfono]')
      .replace(PRESENTACION, '$1 [nombre]')
      .replace(PRESENTACION_SEGURA, '$1 [nombre]');
    if (palabras.size > 0) t = t.replace(/[\p{L}'’]+/gu, (p) => (palabras.has(sinTildes(p)) ? '[nombre]' : p));
    return t.replace(/\[nombre\](?:\s+(?:de las? |de los |de |del |la )?\[nombre\])+/g, '[nombre]');
  };
}
