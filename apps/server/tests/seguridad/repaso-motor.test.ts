/**
 * Ataques de la tercera pasada de la auditoría, sobre lo integrado por la spec 018 (spec 017, T112 a T116, FR-007):
 * decisiones y tácticas que llegan del cliente y cierre único de las partidas al desplegar el motor 9.0.0.
 */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cerrarPartidasMotor9, MARCA_CIERRE_MOTOR_9 } from '../../src/actores/cierreMotor9';
import { ACTOR_CONSOLA } from '../../src/admin/registro';
import { cambiarAjuste } from '../../src/admin/servicio';
import type { RelojFalso } from '../../src/programador/reloj';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { ClienteWs, crearInvitado, crearRegistrado, iniciarServidorAtaque, peticion, type ServidorAtaque, type UsuarioPrueba } from './ayudas';

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const TACTICA = { sistemaDefensivo: 'individual', alturaBloque: 'presion_alta', lineaAdelantada: true, estiloConBalon: 'bandas', juegoVertical: true };

describe('tercera pasada: lo integrado por la spec 018', () => {
  let bd: BdPruebas;
  let s: ServidorAtaque;
  const reloj = () => (s as unknown as { reloj: RelojFalso }).reloj;
  const filas = async <T extends Record<string, unknown>>(q: ReturnType<typeof sql>) => (await bd.db.execute<T>(q)).rows;

  /** Liga de 4 de un invitado hasta la preparación del primer partido; con `modalidad`, también lo abre. */
  async function empezar(modalidad?: 'rapida' | '2d') {
    const u: UsuarioPrueba = await crearInvitado(s.url);
    const partidaId: string = (await peticion(s.url, '/api/partidas', { cookie: u.cookie, cuerpo: { modo: 'liga', numParticipantes: 4 } })).cuerpo.id;
    const ws = await ClienteWs.conectar(s.urlWs, partidaId, u.cookie);
    await peticion(s.url, `/api/partidas/${partidaId}/iniciar`, { metodo: 'POST', cookie: u.cookie });
    for (let i = 0; i < 30 && !ws.recibidos.some((m) => m.t === 'preparacion.inicio'); i++) {
      reloj().avanzar(46_000);
      await espera(60);
    }
    const { partidoId } = await ws.esperar('preparacion.inicio');
    if (modalidad) {
      const desde = ws.recibidos.length;
      await peticion(s.url, `/api/partidos/${partidoId}/abrir`, { metodo: 'POST', cookie: u.cookie, cuerpo: { modalidad } });
      await ws.esperar('partido.inicio', { desde });
    }
    return { u, ws, partidaId, partidoId: partidoId as string };
  }

  /** Envía un mensaje con `requestId` y devuelve su `ack` o el `error` que llegue antes. */
  async function respuesta(ws: ClienteWs, mensaje: { t: string } & Record<string, unknown>) {
    const desde = ws.recibidos.length;
    const requestId = ws.enviar(mensaje);
    for (let i = 0; i < 100; i++) {
      const m = ws.recibidos.slice(desde).find((x) => (x.t === 'ack' && x.requestId === requestId) || x.t === 'error');
      if (m) return m;
      await espera(30);
    }
    throw new Error(`Sin respuesta: ${JSON.stringify(ws.recibidos.slice(desde).map((m) => m.t))}`);
  }

  beforeAll(async () => {
    bd = await iniciarBdPruebas();
    s = await iniciarServidorAtaque(bd, { limitesReales: true });
  });
  beforeEach(() => bd.limpiar());
  afterAll(async () => {
    await s?.cerrar();
    await bd?.detener();
  });

  it('SEG-044: acumular cambios de táctica en un partido 2D en pausa hasta bloquear el servidor', async () => {
    const { ws, partidaId, partidoId } = await empezar('2d');
    // Sin informes de reproducción, el partido no avanza y las decisiones esperan a la siguiente interrupción.
    const lote = { t: 'partido.decisiones', partidoId, decisiones: Array.from({ length: 20 }, () => ({ tipo: 'tactica', datos: { tactica: TACTICA } })) };
    const respuestas = [];
    // 12 mensajes (240 decisiones) caben en la ráfaga del límite real del WebSocket (40).
    for (let i = 0; i < 12; i++) respuestas.push(await respuesta(ws, lote));
    expect(respuestas.every((r) => r.t === 'ack')).toBe(true);
    expect(respuestas.some((r) => r.ok === false && r.error.codigo === 'DEMASIADAS_DECISIONES')).toBe(true);
    const c = await s.gestor.obtenerOError(partidaId);
    expect(c.partidosEnCurso.get(partidoId)!.motor.decisionesPendientes.length).toBeLessThanOrEqual(100);
    await ws.cerrar();
  });

  it('SEG-045: enviar decisiones mal formadas para provocar errores internos', async () => {
    const { ws, partidoId } = await empezar('2d');
    const malas = [
      { tipo: 'tactica', datos: {} },
      { tipo: 'tactica', datos: { tactica: null } },
      { tipo: 'lanzadores', datos: {} },
      { tipo: 'lanzadores', datos: { lanzadores: { penaltis: 1, faltas: 1, corners: 1, tanda: 7 } } },
      { tipo: 'formacion', datos: { formacion: '4-4-2', asignacion: 'abc' } },
      { tipo: 'recolocacion', datos: {} },
      { tipo: 'sustitucion', datos: { sale: 'uno', entra: { id: 2 } } },
    ];
    for (const d of malas) {
      const r = await respuesta(ws, { t: 'partido.decisiones', partidoId, decisiones: [d] });
      expect(r, JSON.stringify(d)).toMatchObject({ t: 'ack', ok: false, error: { codigo: 'DECISION_INVALIDA', indice: 0 } });
    }
    // Una decisión bien formada sigue valiendo.
    expect(await respuesta(ws, { t: 'partido.decisiones', partidoId, decisiones: [{ tipo: 'tactica', datos: { tactica: TACTICA } }] })).toMatchObject({ t: 'ack', ok: true });
    await ws.cerrar();
  });

  it('SEG-000: cambiar o borrar la marca del cierre del motor 9.0.0 desde el panel o la consola', async () => {
    await cerrarPartidasMotor9(bd.db, reloj());
    const antes = await filas(sql`select valor, actualizado_en from ajustes where clave = ${MARCA_CIERRE_MOTOR_9}`);
    expect(antes).toHaveLength(1);
    const admin = await crearRegistrado(s.url);
    await bd.db.execute(sql`update usuarios set rol = 'administrador' where id = ${admin.id}`);
    for (const clave of [MARCA_CIERRE_MOTOR_9, '__proto__', 'constructor']) {
      const r = await peticion(s.url, `/api/admin/ajustes/${clave}`, { metodo: 'PUT', cookie: admin.cookie, cuerpo: { valor: 'libre', motivo: 'Prueba de la tercera pasada' } });
      expect(r.estado, clave).toBe(404);
      expect(r.cuerpo.error.codigo).toBe('AJUSTE_NO_ENCONTRADO');
    }
    // La consola (`pnpm ... ajuste`) usa la misma función y la misma lista de claves.
    expect(() => cambiarAjuste(bd.db, ACTOR_CONSOLA, MARCA_CIERRE_MOTOR_9, 'libre', null)).toThrow(expect.objectContaining({ codigo: 'AJUSTE_NO_ENCONTRADO' }));
    const lista = (await peticion(s.url, '/api/admin/ajustes', { cookie: admin.cookie })).cuerpo.ajustes as { clave: string }[];
    expect(lista.map((a) => a.clave)).not.toContain(MARCA_CIERRE_MOTOR_9);
    expect(await filas(sql`select valor, actualizado_en from ajustes where clave = ${MARCA_CIERRE_MOTOR_9}`)).toEqual(antes);
  });

  it('SEG-000: dos arranques a la vez devuelven el cobro del nivel de rareza dos veces', async () => {
    await bd.db.execute(sql`insert into usuarios (id, apodo, email) values ('ana', 'ana', 'ana@pruebas.test')`);
    await bd.db.execute(sql`insert into saldos_fragmentos (usuario_id, saldo) values ('ana', 0)`);
    await bd.db.execute(
      sql`insert into partidas (anfitrion_id, modo, num_participantes, plazas_humanas, tiempos, semilla, estado, nivel_rareza, cobro_rareza)
          values ('ana', 'liga', 4, 1, '{}'::jsonb, 's', 'en_draft', 'rico', 100)`,
    );
    const r = await Promise.all([cerrarPartidasMotor9(bd.db, reloj()), cerrarPartidasMotor9(bd.db, reloj())]);
    expect(r.filter((x) => x.ejecutado)).toHaveLength(1);
    expect((await filas<{ saldo: number }>(sql`select saldo from saldos_fragmentos where usuario_id = 'ana'`))[0]!.saldo).toBe(100);
    expect(await filas(sql`select 1 from movimientos_fragmentos where usuario_id = 'ana' and motivo = 'devolucion_nivel_rareza'`)).toHaveLength(1);
  });

  it('SEG-000: abrir o seguir un partido de una partida cerrada por el cierre del motor para jugarlo o cobrar premios', async () => {
    const { u, ws, partidaId, partidoId } = await empezar('rapida');
    await ws.cerrar();
    // Despliegue: se para el servidor, el cierre corre al arrancar y el servidor nuevo no rehidrata la partida.
    await s.cerrar();
    expect((await cerrarPartidasMotor9(bd.db, reloj())).partidosReiniciados).toBe(1);
    s = await iniciarServidorAtaque(bd, { limitesReales: true });

    const abrir = await peticion(s.url, `/api/partidos/${partidoId}/abrir`, { metodo: 'POST', cookie: u.cookie, cuerpo: { modalidad: 'rapida' } });
    expect(abrir.estado).not.toBe(200);
    expect(abrir.cuerpo.error.codigo).toBe('JORNADA_NO_ABIERTA');
    const ws2 = await ClienteWs.conectar(s.urlWs, partidaId, u.cookie).catch(() => null);
    if (ws2) {
      // El servidor atiende los mensajes cuando ha validado la conexión, que termina enviando `estado`.
      await ws2.esperar('estado');
      const r = await respuesta(ws2, { t: 'partido.decisiones', partidoId, decisiones: [{ tipo: 'tactica', datos: { tactica: TACTICA } }] });
      expect(r.ok === true).toBe(false);
      await ws2.cerrar();
    }
    expect((await filas<{ estado: string }>(sql`select estado from partidas where id = ${partidaId}`))[0]!.estado).toBe('abandonada');
    expect((await filas<{ estado: string }>(sql`select estado from partidos where id = ${partidoId}`))[0]!.estado).toBe('programado');
    expect(await filas(sql`select 1 from movimientos_fragmentos where usuario_id = ${u.id}`)).toHaveLength(0);
    expect(await filas(sql`select 1 from avisos where usuario_id = ${u.id} and tipo = 'torneo_terminado'`)).toHaveLength(0);
  });
});
