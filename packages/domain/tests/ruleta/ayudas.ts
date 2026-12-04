/** Pool de pruebas de la Ruleta: las 300 cartas de Core, el pool mínimo de cualquier partida. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Jugador } from '../../src/catalogo/tipos';
import type { CartaRuleta } from '../../src/ruleta/condiciones';

export const CORE: CartaRuleta[] = (
  JSON.parse(readFileSync(fileURLToPath(new URL('../../../../data/core-real.json', import.meta.url)), 'utf-8')) as { jugadores: Jugador[] }
).jugadores.map((j) => ({ ...j, colecciones: ['core'] }));
export { semillaDesdeTexto as S } from '../../src/rng/xoshiro';
