/**
 * Elección de los NPC en la Ruleta (spec 019, FR-070): la mejor media que encaja, con los errores de su nivel (los mismos
 * parámetros `npc.errores` que el draft de sobres): con su probabilidad de error de draft, otra carta ofrecida que se
 * puede colocar y que pierde como mucho `costeMaximo` puntos de media.
 */
import type { ParametrosErroresNPC } from '../parametros/index';
import { Rng, type Semilla } from '../rng/xoshiro';
import type { CartaRuleta } from './condiciones';
import { cartasPorId, eleccionAutomatica, type EstadoRuleta, type Tirada } from './oferta';

export function eleccionNPC(
  e: EstadoRuleta,
  tirada: Tirada,
  pool: readonly CartaRuleta[],
  errores: ParametrosErroresNPC,
  semilla: Semilla,
): { jugadorId: number; hueco: string } {
  const mejor = eleccionAutomatica(e, tirada, pool);
  const rng = new Rng(semilla);
  if (!rng.probabilidad(errores.probabilidad.draft)) return mejor;
  const porId = cartasPorId(pool);
  const mediaMejor = porId.get(mejor.jugadorId)!.media;
  const opciones = tirada.ofertas.filter((id) => id !== mejor.jugadorId && mediaMejor - porId.get(id)!.media <= errores.costeMaximo + 1e-9);
  if (opciones.length === 0) return mejor;
  const id = rng.elegir(opciones);
  return { jugadorId: id, hueco: tirada.huecos[id]![0]! };
}
