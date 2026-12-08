/**
 * Repositorio del torneo: estado (JSON), jornadas con plazos, bajas y contadores de amarillas.
 */
import type { Baja, EstadoTorneo, JornadaTorneo } from '@fbd/domain';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { BaseDatos } from '../db';
import { bajas, contadoresAmarillas, jornadas, torneos } from '../esquema/index';

type Tx = Parameters<Parameters<BaseDatos['transaction']>[0]>[0];
type Ejecutor = BaseDatos | Tx;

type FilaJornada = typeof jornadas.$inferSelect;

/** Estado del torneo y sus jornadas. */
export class RepoTorneo {
  constructor(private readonly db: BaseDatos) {}

  /**
   * Guarda el torneo. `guardado` es un estado que este mismo comando ya ha guardado: si sus bajas son el mismo
   * objeto (el dominio lo conserva cuando no cambian), no se reescriben bajas ni amarillas (spec 010, R13). Si no,
   * torneo, bajas y amarillas van en una sola sentencia: un viaje a la base de datos en vez de cinco, y atómica, para
   * que una caída no deje las bajas borradas sin reponer (T140).
   */
  async guardar(partidaId: string, t: EstadoTorneo, ejecutor: Ejecutor = this.db, guardado?: EstadoTorneo): Promise<void> {
    const { bajas: estadoBajas, ...resto } = t;
    if (guardado?.bajas === estadoBajas) {
      await ejecutor
        .insert(torneos)
        .values({ partidaId, estado: resto, campeonId: t.campeon })
        .onConflictDoUpdate({ target: torneos.partidaId, set: { estado: resto, campeonId: t.campeon, actualizadoEn: new Date() } });
      return;
    }
    const filasBajas = estadoBajas.bajas.map((b) => ({
      participante_id: b.participanteId,
      jugador_id: b.jugadorId,
      motivo: b.motivo,
      gravedad: b.gravedad ?? null,
      partido_origen_id: b.partidoOrigenId,
      partidos_restantes: b.partidosRestantes,
    }));
    const filasAmarillas = Object.entries(estadoBajas.amarillas)
      .filter(([, n]) => n > 0)
      .map(([clave, amarillas]) => {
        const [participanteId, jugadorId] = clave.split('|');
        return { participante_id: participanteId, jugador_id: Number(jugadorId), amarillas };
      });
    // Las bajas no tienen clave propia: se borran todas y se insertan las nuevas (el borrado no ve las insertadas en la
    // misma sentencia). Las amarillas sí: se borran las que ya no están y las demás se insertan o actualizan.
    await ejecutor.execute(sql`
      with torneo as (
        insert into torneos (partida_id, estado, campeon_id) values (${partidaId}::uuid, ${JSON.stringify(resto)}::jsonb, ${t.campeon ?? null}::uuid)
        on conflict (partida_id) do update set estado = excluded.estado, campeon_id = excluded.campeon_id, actualizado_en = now()
      ),
      bajas_fuera as (delete from bajas where partida_id = ${partidaId}::uuid),
      bajas_dentro as (
        insert into bajas (partida_id, participante_id, jugador_id, motivo, gravedad, partido_origen_id, partidos_restantes)
        select ${partidaId}::uuid, x.participante_id, x.jugador_id, x.motivo, x.gravedad, x.partido_origen_id, x.partidos_restantes
        from jsonb_to_recordset(${JSON.stringify(filasBajas)}::jsonb)
          as x(participante_id uuid, jugador_id integer, motivo text, gravedad text, partido_origen_id text, partidos_restantes integer)
      ),
      amarillas as (
        select * from jsonb_to_recordset(${JSON.stringify(filasAmarillas)}::jsonb) as x(participante_id uuid, jugador_id integer, amarillas integer)
      ),
      amarillas_fuera as (
        delete from contadores_amarillas c where c.partida_id = ${partidaId}::uuid
          and not exists (select 1 from amarillas a where a.participante_id = c.participante_id and a.jugador_id = c.jugador_id)
      )
      insert into contadores_amarillas (partida_id, participante_id, jugador_id, amarillas)
      select ${partidaId}::uuid, participante_id, jugador_id, amarillas from amarillas
      on conflict (partida_id, participante_id, jugador_id) do update set amarillas = excluded.amarillas
    `);
  }

  /** Estado del torneo de la partida, si existe. */
  async cargar(partidaId: string): Promise<EstadoTorneo | undefined> {
    const fila = (await this.db.select().from(torneos).where(eq(torneos.partidaId, partidaId)).limit(1))[0];
    if (!fila) return undefined;
    const filasBajas = await this.db.select().from(bajas).where(eq(bajas.partidaId, partidaId));
    const filasAmarillas = await this.db.select().from(contadoresAmarillas).where(eq(contadoresAmarillas.partidaId, partidaId));
    return {
      ...(fila.estado as Omit<EstadoTorneo, 'bajas'>),
      bajas: {
        bajas: filasBajas.map(
          (b): Baja => ({
            participanteId: b.participanteId,
            jugadorId: b.jugadorId,
            motivo: b.motivo as Baja['motivo'],
            gravedad: b.gravedad as Baja['gravedad'],
            partidoOrigenId: b.partidoOrigenId,
            partidosRestantes: b.partidosRestantes,
          }),
        ),
        amarillas: Object.fromEntries(filasAmarillas.map((a) => [`${a.participanteId}|${a.jugadorId}`, a.amarillas])),
      },
    };
  }

  /** Guarda una jornada del torneo. */
  async guardarJornada(
    partidaId: string,
    j: JornadaTorneo,
    plazos: { abreEn: number | null; venceEn: number | null },
    ejecutor: Ejecutor = this.db,
  ): Promise<string> {
    const valores = {
      partidaId,
      numero: j.numero,
      tipo: j.tipo,
      estado: j.estado,
      abreEn: plazos.abreEn === null ? null : new Date(plazos.abreEn),
      venceEn: plazos.venceEn === null ? null : new Date(plazos.venceEn),
    };
    const [fila] = await ejecutor
      .insert(jornadas)
      .values(valores)
      .onConflictDoUpdate({ target: [jornadas.partidaId, jornadas.numero], set: valores })
      .returning({ id: jornadas.id });
    return fila!.id;
  }

  /** Cambia el estado de una jornada. */
  async marcarJornada(partidaId: string, numero: number, estado: JornadaTorneo['estado'], ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor.update(jornadas).set({ estado }).where(and(eq(jornadas.partidaId, partidaId), eq(jornadas.numero, numero)));
  }

  /** Jornadas de la partida en orden. */
  async jornadas(partidaId: string): Promise<FilaJornada[]> {
    return this.db.select().from(jornadas).where(eq(jornadas.partidaId, partidaId)).orderBy(asc(jornadas.numero));
  }
}
