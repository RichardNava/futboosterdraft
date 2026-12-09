/**
 * Partidos NPC contra NPC de la jornada fuera de la cola de la partida (spec 019, T137). Con muchas copias, su cálculo
 * espera en la cola NPC; antes, la jornada abierta no se anunciaba, ni «Siguiente jornada» respondía, ni el humano podía
 * abrir su partido hasta que terminaba.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Calculo } from '../../src/simulacion/grupo';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { ClienteWs } from '../helpers/clienteWs';
import { avanzarHasta, seguirSiempre, torneo } from '../helpers/torneo';
import { crearInvitado, peticion, type UsuarioPrueba } from '../helpers/usuarios';

describe('partidos NPC de la jornada aparte (T137)', () => {
  let bd: BdPruebas;
  let srv: ServidorPruebas;

  beforeAll(async () => {
    bd = await iniciarBdPruebas();
    srv = await iniciarServidorPruebas(bd);
  });
  afterAll(async () => {
    await srv?.cerrar();
    await bd?.detener();
  });

  it('la jornada se anuncia, se abre el partido propio y «Siguiente jornada» responde sin esperar a los NPC', async () => {
    const s = srv;
    // Los cálculos NPC esperan mientras la compuerta está cerrada, como en una cola NPC llena.
    const real = s.gestor.servicios.calculo;
    let compuerta: Promise<void> | null = null;
    let soltar = () => {};
    const cerrar = () => {
      compuerta = new Promise<void>((r) => (soltar = () => ((compuerta = null), r())));
    };
    s.gestor.servicios.calculo = {
      hilos: real.hilos,
      cerrar: () => real.cerrar(),
      priorizar: (id) => real.priorizar(id),
      olvidar: (id) => real.olvidar(id),
      ejecutar: ((nombre: string, args: unknown[], prioridad: 'humano' | 'npc') => {
        const seguir = () => (real.ejecutar as (n: string, a: unknown[], p: string) => Promise<unknown>)(nombre, args, prioridad);
        return compuerta && prioridad === 'npc' && nombre === 'jugarHastaElFinal' ? compuerta.then(seguir) : seguir();
      }) as Calculo['ejecutar'],
    };
    const estados = async (partidaId: string, u: UsuarioPrueba, numero: number) =>
      (await torneo(s, partidaId, u)).jornadas[numero - 1].partidos.map((p: any) => p.estado).sort();

    const u = await crearInvitado(s.url);
    const r = await peticion(s.url, '/api/partidas', { cookie: u.cookie, cuerpo: { modo: 'liga', numParticipantes: 6 } });
    const partidaId: string = r.cuerpo.id;
    const ws = await ClienteWs.conectar(s.urlWs, partidaId, u.cookie);
    const parar = seguirSiempre(ws);
    cerrar();
    await peticion(s.url, `/api/partidas/${partidaId}/iniciar`, { metodo: 'POST', cookie: u.cookie });
    await avanzarHasta(s, 46_000, async () => (await torneo(s, partidaId, u)).jornadaActual === 1);

    // Jornada 1: llega el aviso y el partido propio se abre con los NPC aún por calcular.
    const mio1: string = (await ws.esperar('preparacion.inicio')).partidoId;
    expect(await estados(partidaId, u, 1)).toEqual(['programado', 'programado', 'programado']);
    expect((await peticion(s.url, `/api/partidos/${mio1}/abrir`, { metodo: 'POST', cookie: u.cookie })).estado).toBe(200);
    // Terminado el propio, la cola de la partida sigue libre con los NPC aún por calcular.
    await ws.esperar('partido.fin', { timeoutMs: 15_000 });
    const plazo = new Promise<never>((_, mal) => setTimeout(() => mal(new Error('la cola de la partida espera a los NPC')), 5_000));
    const tras = await Promise.race([estados(partidaId, u, 1), plazo]);
    expect(tras.filter((e: string) => e === 'programado').length).toBeGreaterThanOrEqual(2);
    soltar();
    await avanzarHasta(s, 1, async () => (await torneo(s, partidaId, u)).jornadas[0].estado === 'cerrada', 500);

    // Jornada 2: «Siguiente jornada» responde con los NPC aún por calcular.
    cerrar();
    expect((await peticion(s.url, `/api/partidas/${partidaId}/siguiente-jornada`, { metodo: 'POST', cookie: u.cookie })).estado).toBe(200);
    expect(await estados(partidaId, u, 2)).toEqual(['programado', 'programado', 'programado']);
    soltar();
    const c = await s.gestor.obtenerOError(partidaId);
    await c.actor.drenar();
    // Los dos NPC contra NPC terminados; el propio, por abrir.
    expect(await estados(partidaId, u, 2)).toEqual(['finalizado', 'finalizado', 'programado']);
    parar();
    await ws.cerrar();
  });
});
