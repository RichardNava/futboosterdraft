/**
 * Apuestas entre jugadores (spec 019, T061, T062; FR-030 a FR-037, SC-007, R8, R9).
 *
 * Invariante: por partida, Σ retenidas = Σ devueltas + Σ bote, y la suma de saldos solo cambia en las recompensas.
 */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { repartirBoteTorneo } from '../../src/actores/apuestas';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { ClienteWs } from '../helpers/clienteWs';
import { darPase, fijarSaldo, saldoYSuma } from '../helpers/economia';
import { esperarEstado } from '../helpers/partidas';
import { espera, seguirSiempre, torneo } from '../helpers/torneo';
import { crearRegistrado, peticion, type UsuarioPrueba } from '../helpers/usuarios';

const MIN = 60_000;

describe('apuestas (spec 019)', () => {
  let bd: BdPruebas;
  let srv: ServidorPruebas;

  beforeAll(async () => {
    bd = await iniciarBdPruebas();
  });
  async function arrancar(activadas: boolean) {
    await srv?.cerrar();
    await bd.limpiar();
    if (activadas) await bd.db.execute(sql`insert into ajustes (clave, valor) values ('apuestas', '"activadas"'::jsonb) on conflict (clave) do update set valor = excluded.valor`);
    srv = await iniciarServidorPruebas(bd);
  }
  beforeEach(() => arrancar(true));
  afterAll(async () => {
    await srv?.cerrar();
    await bd?.detener();
  });

  async function conSaldo(saldo = 100): Promise<UsuarioPrueba> {
    const u = await crearRegistrado(srv.url);
    await peticion(srv.url, '/api/coleccion', { cookie: u.cookie });
    await fijarSaldo(bd.db, u.id, saldo);
    // Spec 019, ronda 4: apostar exige el pase premium.
    await darPase(bd.db, u.id);
    return u;
  }
  const crear = (u: UsuarioPrueba, cuerpo: Record<string, unknown> = {}) =>
    peticion(srv.url, '/api/partidas', { cookie: u.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 3, modalidad: 'compartida', apuesta: 10, ...cuerpo } });
  const unirse = (id: string, u: UsuarioPrueba, apuestaAceptada?: number) =>
    peticion(srv.url, `/api/partidas/${id}/unirse`, { metodo: 'POST', cookie: u.cookie, ...(apuestaAceptada === undefined ? {} : { cuerpo: { apuestaAceptada } }) });
  const saldo = async (u: UsuarioPrueba) => (await saldoYSuma(bd.db, u.id)).saldo;
  /** Σ retenidas, Σ devueltas y Σ bote de una partida. */
  async function libro(id: string) {
    const r = await bd.db.execute<{ motivo: string; total: number }>(sql`
      select motivo, coalesce(sum(abs(importe)), 0)::int as total from movimientos_fragmentos
      where (motivo in ('apuesta_retenida', 'apuesta_devuelta') and referencia in (select id::text from participantes where partida_id = ${id}::uuid))
         or (motivo = 'bote' and referencia = ${id})
      group by motivo`);
    const t = Object.fromEntries(r.rows.map((f) => [f.motivo, f.total]));
    return { retenidas: t.apuesta_retenida ?? 0, devueltas: t.apuesta_devuelta ?? 0, bote: t.bote ?? 0 };
  }

  describe('reglas (T062)', () => {
    it('apagadas: 409 APUESTAS_APAGADAS', async () => {
      await arrancar(false);
      const r = await crear(await conSaldo());
      expect(r.estado).toBe(409);
      expect(r.cuerpo.error.codigo).toBe('APUESTAS_APAGADAS');
    });

    it('sin saldo: 422; en independiente: 400 APUESTA_SOLO_COMPARTIDA', async () => {
      const r = await crear(await conSaldo(5));
      expect(r.estado).toBe(422);
      expect(r.cuerpo.error.codigo).toBe('SALDO_INSUFICIENTE');
      const ind = await crear(await conSaldo(), { modalidad: 'independiente' });
      expect(ind.estado).toBe(400);
      expect(ind.cuerpo.error.codigo).toBe('APUESTA_SOLO_COMPARTIDA');
    });

    it('al crear se retiene la del anfitrión; unirse exige aceptar el importe y saldo', async () => {
      const a = await conSaldo();
      const id = (await crear(a)).cuerpo.id;
      expect(await saldo(a)).toBe(90);
      const b = await conSaldo();
      expect((await unirse(id, b)).cuerpo.error.codigo).toBe('APUESTA_NO_ACEPTADA');
      expect((await unirse(id, b, 5)).cuerpo.error.codigo).toBe('APUESTA_NO_ACEPTADA');
      const pobre = await conSaldo(3);
      const sin = await unirse(id, pobre, 10);
      expect(sin.estado).toBe(422);
      expect((await unirse(id, b, 10)).estado).toBe(200);
      expect(await saldo(b)).toBe(90);
      expect((await peticion(srv.url, `/api/partidas/${id}`, { cookie: a.cookie })).cuerpo.bote).toBe(20);
    });

    it('salir, expulsar y «un solo humano al empezar» devuelven; salir y volver retiene de nuevo', async () => {
      const a = await conSaldo();
      const id = (await crear(a)).cuerpo.id;
      const [b, c] = [await conSaldo(), await conSaldo()];
      await unirse(id, b, 10);
      await peticion(srv.url, `/api/partidas/${id}/salir`, { metodo: 'POST', cookie: b.cookie });
      expect(await saldo(b)).toBe(100);
      await unirse(id, b, 10);
      expect(await saldo(b)).toBe(90);
      await unirse(id, c, 10);
      const pc = (await srv.gestor.obtenerOError(id)).participanteDeUsuario(c.id)!.id;
      await peticion(srv.url, `/api/partidas/${id}/expulsar`, { cookie: a.cookie, cuerpo: { participanteId: pc } });
      expect(await saldo(c)).toBe(100);
      // Salir y expulsar borran la plaza: se cuenta por las cuentas.
      const r = await bd.db.execute<{ motivo: string; total: number }>(sql`
        select motivo, sum(abs(importe))::int as total from movimientos_fragmentos
        where usuario_id in (${a.id}, ${b.id}, ${c.id}) and motivo in ('apuesta_retenida', 'apuesta_devuelta') group by motivo`);
      expect(Object.fromEntries(r.rows.map((f) => [f.motivo, f.total]))).toEqual({ apuesta_retenida: 40, apuesta_devuelta: 20 });
      // Un solo humano al empezar: se le devuelve.
      const solo = await conSaldo();
      const otra = (await crear(solo)).cuerpo.id;
      await peticion(srv.url, `/api/partidas/${otra}/iniciar`, { metodo: 'POST', cookie: solo.cookie });
      expect(await saldo(solo)).toBe(100);
      expect(await libro(otra)).toEqual({ retenidas: 10, devueltas: 10, bote: 0 });
    });
  });

  describe('invariante (T061, SC-007)', () => {
    it('cancelada y cerrada por un administrador: todo se devuelve', async () => {
      const a = await conSaldo();
      const b = await conSaldo();
      const id = (await crear(a)).cuerpo.id;
      await unirse(id, b, 10);
      await peticion(srv.url, `/api/partidas/${id}/salir`, { metodo: 'POST', cookie: a.cookie });
      expect(await libro(id)).toEqual({ retenidas: 20, devueltas: 20, bote: 0 });
      const otra = (await crear(a)).cuerpo.id;
      await unirse(otra, b, 10);
      await peticion(srv.url, `/api/partidas/${otra}/iniciar`, { metodo: 'POST', cookie: a.cookie });
      await srv.gestor.cerrarPorAdmin(otra, null, async () => undefined);
      expect(await libro(otra)).toEqual({ retenidas: 20, devueltas: 20, bote: 0 });
      expect([await saldo(a), await saldo(b)]).toEqual([100, 100]);
    });

    it('torneo terminado con un humano que pasa a la IA: el bote va al otro, sin pagarse dos veces', { timeout: 300_000 }, async () => {
      const a = await conSaldo();
      const b = await conSaldo();
      const id = (await crear(a, { modo: 'playoff', plazasHumanas: 2, plazoJornadaMin: 5 })).cuerpo.id;
      await unirse(id, b, 10);
      await peticion(srv.url, `/api/partidas/${id}/iniciar`, { metodo: 'POST', cookie: a.cookie });
      await esperarEstado(srv, id, a, 'en_torneo');
      const ws = await ClienteWs.conectar(srv.urlWs, id, a.cookie);
      const parar = seguirSiempre(ws);
      // B no juega nunca; A abre su partido en cada jornada y, solo, pide la siguiente.
      for (let i = 0; i < 60 && !(await torneo(srv, id, a)).campeon; i++) {
        const t = await torneo(srv, id, a);
        const abierta = t.jornadas.find((j: { estado: string }) => j.estado === 'abierta');
        const c = await srv.gestor.obtenerOError(id);
        const pa = c.participanteDeUsuario(a.id)?.id;
        const mio = abierta?.partidos.find((p: { local: { id: string } | null; visitante: { id: string } | null; estado: string }) => p.estado === 'programado' && (p.local?.id === pa || p.visitante?.id === pa));
        if (mio) await peticion(srv.url, `/api/partidos/${mio.partidoId}/abrir`, { metodo: 'POST', cookie: a.cookie, cuerpo: { modalidad: 'rapida' } });
        else if (!abierta && t.siguienteJornada === 'manual') await peticion(srv.url, `/api/partidas/${id}/siguiente-jornada`, { metodo: 'POST', cookie: a.cookie });
        // Si los dos caen en semifinales, nadie abre la final: A simula el resto (FR-041a).
        else if (t.puedeSimularResto) await peticion(srv.url, `/api/partidas/${id}/simular-resto`, { metodo: 'POST', cookie: a.cookie });
        srv.reloj.avanzar(5 * MIN + 1000);
        await espera(300);
      }
      parar();
      await ws.cerrar();
      // El campeón se ve antes de `terminada`: terminarTorneo paga bote y recompensas primero (T142).
      await esperarEstado(srv, id, a, 'terminada');
      const c = await srv.gestor.obtenerOError(id);
      expect(c.partida.estado).toBe('terminada');
      const recompensas = (await bd.db.execute<{ total: number }>(sql`select coalesce(sum(fragmentos), 0)::int as total from recompensas_torneo where partida_id = ${id}::uuid`)).rows[0]!.total;
      const l = await libro(id);
      expect(l.retenidas).toBe(l.devueltas + l.bote);
      expect((await saldo(a)) + (await saldo(b))).toBe(200 + recompensas);
      // Repetir el reparto (reinicio a mitad de terminarTorneo) no paga otra vez.
      await repartirBoteTorneo(c);
      expect(await libro(id)).toEqual(l);
    });
  });
});
