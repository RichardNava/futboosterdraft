/** Equipo del motor a partir de una alineación (lo usaban las simulaciones de prueba del PRO, retiradas en T138). */
import type { Alineacion, Jugador } from '@fbd/domain';
import type { EquipoPartido } from '@fbd/engine';

/** Equipo de partido del motor a partir de una alineación y las cartas por id. */
export function equipoDesdeAlineacion(participanteId: string, a: Alineacion, porId: ReadonlyMap<number, Jugador>): EquipoPartido {
  return {
    participanteId,
    formacion: a.formacion,
    titulares: a.titulares.map((t) => ({ casillaId: t.casillaId, jugador: porId.get(t.jugadorId)! })),
    suplentes: a.suplentes.map((id) => porId.get(id)!),
    tactica: a.tactica,
    lanzadores: a.lanzadores,
  };
}
