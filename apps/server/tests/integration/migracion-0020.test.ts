/**
 * Migración 0020 (spec 019, T003): las partidas en curso quedan compartidas, sin apuesta y con el plazo en minutos; los
 * checks nuevos rechazan apuesta en la independiente y Ruleta sin tipo; los índices de las apuestas no repiten.
 */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bdHasta, type BdParcial } from '../helpers/migraciones';

const TIEMPOS = sql`'{"busquedaS":180,"turnoDraftS":45,"descansoS":120}'::jsonb`;

describe('migración 0020', () => {
  let bd: BdParcial;
  const ejecutar = (q: ReturnType<typeof sql>) => bd.db.execute(q);
  const partida = (id: string, extra = sql``) =>
    ejecutar(sql`insert into partidas (id, anfitrion_id, modo, num_participantes, plazas_humanas, tiempos, semilla ${extra})
      values (${id}::uuid, 'previa', 'liga', 4, 2, ${TIEMPOS}, 's')`);

  beforeAll(async () => {
    bd = await bdHasta('0019_spec017_cumplimiento');
    await ejecutar(sql`insert into usuarios (id, apodo, email) values ('previa', 'previa', 'previa@pruebas.test')`);
    await ejecutar(sql`insert into partidas (id, anfitrion_id, modo, num_participantes, plazas_humanas, plazo_jornada_horas, tiempos, semilla, estado)
      values ('00000000-0000-0000-0000-000000000001', 'previa', 'liga', 4, 2, 48, ${TIEMPOS}, 's', 'en_torneo')`);
    await bd.completar();
  });
  afterAll(() => bd.detener());

  it('una partida en curso queda compartida, sin apuesta y con el plazo en minutos', async () => {
    const { rows } = await ejecutar(
      sql`select modalidad, apuesta, plazo_jornada_min, publica, tipo_ruleta from partidas where id = '00000000-0000-0000-0000-000000000001'`,
    );
    expect(rows[0]).toEqual({ modalidad: 'compartida', apuesta: 0, plazo_jornada_min: 2880, publica: false, tipo_ruleta: null });
  });

  it('rechaza apuesta en la independiente y fuera de 0..20', async () => {
    await expect(
      ejecutar(sql`insert into partidas (anfitrion_id, modo, num_participantes, plazas_humanas, tiempos, semilla, modalidad, apuesta)
        values ('previa', 'liga', 4, 2, ${TIEMPOS}, 's', 'independiente', 5)`),
    ).rejects.toThrow();
    await expect(
      ejecutar(sql`insert into partidas (anfitrion_id, modo, num_participantes, plazas_humanas, tiempos, semilla, apuesta)
        values ('previa', 'liga', 4, 2, ${TIEMPOS}, 's', 21)`),
    ).rejects.toThrow();
    await ejecutar(sql`insert into partidas (anfitrion_id, modo, num_participantes, plazas_humanas, tiempos, semilla, apuesta)
      values ('previa', 'liga', 4, 2, ${TIEMPOS}, 's', 20)`);
  });

  it('Ruleta: 4 participantes y tipo obligatorio', async () => {
    const ruleta = (n: number, tipo: string | null) =>
      ejecutar(sql`insert into partidas (anfitrion_id, modo, num_participantes, plazas_humanas, tiempos, semilla, tipo_ruleta)
        values ('previa', 'ruleta', ${n}, 1, ${TIEMPOS}, 's', ${tipo})`);
    await expect(ruleta(4, null)).rejects.toThrow();
    await expect(ruleta(8, 'comun')).rejects.toThrow();
    await ruleta(4, 'individual');
    await partida('00000000-0000-0000-0000-000000000002');
    await ejecutar(sql`update partidas set estado = 'en_copias' where id = '00000000-0000-0000-0000-000000000002'`);
  });

  it('las apuestas y el bote no se repiten con la misma referencia', async () => {
    const mov = (motivo: string, ref: string) =>
      ejecutar(sql`insert into movimientos_fragmentos (usuario_id, importe, motivo, referencia) values ('previa', ${motivo === 'apuesta_retenida' ? -5 : 5}, ${motivo}, ${ref})`);
    for (const motivo of ['apuesta_retenida', 'apuesta_devuelta', 'bote']) {
      await mov(motivo, 'r1');
      await expect(mov(motivo, 'r1')).rejects.toThrow();
    }
    await ejecutar(sql`insert into avisos (usuario_id, tipo, texto, creado_en) values ('previa', 'expulsado', 'aviso', now())`);
  });

  it('expulsiones y recompensas por partida y cuenta', async () => {
    const id = '00000000-0000-0000-0000-000000000001';
    await ejecutar(sql`insert into expulsiones (partida_id, usuario_id, por_usuario_id) values (${id}::uuid, 'previa', 'previa')`);
    await expect(ejecutar(sql`insert into expulsiones (partida_id, usuario_id, por_usuario_id) values (${id}::uuid, 'previa', 'previa')`)).rejects.toThrow();
    const recompensa = () =>
      ejecutar(sql`insert into recompensas_torneo (partida_id, usuario_id, puesto, fragmentos, desglose, version_economia)
        values (${id}::uuid, 'previa', 'campeon', 13, '{}'::jsonb, 1)`);
    await recompensa();
    await expect(recompensa()).rejects.toThrow();
  });
});
