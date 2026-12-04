/**
 * Salas públicas (spec 019, T027; FR-001, FR-005 a FR-007, R4): solo registrados, sin búsqueda, empiezan al llenarse o con
 * «Empezar» y rellenan con NPC; caducan a los 60 min o con el anfitrión 10 min fuera; si sale el anfitrión, se cancelan.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { ClienteWs } from '../helpers/clienteWs';
import { crearInvitado, crearRegistrado, peticion, type UsuarioPrueba } from '../helpers/usuarios';

const MIN = 60_000;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('salas públicas (spec 019)', () => {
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

  async function crearPublica(u: UsuarioPrueba, cuerpo: Record<string, unknown> = {}) {
    const r = await peticion(srv.url, '/api/partidas', { cookie: u.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 3, publica: true, dificultad: 'facil', ...cuerpo } });
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
    return r.cuerpo as { id: string; publica: boolean; modalidad: string };
  }
  const estado = async (id: string, u: UsuarioPrueba) => (await peticion(srv.url, `/api/partidas/${id}`, { cookie: u.cookie })).cuerpo;

  it('un invitado no puede crear una pública (403 SOLO_REGISTRADOS); la pública es compartida por defecto', async () => {
    const g = await crearInvitado(srv.url);
    const r = await peticion(srv.url, '/api/partidas', { cookie: g.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, publica: true } });
    expect(r.estado).toBe(403);
    expect(r.cuerpo.error.codigo).toBe('SOLO_REGISTRADOS');
    const p = await crearPublica(await crearRegistrado(srv.url));
    expect(p.publica).toBe(true);
    expect(p.modalidad).toBe('compartida');
  });

  it('no arranca al vencer la búsqueda; arranca al llenarse y rellena con NPC (FR-007)', async () => {
    const a = await crearRegistrado(srv.url);
    const p = await crearPublica(a, { plazasHumanas: 2 });
    const ws = await ClienteWs.conectar(srv.urlWs, p.id, a.cookie);
    srv.reloj.avanzar(5 * MIN);
    await espera(100);
    expect((await estado(p.id, a)).estado).toBe('buscando');
    const b = await crearRegistrado(srv.url);
    expect((await peticion(srv.url, `/api/partidas/${p.id}/unirse`, { metodo: 'POST', cookie: b.cookie })).estado).toBe(200);
    const tras = await estado(p.id, a);
    expect(tras.estado).toBe('en_draft');
    expect(tras.participantes).toHaveLength(4);
    expect(tras.participantes.filter((x: { tipo: string }) => x.tipo === 'npc')).toHaveLength(2);
    await ws.cerrar();
  });

  it('«Empezar» antes de llenarse rellena las plazas con NPC por dificultad', async () => {
    const a = await crearRegistrado(srv.url);
    const p = await crearPublica(a);
    expect((await peticion(srv.url, `/api/partidas/${p.id}/iniciar`, { metodo: 'POST', cookie: a.cookie })).estado).toBe(200);
    const tras = await estado(p.id, a);
    expect(tras.estado).toBe('en_draft');
    for (const n of tras.participantes.filter((x: { tipo: string }) => x.tipo === 'npc')) expect(['amateur', 'intermedio']).toContain(n.nivelNPC);
  });

  it('se cancela a los 60 min sin empezar', async () => {
    const a = await crearRegistrado(srv.url);
    const p = await crearPublica(a);
    const ws = await ClienteWs.conectar(srv.urlWs, p.id, a.cookie);
    await ws.esperar('estado');
    srv.reloj.avanzar(59 * MIN);
    await espera(100);
    expect((await estado(p.id, a)).estado).toBe('buscando');
    srv.reloj.avanzar(2 * MIN);
    await espera(200);
    expect((await estado(p.id, a)).estado).toBe('cancelada');
    await ws.cerrar();
  });

  it('se cancela con el anfitrión 10 min desconectado; si vuelve antes, sigue', async () => {
    const a = await crearRegistrado(srv.url);
    const p = await crearPublica(a);
    let ws = await ClienteWs.conectar(srv.urlWs, p.id, a.cookie);
    await ws.esperar('estado');
    await ws.cerrar();
    await espera(100);
    srv.reloj.avanzar(9 * MIN);
    ws = await ClienteWs.conectar(srv.urlWs, p.id, a.cookie);
    await ws.esperar('estado');
    srv.reloj.avanzar(5 * MIN);
    await espera(100);
    expect((await estado(p.id, a)).estado).toBe('buscando');
    await ws.cerrar();
    await espera(100);
    srv.reloj.avanzar(11 * MIN);
    await espera(200);
    expect((await estado(p.id, a)).estado).toBe('cancelada');
  });

  it('si sale el anfitrión, se cancela (FR-006)', async () => {
    const a = await crearRegistrado(srv.url);
    const p = await crearPublica(a);
    expect((await peticion(srv.url, `/api/partidas/${p.id}/salir`, { metodo: 'POST', cookie: a.cookie })).estado).toBe(204);
    expect((await estado(p.id, a)).estado).toBe('cancelada');
  });
});
