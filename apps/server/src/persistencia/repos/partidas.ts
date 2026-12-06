/**
 * Repositorio de partidas y participantes.
 */
import { esModoDuelos, modalidadEfectiva, plazasHumanasEfectivas, VERSION_CATALOGO_ACTUAL, type ConfigDuelos, type ConfigPartida, type Equipaciones, type Identidad, type EstadoPartida, type ModoSimulacion, type ModoIncidencias, type NivelNPC } from '@fbd/domain';
import { errores } from '../../http/errores';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { BaseDatos } from '../db';
import { expulsiones, participantes, partidas, usuarios } from '../esquema/index';

export type FilaPartida = typeof partidas.$inferSelect;
export type FilaParticipante = typeof participantes.$inferSelect;
type Tx = Parameters<Parameters<BaseDatos['transaction']>[0]>[0];
type Ejecutor = BaseDatos | Tx;

/** Partidas en curso por cuenta (spec 017, FR-032a). */
const TOPE_PARTIDAS = { registrado: 10, invitado: 3 } as const;

/** Partidas y sus participantes. */
export class RepoPartidas {
  constructor(private readonly db: BaseDatos) {}

  /** Crea una partida con su anfitrión. */
  async crear(
    datos: {
      anfitrionId: string;
      config: ConfigPartida;
      semilla: string;
      ahora: number;
      poolCartas?: number[] | null;
      identidad?: Identidad;
      /** Spec 013 (FR-033): fragmentos cobrados por el nivel y clave del envío. */
      cobroRareza?: number | null;
      claveCreacion?: string | null;
    },
    ejecutor: Ejecutor = this.db,
  ): Promise<FilaPartida> {
    const { config } = datos;
    const [fila] = await ejecutor
      .insert(partidas)
      .values({
        anfitrionId: datos.anfitrionId,
        modo: config.modo,
        numParticipantes: config.numParticipantes,
        plazasHumanas: plazasHumanasEfectivas(config),
        plazoJornadaMin: config.plazoJornadaMin,
        // La columna en horas queda sin uso (spec 019, R12); se guarda redondeada hacia arriba por si se lee.
        plazoJornadaHoras: Math.max(1, Math.ceil(config.plazoJornadaMin / 60)),
        publica: config.publica ?? false,
        publicadaEn: config.publica ? new Date(datos.ahora) : null,
        modalidad: modalidadEfectiva(config),
        apuesta: config.apuesta ?? 0,
        tipoRuleta: config.modo === 'ruleta' ? (config.tipoRuleta ?? null) : null,
        npcConfig: config.npc,
        dificultad: config.dificultad,
        tiempos: config.tiempos,
        colecciones: config.colecciones,
        poolCartas: datos.poolCartas ?? null,
        semilla: datos.semilla,
        // Las partidas nuevas juegan con el catálogo actual (spec 005, FR-036).
        versionCatalogo: VERSION_CATALOGO_ACTUAL,
        configDuelos: esModoDuelos(config.modo) ? (config.duelos ?? null) : null,
        // Copia del ajuste vigente: no cambia nunca, aunque cambie el ajuste (spec 011, FR-018).
        identidad: datos.identidad ?? 'real',
        nivelRareza: config.nivelRareza,
        cobroRareza: datos.cobroRareza ?? null,
        claveCreacion: datos.claveCreacion ?? null,
        // La lógica de juego usa siempre el reloj del servidor, nunca la hora de la base de datos.
        creadaEn: new Date(datos.ahora),
        actualizadaEn: new Date(datos.ahora),
      })
      .returning();
    return fila!;
  }

  /** Formación común y Estado de forma del modo duelos (spec 005, FR-061). */
  /** Spec 019, ronda 4: pública, modalidad y plazo que el anfitrión cambia en la sala. */
  async guardarSala(
    partidaId: string,
    sala: { publica: boolean; publicadaEn: Date | null; modalidad: 'compartida' | 'independiente'; plazoJornadaMin: number },
    ejecutor: Ejecutor = this.db,
  ): Promise<void> {
    await ejecutor
      .update(partidas)
      .set({ publica: sala.publica, publicadaEn: sala.publicadaEn, modalidad: sala.modalidad, plazoJornadaMin: sala.plazoJornadaMin })
      .where(eq(partidas.id, partidaId));
  }

  async guardarConfigDuelos(partidaId: string, duelos: ConfigDuelos, ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor.update(partidas).set({ configDuelos: duelos }).where(eq(partidas.id, partidaId));
  }

