/** Textos de las salas y torneos de la spec 019: plazos, modalidades y modos. */

/** «5 min», «1 h», «24 h». */
export function textoPlazo(min: number): string {
  return min < 60 ? `${min} min` : `${min / 60} h`;
}

export const ETIQUETA_MODALIDAD = { compartida: 'Compartida', independiente: 'Independiente' } as const;

export const ETIQUETA_MODO_TORNEO: Record<string, string> = {
  liga: 'Liga',
  playoff: 'Playoff',
  mixto: 'Mixto',
  duelos: 'Duelo de jugadores',
  ruleta: 'Ruleta',
};
