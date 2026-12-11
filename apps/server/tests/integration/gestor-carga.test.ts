/**
 * Carga de controladores (spec 019, carga independiente): dos peticiones a la vez sobre una partida que no está en
 * memoria comparten la carga. Antes cada una construía su controlador y uno quedaba huérfano: al arrancar la copia del
 * anfitrión, su jornada se abría en el huérfano y «abrir» respondía JORNADA_NO_ABIERTA.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { crearRegistrado, peticion } from '../helpers/usuarios';

describe('GestorPartidas.obtener', () => {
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

  it('dos cargas simultáneas devuelven el mismo controlador y queda registrado ese', async () => {
    const a = await crearRegistrado(srv.url);
    const r = await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'liga', numParticipantes: 4, plazasHumanas: 1 } });
    expect(r.estado).toBe(201);
    const id: string = r.cuerpo.id;
    // Fuera de memoria, como una copia recién creada.
    (srv.gestor as unknown as { controladores: Map<string, unknown> }).controladores.delete(id);
    const [x, y] = await Promise.all([srv.gestor.obtenerOError(id), srv.gestor.obtenerOError(id)]);
    expect(x).toBe(y);
    expect(await srv.gestor.obtenerOError(id)).toBe(x);
  });
});
