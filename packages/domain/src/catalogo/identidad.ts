/**
 * Identidad de las cartas (spec 011, US4; data-model §6): la real o una alternativa sin nombres ni retratos de
 * futbolistas reales. Solo cambia la presentación (`nombre`, `apellidos`, `nombre_carta`, `imagen` e `historia`);
 * nunca el id, las stats, los rasgos ni nada que use el motor (FR-019).
 */
import type { Demarcacion, Jugador } from './tipos';

export type Identidad = 'real' | 'alternativa';

/** Carpeta de los fondos reales, que muestran al futbolista (spec 013, FR-006). */
export const FONDOS_REALES = '/cartas/fondos/jugadores/';
export const IDENTIDADES: readonly Identidad[] = ['real', 'alternativa'];

const NOMBRE_DEMARCACION: Record<Demarcacion, string> = { POR: 'Portero', DEF: 'Defensa', MED: 'Centrocampista', DEL: 'Delantero' };

/** Silueta genérica de la demarcación (cartas sin retrato). */
export const siluetaDe = (demarcacion: Demarcacion): string => `/cartas/siluetas/${demarcacion.toLowerCase()}.svg`;

/** «Defensa 40»: el nombre genérico de una carta sin identidad alternativa. */
export const nombreGenerico = (j: Pick<Jugador, 'id' | 'demarcacion'>): string => `${NOMBRE_DEMARCACION[j.demarcacion]} ${j.id}`;

/** La carta con la identidad pedida: la real o la alternativa (plan B de derechos de imagen). */
export function conIdentidad(jugador: Jugador, identidad: Identidad): Jugador {
  if (identidad === 'real') return jugador;
  const { identidad_alternativa: alt, ...resto } = jugador;
  const generico = nombreGenerico(jugador);
  return {
    ...resto,
    nombre: alt?.nombre ?? generico,
    apellidos: alt?.apellidos ?? '',
    nombre_carta: alt?.nombre_carta ?? generico,
    imagen: alt?.imagen ?? siluetaDe(jugador.demarcacion),
    // Spec 013 (FR-006): la ilustración de Core también identifica al futbolista; vuelve al fondo de su demarcación.
    // Spec 019 (R20): o al fondo alternativo de la carta, si lo tiene; nunca el real.
    imagen_bg:
      alt?.imagen_bg ??
      (jugador.imagen_bg.startsWith(FONDOS_REALES) ? `/cartas/fondos/${jugador.demarcacion.toLowerCase()}.svg` : jugador.imagen_bg),
    // La historia cuenta la carrera del futbolista real: lo identifica tanto como el nombre.
    historia: '',
  };
}
