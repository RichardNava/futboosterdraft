/**
 * Plazos en minutos e inactividad en la compartida (spec 019, T044; FR-041, SC-017, R12).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { ClienteWs } from '../helpers/clienteWs';
import { esperarEstado } from '../helpers/partidas';
import { espera, seguirSiempre, torneo } from '../helpers/torneo';
import { crearRegistrado, peticion, type UsuarioPrueba } from '../helpers/usuarios';

const MIN = 60_000;

/** Espera a que se cumpla la condición (el servidor resuelve la jornada en segundo plano). */
async function hasta(condicion: () => Promise<boolean>, intentos = 100): Promise<void> {
  for (let i = 0; i < intentos; i++) {
    if (await condicion()) return;
    await espera(100);
  }
  throw new Error('La condición no se cumplió');
}

describe('plazos e inactividad (spec 019)', () => {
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

  async function compartida(plazoJornadaMin: number) {
    const a = await crearRegistrado(srv.url);
    const b = await crearRegistrado(srv.url);
    const r = await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 2, modalidad: 'compartida', plazoJornadaMin } });
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
    const id: string = r.cuerpo.id;
    await peticion(srv.url, `/api/partidas/${id}/unirse`, { metodo: 'POST', cookie: b.cookie });
    await peticion(srv.url, `/api/partidas/${id}/iniciar`, { metodo: 'POST', cookie: a.cookie });
    await esperarEstado(srv, id, a, 'en_torneo');
    // La primera jornada se abre justo después: el plazo cuenta desde ahí.
    await hasta(async () => !!(await jornadaAbierta(id, a)));
    return { a, b, id };
  }
  const avisos = async (u: UsuarioPrueba) => (await peticion(srv.url, '/api/avisos', { cookie: u.cookie })).cuerpo as { tipo: string; texto: string }[];
  const jornadaAbierta = async (id: string, u: UsuarioPrueba) => (await torneo(srv, id, u)).jornadas.find((j: { estado: string }) => j.estado === 'abierta');

  it('con 5 min, la jornada vence a los 5 min y el aviso llega a falta de 1 min 15 s', async () => {
    const { a, id } = await compartida(5);
    const j = await jornadaAbierta(id, a);
    expect(Date.parse(j.venceEn) - Date.parse(j.abreEn)).toBe(5 * MIN);
    srv.reloj.avanzar(3 * MIN + 40_000);
    await espera(150);
    expect((await avisos(a)).some((x) => x.tipo === 'plazo_proximo')).toBe(false);
    srv.reloj.avanzar(10_000);
    await espera(200);
    const aviso = (await avisos(a)).find((x) => x.tipo === 'plazo_proximo');
    expect(aviso?.texto).toContain('1 min');
  });

  it('dos plazos seguidos sin abrir nada: el equipo pasa a la IA; abrir un partido pone la cuenta a 0', async () => {
    const { a, b, id } = await compartida(5);
    const ws = await ClienteWs.conectar(srv.urlWs, id, a.cookie);
    const parar = seguirSiempre(ws);
    const primera = (await jornadaAbierta(id, a)).numero;
    srv.reloj.avanzar(5 * MIN + 1000);
    // La cuenta sube antes de que cierre la primera jornada: se espera a que esté abierta la siguiente.
    const siguiente = async () => {
      const j = await jornadaAbierta(id, a);
      return j && j.numero !== primera ? j : undefined;
    };
    await hasta(async () => (await torneo(srv, id, a)).plazosSinJugar === 1 && !!(await siguiente()));
    expect((await torneo(srv, id, a)).plazosSinJugar).toBe(1);
    expect((await torneo(srv, id, b)).plazosSinJugar).toBe(1);
    // A abre su partido de la jornada 2; B no hace nada.
    const j = await siguiente();
    const c = await srv.gestor.obtenerOError(id);
    const pa = c.participanteDeUsuario(a.id)!.id;
    const pb = c.participanteDeUsuario(b.id)!;
    const mio = j.partidos.find((p: { local: { id: string }; visitante: { id: string } }) => p.local.id === pa || p.visitante.id === pa);
    await peticion(srv.url, `/api/partidos/${mio.partidoId}/abrir`, { metodo: 'POST', cookie: a.cookie, cuerpo: { modalidad: 'rapida' } });
    expect((await torneo(srv, id, a)).plazosSinJugar).toBe(0);
    srv.reloj.avanzar(5 * MIN + 1000);
    await hasta(async () => (await torneo(srv, id, a)).dirigidosPorIA?.length === 1);
    const t = await torneo(srv, id, a);
    expect(t.dirigidosPorIA).toEqual([pb.id]);
    // A sigue activo (si la jornada cerró antes, el plazo siguiente pudo sumarle uno).
    expect(t.plazosSinJugar).toBeLessThan(2);
    expect(pb.controladoPorNPC).toBe(true);
    parar();
    await ws.cerrar();
  });

  it('una liga de 4 con 1 h termina en ≤ 6 h de reloj (SC-017)', { timeout: 180_000 }, async () => {
    const { a, b, id } = await compartida(60);
    const ws = [await ClienteWs.conectar(srv.urlWs, id, a.cookie), await ClienteWs.conectar(srv.urlWs, id, b.cookie)];
    const parar = ws.map(seguirSiempre);
    const inicio = srv.reloj.ahora();
    for (let i = 0; i < 8 && !(await torneo(srv, id, a)).campeon; i++) {
      // Los dos abren su partido en cada jornada (actividad) y el plazo resuelve lo que quede.
      const j = await jornadaAbierta(id, a);
      for (const p of j?.partidos ?? []) for (const u of [a, b]) await peticion(srv.url, `/api/partidos/${p.partidoId}/abrir`, { metodo: 'POST', cookie: u.cookie, cuerpo: { modalidad: 'rapida' } });
      srv.reloj.avanzar(60 * MIN + 1000);
      await espera(800);
    }
    const t = await torneo(srv, id, a);
    expect(t.campeon).not.toBeNull();
    expect(srv.reloj.ahora() - inicio).toBeLessThanOrEqual(6 * 60 * MIN + 6 * 1000);
    parar.forEach((f) => f());
    for (const w of ws) await w.cerrar();
  });
});
