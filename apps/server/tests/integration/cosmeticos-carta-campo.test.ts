/**
 * Dorsos, marcos y césped (spec 019, T090; FR-080 a FR-089, R17).
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { validarCosmeticos, type CatalogoCosmeticosJson } from '../../src/persistencia/seed';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { crearRegistradoConColeccion, fijarSaldo } from '../helpers/economia';
import { crearInvitado, peticion, type UsuarioPrueba } from '../helpers/usuarios';

describe('dorsos, marcos y césped (spec 019)', () => {
  let bd: BdPruebas;
  let srv: ServidorPruebas;

  beforeAll(async () => {
    bd = await iniciarBdPruebas();
  });
  beforeEach(async () => {
    await srv?.cerrar();
    await bd.limpiar();
    srv = await iniciarServidorPruebas(bd);
  });
  afterAll(async () => {
    await srv?.cerrar();
    await bd?.detener();
  });

  const comprar = (u: UsuarioPrueba, id: string) =>
    peticion(srv.url, `/api/tienda/cosmeticos/${id}/comprar`, { cookie: u.cookie, cuerpo: { idCompra: randomUUID(), moneda: 'fragmentos' } });
  const aspecto = (u: UsuarioPrueba, cuerpo: Record<string, unknown>) => peticion(srv.url, '/api/perfil/aspecto', { metodo: 'PUT', cookie: u.cookie, cuerpo });

  it('el catálogo trae los tres tipos con sus datos y la marca de placeholder', async () => {
    const lista = (await peticion(srv.url, '/api/cosmeticos')).cuerpo.cosmeticos as { id: string; tipo: string; datos?: { colores?: string[] }; placeholder?: boolean; gratuito: boolean }[];
    for (const tipo of ['dorso', 'marco', 'cesped']) {
      expect(lista.find((c) => c.id === `${tipo}-original`)).toMatchObject({ tipo, gratuito: true });
      // Los marcos y céspedes ya tienen sus imágenes; los dorsos siguen con placeholders hasta la próxima ronda.
      expect(lista.filter((c) => c.tipo === tipo && c.placeholder)).toHaveLength(tipo === 'dorso' ? 3 : 0);
    }
    expect(lista.find((c) => c.id === 'cesped-neon')!.datos!.colores).toHaveLength(2);
    expect(Object.keys((lista.find((c) => c.id === 'marco-comic')!.datos as { niveles: object }).niveles)).toHaveLength(4);
  });

  it('comprar y elegir los tres; no se puede elegir uno no poseído; el participante los copia al unirse', async () => {
    const u = await crearRegistradoConColeccion(srv);
    await fijarSaldo(bd.db, u.id, 2000);
    const noPoseido = await aspecto(u, { marco: 'marco-comic' });
    expect(noPoseido.estado).toBe(422);
    expect(noPoseido.cuerpo.error.codigo).toBe('COSMETICO_NO_DISPONIBLE');
    for (const id of ['dorso-rayas-lima', 'marco-comic', 'cesped-neon']) expect((await comprar(u, id)).estado).toBe(200);
    const r = await aspecto(u, { dorso: 'dorso-rayas-lima', marco: 'marco-comic', cesped: 'cesped-neon' });
    expect(r.estado).toBe(200);
    expect(r.cuerpo).toMatchObject({ dorso: 'dorso-rayas-lima', marco: 'marco-comic', cesped: 'cesped-neon' });
    // Un tipo cambiado de sitio no vale: un marco como dorso.
    expect((await aspecto(u, { dorso: 'marco-comic' })).estado).toBe(422);
    const p = await peticion(srv.url, '/api/partidas', { cookie: u.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 2, modalidad: 'compartida' } });
    const propio = p.cuerpo.participantes.find((x: { id: string }) => x.id === p.cuerpo.miParticipanteId);
    expect(propio.cosmeticos).toEqual({ dorso: 'dorso-rayas-lima', marco: 'marco-comic', cesped: 'cesped-neon' });
    // El rival lo ve igual; un NPC lleva los de por defecto.
    const otro = await crearRegistradoConColeccion(srv);
    const unido = await peticion(srv.url, `/api/partidas/${p.cuerpo.id}/unirse`, { metodo: 'POST', cookie: otro.cookie });
    expect(unido.cuerpo.participantes.find((x: { id: string }) => x.id === propio.id).cosmeticos.cesped).toBe('cesped-neon');
    expect(unido.cuerpo.participantes.find((x: { id: string }) => x.id === unido.cuerpo.miParticipanteId).cosmeticos).toEqual({ dorso: null, marco: null, cesped: null });
  });

  it('un invitado solo tiene los de por defecto', async () => {
    const g = await crearInvitado(srv.url);
    const r = await peticion(srv.url, '/api/perfil/aspecto', { cookie: g.cookie });
    expect(r.cuerpo).toMatchObject({ dorso: null, marco: null, cesped: null });
    expect((await aspecto(g, { dorso: 'dorso-original' })).estado).toBe(403);
  });

  it('el seed rechaza un césped sin contraste (FR-087)', () => {
    const catalogo: CatalogoCosmeticosJson = {
      version: '1',
      cosmeticos: [{ id: 'cesped-claro', tipo: 'cesped', nombre: 'Claro', gratuito: false, precio_centimos: 25, precio_fragmentos: 250, orden: 1, datos: { colores: ['#c8f0c0'], contraste: { texto: 1, graficos: 1 } } }],
      packs: [],
    };
    expect(validarCosmeticos(catalogo).map((e) => e.regla)).toContain('cosmetico_datos');
  });
});
