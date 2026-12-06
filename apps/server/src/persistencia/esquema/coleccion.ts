/**
 * Colecciones, colección propia, fragmentos y compras (spec 006, data-model §3.2; migración 0011).
 */
import type { MotivoMovimiento, ViaCarta } from '@fbd/protocol';
import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { jugadores, partidas, usuarios } from './base';
import { cosmeticos } from './cosmeticos';

/** Tabla de colecciones de cartas. */
export const colecciones = pgTable(
  'colecciones',
  {
    id: text('id').primaryKey(),
    nombre: text('nombre').notNull(),
    descripcion: text('descripcion').notNull(),
    tipo: text('tipo').$type<'basica' | 'pago'>().notNull(),
    precioCentimos: integer('precio_centimos'),
    /** Precio de venta mientras no haya licencia de imagen (spec 011, FR-002). */
    precioFragmentos: integer('precio_fragmentos'),
    destacadas: integer('destacadas').array().notNull().default(sql`'{}'::integer[]`),
    /** Orden en la tienda. */
    orden: integer('orden').notNull(),
    /** Sobre que regala la colección al comprarla (spec 016, FR-025; migración 0017). */
    sobreRegalo: text('sobre_regalo').references(() => cosmeticos.id),
  },
  (t) => [
    check('colecciones_tipo_ck', sql`${t.tipo} in ('basica','pago')`),
    check('colecciones_precio_fragmentos_ck', sql`${t.tipo} = 'basica' or coalesce(${t.precioFragmentos}, 0) > 0`),
  ],
);

/** Tabla de pertenencia de las cartas a las colecciones. */
export const coleccionesCartas = pgTable(
  'colecciones_cartas',
  {
    coleccionId: text('coleccion_id')
      .notNull()
      .references(() => colecciones.id, { onDelete: 'cascade' }),
    jugadorId: integer('jugador_id')
      .notNull()
      .references(() => jugadores.id),
    version: text('version').notNull().default('normal'),
    /** Número de la carta dentro de la colección, 1..N; null en el Core (spec 016, FR-005). */
    numero: integer('numero'),
  },
  (t) => [
    primaryKey({ name: 'colecciones_cartas_pk', columns: [t.coleccionId, t.jugadorId] }),
    index('colecciones_cartas_jugador_idx').on(t.jugadorId),
    check('colecciones_cartas_version_ck', sql`${t.version} in ('normal')`),
    check('colecciones_cartas_numero_ck', sql`${t.numero} is null or ${t.numero} >= 1`),
  ],
);

