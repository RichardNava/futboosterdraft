/**
 * Regla del anfitrión (spec 019, T029; FR-008, SC-004, R5): quien se une sin la expansión ni el pase juega con el pool y el
 * nivel de rareza del anfitrión, y su colección y su saldo no cambian.
 */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { ClienteWs } from '../helpers/clienteWs';
import { darCartas, montarColeccionPago, saldoYSuma } from '../helpers/economia';
import { esperarEstado } from '../helpers/partidas';
import { crearRegistrado, peticion } from '../helpers/usuarios';

describe('regla del anfitrión (spec 019)', () => {
  let bd: BdPruebas;
  let srv: ServidorPruebas;
  let pago: number[];

  beforeAll(async () => {
    bd = await iniciarBdPruebas();
    pago = (await montarColeccionPago(bd.db, { id: 'expansion-019', primerId: 90_000, nuevas: 48 })).ids;
    srv = await iniciarServidorPruebas(bd);
  });
  afterAll(async () => {
    await srv?.cerrar();
    await bd?.detener();
  });

  it('el invitado ve cartas de la expansión del anfitrión sin que cambien su colección ni su saldo (SC-004)', { timeout: 120_000 }, async () => {
    const a = await crearRegistrado(srv.url);
    const b = await crearRegistrado(srv.url);
    await peticion(srv.url, '/api/coleccion', { cookie: a.cookie });
    await peticion(srv.url, '/api/coleccion', { cookie: b.cookie });
    await darCartas(bd.db, a.id, pago, 'coleccion');
    const cartasB = async () => (await bd.db.execute<{ n: number }>(sql`select count(*)::int as n from cartas_usuario where usuario_id = ${b.id}`)).rows[0]!.n;
    const antes = { cartas: await cartasB(), saldo: await saldoYSuma(bd.db, b.id) };
    const r = await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 2, modalidad: 'compartida', nivelRareza: 'moderado' } });
    const id = r.cuerpo.id;
    await peticion(srv.url, `/api/partidas/${id}/unirse`, { metodo: 'POST', cookie: b.cookie });
    const wb = await ClienteWs.conectar(srv.urlWs, id, b.cookie);
    await peticion(srv.url, `/api/partidas/${id}/iniciar`, { metodo: 'POST', cookie: a.cookie });
    await esperarEstado(srv, id, a, 'en_torneo');
    const vistas = wb.recibidos.filter((m) => m.t === 'draft.turno').flatMap((m) => (m.sobre as { cartas: { id: number }[] }).cartas.map((x) => x.id));
    const dePago = new Set(pago);
    expect(vistas.some((x) => dePago.has(x))).toBe(true);
    expect(await cartasB()).toBe(antes.cartas);
    expect(await saldoYSuma(bd.db, b.id)).toEqual(antes.saldo);
    await wb.cerrar();
  });
});