  /** Última modalidad con la que el participante abrió un partido (spec 003, FR-032). */
  /** Última modalidad de varios participantes en una consulta (spec 010, R13); si uno se repite, manda la última. */
  async fijarUltimasModalidades(lista: readonly { participanteId: string; modalidad: ModoSimulacion }[], ejecutor: Ejecutor = this.db): Promise<void> {
    const ultima = new Map(lista.map((x) => [x.participanteId, x.modalidad]));
    if (ultima.size === 0) return;
    const valores = sql.join([...ultima].map(([id, m]) => sql`(${id}::uuid, ${m})`), sql`, `);
    await ejecutor.execute(sql`
      update ${participantes} set ultima_modalidad = v.m
      from (values ${valores}) as v(id, m) where ${participantes.id} = v.id`);
  }

  /** Marca vista la pantalla de derrota o la del campeón (spec 003, FR-041); solo escribe la primera vez. */
  async marcarPantallaVista(participanteId: string, pantalla: 'derrota' | 'campeon', ahora: number, ejecutor: Ejecutor = this.db): Promise<void> {
    const columna = pantalla === 'derrota' ? participantes.derrotaVistaEn : participantes.campeonVistoEn;
    const valor = pantalla === 'derrota' ? { derrotaVistaEn: new Date(ahora) } : { campeonVistoEn: new Date(ahora) };
    await ejecutor.update(participantes).set(valor).where(and(eq(participantes.id, participanteId), isNull(columna)));
  }

  /** Partida por id. */
  async obtener(id: string, ejecutor: Ejecutor = this.db): Promise<FilaPartida | undefined> {
    return (await ejecutor.select().from(partidas).where(eq(partidas.id, id)).limit(1))[0];
  }

  /** Partidas en alguno de los estados, de la más antigua a la más reciente. */
  async listarPorEstado(estados: EstadoPartida[]): Promise<FilaPartida[]> {
    return this.db.select().from(partidas).where(inArray(partidas.estado, estados)).orderBy(asc(partidas.creadaEn));
  }

  /** Cambia el estado de una partida. */
  async actualizarEstado(id: string, estado: EstadoPartida, ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor.update(partidas).set({ estado, actualizadaEn: new Date() }).where(eq(partidas.id, id));
  }

  /** Participantes de una partida. */
  async participantes(partidaId: string, ejecutor: Ejecutor = this.db): Promise<FilaParticipante[]> {
    return ejecutor
      .select()
      .from(participantes)
      .where(eq(participantes.partidaId, partidaId))
      // Con la misma hora (misma transacción), los humanos primero: el anfitrión encabeza la lista.
      .orderBy(asc(participantes.unidoEn), asc(participantes.tipo), asc(participantes.id));
  }