/** Una fila por carta poseída, también las de Core (R8). */
export const cartasUsuario = pgTable(
  'cartas_usuario',
  {
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    jugadorId: integer('jugador_id')
      .notNull()
      .references(() => jugadores.id),
    version: text('version').notNull().default('normal'),
    activa: boolean('activa').notNull().default(true),
    via: text('via').$type<ViaCarta>().notNull(),
    obtenidaEn: timestamp('obtenida_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'cartas_usuario_pk', columns: [t.usuarioId, t.jugadorId] }),
    check('cartas_usuario_version_ck', sql`${t.version} in ('normal')`),
    check('cartas_usuario_via_ck', sql`${t.via} in ('registro','coleccion','sobre')`),
  ],
);

export interface ResultadoCompraGuardado {
  cartas: number[];
  /** Cosméticos entregados (spec 011); ausente en las filas antiguas. */
  cosmeticos?: string[];
  fragmentos: number;
  duplicados: { id: number; fragmentos: number }[];
}

/** Tabla de compras (idempotentes por id de compra). */
export const compras = pgTable(
  'compras',
  {
    /** `idCompra` que genera el cliente (R10). */
    id: uuid('id').primaryKey(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    productoTipo: text('producto_tipo').$type<'coleccion' | 'sobre' | 'fragmentos' | 'cosmetico' | 'pack_cosmeticos' | 'pase_premium' | 'modo'>().notNull(),
    productoId: text('producto_id').notNull(),
    moneda: text('moneda').$type<'eur' | 'fragmentos'>().notNull(),
    /** Céntimos o fragmentos. */
    importe: integer('importe').notNull(),
    simulada: boolean('simulada').notNull().default(true),
    estado: text('estado').$type<'completada'>().notNull(),
    resultado: jsonb('resultado').$type<ResultadoCompraGuardado>().notNull(),
    creadaEn: timestamp('creada_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('compras_usuario_idx').on(t.usuarioId, t.creadaEn.desc()),
    check('compras_producto_tipo_ck', sql`${t.productoTipo} in ('coleccion','sobre','fragmentos','cosmetico','pack_cosmeticos','pase_premium','modo')`),
    check('compras_moneda_ck', sql`${t.moneda} in ('eur','fragmentos')`),
    check('compras_estado_ck', sql`${t.estado} in ('completada')`),
  ],
);

/** Tabla de colecciones que posee cada usuario. */
export const coleccionesUsuario = pgTable(
  'colecciones_usuario',
  {
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    coleccionId: text('coleccion_id')
      .notNull()
      .references(() => colecciones.id),
    compraId: uuid('compra_id')
      .notNull()
      .references(() => compras.id),
    adquiridaEn: timestamp('adquirida_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: 'colecciones_usuario_pk', columns: [t.usuarioId, t.coleccionId] })],
);

/** Tabla del saldo de fragmentos de cada usuario. */
export const saldosFragmentos = pgTable(
  'saldos_fragmentos',
  {
    usuarioId: text('usuario_id')
      .primaryKey()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    saldo: integer('saldo').notNull().default(0),
    actualizadoEn: timestamp('actualizado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('saldos_fragmentos_saldo_ck', sql`${t.saldo} >= 0`)],
);

/** Tabla del historial de fragmentos. */
export const movimientosFragmentos = pgTable(
  'movimientos_fragmentos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    importe: integer('importe').notNull(),
    motivo: text('motivo').$type<MotivoMovimiento>().notNull(),
    /** `partida_id`, `jugador_id` o `compra_id`. */
    referencia: text('referencia').notNull(),
    creadoEn: timestamp('creado_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('movimientos_fragmentos_usuario_idx').on(t.usuarioId, t.creadoEn.desc()),
    uniqueIndex('movimientos_fragmentos_recompensa_uq')
      .on(t.usuarioId, t.motivo, t.referencia)
      .where(sql`${t.motivo} = 'recompensa_torneo'`),
    check('movimientos_fragmentos_importe_ck', sql`${t.importe} <> 0`),
    check(
      'movimientos_fragmentos_motivo_ck',
      sql`${t.motivo} in ('recompensa_torneo','desfragmentacion','duplicado','compra_fragmentos','compra_sobre','compra_cosmetico','compra_coleccion','nivel_rareza','devolucion_nivel_rareza','compra_pase_premium','entrega_betatester','apuesta_retenida','apuesta_devuelta','bote','compra_modo')`,
    ),
    uniqueIndex('movimientos_devolucion_rareza_uq').on(t.referencia).where(sql`${t.motivo} = 'devolucion_nivel_rareza'`),
    uniqueIndex('movimientos_entrega_betatester_uq').on(t.referencia).where(sql`${t.motivo} = 'entrega_betatester'`),
    // Apuestas (spec 019, R8): retención y devolución por participante; bote por partida y cuenta.
    uniqueIndex('movimientos_apuesta_retenida_uq').on(t.referencia).where(sql`${t.motivo} = 'apuesta_retenida'`),
    uniqueIndex('movimientos_apuesta_devuelta_uq').on(t.referencia).where(sql`${t.motivo} = 'apuesta_devuelta'`),
    uniqueIndex('movimientos_bote_uq').on(t.usuarioId, t.motivo, t.referencia).where(sql`${t.motivo} = 'bote'`),
  ],
);

/** Desglose guardado de una recompensa de torneo (spec 019, data-model §4). */
export interface DesgloseRecompensaGuardado {
  base: number;
  porRival: Record<'amateur' | 'intermedio' | 'avanzado' | 'pro' | 'humano', { cuantos: number; valor: number }>;
  topeTorneo: boolean;
  topeDiario: boolean;
  porcentaje: number | null;
}

/** Recompensa pagada a cada humano al terminar un torneo (spec 019, R7). */
export const recompensasTorneo = pgTable(
  'recompensas_torneo',
  {
    partidaId: uuid('partida_id')
      .notNull()
      .references(() => partidas.id, { onDelete: 'cascade' }),
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    puesto: text('puesto').$type<'campeon' | 'subcampeon' | 'semifinal' | 'participa'>().notNull(),
    fragmentos: integer('fragmentos').notNull(),
    desglose: jsonb('desglose').$type<DesgloseRecompensaGuardado>().notNull(),
    rivalesHumanos: text('rivales_humanos').array().notNull().default(sql`'{}'::text[]`),
    versionEconomia: integer('version_economia').notNull(),
    creadaEn: timestamp('creada_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: 'recompensas_torneo_pk', columns: [t.partidaId, t.usuarioId] }),
    index('recompensas_torneo_usuario_idx').on(t.usuarioId, t.creadaEn),
    check('recompensas_torneo_puesto_ck', sql`${t.puesto} in ('campeon','subcampeon','semifinal','participa')`),
    check('recompensas_torneo_fragmentos_ck', sql`${t.fragmentos} >= 0`),
  ],
);

/** Pase premium de la cuenta (spec 013, FR-035, FR-036). */
/** Spec 019, ronda 4: modos de juego comprados (para siempre). `compraId` null en las entregas de cortesía. */
export const modosUsuario = pgTable(
  'modos_usuario',
  {
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    modo: text('modo').$type<'ruleta'>().notNull(),
    compraId: uuid('compra_id').references(() => compras.id),
    adquiridoEn: timestamp('adquirido_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: 'modos_usuario_pk', columns: [t.usuarioId, t.modo] }), check('modos_usuario_modo_ck', sql`${t.modo} in ('ruleta')`)],
);

export const pasesPremium = pgTable('pases_premium', {
  usuarioId: text('usuario_id')
    .primaryKey()
    .references(() => usuarios.id, { onDelete: 'cascade' }),
  /** null = nunca comprado. */
  fin: timestamp('fin', { withTimezone: true }),
  cortesia: boolean('cortesia').notNull().default(false),
  actualizadoEn: timestamp('actualizado_en', { withTimezone: true }).notNull().defaultNow(),
});
