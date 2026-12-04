/**
 * Ataques sobre lo nuevo de la spec 019 (T108; R21, FR-011): salas públicas, expulsiones, apuestas, recompensas,
 * Ruleta y copias de la modalidad independiente.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { fijarSaldo } from '../helpers/economia';
import { esperarEstado } from '../helpers/partidas';
import { ClienteWs, crearRegistrado, iniciarServidorAtaque, peticion, type ServidorAtaque, type UsuarioPrueba } from './ayudas';

describe('spec 019: salas, apuestas, recompensas, Ruleta y copias', () => {
  let bd: BdPruebas;
  let s: ServidorAtaque;

  beforeAll(async () => {
    bd = await iniciarBdPruebas();
    await bd.db.execute(sql`insert into ajustes (clave, valor) values ('apuestas', '"activadas"'::jsonb)`);
    s = await iniciarServidorAtaque(bd);
  });
  afterAll(async () => {
    await s.cerrar();
    await bd.detener();
  });

  const publica = async (u: UsuarioPrueba, cuerpo: Record<string, unknown> = {}) =>
    (await peticion(s.url, '/api/partidas', { cookie: u.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 4, publica: true, ...cuerpo } })).cuerpo;

  it('SEG-000: volver a unirse a una sala tras ser expulsado', async () => {
    const [a, b] = [await crearRegistrado(s.url), await crearRegistrado(s.url)];
    const p = await publica(a);
    const unido = await peticion(s.url, `/api/partidas/${p.id}/unirse`, { metodo: 'POST', cookie: b.cookie });
    const pb = unido.cuerpo.participantes.find((x: { id: string }) => x.id === unido.cuerpo.miParticipanteId).id;
    await peticion(s.url, `/api/partidas/${p.id}/expulsar`, { cookie: a.cookie, cuerpo: { participanteId: pb } });
    const r = await peticion(s.url, `/api/partidas/${p.id}/unirse`, { metodo: 'POST', cookie: b.cookie });
    expect(r.estado).toBe(403);
    expect(r.cuerpo.error.codigo).toBe('EXPULSADO');
  });

  it('SEG-000: expulsar a otro sin ser el anfitrión', async () => {
    const [a, b, c] = [await crearRegistrado(s.url), await crearRegistrado(s.url), await crearRegistrado(s.url)];
    const p = await publica(a);
    await peticion(s.url, `/api/partidas/${p.id}/unirse`, { metodo: 'POST', cookie: b.cookie });
    const unido = await peticion(s.url, `/api/partidas/${p.id}/unirse`, { metodo: 'POST', cookie: c.cookie });
    const pc = unido.cuerpo.miParticipanteId;
    const r = await peticion(s.url, `/api/partidas/${p.id}/expulsar`, { cookie: b.cookie, cuerpo: { participanteId: pc } });
    expect(r.estado).toBe(403);
  });

  it('SEG-000: unirse a una sala por encima del cupo de partidas de la cuenta', async () => {
    const b = await crearRegistrado(s.url);
    for (let i = 0; i < 10; i++) await peticion(s.url, '/api/partidas', { cookie: b.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 1 } });
    const p = await publica(await crearRegistrado(s.url));
    const r = await peticion(s.url, `/api/partidas/${p.id}/unirse`, { metodo: 'POST', cookie: b.cookie });
    expect(r.estado).toBe(409);
    expect(r.cuerpo.error.codigo).toBe('LIMITE_PARTIDAS');
  });

  it('SEG-000: apostar sin saldo suficiente', async () => {
    const a = await crearRegistrado(s.url);
    await peticion(s.url, '/api/coleccion', { cookie: a.cookie });
    const r = await peticion(s.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 2, modalidad: 'compartida', apuesta: 20 } });
    expect(r.estado).toBe(422);
    expect(r.cuerpo.error.codigo).toBe('SALDO_INSUFICIENTE');
  });

  it('SEG-000: unirse a una sala con apuesta sin aceptarla o con otro importe', async () => {
    const a = await crearRegistrado(s.url);
    await peticion(s.url, '/api/coleccion', { cookie: a.cookie });
    await fijarSaldo(bd.db, a.id, 100);
    const p = await publica(a, { apuesta: 10, plazasHumanas: 2 });
    const b = await crearRegistrado(s.url);
    for (const cuerpo of [undefined, { apuestaAceptada: 0 }, { apuestaAceptada: 1 }]) {
      const r = await peticion(s.url, `/api/partidas/${p.id}/unirse`, { metodo: 'POST', cookie: b.cookie, ...(cuerpo ? { cuerpo } : {}) });
      expect(r.estado).toBe(409);
      expect(r.cuerpo.error.codigo).toBe('APUESTA_NO_ACEPTADA');
    }
  });

  it('SEG-000: cobrar dos veces la recompensa o el bote de un torneo', async () => {
    const a = await crearRegistrado(s.url);
    await peticion(s.url, '/api/coleccion', { cookie: a.cookie });
    const partidaId = randomUUID();
    await bd.db.execute(sql`insert into partidas (id, anfitrion_id, modo, num_participantes, plazas_humanas, tiempos, semilla, estado)
      values (${partidaId}::uuid, ${a.id}, 'liga', 4, 1, '{"busquedaS":180,"turnoDraftS":45,"descansoS":120}'::jsonb, 's', 'terminada')`);
    const economia = s.gestor.servicios.economia;
    const entrada = { participantes: [{ id: 'p', puesto: 'campeon' as const, rival: 'humano' as const, cobra: true }, { id: 'n', puesto: 'participa' as const, rival: 'pro' as const, cobra: false }], cuentas: new Map([['p', a.id]]) };
    await Promise.all([economia.pagarRecompensasTorneo(partidaId, entrada), economia.pagarRecompensasTorneo(partidaId, entrada)]);
    await s.gestor.servicios.db.transaction((tx) => economia.pagarBote(tx, partidaId, new Map([[a.id, 30]])));
    await s.gestor.servicios.db.transaction((tx) => economia.pagarBote(tx, partidaId, new Map([[a.id, 30]])));
    const movs = (await bd.db.execute<{ motivo: string; n: number }>(sql`select motivo, count(*)::int as n from movimientos_fragmentos where usuario_id = ${a.id} and referencia = ${partidaId} group by motivo order by motivo`)).rows;
    expect(movs).toEqual([{ motivo: 'bote', n: 1 }, { motivo: 'recompensa_torneo', n: 1 }]);
  });

  it('SEG-000: elegir en la Ruleta una carta no ofrecida o un hueco que no le corresponde', async () => {
    const a = await crearRegistrado(s.url);
    const p = (await peticion(s.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'ruleta', numParticipantes: 4, plazasHumanas: 1, ruleta: { tipo: 'comun', formacion: '4-3-3', estadoForma: true } } })).cuerpo;
    const ws = await ClienteWs.conectar(s.urlWs, p.id, a.cookie);
    await ws.esperar('estado');
    await peticion(s.url, `/api/partidas/${p.id}/iniciar`, { metodo: 'POST', cookie: a.cookie });
    const t = await ws.esperar('ruleta.tirada');
    const ofrecidas = new Set((t.ofertas as { id: number }[]).map((x) => x.id));
    const ajena = s.gestor.servicios.catalogo.poolPartida({ colecciones: ['core'] }).find((j) => !ofrecidas.has(j.id))!.id;
    const noOfrecida = await ws.enviarYEsperarAck({ t: 'ruleta.elegir', ronda: 1, jugadorId: ajena, hueco: 'POR' });
    expect(noOfrecida.ok).toBe(false);
    const carta = (t.ofertas as { id: number }[])[0]!.id;
    const huecos = (t.huecosPosibles as Record<string, string[]>)[String(carta)]!;
    const malo = huecos.includes('POR') ? 'DC' : 'POR';
    const hueco = await ws.enviarYEsperarAck({ t: 'ruleta.elegir', ronda: 1, jugadorId: carta, hueco: malo });
    expect(hueco.ok).toBe(false);
    await ws.cerrar();
  });

  it('SEG-000: ver la copia ajena del torneo independiente o la tabla de copias sin participar', async () => {
    const [a, b] = [await crearRegistrado(s.url), await crearRegistrado(s.url)];
    const p = (await peticion(s.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 2 } })).cuerpo;
    await peticion(s.url, `/api/partidas/${p.id}/unirse`, { metodo: 'POST', cookie: b.cookie });
    await peticion(s.url, `/api/partidas/${p.id}/iniciar`, { metodo: 'POST', cookie: a.cookie });
    await esperarEstado(s as never, p.id, a, 'en_copias');
    const copias = (await peticion(s.url, `/api/partidas/${p.id}/copias`, { cookie: a.cookie })).cuerpo.copias as { partidaId?: string }[];
    expect(copias.filter((x) => x.partidaId)).toHaveLength(1);
    const deB = (await peticion(s.url, `/api/partidas/${p.id}`, { cookie: b.cookie })).cuerpo.miCopiaId as string;
    expect((await peticion(s.url, `/api/partidas/${deB}/torneo`, { cookie: a.cookie })).estado).toBe(403);
    const intruso = await crearRegistrado(s.url);
    expect((await peticion(s.url, `/api/partidas/${p.id}/copias`, { cookie: intruso.cookie })).estado).toBe(403);
  });

  it('SEG-000: consultar la lista pública en bucle por encima del límite', async () => {
    // Con los límites de producción (el resto de ataques los desactiva para poder registrar cuentas).
    const conLimites = await iniciarServidorAtaque(bd, { limitesReales: true });
    try {
      const u = await crearRegistrado(conLimites.url);
      const estados: number[] = [];
      for (let i = 0; i < 30; i++) estados.push((await peticion(conLimites.url, '/api/partidas/publicas', { cookie: u.cookie })).estado);
      expect(estados).toContain(429);
    } finally {
      await conLimites.cerrar();
    }
  });
});