  /** Serializa dentro de la transacción las altas de un usuario en partidas, para que el tope resista la concurrencia. */
  async bloquearCupo(tx: Tx, usuarioId: string): Promise<void> {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`cupo-partidas:${usuarioId}`}, 0))`);
  }

  /** FR-032a: rechaza si el usuario ya sigue participando en el máximo de partidas en curso. Exige `bloquearCupo`. */
  async comprobarCupo(tx: Tx, usuarioId: string, tipo: keyof typeof TOPE_PARTIDAS): Promise<void> {
    const [fila] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(participantes)
      .innerJoin(partidas, eq(partidas.id, participantes.partidaId))
      .where(and(eq(participantes.usuarioId, usuarioId), eq(participantes.controladoPorNPC, false), inArray(partidas.estado, ['buscando', 'en_draft', 'en_torneo'])));
    const tope = TOPE_PARTIDAS[tipo];
    if (fila!.n >= tope) throw errores.conflicto('LIMITE_PARTIDAS', `Ya tienes ${tope} partidas en curso: termina o abandona una antes de empezar otra`, { tope });
  }

  /** Añade un participante humano. */
  async anadirHumano(
    partidaId: string,
    usuarioId: string,
    nombreEquipo: string,
    ejecutor: Ejecutor = this.db,
    equipaciones: Equipaciones | null = null,
    aspecto: {
      escudo?: string | null;
      celebracion?: string | null;
      modoIncidencias?: ModoIncidencias;
      dorso?: string | null;
      marco?: string | null;
      cesped?: string | null;
    } = {},
  ): Promise<FilaParticipante> {
    const { escudo = null, celebracion = null, modoIncidencias = 'automatico', dorso = null, marco = null, cesped = null } = aspecto;
    const [fila] = await ejecutor
      .insert(participantes)
      .values({ partidaId, tipo: 'humano', usuarioId, nombreEquipo, equipaciones, escudo, celebracion, modoIncidencias, dorso, marco, cesped })
      .returning();
    return fila!;
  }

  /** Quita a un participante de la sala (spec 019, R3: salir o expulsar). */
  async quitarParticipante(participanteId: string, ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor.delete(participantes).where(eq(participantes.id, participanteId));
  }

  /** Estado de la apuesta de varios participantes (spec 019, R8). */
  async fijarApuestaEstado(participanteIds: readonly string[], estado: FilaParticipante['apuestaEstado'], ejecutor: Ejecutor = this.db): Promise<void> {
    if (participanteIds.length === 0) return;
    await ejecutor.update(participantes).set({ apuestaEstado: estado }).where(inArray(participantes.id, [...participanteIds]));
  }

  /** Plazos seguidos sin jugar de un participante (spec 019, R12). */
  async fijarPlazosSinJugar(participanteId: string, n: number, ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor.update(participantes).set({ plazosSinJugar: n }).where(eq(participantes.id, participanteId));
  }

  /** Anota una expulsión (spec 019, R3); repetirla no hace nada. */
  async expulsar(partidaId: string, usuarioId: string, porUsuarioId: string, ahora: number, ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor.insert(expulsiones).values({ partidaId, usuarioId, porUsuarioId, creadaEn: new Date(ahora) }).onConflictDoNothing();
  }

  /** El usuario fue expulsado de la partida (spec 019, FR-004). */
  async estaExpulsado(partidaId: string, usuarioId: string): Promise<boolean> {
    const [fila] = await this.db
      .select({ u: expulsiones.usuarioId })
      .from(expulsiones)
      .where(and(eq(expulsiones.partidaId, partidaId), eq(expulsiones.usuarioId, usuarioId)));
    return fila !== undefined;
  }

  /** Partidas de las que el usuario fue expulsado (para la lista pública). */
  async expulsionesDe(usuarioId: string): Promise<Set<string>> {
    const filas = await this.db.select({ id: expulsiones.partidaId }).from(expulsiones).where(eq(expulsiones.usuarioId, usuarioId));
    return new Set(filas.map((f) => f.id));
  }

  /** Modo de incidencias del participante (spec 012, FR-020). */
  async cambiarModoIncidencias(participanteId: string, modo: ModoIncidencias, ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor.update(participantes).set({ modoIncidencias: modo }).where(eq(participantes.id, participanteId));
  }

  /** Escudo de esta partida (spec 011, data-model §5); null = el del perfil, el asignado o el círculo. */
  async cambiarEscudo(participanteId: string, escudo: string | null, ejecutor: Ejecutor = this.db): Promise<void> {
    await ejecutor.update(participantes).set({ escudo }).where(eq(participantes.id, participanteId));
  }

  /** Cambia el nombre del equipo (spec 003, FR-042); la violación del índice único es `NOMBRE_REPETIDO`. */
  async cambiarNombreEquipo(participanteId: string, nombreEquipo: string, ejecutor: Ejecutor = this.db): Promise<void> {
    try {
      await ejecutor.update(participantes).set({ nombreEquipo }).where(eq(participantes.id, participanteId));
    } catch (e) {
      const causa = (e as { cause?: { code?: string; constraint?: string }; code?: string; constraint?: string });
      const pg = causa.cause ?? causa;
      if (pg.code === '23505' && pg.constraint === 'participantes_nombre_equipo_uq') {
        throw errores.conflicto('NOMBRE_REPETIDO', 'Ese nombre ya lo usa otro equipo');
      }
      throw e;
    }
  }

  /** Añade un participante NPC. */
  async anadirNPC(
    partidaId: string,
    nivelNPC: NivelNPC,
    nombreEquipo: string,
    ejecutor: Ejecutor = this.db,
  ): Promise<FilaParticipante> {
    const [fila] = await ejecutor
      .insert(participantes)
      .values({ partidaId, tipo: 'npc', nivelNPC, nombreEquipo })
      .returning();
    return fila!;
  }

  /** Asigna mesa y asiento del draft a cada participante. */
  async asignarAsientos(asientos: { participanteId: string; mesaIndice: number; asiento: number }[], ejecutor: Ejecutor = this.db) {
    for (const a of asientos) {
      await ejecutor
        .update(participantes)
        .set({ mesaIndice: a.mesaIndice, asiento: a.asiento })
        .where(eq(participantes.id, a.participanteId));
    }
  }

  /** Un humano que abandona pasa a estar controlado por un NPC intermedio. */
  async pasarANPC(participanteId: string): Promise<void> {
    await this.db.update(participantes).set({ controladoPorNPC: true, nivelNPC: 'intermedio' }).where(eq(participantes.id, participanteId));
  }

  /** Participante del usuario en la partida, si juega en ella. */
  async participanteDeUsuario(partidaId: string, usuarioId: string): Promise<FilaParticipante | undefined> {
    return (
      await this.db
        .select()
        .from(participantes)
        .where(and(eq(participantes.partidaId, partidaId), eq(participantes.usuarioId, usuarioId)))
        .limit(1)
    )[0];
  }

  /** Apodos de los usuarios humanos, para mostrar nombres. */
  async apodos(usuarioIds: string[]): Promise<Map<string, string>> {
    if (usuarioIds.length === 0) return new Map();
    const filas = await this.db.select({ id: usuarios.id, apodo: usuarios.name }).from(usuarios).where(inArray(usuarios.id, usuarioIds));
    return new Map(filas.map((f) => [f.id, f.apodo]));
  }

  /** Al registrarse un invitado, sus participaciones pasan al nuevo usuario. */
  async transferirParticipaciones(deUsuarioId: string, aUsuarioId: string): Promise<void> {
    await this.db.update(participantes).set({ usuarioId: aUsuarioId }).where(eq(participantes.usuarioId, deUsuarioId));
    await this.db.update(partidas).set({ anfitrionId: aUsuarioId }).where(eq(partidas.anfitrionId, deUsuarioId));
  }

  /** Todas las partidas de un usuario con su participante, de la más reciente a la más antigua («Mis partidas»). */
  /** Partida creada por el anfitrión con esa clave de envío (spec 013, FR-033). */
  async porClaveCreacion(anfitrionId: string, clave: string, ejecutor: Ejecutor = this.db): Promise<FilaPartida | undefined> {
    const [fila] = await ejecutor
      .select()
      .from(partidas)
      .where(and(eq(partidas.anfitrionId, anfitrionId), eq(partidas.claveCreacion, clave)));
    return fila;
  }

  /** Partidas en curso del usuario en las que sigue jugando (no abandonadas por él). */
  async enCursoDeUsuario(usuarioId: string): Promise<{ partida: FilaPartida; participanteId: string }[]> {
    return this.db
      .select({ partida: partidas, participanteId: participantes.id })
      .from(partidas)
      .innerJoin(participantes, eq(participantes.partidaId, partidas.id))
      .where(
        and(
          eq(participantes.usuarioId, usuarioId),
          eq(participantes.controladoPorNPC, false),
          inArray(partidas.estado, ['buscando', 'en_draft', 'en_torneo']),
        ),
      )
      .orderBy(desc(partidas.actualizadaEn), desc(partidas.id));
  }

  /**
   * Terminadas del usuario (o abandonadas por él), paginadas por clave `(actualizada_en, id)` descendente (spec 013,
   * R9): una consulta, sin reconstruir ninguna partida. `antes` es el cursor de la última fila de la página anterior.
   */
  async terminadasDeUsuario(
    usuarioId: string,
    limite: number,
    antes?: { actualizadaEn: string; id: string },
  ): Promise<{
    filas: { id: string; modo: string; estado: string; abandonada: boolean; nombreEquipo: string; clave: string; modalidad: 'compartida' | 'independiente'; partidaOrigenId: string | null }[];
    hayMas: boolean;
  }> {
    // La clave con microsegundos: un Date de JS los perdería y el cursor saltaría filas.
    const clave = sql<string>`to_char(${partidas.actualizadaEn} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
    const filas = await this.db
      .select({
        id: partidas.id,
        modo: partidas.modo,
        estado: partidas.estado,
        abandonada: participantes.controladoPorNPC,
        nombreEquipo: participantes.nombreEquipo,
        clave,
        modalidad: partidas.modalidad,
        partidaOrigenId: partidas.partidaOrigenId,
      })
      .from(participantes)
      .innerJoin(partidas, eq(participantes.partidaId, partidas.id))
      .where(
        and(
          eq(participantes.usuarioId, usuarioId),
          sql`(${partidas.estado} not in ('buscando','en_draft','en_torneo') or ${participantes.controladoPorNPC})`,
          // Spec 019 (R10): de una partida con copias solo se ve la copia propia, nunca la madre.
          sql`${partidas.estado} <> 'en_copias'`,
          sql`not exists (select 1 from ${partidas} h where h.partida_origen_id = ${partidas.id})`,
          antes ? sql`(${partidas.actualizadaEn}, ${partidas.id}) < (${antes.actualizadaEn}::timestamptz, ${antes.id}::uuid)` : undefined,
        ),
      )
      .orderBy(desc(partidas.actualizadaEn), desc(partidas.id))
      .limit(limite + 1);
    return { filas: filas.slice(0, limite), hayMas: filas.length > limite };
  }

  /** Partidas en curso en las que juega el usuario. */
  async partidasActivasDeUsuario(usuarioId: string): Promise<FilaPartida[]> {
    const filas = await this.db
      .select({ partida: partidas })
      .from(partidas)
      .innerJoin(participantes, eq(participantes.partidaId, partidas.id))
      .where(and(eq(participantes.usuarioId, usuarioId), inArray(partidas.estado, ['buscando', 'en_draft', 'en_torneo'])));
    return filas.map((f) => f.partida);
  }
}
