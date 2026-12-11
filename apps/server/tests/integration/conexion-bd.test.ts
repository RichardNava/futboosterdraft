/**
 * Una conexión inactiva cortada por PostgreSQL (código 57P01, como al reiniciarlo o pararlo) no tumba el proceso:
 * el pool la descarta y sigue atendiendo consultas.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';

describe('pool de PostgreSQL', () => {
  let bd: BdPruebas;

  beforeAll(async () => {
    bd = await iniciarBdPruebas();
  });
  afterAll(async () => {
    await bd?.detener();
  });

  it('sobrevive a que PostgreSQL corte una conexión inactiva', async () => {
    const inactivo = await bd.pool.connect();
    const verdugo = await bd.pool.connect();
    const pid = (await inactivo.query<{ pid: number }>('select pg_backend_pid() as pid')).rows[0]!.pid;
    inactivo.release();
    await verdugo.query('select pg_terminate_backend($1)', [pid]);
    verdugo.release();
    await new Promise((r) => setTimeout(r, 200)); // que llegue el FATAL al cliente inactivo
    expect((await bd.pool.query<{ uno: number }>('select 1 as uno')).rows[0]!.uno).toBe(1);
  });
});
