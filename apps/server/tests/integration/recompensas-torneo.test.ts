/**
 * Recompensas por torneo en el servidor (spec 019, T016, T017; FR-020 a FR-026, R7): pago a todos los humanos según la
 * tabla, idempotencia, tope diario en ventana móvil de 24 h, rival repetido degradado y lo que no cuenta para el tope.
 */
import { randomUUID } from 'node:crypto';
import type { ParticipanteRecompensa } from '@fbd/domain';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { saldoYSuma } from '../helpers/economia';
import { crearRegistrado, peticion, type UsuarioPrueba } from '../helpers/usuarios';

const DIA = 24 * 3600_000;

describe('recompensas por torneo (spec 019)', () => {
  let bd: BdPruebas;
  let srv: ServidorPruebas;
  let a: UsuarioPrueba;
  let b: UsuarioPrueba;
  let c: UsuarioPrueba;

  beforeAll(async () => {
    bd = await iniciarBdPruebas();
  });
  beforeEach(async () => {
    await srv?.cerrar();
    await bd.limpiar();
    srv = await iniciarServidorPruebas(bd);
    [a, b, c] = [await crearRegistrado(srv.url), await crearRegistrado(srv.url), await crearRegistrado(srv.url)];
  });
  afterAll(async () => {
    await srv?.cerrar();
    await bd?.detener();
  });

  const economia = () => srv.gestor.servicios.economia;

  async function partida(): Promise<string> {
    const id = randomUUID();
    await bd.db.execute(sql`insert into partidas (id, anfitrion_id, modo, num_participantes, plazas_humanas, tiempos, semilla, estado)
      values (${id}::uuid, ${a.id}, 'playoff', 4, 3, '{"busquedaS":180,"turnoDraftS":45,"descansoS":120}'::jsonb, 's', 'terminada')`);
    await bd.db.execute(sql`insert into participantes (partida_id, tipo, usuario_id, nombre_equipo) values (${id}::uuid, 'humano', ${a.id}, 'Equipo A')`);
    return id;
  }

  /** Playoff de 4: A campeón, B subcampeón, C abandonó (lo dirige un NPC intermedio), un NPC amateur. */
  const torneo = (): { participantes: ParticipanteRecompensa[]; cuentas: Map<string, string> } => ({
    participantes: [
      { id: 'pa', puesto: 'campeon', rival: 'humano', cobra: true },
      { id: 'pb', puesto: 'subcampeon', rival: 'humano', cobra: true },
      { id: 'pc', puesto: 'semifinal', rival: 'intermedio', cobra: false },
      { id: 'pn', puesto: 'semifinal', rival: 'amateur', cobra: false },
    ],
    cuentas: new Map([
      ['pa', a.id],
      ['pb', b.id],
      ['pc', c.id],
    ]),
  });

  const saldo = async (u: UsuarioPrueba) => (await saldoYSuma(bd.db, u.id)).saldo;

  it('paga a los dos humanos según la tabla, con su desglose y la versión; el que abandonó no cobra (FR-024)', async () => {
    const id = await partida();
    await economia().pagarRecompensasTorneo(id, torneo());
    // A: 10 + humano 4 + intermedio 1 + amateur 0 = 15. B: 50 % de 15 = 7.
    expect(await saldo(a)).toBe(15);
    expect(await saldo(b)).toBe(7);
    expect(await saldo(c)).toBe(0);
    const filas = (await bd.db.execute<{ usuario_id: string; puesto: string; fragmentos: number; version_economia: number; rivales_humanos: string[] }>(
      sql`select usuario_id, puesto, fragmentos, version_economia, rivales_humanos from recompensas_torneo where partida_id = ${id}::uuid order by fragmentos desc`,
    )).rows;
    expect(filas).toEqual([
      { usuario_id: a.id, puesto: 'campeon', fragmentos: 15, version_economia: 1, rivales_humanos: [b.id] },
      { usuario_id: b.id, puesto: 'subcampeon', fragmentos: 7, version_economia: 1, rivales_humanos: [a.id] },
    ]);
    const r = await peticion(srv.url, `/api/partidas/${id}/recompensa`, { cookie: a.cookie });
    expect(r.estado).toBe(200);
    expect(r.cuerpo).toMatchObject({ fragmentos: 15, puesto: 'campeon', base: 10, porcentaje: null, topes: { torneo: false, diario: false }, bote: 0 });
    expect(r.cuerpo.porRival.humano).toEqual({ cuantos: 1, valor: 4 });
    // Quien no participa no la ve.
    expect((await peticion(srv.url, `/api/partidas/${id}/recompensa`, { cookie: c.cookie })).estado).toBe(403);
  });

  it('repetir el pago (doble comando o reinicio) paga una sola vez (FR-026)', async () => {
    const id = await partida();
    await Promise.all([economia().pagarRecompensasTorneo(id, torneo()), economia().pagarRecompensasTorneo(id, torneo())]);
    await economia().pagarRecompensasTorneo(id, torneo());
    expect(await saldoYSuma(bd.db, a.id)).toEqual({ saldo: 15, suma: 15 });
    expect(await saldo(b)).toBe(7);
  });

  it('tope diario de 300 en ventana móvil de 24 h, con el desglose marcado (T017)', async () => {
    // 290 cobrados hace 1 h en otros torneos.
    for (let i = 0; i < 2; i++) {
      const previa = await partida();
      await bd.db.execute(sql`insert into recompensas_torneo (partida_id, usuario_id, puesto, fragmentos, desglose, version_economia, creada_en)
        values (${previa}::uuid, ${a.id}, 'campeon', 145, '{}'::jsonb, 1, ${new Date(srv.reloj.ahora() - 3600_000)})`);
    }
    const id = await partida();
    await economia().pagarRecompensasTorneo(id, torneo());
    expect(await saldo(a)).toBe(10);
    const [fila] = (await bd.db.execute<{ fragmentos: number; tope: boolean }>(
      sql`select fragmentos, (desglose->>'topeDiario')::boolean as tope from recompensas_torneo where partida_id = ${id}::uuid and usuario_id = ${a.id}`,
    )).rows;
    expect(fila).toEqual({ fragmentos: 10, tope: true });
    // Pasado el día, la ventana baja del tope y vuelve a cobrar entero.
    srv.reloj.avanzar(DIA);
    const otra = await partida();
    await economia().pagarRecompensasTorneo(otra, torneo());
    expect(await saldo(a)).toBe(25);
  });

  it('el 4.º torneo en 24 h contra la misma cuenta la cuenta como NPC avanzado (FR-025)', async () => {
    for (let i = 0; i < 3; i++) await economia().pagarRecompensasTorneo(await partida(), torneo());
    expect(await saldo(a)).toBe(45);
    const cuarta = await partida();
    await economia().pagarRecompensasTorneo(cuarta, torneo());
    // 10 + avanzado 2 + intermedio 1 + amateur 0 = 13; B ya no cuenta como humano para A.
    expect(await saldo(a)).toBe(58);
    const [fila] = (await bd.db.execute<{ rivales: string[] }>(sql`select rivales_humanos as rivales from recompensas_torneo where partida_id = ${cuarta}::uuid and usuario_id = ${a.id}`)).rows;
    expect(fila!.rivales).toEqual([]);
  });

  it('las apuestas y el saldo de pruebas no cuentan para el tope (correcciones 3 y 4)', async () => {
    await economia().recompensarTorneo(a.id, randomUUID(), 300);
    await bd.db.execute(sql`insert into movimientos_fragmentos (usuario_id, importe, motivo, referencia) values (${a.id}, 50, 'bote', ${randomUUID()})`);
    const id = await partida();
    await economia().pagarRecompensasTorneo(id, torneo());
    expect(await saldo(a)).toBe(315);
  });
});
