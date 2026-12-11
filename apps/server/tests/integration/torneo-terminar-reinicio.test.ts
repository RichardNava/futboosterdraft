/**
 * Fin del torneo interrumpido (auditoría del 2026-12-09): si el pago del bote o de las recompensas falla o el servidor
 * cae a medias, la partida sigue `en_torneo` con campeón y, al rehidratar, se termina y se paga.
 */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { terminarTorneo } from '../../src/actores/torneo';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { partidaTrasDraft } from '../helpers/partidas';

describe('fin del torneo interrumpido', () => {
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

  const estado = async (id: string) => (await bd.db.execute<{ estado: string }>(sql`select estado from partidas where id = ${id}::uuid`)).rows[0]!.estado;

  it('un pago fallido no deja la partida terminada y al rehidratar se paga', async () => {
    const { anfitrion, partida } = await partidaTrasDraft(srv);
    const c = await srv.gestor.obtenerOError(partida.id);
    const campeon = c.participanteDeUsuario(anfitrion.id)!.id;
    const economia = c.servicios.economia;
    const pagar = economia.pagarRecompensasTorneo.bind(economia);
    economia.pagarRecompensasTorneo = () => Promise.reject(new Error('caída a mitad del pago'));
    await expect(
      c.ejecutar(async (ctx) => {
        c.torneo = { ...c.torneo!, campeon };
        await c.servicios.repoTorneo.guardar(c.id, c.torneo);
        await terminarTorneo(c, ctx, srv.gestor.depsTorneo!);
      }),
    ).rejects.toThrow('caída a mitad del pago');
    economia.pagarRecompensasTorneo = pagar;
    expect(await estado(partida.id)).toBe('en_torneo');

    const reloj = srv.reloj.ahora();
    await srv.cerrar();
    srv = await iniciarServidorPruebas(bd, reloj);
    // En una liga el puesto sale de la clasificación: basta con ver que el pago se repite para esta partida.
    const nueva = srv.gestor.servicios.economia;
    const pagadas: string[] = [];
    const pagarNueva = nueva.pagarRecompensasTorneo.bind(nueva);
    nueva.pagarRecompensasTorneo = (id, entrada) => (pagadas.push(id), pagarNueva(id, entrada));
    await srv.gestor.rehidratar();
    expect(pagadas).toEqual([partida.id]);
    expect(await estado(partida.id)).toBe('terminada');
  });
});
