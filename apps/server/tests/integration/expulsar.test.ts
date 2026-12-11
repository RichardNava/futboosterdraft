/**
 * Salir y expulsar (spec 019, T028; FR-004, SC-003, R3).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { ClienteWs } from '../helpers/clienteWs';
import { crearRegistrado, peticion, type UsuarioPrueba } from '../helpers/usuarios';

describe('salir y expulsar (spec 019)', () => {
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

  async function sala(a: UsuarioPrueba, ...otros: UsuarioPrueba[]) {
    const r = await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 4, publica: true } });
    for (const o of otros) expect((await peticion(srv.url, `/api/partidas/${r.cuerpo.id}/unirse`, { metodo: 'POST', cookie: o.cookie })).estado).toBe(200);
    return r.cuerpo.id as string;
  }
  const participante = async (id: string, u: UsuarioPrueba) => (await srv.gestor.obtenerOError(id)).participanteDeUsuario(u.id)!.id;
  const expulsar = (id: string, quien: UsuarioPrueba, participanteId: string) =>
    peticion(srv.url, `/api/partidas/${id}/expulsar`, { cookie: quien.cookie, cuerpo: { participanteId } });

  it('solo el anfitrión; no a sí mismo ni a un NPC; no tras empezar', async () => {
    const [a, b, c] = [await crearRegistrado(srv.url), await crearRegistrado(srv.url), await crearRegistrado(srv.url)];
    const id = await sala(a, b, c);
    const pb = await participante(id, b);
    expect((await expulsar(id, c, pb)).cuerpo.error.codigo).toBe('SOLO_ANFITRION');
    expect((await expulsar(id, a, await participante(id, a))).cuerpo.error.codigo).toBe('NO_EXPULSABLE');
    const npc = await peticion(srv.url, `/api/partidas/${id}/npc`, { cookie: a.cookie, cuerpo: { nivel: 'amateur' } });
    const idNpc = npc.cuerpo.participantes.find((x: { tipo: string }) => x.tipo === 'npc').id;
    expect((await expulsar(id, a, idNpc)).estado).toBe(400);
    await peticion(srv.url, `/api/partidas/${id}/iniciar`, { metodo: 'POST', cookie: a.cookie });
    const r = await expulsar(id, a, pb);
    expect(r.estado).toBe(409);
    expect(r.cuerpo.error.codigo).toBe('PARTIDA_INICIADA');
  });

  it('el expulsado recibe sala.expulsado y el aviso, y no vuelve a entrar en 100 intentos (SC-003)', async () => {
    const [a, b] = [await crearRegistrado(srv.url), await crearRegistrado(srv.url)];
    const id = await sala(a, b);
    const wb = await ClienteWs.conectar(srv.urlWs, id, b.cookie);
    await wb.esperar('estado');
    const r = await expulsar(id, a, await participante(id, b));
    expect(r.estado).toBe(200);
    expect(r.cuerpo.participantes).toHaveLength(1);
    expect((await wb.esperar('sala.expulsado')).partidaId).toBe(id);
    const avisos = await peticion(srv.url, '/api/avisos', { cookie: b.cookie });
    expect(avisos.cuerpo.some((x: { tipo: string }) => x.tipo === 'expulsado')).toBe(true);
    for (let i = 0; i < 100; i++) {
      const u = await peticion(srv.url, `/api/partidas/${id}/unirse`, { metodo: 'POST', cookie: b.cookie });
      expect(u.estado).toBe(403);
      expect(u.cuerpo.error.codigo).toBe('EXPULSADO');
    }
    // Tampoco la ve en la lista.
    const lista = await peticion(srv.url, '/api/partidas/publicas', { cookie: b.cookie });
    expect(lista.cuerpo.torneos.map((t: { id: string }) => t.id)).not.toContain(id);
    await wb.cerrar();
  });

  it('salir libera la plaza y es idempotente (204)', async () => {
    const [a, b] = [await crearRegistrado(srv.url), await crearRegistrado(srv.url)];
    const id = await sala(a, b);
    for (let i = 0; i < 2; i++) expect((await peticion(srv.url, `/api/partidas/${id}/salir`, { metodo: 'POST', cookie: b.cookie })).estado).toBe(204);
    const p = (await peticion(srv.url, `/api/partidas/${id}`, { cookie: a.cookie })).cuerpo;
    expect(p.participantes).toHaveLength(1);
    expect(p.estado).toBe('buscando');
    // Puede volver: salir no es una expulsión.
    expect((await peticion(srv.url, `/api/partidas/${id}/unirse`, { metodo: 'POST', cookie: b.cookie })).estado).toBe(200);
  });
});
