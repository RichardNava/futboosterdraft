/**
 * Persistencia del draft (T048; data-model §3).
 *
 * La mesa guarda su estado (ronda, turno, plazo y los sobres con sus cartas restantes) como JSON:
 * los sobres siempre cambian junto con la mesa. Las elecciones van en su propia tabla con una
 * restricción única, de modo que la base de datos también impide elegir dos veces en un turno.
 */
import { sql } from 'drizzle-orm';
import { check, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { participantes, partidas } from './base';

/** Tabla de mesas de draft. */
export const mesas = pgTable(
  'mesas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    partidaId: uuid('partida_id')
      .notNull()
      .references(() => partidas.id, { onDelete: 'cascade' }),
    indice: integer('indice').notNull(),
    semilla: text('semilla').notNull(),
    /** Ids de participante ordenados por asiento. */
    participantes: text('participantes').array().notNull(),
    ronda: integer('ronda').notNull(),
    turno: integer('turno').notNull(),
    turnoS: integer('turno_s').notNull(),
    venceEn: timestamp('vence_en', { withTimezone: true }).notNull(),
    estado: text('estado').notNull(),
    /** SobreEnJuego[]: { id, ronda, asientoOrigen, cartas[8], restantes[] }. */
    sobres: jsonb('sobres').notNull(),
    /** Partida de un solo humano pausada con `partida.pausar` (research R10; data-model §6.2). */
    pausadaEn: timestamp('pausada_en', { withTimezone: true }),
    /** Tiempo de turno que quedaba al pausar; al reanudar, `venceEn = ahora + restanteMs`. */
    restanteMs: integer('restante_ms'),
  },
  (t) => [
    uniqueIndex('mesas_partida_indice_uq').on(t.partidaId, t.indice),
    check('mesas_estado_ck', sql`${t.estado} in ('en_turno','terminada')`),
    check('mesas_ronda_ck', sql`${t.ronda} between 1 and 3`),
    check('mesas_turno_ck', sql`${t.turno} between 1 and 8`),
  ],
);

/** Tabla de elecciones del draft. */
export const elecciones = pgTable(
  'elecciones',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    mesaId: uuid('mesa_id')
      .notNull()
      .references(() => mesas.id, { onDelete: 'cascade' }),
    ronda: integer('ronda').notNull(),
    turno: integer('turno').notNull(),
    participanteId: uuid('participante_id')
      .notNull()
      .references(() => participantes.id, { onDelete: 'cascade' }),
    sobreId: text('sobre_id').notNull(),
    jugadorId: integer('jugador_id').notNull(),
    origen: text('origen').notNull(),
    registradaEn: timestamp('registrada_en', { withTimezone: true }).notNull(),
  },
  (t) => [
    // Una sola elección por participante y turno (FR-010).
    uniqueIndex('elecciones_turno_uq').on(t.mesaId, t.ronda, t.turno, t.participanteId),
    // Una carta solo puede elegirse una vez en la mesa (FR-011).
    uniqueIndex('elecciones_carta_uq').on(t.mesaId, t.jugadorId),
    check('elecciones_origen_ck', sql`${t.origen} in ('manual','auto','npc')`),
  ],
);

export const plantillas = pgTable('plantillas', {
  participanteId: uuid('participante_id')
    .primaryKey()
    .references(() => participantes.id, { onDelete: 'cascade' }),
  jugadores: integer('jugadores').array().notNull(),
  /** { [jugadorId]: dorsal }; null hasta la primera alineación (FR-031a). */
  dorsales: jsonb('dorsales'),
});

/** Ruleta de una partida en Modo Ruleta (spec 019, data-model §6): condiciones y ronda en curso. */
export const ruletas = pgTable(
  'ruletas',
  {
    partidaId: uuid('partida_id')
      .primaryKey()
      .references(() => partidas.id, { onDelete: 'cascade' }),
    tipo: text('tipo').$type<'comun' | 'individual'>().notNull(),
    /** Condicion[] en el orden de la ruleta. */
    condiciones: jsonb('condiciones').notNull(),
    version: integer('version').notNull(),
    ronda: integer('ronda').notNull().default(1),
    venceEn: timestamp('vence_en', { withTimezone: true }),
  },
  (t) => [
    check('ruletas_tipo_ck', sql`${t.tipo} in ('comun','individual')`),
    check('ruletas_ronda_ck', sql`${t.ronda} between 1 and 12`),
  ],
);

/** Tirada de cada participante en cada ronda de la Ruleta y su elección (spec 019, data-model §6). */
export const tiradas = pgTable(
  'tiradas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    partidaId: uuid('partida_id')
      .notNull()
      .references(() => partidas.id, { onDelete: 'cascade' }),
    ronda: integer('ronda').notNull(),
    participanteId: uuid('participante_id')
      .notNull()
      .references(() => participantes.id, { onDelete: 'cascade' }),
    giro: integer('giro').notNull().default(1),
    condicion: jsonb('condicion'),
    ofertas: integer('ofertas').array().notNull(),
    eleccion: integer('eleccion'),
    hueco: text('hueco'),
    origen: text('origen').$type<'manual' | 'auto' | 'npc'>(),
    creadaEn: timestamp('creada_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('tiradas_ronda_participante_uq').on(t.partidaId, t.ronda, t.participanteId),
    // Una carta en un solo equipo (FR-066).
    uniqueIndex('tiradas_eleccion_uq').on(t.partidaId, t.eleccion).where(sql`${t.eleccion} is not null`),
    check('tiradas_ronda_ck', sql`${t.ronda} between 1 and 11`),
    check('tiradas_origen_ck', sql`${t.origen} is null or ${t.origen} in ('manual','auto','npc')`),
  ],
);
