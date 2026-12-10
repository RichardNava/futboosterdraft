/**
 * Migración 0021 (spec 019, ronda 3): los sobres se renombran como los dorsos sin perder dueños, favorito, carrusel,
 * compras, packs ni el sobre de regalo de su expansión; los packs admiten cualquier tipo y el perfil guarda los carruseles.
 */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bdHasta, type BdParcial } from '../helpers/migraciones';

const COMPRA = '00000000-0000-0000-0000-0000000000c1';

describe('migración 0021', () => {
  let bd: BdParcial;
  const ejecutar = (q: ReturnType<typeof sql>) => bd.db.execute(q);
  const fila = async (q: ReturnType<typeof sql>) => (await ejecutar(q)).rows[0];

  beforeAll(async () => {
    bd = await bdHasta('0020_spec019');
    await ejecutar(sql`insert into usuarios (id, apodo, email) values ('previa', 'previa', 'previa@pruebas.test')`);
    await ejecutar(sql`insert into cosmeticos (id, tipo, nombre, gratuito, precio_centimos, precio_fragmentos, vendible, orden) values
      ('sobre-original', 'sobre', 'Original', true, null, null, true, 0),
      ('sobre-2', 'sobre', 'Sobre 2', false, 50, 250, true, 1),
      ('sobre-cubismo', 'sobre', 'Cubismo', false, 50, 250, true, 2),
      ('sobre-7', 'sobre', 'Sobre 7', false, 50, 250, false, 3)`);
    await ejecutar(sql`insert into colecciones (id, nombre, descripcion, tipo, precio_fragmentos, orden, sobre_regalo)
      values ('exp', 'Exp', 'Regala el sobre 7.', 'pago', 2400, 1, 'sobre-7')`);
    await ejecutar(sql`insert into compras (id, usuario_id, producto_tipo, producto_id, moneda, importe, estado, resultado)
      values (${COMPRA}, 'previa', 'cosmetico', 'sobre-2', 'fragmentos', 250, 'completada', '{}'::jsonb)`);
    await ejecutar(sql`insert into cosmeticos_usuario (usuario_id, cosmetico_id, compra_id) values ('previa', 'sobre-2', ${COMPRA})`);
    await ejecutar(sql`insert into perfiles_usuario (usuario_id, sobre_favorito, sobre_carrusel, sobres_marcados, sobre_baraja, sobre_ultimo, actualizado_en)
      values ('previa', 'sobre-2', true, '{sobre-original,sobre-2,sobre-cubismo}', '{sobre-cubismo}', 'sobre-2', now())`);
    await ejecutar(sql`insert into packs_cosmeticos (id, tipo, nombre, cosmeticos, precio_centimos) values ('pack-sobres-1', 'sobre', 'Pack de sobres 1', '{sobre-2,sobre-cubismo}', 199)`);
    await bd.completar();
  });
  afterAll(() => bd.detener());

  it('los sobres viejos desaparecen y todo apunta a los nuevos, en el mismo orden', async () => {
    const ids = (await ejecutar(sql`select id from cosmeticos order by id`)).rows.map((r) => r.id);
    expect(ids).toEqual(['sobre-blue-foil', 'sobre-cubism', 'sobre-impressionist', 'sobre-original']);
    expect(await fila(sql`select vendible, precio_fragmentos from cosmeticos where id = 'sobre-impressionist'`)).toEqual({ vendible: false, precio_fragmentos: 250 });
    expect(await fila(sql`select cosmetico_id from cosmeticos_usuario`)).toEqual({ cosmetico_id: 'sobre-blue-foil' });
    expect(await fila(sql`select producto_id from compras`)).toEqual({ producto_id: 'sobre-blue-foil' });
    expect(await fila(sql`select sobre_regalo from colecciones`)).toEqual({ sobre_regalo: 'sobre-impressionist' });
    expect(await fila(sql`select cosmeticos from packs_cosmeticos`)).toEqual({ cosmeticos: ['sobre-blue-foil', 'sobre-cubism'] });
    expect(await fila(sql`select sobre_favorito, sobres_marcados, sobre_baraja, sobre_ultimo, carruseles from perfiles_usuario`)).toEqual({
      sobre_favorito: 'sobre-blue-foil',
      sobres_marcados: ['sobre-original', 'sobre-blue-foil', 'sobre-cubism'],
      sobre_baraja: ['sobre-cubism'],
      sobre_ultimo: 'sobre-blue-foil',
      carruseles: {},
    });
  });

  it('los packs admiten dorsos', async () => {
    await ejecutar(sql`insert into packs_cosmeticos (id, tipo, nombre, cosmeticos, precio_centimos, precio_fragmentos) values ('pack-dorsos-1', 'dorso', 'Collectors', '{}', 199, 1000)`);
    await expect(ejecutar(sql`insert into packs_cosmeticos (id, tipo, nombre, cosmeticos, precio_centimos, precio_fragmentos) values ('x', 'gorra', 'X', '{}', 199, 1000)`)).rejects.toThrow();
  });
});
