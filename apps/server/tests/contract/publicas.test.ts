/**
 * `GET /api/partidas/publicas` (spec 019, T037; FR-002, FR-003, FR-009).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { crearInvitado, crearRegistrado, peticion } from '../helpers/usuarios';

describe('GET /api/partidas/publicas', () => {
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

  it('forma del contrato, filtro por modo y lo que excluye', async () => {
    const a = await crearRegistrado(srv.url, 'Anfitriona');
    const crear = async (cuerpo: Record<string, unknown>) =>
      (await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { numParticipantes: 4, plazasHumanas: 3, publica: true, ...cuerpo } })).cuerpo.id as string;
    const liga = await crear({ modo: 'liga', dificultad: 'normal', plazoJornadaMin: 15 });
    const duelos = await crear({ modo: 'duelos', duelos: { formacion: '4-4-2', estadoForma: false } });
    const empezada = await crear({ modo: 'playoff' });
    await peticion(srv.url, `/api/partidas/${empezada}/iniciar`, { metodo: 'POST', cookie: a.cookie });
    const cancelada = await crear({ modo: 'liga' });
    await peticion(srv.url, `/api/partidas/${cancelada}/salir`, { metodo: 'POST', cookie: a.cookie });
    // Privada: no sale.
    await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 2 } });

    const g = await crearInvitado(srv.url);
    const r = await peticion(srv.url, '/api/partidas/publicas', { cookie: g.cookie });
    expect(r.estado).toBe(200);
    expect(r.cuerpo.torneos.map((t: { id: string }) => t.id).sort()).toEqual([liga, duelos].sort());
    const t = r.cuerpo.torneos.find((x: { id: string }) => x.id === liga);
    expect(t).toMatchObject({
      anfitrion: 'Anfitriona',
      modo: 'liga',
      modalidad: 'compartida',
      plazas: { total: 4, humanos: 1, npc: 0, libres: 3 },
      dificultad: 'normal',
      nivelRareza: 'moderado',
      duelos: null,
      tipoRuleta: null,
      plazoJornadaMin: 15,
      apuesta: 0,
      recompensaCampeonEstimada: 13,
    });
    expect(t.codigo).toMatch(/^[0-9A-F]{6}$/);
    expect(Array.isArray(t.colecciones)).toBe(true);
    expect(Date.parse(t.publicadaEn)).not.toBeNaN();
    const soloDuelos = await peticion(srv.url, '/api/partidas/publicas?modo=duelos', { cookie: g.cookie });
    expect(soloDuelos.cuerpo.torneos.map((x: { id: string }) => x.id)).toEqual([duelos]);
    expect(soloDuelos.cuerpo.torneos[0].duelos).toEqual({ formacion: '4-4-2', estadoForma: false });
  });

  it('una sala llena desaparece de la lista', async () => {
    const a = await crearRegistrado(srv.url);
    const b = await crearRegistrado(srv.url);
    const id = (await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 2, publica: true } })).cuerpo.id;
    expect((await peticion(srv.url, '/api/partidas/publicas', { cookie: b.cookie })).cuerpo.torneos).toHaveLength(1);
    await peticion(srv.url, `/api/partidas/${id}/unirse`, { metodo: 'POST', cookie: b.cookie });
    expect((await peticion(srv.url, '/api/partidas/publicas', { cookie: b.cookie })).cuerpo.torneos).toHaveLength(0);
  });
});
