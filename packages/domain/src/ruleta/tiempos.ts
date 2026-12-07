/**
 * Tiempos de cada ronda de la Ruleta (spec 019, ronda 4): la ruleta gira, se detiene y deja leer la condición; después
 * las 4 cartas se voltean una a una y quedan 30 s para elegir. El servidor suma todo al límite de la ronda para que los
 * 30 s sean reales tras la animación; la web usa los mismos valores para la animación.
 */
export const TIEMPOS_RULETA = {
  giroMs: 5000,
  lecturaMs: 2200,
  volteoMs: 450,
  eleccionS: 30,
  /** Ruleta por turnos (spec 019, ronda 5): la elección se queda a la vista antes del turno siguiente. */
  pausaTurnoMs: 2500,
  /** Ruleta por turnos: lo que tarda un NPC en elegir tras ver sus cartas, para que se pueda seguir su turno. */
  npcPiensaMs: 1500,
} as const;

/** Duración total de una ronda desde que se abre: animación (giro, lectura y 4 volteos) más el tiempo para elegir. */
export const DURACION_RONDA_RULETA_MS = TIEMPOS_RULETA.giroMs + TIEMPOS_RULETA.lecturaMs + 4 * TIEMPOS_RULETA.volteoMs + TIEMPOS_RULETA.eleccionS * 1000;

/** Ruleta por turnos: cuándo elige un NPC desde que se abre su turno (tras la misma animación que ven los demás). */
export const ESPERA_NPC_RULETA_MS = TIEMPOS_RULETA.giroMs + TIEMPOS_RULETA.lecturaMs + 4 * TIEMPOS_RULETA.volteoMs + TIEMPOS_RULETA.npcPiensaMs;
