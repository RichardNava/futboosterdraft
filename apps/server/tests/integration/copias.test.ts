/**
 * Modalidad independiente (spec 019, T045, T046; FR-042 a FR-045, SC-016, R10, R11).
 */
import { derivarSemilla } from '@fbd/domain';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { ClienteWs } from '../helpers/clienteWs';
import { esperarEstado } from '../helpers/partidas';
import { jugarSolo, seguirSiempre, torneo } from '../helpers/torneo';
import { crearRegistrado, peticion, type UsuarioPrueba } from '../helpers/usuarios';

describe('modalidad independiente (spec 019)', () => {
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

  /** Privada de 3 humanos (independiente por defecto) y un NPC; termina el draft. */
  async function independiente() {
    const [a, b, c] = [await crearRegistrado(srv.url), await crearRegistrado(srv.url), await crearRegistrado(srv.url)];
    const r = await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 3, npc: [{ nivel: 'avanzado' }] } });
    expect(r.cuerpo.modalidad).toBe('independiente');
    const id: string = r.cuerpo.id;
    for (const u of [b, c]) await peticion(srv.url, `/api/partidas/${id}/unirse`, { metodo: 'POST', cookie: u.cookie });
    const wa = await ClienteWs.conectar(srv.urlWs, id, a.cookie);
    await peticion(srv.url, `/api/partidas/${id}/iniciar`, { metodo: 'POST', cookie: a.cookie });
    await esperarEstado(srv, id, a, 'en_copias');
    return { a, b, c, id, wa };
  }
  const hijas = async (madre: string) =>
    (await bd.db.execute<{ id: string; semilla: string; estado: string; anfitrion_id: string }>(sql`select id, semilla, estado, anfitrion_id from partidas where partida_origen_id = ${madre}::uuid`)).rows;

  it('crea una hija por humano con semilla derivada; los rivales humanos son NPC PRO con sus cartas (SC-016)', { timeout: 120_000 }, async () => {
    const { a, b, c, id, wa } = await independiente();
    const madre = await srv.gestor.obtenerOError(id);
    const lista = await hijas(id);
    expect(lista).toHaveLength(3);
    // Cada humano recibe su copia por WebSocket.
    const copiaA = (await wa.esperar('partida.copia')).partidaId as string;
    const pa = madre.participanteDeUsuario(a.id)!;
    expect(lista.find((h) => h.id === copiaA)!.semilla).toBe(derivarSemilla(madre.partida.semilla, `copia:${pa.id}`));
    expect((await peticion(srv.url, `/api/partidas/${id}`, { cookie: a.cookie })).cuerpo.miCopiaId).toBe(copiaA);
    const hija = await srv.gestor.obtenerOError(copiaA);
    const plantillas = (ids: string[]) => srv.gestor.servicios.repoDraft.plantillas(ids);
    const deMadre = await plantillas(madre.participantes.map((p) => p.id));
    const deHija = await plantillas(hija.participantes.map((p) => p.id));
    for (const u of [b, c]) {
      const original = madre.participanteDeUsuario(u.id)!;
      const copia = hija.participantes.find((p) => p.origenParticipanteId === original.id)!;
      expect(copia).toMatchObject({ tipo: 'npc', nivelNPC: 'PRO', usuarioId: null, nombreEquipo: original.nombreEquipo, escudo: original.escudo });
      expect(copia.equipaciones).toEqual(original.equipaciones);
      expect(deHija.get(copia.id)).toEqual(deMadre.get(original.id));
    }
    const npc = hija.participantes.find((p) => p.tipo === 'npc' && p.nivelNPC === 'avanzado');
    expect(npc).toBeDefined();
    expect(hija.participanteDeUsuario(a.id)?.tipo).toBe('humano');
    // Mis partidas muestra la copia y no la madre.
    const mias = (await peticion(srv.url, '/api/mis-partidas', { cookie: a.cookie })).cuerpo;
    expect(mias.enCurso.map((p: { id: string }) => p.id)).toEqual([copiaA]);
    expect(mias.enCurso[0].partidaOrigenId).toBe(id);
    // La tabla de copias: el id solo de la propia.
    const copias = (await peticion(srv.url, `/api/partidas/${id}/copias`, { cookie: a.cookie })).cuerpo.copias;
    expect(copias).toHaveLength(3);
    expect(copias.filter((x: { partidaId?: string }) => x.partidaId)).toEqual([expect.objectContaining({ partidaId: copiaA, estado: 'en_juego' })]);
    await wa.cerrar();
  });

  it('A juega su copia entera sin que B ni C hagan nada, cobra contando a B y C como humanos (R11), y la madre termina al cerrarse todas', { timeout: 300_000 }, async () => {
    const { a, b, c, id, wa } = await independiente();
    const copiaA = (await wa.esperar('partida.copia')).partidaId as string;
    await wa.cerrar();
    const ws = await ClienteWs.conectar(srv.urlWs, copiaA, a.cookie);
    const parar = seguirSiempre(ws);
    await jugarSolo(srv, copiaA, a, async () => (await torneo(srv, copiaA, a)).campeon !== null);
    parar();
    await ws.cerrar();
    expect((await peticion(srv.url, `/api/partidas/${copiaA}`, { cookie: a.cookie })).cuerpo.estado).toBe('terminada');
    expect((await peticion(srv.url, `/api/partidas/${id}`, { cookie: a.cookie })).cuerpo.estado).toBe('en_copias');
    // Recompensa en la copia: B y C cuentan como humanos rivales, así que A cobra gane o no (su porcentaje o 2).
    const [fila] = (await bd.db.execute<{ fragmentos: number; rivales_humanos: string[] }>(
      sql`select fragmentos, rivales_humanos from recompensas_torneo where partida_id = ${copiaA}::uuid and usuario_id = ${a.id}`,
    )).rows;
    expect(fila!.fragmentos).toBeGreaterThan(0);
    expect([...fila!.rivales_humanos].sort()).toEqual([b.id, c.id].sort());
    // B y C abandonan su copia: la madre termina.
    for (const u of [b, c] as UsuarioPrueba[]) {
      const suya = (await peticion(srv.url, `/api/partidas/${id}`, { cookie: u.cookie })).cuerpo.miCopiaId;
      expect((await peticion(srv.url, `/api/partidas/${suya}/abandonar`, { metodo: 'POST', cookie: u.cookie })).estado).toBe(200);
    }
    expect((await bd.db.execute<{ estado: string }>(sql`select estado from partidas where id = ${id}::uuid`)).rows[0]!.estado).toBe('terminada');
    const copias = (await peticion(srv.url, `/api/partidas/${id}/copias`, { cookie: a.cookie })).cuerpo.copias;
    expect(copias.map((x: { estado: string }) => x.estado).sort()).toEqual(['abandonada', 'abandonada', 'terminada']);
  });

  it('cerrar la madre cierra las copias', { timeout: 120_000 }, async () => {
    const { id, wa } = await independiente();
    await srv.gestor.cerrarPorAdmin(id, null, async () => undefined);
    const lista = await hijas(id);
    expect(lista.map((h) => h.estado)).toEqual(['abandonada', 'abandonada', 'abandonada']);
    await wa.cerrar();
  });
});
