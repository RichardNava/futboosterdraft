/**
 * Repositorio del draft: mesas, elecciones y plantillas.
 */
import type { Eleccion, Mesa, Ronda, SobreEnJuego } from '@fbd/domain';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { BaseDatos } from '../db';
import { elecciones, mesas, plantillas, ruletas, tiradas } from '../esquema/index';

type Tx = Parameters<Parameters<BaseDatos['transaction']>[0]>[0];
type Ejecutor = BaseDatos | Tx;

export interface MesaPersistida {
  id: string;
  indice: number;
  semilla: string;
  mesa: Mesa;
  /** Partida de un humano pausada con `partida.pausar` (research R10): el turno no corre. */
  pausa?: { pausadaEn: number; restanteMs: number } | null;
}

/** Mesas, elecciones y plantillas del draft. */
export class RepoDraft {
  constructor(private readonly db: BaseDatos) {}

  /** Guarda una mesa de draft nueva. */
  async crearMesa(
    datos: { partidaId: string; indice: number; semilla: string; mesa: Mesa },
    ejecutor: Ejecutor = this.db,
  ): Promise<string> {
    const [fila] = await ejecutor
      .insert(mesas)
      .values({
        partidaId: datos.partidaId,
        indice: datos.indice,
        semilla: datos.semilla,
        participantes: datos.mesa.participantes,
        ronda: datos.mesa.ronda,
        turno: datos.mesa.turno,
        turnoS: datos.mesa.turnoS,
        venceEn: new Date(datos.mesa.venceEn),
        estado: datos.mesa.estado,
        sobres: datos.mesa.sobres,
      })
      .returning({ id: mesas.id });
    return fila!.id;
  }

  /** Guarda el estado de la mesa tras resolver un turno. */
  async actualizarMesa(mesaId: string, mesa: Mesa, ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor
      .update(mesas)
      .set({ ronda: mesa.ronda, turno: mesa.turno, venceEn: new Date(mesa.venceEn), estado: mesa.estado, sobres: mesa.sobres })
      .where(eq(mesas.id, mesaId));
  }

  /** Pausa el turno en curso guardando lo que le quedaba (research R10; data-model §6.2). */
  async pausar(mesaId: string, pausadaEn: number, restanteMs: number): Promise<void> {
    await this.db.update(mesas).set({ pausadaEn: new Date(pausadaEn), restanteMs }).where(eq(mesas.id, mesaId));
  }

  /** Reanuda el turno: nuevo plazo y sin pausa. */
  async reanudar(mesaId: string, venceEn: number): Promise<void> {
    await this.db.update(mesas).set({ venceEn: new Date(venceEn), pausadaEn: null, restanteMs: null }).where(eq(mesas.id, mesaId));
  }

  /** Guarda en una sola consulta las elecciones de un paso del draft, cada una con su hora (spec 010, R9). */
  async guardarElecciones(
    nuevas: { mesaId: string; eleccion: Eleccion; registradaEn: number }[],
    ejecutor: Ejecutor = this.db,
  ): Promise<void> {
    if (nuevas.length === 0) return;
    await ejecutor.insert(elecciones).values(
      nuevas.map(({ mesaId, eleccion: e, registradaEn }) => ({
        mesaId,
        ronda: e.ronda,
        turno: e.turno,
        participanteId: e.participanteId,
        sobreId: e.sobreId,
        jugadorId: e.jugadorId,
        origen: e.origen,
        registradaEn: new Date(registradaEn),
      })),
    );
  }

