/**
 * Cosméticos (escudos y sobres), packs, posesión y ajustes (spec 011, data-model §1, §2 y §6; migración 0014).
 */
import type { DatosCosmetico, TipoCosmetico } from '@fbd/domain';
import { sql } from 'drizzle-orm';
import { boolean, check, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { usuarios } from './base';
import { compras } from './coleccion';

/** Tabla de cosméticos (escudos, sobres y celebraciones). */
export const cosmeticos = pgTable(
  'cosmeticos',
  {
    id: text('id').primaryKey(),
    tipo: text('tipo').$type<TipoCosmetico>().notNull(),
    nombre: text('nombre').notNull(),
    gratuito: boolean('gratuito').notNull(),
    precioCentimos: integer('precio_centimos'),
    precioFragmentos: integer('precio_fragmentos'),
    activo: boolean('activo').notNull().default(true),
    /** false en los sobres que solo se consiguen con su expansión (spec 016, FR-026; migración 0017). */
    vendible: boolean('vendible').notNull().default(true),
    orden: integer('orden').notNull(),
    /** Celebraciones (spec 012), césped y marco (spec 019, data-model §7). */
    datos: jsonb('datos').$type<DatosCosmetico>(),
  },
  (t) => [
    check('cosmeticos_tipo_ck', sql`${t.tipo} in ('escudo','sobre','celebracion','dorso','marco','cesped')`),
    check('cosmeticos_precio_ck', sql`${t.gratuito} or (coalesce(${t.precioCentimos}, 0) > 0 and coalesce(${t.precioFragmentos}, 0) > 0)`),
  ],
);

/** Tabla de packs de cosméticos. */
export const packsCosmeticos = pgTable(
  'packs_cosmeticos',
  {
    id: text('id').primaryKey(),
    tipo: text('tipo').$type<TipoCosmetico>().notNull(),
    nombre: text('nombre').notNull(),
    cosmeticos: text('cosmeticos').array().notNull(),
    precioCentimos: integer('precio_centimos').notNull(),
    precioFragmentos: integer('precio_fragmentos').notNull(),
    activo: boolean('activo').notNull().default(true),
  },
  (t) => [
    check('packs_cosmeticos_tipo_ck', sql`${t.tipo} in ('escudo','sobre','celebracion','dorso','marco','cesped')`),
    check('packs_cosmeticos_precio_ck', sql`${t.precioCentimos} > 0 and ${t.precioFragmentos} > 0`),
  ],
);

/** Tabla de cosméticos que posee cada usuario. */
export const cosmeticosUsuario = pgTable(
  'cosmeticos_usuario',
  {
    usuarioId: text('usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    cosmeticoId: text('cosmetico_id')
      .notNull()
      .references(() => cosmeticos.id),
    compraId: uuid('compra_id')
      .notNull()
      .references(() => compras.id),
    adquiridoEn: timestamp('adquirido_en', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ name: 'cosmeticos_usuario_pk', columns: [t.usuarioId, t.cosmeticoId] })],
);

export const ajustes = pgTable('ajustes', {
  clave: text('clave').primaryKey(),
  valor: jsonb('valor').notNull(),
  actualizadoEn: timestamp('actualizado_en', { withTimezone: true }).notNull().defaultNow(),
});
