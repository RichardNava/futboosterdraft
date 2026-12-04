/**
 * Modalidad independiente (spec 019, US7; FR-042 a FR-045, R10): al terminar el draft, una partida hija por humano activo.
 *
 * Cada hija es un torneo en solitario: su dueño como humano; los equipos de los demás humanos, como NPC PRO con sus cartas,
 * nombre, escudo, equipaciones y cosméticos (`origen_participante_id` apunta al participante de la madre); los NPC, con su
 * nivel. La madre pasa a `en_copias` y termina cuando terminan o se abandonan todas sus hijas. Todo el torneo (jornadas,
 * partidos, bajas, visionados) ya está indexado por partida, así que la hija reutiliza el 100 % del código.
 */
import { derivarSemilla, humanosActivos, puestoFinal, transicion, type PuestoRecompensa } from '@fbd/domain';
import { and, eq, inArray } from 'drizzle-orm';
import type { Tx } from '../admin/registro';
import { participantes as tablaParticipantes, partidas as tablaPartidas, plantillas as tablaPlantillas } from '../persistencia/esquema/index';
import type { ContextoComando } from './actor';
import type { ControladorPartida } from './partida';

/** La partida reparte copias al terminar el draft: independiente con más de un humano activo. */
export function repartiraCopias(c: ControladorPartida): boolean {
  return c.partida.modalidad === 'independiente' && humanosActivos(c.participantes) > 1;
}

/**
 * Crea las hijas en la transacción `tx` (la del final del draft, que ya guardó plantillas, equipaciones y dorsales) y
 * deja la madre en `en_copias`. Devuelve, por participante humano de la madre, el id de su copia.
 */
export async function crearCopias(c: ControladorPartida, tx: Tx): Promise<Map<string, string>> {
  const madre = c.partida;
  const dueños = c.participantes.filter((p) => p.tipo === 'humano' && !p.controladoPorNPC && p.usuarioId);
  const filasPlantillas = await tx.select().from(tablaPlantillas).where(inArray(tablaPlantillas.participanteId, c.participantes.map((p) => p.id)));
  const plantillaDe = new Map(filasPlantillas.map((f) => [f.participanteId, f]));
  const copias = new Map<string, string>();
  for (const dueño of dueños) {
    const {
      id: _id,
      creadaEn: _creada,
      actualizadaEn: _actualizada,
      claveCreacion: _clave,
      publicadaEn: _publicada,
      ...config
    } = madre;
    const [hija] = await tx
      .insert(tablaPartidas)
      .values({
        ...config,
        anfitrionId: dueño.usuarioId!,
        plazasHumanas: 1,
        npcConfig: [],
        estado: 'en_torneo',
        semilla: derivarSemilla(madre.semilla, `copia:${dueño.id}`),
        cobroRareza: null,
        publica: false,
        modalidad: 'independiente',
        apuesta: 0,
        partidaOrigenId: madre.id,
      })
      .returning({ id: tablaPartidas.id });
    for (const p of c.participantes) {
      const propio = p.id === dueño.id;
      const humanoActivo = p.tipo === 'humano' && !p.controladoPorNPC;
      const {
        id: _pid,
        partidaId: _partida,
        unidoEn: _unido,
        apuestaEstado: _apuesta,
        plazosSinJugar: _plazos,
        derrotaVistaEn: _derrota,
        campeonVistoEn: _campeon,
        ...datos
      } = p;
      const [nuevo] = await tx
        .insert(tablaParticipantes)
        .values({
          ...datos,
          partidaId: hija!.id,
          // FR-043: los equipos de los demás humanos los dirige la IA PRO desde el primer partido.
          ...(propio
            ? { tipo: 'humano', usuarioId: p.usuarioId, nivelNPC: null, controladoPorNPC: false }
            : { tipo: 'npc', usuarioId: null, nivelNPC: humanoActivo ? 'PRO' : (p.nivelNPC ?? 'intermedio'), controladoPorNPC: false }),
          origenParticipanteId: p.id,
        })
        .returning({ id: tablaParticipantes.id });
      const plantilla = plantillaDe.get(p.id);
      if (plantilla) await tx.insert(tablaPlantillas).values({ participanteId: nuevo!.id, jugadores: plantilla.jugadores, dorsales: plantilla.dorsales });
    }
    copias.set(dueño.id, hija!.id);
  }
  await c.servicios.repoPartidas.actualizarEstado(madre.id, 'en_copias', tx);
  return copias;
}

/** Hijas de una madre con su estado. */
export async function hijasDe(c: ControladorPartida, madreId: string) {
  return c.servicios.db.select({ id: tablaPartidas.id, estado: tablaPartidas.estado }).from(tablaPartidas).where(eq(tablaPartidas.partidaOrigenId, madreId));
}

/**
 * Tras terminar o abandonarse una hija: si ya no queda ninguna abierta, la madre termina (`terminar_copias`). Devuelve
 * si ha cerrado la madre.
 */
export async function cerrarMadreSiToca(c: ControladorPartida, madreId: string): Promise<boolean> {
  const hijas = await hijasDe(c, madreId);
  if (hijas.some((h) => h.estado === 'en_torneo')) return false;
  const { db } = c.servicios;
  const [madre] = await db.select({ estado: tablaPartidas.estado }).from(tablaPartidas).where(eq(tablaPartidas.id, madreId));
  if (madre?.estado !== 'en_copias') return false;
  const estado = transicion('en_copias', 'terminar_copias');
  await db.update(tablaPartidas).set({ estado, actualizadaEn: new Date() }).where(and(eq(tablaPartidas.id, madreId), eq(tablaPartidas.estado, 'en_copias')));
  return true;
}

/** Fila de la tabla «Cómo le fue a cada uno» (FR-045). */
export interface FilaCopia {
  nombre: string;
  partidaId?: string;
  estado: 'en_juego' | 'terminada' | 'abandonada';
  resultado: PuestoRecompensa | `puesto:${number}` | null;
}

/** Resultado de un participante en su copia terminada: su puesto o su posición en el orden final. */
export function resultadoEnCopia(hija: ControladorPartida, participanteId: string): FilaCopia['resultado'] {
  if (!hija.torneo || hija.partida.estado !== 'terminada') return null;
  const puesto = puestoFinal(hija.torneo).get(participanteId);
  return puesto && puesto !== 'participa' ? puesto : null;
}

/** Copias reparto con aviso en vivo: cada humano de la madre recibe el id de la suya (`partida.copia`). */
export function avisarCopias(ctx: ContextoComando, copias: ReadonlyMap<string, string>): void {
  for (const [participanteId, partidaId] of copias) ctx.emitirA(participanteId, { t: 'partida.copia', partidaId });
}