  /** Reconstruye las mesas de una partida (rehidratación tras un reinicio). */
  async cargarMesas(partidaId: string, medias: (ids: number[]) => Record<number, number>): Promise<MesaPersistida[]> {
    const filas = await this.db.select().from(mesas).where(eq(mesas.partidaId, partidaId)).orderBy(asc(mesas.indice));
    if (filas.length === 0) return [];
    const todas = await this.db
      .select()
      .from(elecciones)
      .where(inArray(elecciones.mesaId, filas.map((f) => f.id)))
      .orderBy(asc(elecciones.ronda), asc(elecciones.turno), asc(elecciones.registradaEn));
    return filas.map((f) => {
      const sobres = f.sobres as SobreEnJuego[];
      const mesa: Mesa = {
        participantes: f.participantes,
        ronda: f.ronda as Ronda,
        turno: f.turno,
        sobres,
        elecciones: todas
          .filter((e) => e.mesaId === f.id)
          .map((e) => ({
            ronda: e.ronda as Ronda,
            turno: e.turno,
            participanteId: e.participanteId,
            sobreId: e.sobreId,
            jugadorId: e.jugadorId,
            origen: e.origen as Eleccion['origen'],
          })),
        medias: medias(sobres.flatMap((s) => s.cartas)),
        turnoS: f.turnoS,
        venceEn: f.venceEn.getTime(),
        estado: f.estado as Mesa['estado'],
      };
      const pausa = f.pausadaEn && f.restanteMs !== null ? { pausadaEn: f.pausadaEn.getTime(), restanteMs: f.restanteMs } : null;
      return { id: f.id, indice: f.indice, semilla: f.semilla, mesa, pausa };
    });
  }

  /** Guarda las plantillas resultantes del draft. */
  async guardarPlantillas(porParticipante: Record<string, number[]>, ejecutor: Ejecutor = this.db): Promise<void> {
    for (const [participanteId, jugadores] of Object.entries(porParticipante)) {
      await ejecutor.insert(plantillas).values({ participanteId, jugadores }).onConflictDoUpdate({
        target: plantillas.participanteId,
        set: { jugadores },
      });
    }
  }

  /** Cartas de la plantilla de cada participante. */
  async plantillas(participanteIds: string[]): Promise<Map<string, number[]>> {
    if (participanteIds.length === 0) return new Map();
    const filas = await this.db.select().from(plantillas).where(inArray(plantillas.participanteId, participanteIds));
    return new Map(filas.map((f) => [f.participanteId, f.jugadores]));
  }

  // ---------- Modo Ruleta (spec 019, data-model §6) ----------

  /** Guarda la ruleta de la partida al empezar. */
  async crearRuleta(datos: { partidaId: string; tipo: 'comun' | 'individual'; condiciones: unknown[]; version: number }, ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor.insert(ruletas).values({ ...datos, ronda: 1 });
  }

  /** Ruleta de la partida, o undefined. */
  async ruleta(partidaId: string) {
    return (await this.db.select().from(ruletas).where(eq(ruletas.partidaId, partidaId)))[0];
  }

  /** Ronda en curso y su vencimiento. */
  async actualizarRuleta(partidaId: string, ronda: number, venceEn: number | null, ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor.update(ruletas).set({ ronda, venceEn: venceEn === null ? null : new Date(venceEn) }).where(eq(ruletas.partidaId, partidaId));
  }

  /** Guarda las tiradas de una ronda (una por participante). */
  async guardarTiradas(
    partidaId: string,
    lista: readonly { ronda: number; participanteId: string; giro: number; condicion: unknown; ofertas: number[] }[],
    ejecutor: Ejecutor = this.db,
  ): Promise<void> {
    if (lista.length === 0) return;
    await ejecutor
      .insert(tiradas)
      .values(lista.map((t) => ({ partidaId, ronda: t.ronda, participanteId: t.participanteId, giro: t.giro, condicion: t.condicion, ofertas: t.ofertas })))
      .onConflictDoNothing();
  }

  /** Anota una elección; el índice único impide que una carta acabe en dos equipos (FR-066). */
  async guardarEleccionRuleta(
    partidaId: string,
    ronda: number,
    participanteId: string,
    eleccion: { jugadorId: number; hueco: string; origen: 'manual' | 'auto' | 'npc' },
    ejecutor: Ejecutor = this.db,
  ): Promise<void> {
    await ejecutor
      .update(tiradas)
      .set({ eleccion: eleccion.jugadorId, hueco: eleccion.hueco, origen: eleccion.origen })
      .where(and(eq(tiradas.partidaId, partidaId), eq(tiradas.ronda, ronda), eq(tiradas.participanteId, participanteId), isNull(tiradas.eleccion)));
  }

  /** Elecciones guardadas, por ronda, para reconstruir el estado desde la semilla. */
  async eleccionesRuleta(partidaId: string) {
    return this.db
      .select({ ronda: tiradas.ronda, participanteId: tiradas.participanteId, eleccion: tiradas.eleccion, hueco: tiradas.hueco })
      .from(tiradas)
      .where(eq(tiradas.partidaId, partidaId));
  }
}
