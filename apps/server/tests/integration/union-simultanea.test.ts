/**
 * Carrera por la última plaza (spec 019, T038; FR-010, SC-003, R2) y cupo de partidas simultáneas.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { crearRegistrado, peticion } from '../helpers/usuarios';

describe('unirse a la vez (spec 019)', () => {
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

  it('50 uniones a la última plaza: entra uno y el resto recibe 409 PARTIDA_COMPLETA', async () => {
    const a = await crearRegistrado(srv.url);
    // Privada para que llenarse no empiece el draft y la sala siga contando plazas.
    const id = (await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 2, modalidad: 'compartida' } })).cuerpo.id;
    const otros = await Promise.all(Array.from({ length: 50 }, () => crearRegistrado(srv.url)));
    const r = await Promise.all(otros.map((o) => peticion(srv.url, `/api/partidas/${id}/unirse`, { metodo: 'POST', cookie: o.cookie })));
    expect(r.filter((x) => x.estado === 200)).toHaveLength(1);
    const fallos = r.filter((x) => x.estado !== 200);
    expect(fallos).toHaveLength(49);
    for (const f of fallos) {
      expect(f.estado).toBe(409);
      expect(f.cuerpo.error.codigo).toBe('PARTIDA_COMPLETA');
    }
    const p = (await peticion(srv.url, `/api/partidas/${id}`, { cookie: a.cookie })).cuerpo;
    expect(p.participantes).toHaveLength(2);
  });

  it('unirse respeta el cupo de partidas simultáneas de la cuenta', async () => {
    const b = await crearRegistrado(srv.url);
    for (let i = 0; i < 10; i++) {
      const r = await peticion(srv.url, '/api/partidas', { cookie: b.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 1 } });
      expect(r.estado).toBe(201);
    }
    const a = await crearRegistrado(srv.url);
    const id = (await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 2, publica: true } })).cuerpo.id;
    const r = await peticion(srv.url, `/api/partidas/${id}/unirse`, { metodo: 'POST', cookie: b.cookie });
    expect(r.estado).toBe(409);
    expect(r.cuerpo.error.codigo).toBe('LIMITE_PARTIDAS');
  });
});
