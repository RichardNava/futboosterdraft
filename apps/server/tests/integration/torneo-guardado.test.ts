/**
 * Guardado del torneo con bajas y amarillas en una sola sentencia (spec 019, T140): lo guardado se vuelve a cargar igual,
 * las bajas y amarillas que desaparecen se borran y las que cambian se actualizan.
 */
import type { EstadoTorneo } from '@fbd/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { partidaTrasDraft } from '../helpers/partidas';

describe('guardado del torneo (T140)', () => {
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

  it('guarda bajas y amarillas, borra las que desaparecen y actualiza las que cambian', async () => {
    const { partida } = await partidaTrasDraft(srv, { invitado: true });
    const c = await srv.gestor.obtenerOError(partida.id);
    const repo = c.servicios.repoTorneo;
    const [a, b] = c.participantes.map((p) => p.id) as [string, string];
    const base = (await repo.cargar(partida.id))!;
    const con = (bajas: EstadoTorneo['bajas']): EstadoTorneo => ({ ...base, bajas });

    const primero = con({
      bajas: [
        { participanteId: a, jugadorId: 1, motivo: 'lesion', gravedad: 'media', partidoOrigenId: 'p1', partidosRestantes: 2 },
        { participanteId: b, jugadorId: 2, motivo: 'roja', gravedad: null, partidoOrigenId: 'p1', partidosRestantes: 1 },
      ],
      amarillas: { [`${a}|3`]: 1, [`${b}|4`]: 2 },
    });
    await repo.guardar(partida.id, primero);
    expect((await repo.cargar(partida.id))!.bajas).toEqual(primero.bajas);

    // Se cumple la roja, baja un partido la lesión, la amarilla de b desaparece y a suma otra.
    const segundo = con({
      bajas: [{ participanteId: a, jugadorId: 1, motivo: 'lesion', gravedad: 'media', partidoOrigenId: 'p1', partidosRestantes: 1 }],
      amarillas: { [`${a}|3`]: 2, [`${b}|4`]: 0 },
    });
    await repo.guardar(partida.id, segundo);
    expect((await repo.cargar(partida.id))!.bajas).toEqual({ bajas: segundo.bajas.bajas, amarillas: { [`${a}|3`]: 2 } });

    // Sin bajas ni amarillas, no queda nada.
    await repo.guardar(partida.id, con({ bajas: [], amarillas: {} }));
    expect((await repo.cargar(partida.id))!.bajas).toEqual({ bajas: [], amarillas: {} });
  });
});
