// =============================================================================
// Pedirle algo al Asistente con un clic (Fase 9b · PC-19)
// =============================================================================
// Lo usan las tarjetas de un chat nuevo y los avisos «Todavía no has
// cargado… Pídeselo al Asistente» del portal: los dos abren un chat NUEVO con
// el mensaje ya escrito y enviado, así el Asistente sabe de qué sección viene.
//
// Lo lee el cliente: español de España, de tú.
// =============================================================================

export type Pedido = 'negocio' | 'servicios' | 'profesionales' | 'horario' | 'reglas' | 'festivo' | 'ausencia' | 'precio' | 'documento' | 'empezar' | 'seguir';

/** Las cinco secciones del alta, en el orden del guion (como portal.alta). */
export type SeccionAlta = 'negocio' | 'servicios' | 'profesionales' | 'horario' | 'reglas';
export const SECCIONES_ALTA: SeccionAlta[] = ['negocio', 'servicios', 'profesionales', 'horario', 'reglas'];

/** `boton` y `detalle`: la tarjeta de un chat nuevo. `mensaje`: lo que se manda al tocarla. */
export const PEDIDOS: Record<Pedido, { boton: string; detalle: string; mensaje: string }> = {
  empezar: { boton: 'Empezar el alta', detalle: 'Te pregunto paso a paso', mensaje: 'Quiero empezar el alta de mi negocio.' },
  seguir: { boton: 'Seguir con el alta', detalle: 'Continuamos por lo que falta', mensaje: 'Quiero seguir con el alta de mi negocio.' },
  negocio: { boton: 'Mi negocio', detalle: 'Nombre, dirección y teléfono', mensaje: 'Quiero cargar los datos de mi negocio.' },
  servicios: { boton: 'Mis servicios', detalle: 'Me sirve una foto de tu carta', mensaje: 'Quiero empezar a dar de alta mis servicios.' },
  profesionales: { boton: 'Mi equipo', detalle: 'Quién trabaja contigo y qué hace', mensaje: 'Quiero dar de alta a las personas que trabajan conmigo.' },
  horario: { boton: 'Mis horarios', detalle: 'Cuándo abres y cuándo descansas', mensaje: 'Quiero empezar a dar de alta los horarios del negocio.' },
  reglas: { boton: 'Reservas y cancelación', detalle: 'Con cuánta antelación se reserva y se cancela', mensaje: 'Quiero configurar cómo se reserva y se cancela.' },
  festivo: { boton: 'Un festivo', detalle: '«El 6 de enero cerramos»', mensaje: 'Quiero cargar un festivo.' },
  ausencia: { boton: 'Una ausencia', detalle: '«Núria no viene el jueves»', mensaje: 'Una persona de mi equipo va a faltar.' },
  precio: { boton: 'Un precio', detalle: '«El peeling ahora cuesta 65 €»', mensaje: 'Quiero cambiar un precio.' },
  // Fase 5 (PB-03): un documento para que la recepcionista lo sepa.
  documento: { boton: 'Un documento', detalle: 'Tu carta en PDF o una foto del horario', mensaje: 'Quiero que mi recepcionista sepa lo que dice un documento (mi carta de tratamientos, la hoja de cuidados…).' },
};

/** Lo que dice cada sección del alta cuando todavía está vacía. */
export const VACIO: Record<SeccionAlta, string> = {
  negocio: 'Todavía no has cargado los datos de tu negocio.',
  servicios: 'Todavía no has cargado tus servicios.',
  profesionales: 'Todavía no has dado de alta a tu equipo.',
  horario: 'Todavía no has cargado los horarios.',
  reglas: 'Todavía no has configurado las reservas y cancelaciones.',
};

export const NOMBRE_SECCION: Record<SeccionAlta, string> = {
  negocio: 'Tu negocio',
  servicios: 'Servicios',
  profesionales: 'Tu equipo',
  horario: 'Horarios',
  reglas: 'Reservas y cancelación',
};

/** PC-19: las tarjetas de un chat nuevo, según lo que ya está hecho. */
export function sugerencias(alta: { terminada: boolean; hechas: string[]; faltan: string[] }): Pedido[] {
  if (alta.terminada) return ['festivo', 'ausencia', 'precio', 'documento'];
  const primero: Pedido = alta.hechas.length === 0 ? 'empezar' : 'seguir';
  return [primero, ...(alta.faltan as SeccionAlta[]).slice(...(alta.hechas.length === 0 ? [1, 4] : [0, 3]))];
}

export function esPedido(x: string | undefined): x is Pedido {
  return x !== undefined && x in PEDIDOS;
}
