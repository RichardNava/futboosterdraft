/**
 * Aspecto del perfil (spec 011, US1 y US2; T025, T041; contracts/http-api.md «Aspecto»): escudo elegido o asignado,
 * sobre favorito o carrusel y `sobre-siguiente` con la baraja bloqueada.
 */
import { randomUUID } from 'node:crypto';
import { escudoAsignado } from '@fbd/domain';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { crearRegistradoConColeccion } from '../helpers/economia';
import { crearInvitado, crearRegistrado, peticion, type UsuarioPrueba } from '../helpers/usuarios';

const CARRUSELES_APAGADOS = Object.fromEntries(['escudo', 'celebracion', 'dorso', 'marco', 'cesped'].map((t) => [t, { activo: false, marcados: [] }]));

describe('aspecto del perfil (spec 011)', () => {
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

  const leer = (u: UsuarioPrueba) => peticion(srv.url, '/api/perfil/aspecto', { cookie: u.cookie });
  const guardar = (u: UsuarioPrueba, cuerpo: Record<string, unknown>) => peticion(srv.url, '/api/perfil/aspecto', { metodo: 'PUT', cookie: u.cookie, cuerpo });
  const siguiente = async (u: UsuarioPrueba): Promise<string> =>
    (await peticion(srv.url, '/api/perfil/aspecto/sobre-siguiente', { metodo: 'POST', cookie: u.cookie })).cuerpo.diseno;
  const gratuitos = () => srv.gestor.servicios.cosmeticos.gratuitos('escudo');
  /** Da cosméticos de pago como si se hubieran comprado. */
  async function dar(u: UsuarioPrueba, ids: string[]) {
    const compra = randomUUID();
    await bd.db.execute(
      sql`insert into compras (id, usuario_id, producto_tipo, producto_id, moneda, importe, estado, resultado)
          values (${compra}, ${u.id}, 'pack_cosmeticos', 'prueba', 'eur', 1, 'completada', '{}'::jsonb)`,
    );
    for (const id of ids) await bd.db.execute(sql`insert into cosmeticos_usuario (usuario_id, cosmetico_id, compra_id) values (${u.id}, ${id}, ${compra})`);
  }

  describe('escudo (US1)', () => {
    it('cuenta nueva: el asignado; elegir uno gratuito; null vuelve al asignado', async () => {
      const u = await crearRegistrado(srv.url);
      const asignado = escudoAsignado(u.id, gratuitos());
      expect((await leer(u)).cuerpo).toEqual({
        escudo: asignado,
        escudoAsignado: true,
        sobreFavorito: 'sobre-original',
        sobreCarrusel: false,
        sobresMarcados: [],
        sobreActual: 'sobre-original',
        // Spec 012.
        celebracion: null,
        modoIncidencias: 'automatico',
        // Spec 019.
        dorso: null,
        marco: null,
        cesped: null,
        // Spec 019, ronda 3.
        carruseles: CARRUSELES_APAGADOS,
      });
      const otro = gratuitos().find((e) => e !== asignado)!;
      expect((await guardar(u, { escudo: otro })).cuerpo).toMatchObject({ escudo: otro, escudoAsignado: false });
      expect((await leer(u)).cuerpo).toMatchObject({ escudo: otro, escudoAsignado: false });
      expect((await guardar(u, { escudo: null })).cuerpo).toMatchObject({ escudo: asignado, escudoAsignado: true });
    });

    it('uno de pago sin comprar, un sobre como escudo o un id inexistente: 422 COSMETICO_NO_DISPONIBLE', async () => {
      const u = await crearRegistrado(srv.url);
      for (const escudo of ['escudo-premium-1', 'sobre-original', 'no-existe']) {
        const r = await guardar(u, { escudo });
        expect(r.estado, escudo).toBe(422);
        expect(r.cuerpo.error.codigo).toBe('COSMETICO_NO_DISPONIBLE');
      }
      await dar(u, ['escudo-premium-1']);
      expect((await guardar(u, { escudo: 'escudo-premium-1' })).estado).toBe(200);
    });

    it('invitado: la respuesta fija del contrato y PUT → 403', async () => {
      const g = await crearInvitado(srv.url);
      expect((await leer(g)).cuerpo).toEqual({
        escudo: null,
        escudoAsignado: false,
        sobreFavorito: 'sobre-original',
        sobreCarrusel: false,
        sobresMarcados: [],
        sobreActual: 'sobre-original',
        // Spec 012.
        celebracion: null,
        modoIncidencias: 'automatico',
        // Spec 019.
        dorso: null,
        marco: null,
        cesped: null,
        // Spec 019, ronda 3.
        carruseles: CARRUSELES_APAGADOS,
      });
      expect((await guardar(g, { escudo: gratuitos()[0] })).estado).toBe(403);
      expect(await siguiente(g)).toBe('sobre-original');
    });
  });

  describe('sobres (US2)', () => {
    it('favorito no disponible → 422; con uno comprado se elige y sale en cada apertura', async () => {
      const u = await crearRegistrado(srv.url);
      expect((await guardar(u, { sobreFavorito: 'sobre-cubism' })).estado).toBe(422);
      expect((await guardar(u, { sobresMarcados: ['sobre-original', 'sobre-black-gold'] })).estado).toBe(422);
      await dar(u, ['sobre-cubism']);
      expect((await guardar(u, { sobreFavorito: 'sobre-cubism' })).cuerpo).toMatchObject({ sobreFavorito: 'sobre-cubism', sobreActual: 'sobre-cubism' });
      expect([await siguiente(u), await siguiente(u)]).toEqual(['sobre-cubism', 'sobre-cubism']);
    });

    it('carrusel con 3 marcados: cada vuelta saca los 3 sin repetir; cambiar los marcados vacía la baraja', async () => {
      const u = await crearRegistrado(srv.url);
      const marcados = ['sobre-black-gold', 'sobre-blue-foil', 'sobre-purple-nebula'];
      await dar(u, marcados);
      expect((await guardar(u, { sobreCarrusel: true, sobresMarcados: marcados })).estado).toBe(200);
      for (let vuelta = 0; vuelta < 3; vuelta++) {
        const disenos = [await siguiente(u), await siguiente(u), await siguiente(u)];
        expect([...disenos].sort()).toEqual(marcados);
      }
      await siguiente(u);
      const baraja = async () => (await bd.db.execute<{ b: string[] }>(sql`select sobre_baraja as b from perfiles_usuario where usuario_id = ${u.id}`)).rows[0]!.b;
      expect(await baraja()).toHaveLength(2);
      await guardar(u, { sobresMarcados: ['sobre-black-gold', 'sobre-blue-foil'] });
      expect(await baraja()).toEqual([]);
      // sobreActual no avanza la baraja.
      const actual = (await leer(u)).cuerpo.sobreActual;
      expect((await leer(u)).cuerpo.sobreActual).toBe(actual);
    });

    it('dos aperturas a la vez no sacan el mismo diseño de la misma vuelta (fila bloqueada)', async () => {
      const u = await crearRegistradoConColeccion(srv);
      const marcados = ['sobre-red-blaze', 'sobre-holographic'];
      await dar(u, marcados);
      await guardar(u, { sobreCarrusel: true, sobresMarcados: marcados });
      for (let i = 0; i < 5; i++) {
        const par = await Promise.all([siguiente(u), siguiente(u)]);
        expect([...par].sort()).toEqual([...marcados].sort());
      }
    });
  });

  describe('carrusel de cualquier cosmético (spec 019, ronda 3)', () => {
    it('dorso en carrusel: cada partida nueva saca uno de los marcados sin repetir en la vuelta y el aspecto da el último', async () => {
      const u = await crearRegistradoConColeccion(srv);
      const marcados = ['dorso-golden', 'dorso-anime', 'dorso-bauhaus'];
      // Uno no poseído no se puede marcar; uno de otro tipo tampoco.
      expect((await guardar(u, { carruseles: { dorso: { activo: true, marcados } } })).estado).toBe(422);
      expect((await guardar(u, { carruseles: { dorso: { marcados: ['marco-comic'] } } })).estado).toBe(422);
      await dar(u, marcados);
      const r = await guardar(u, { carruseles: { dorso: { activo: true, marcados } } });
      expect(r.cuerpo.carruseles.dorso).toEqual({ activo: true, marcados });
      expect(r.cuerpo.carruseles.marco).toEqual({ activo: false, marcados: [] });
      const salidos: string[] = [];
      for (let i = 0; i < 3; i++) {
        const p = await peticion(srv.url, '/api/partidas', { cookie: u.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 2, modalidad: 'compartida' } });
        const propio = p.cuerpo.participantes.find((x: { id: string }) => x.id === p.cuerpo.miParticipanteId);
        salidos.push(propio.cosmeticos.dorso);
        expect((await leer(u)).cuerpo.dorso).toBe(propio.cosmeticos.dorso);
        await peticion(srv.url, `/api/partidas/${p.cuerpo.id}/salir`, { metodo: 'POST', cookie: u.cookie });
      }
      expect([...salidos].sort()).toEqual([...marcados].sort());
      // Apagado, vuelve el elegido (ninguno: el de por defecto).
      expect((await guardar(u, { carruseles: { dorso: { activo: false } } })).cuerpo.dorso).toBeNull();
    });
  });
});
