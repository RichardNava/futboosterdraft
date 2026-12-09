/**
 * Modo Ruleta en el servidor (spec 019, T076; FR-060 a FR-072, R16).
 */
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { iniciarServidorPruebas, type ServidorPruebas } from '../helpers/app';
import { iniciarBdPruebas, type BdPruebas } from '../helpers/bd';
import { ClienteWs } from '../helpers/clienteWs';
import { espera } from '../helpers/torneo';
import { darModo } from '../helpers/economia';
import { crearRegistrado as registrar, peticion } from '../helpers/usuarios';

describe('Modo Ruleta (spec 019)', () => {
  let bd: BdPruebas;
  let srv: ServidorPruebas;
  /** Spec 019, ronda 4: la Ruleta se compra aparte; aquí cada cuenta la tiene. */
  const crearRegistrado = async (url: string) => {
    const u = await registrar(url);
    await darModo(bd.db, u.id);
    return u;
  };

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

  it('crear: 4 participantes y el tipo de ruleta obligatorio', async () => {
    const a = await crearRegistrado(srv.url);
    const sin = await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'ruleta', numParticipantes: 4, plazasHumanas: 1 } });
    expect(sin.estado).not.toBe(201);
    const ocho = await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'ruleta', numParticipantes: 8, plazasHumanas: 1, ruleta: { tipo: 'comun', formacion: '4-3-3', estadoForma: true } } });
    expect(ocho.estado).not.toBe(201);
    const ok = await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'ruleta', numParticipantes: 4, plazasHumanas: 1, ruleta: { tipo: 'individual', formacion: '4-4-2', estadoForma: false } } });
    expect(ok.estado).toBe(201);
    expect(ok.cuerpo).toMatchObject({ modo: 'ruleta', tipoRuleta: 'individual', duelos: { formacion: '4-4-2', estadoForma: false } });
  });

  it('11 rondas con validación, elección automática y reconexión; termina con 11 cartas y sigue por Duelos', { timeout: 180_000 }, async () => {
    const a = await crearRegistrado(srv.url);
    const r = await peticion(srv.url, '/api/partidas', { cookie: a.cookie, cuerpo: { modo: 'ruleta', numParticipantes: 4, plazasHumanas: 1, dificultad: 'normal', ruleta: { tipo: 'comun', formacion: '4-3-3', estadoForma: true } } });
    const id: string = r.cuerpo.id;
    const ws = await ClienteWs.conectar(srv.urlWs, id, a.cookie);
    await ws.esperar('estado');
    await peticion(srv.url, `/api/partidas/${id}/iniciar`, { metodo: 'POST', cookie: a.cookie });
    const tirada = await ws.esperar('ruleta.tirada');
    expect(tirada.ronda).toBe(1);
    const ofertas = tirada.ofertas as { id: number }[];
    expect(ofertas).toHaveLength(4);
    const huecos = tirada.huecosPosibles as Record<string, string[]>;
    const elegir = (jugadorId: number, hueco: string, ronda = 1) => ws.enviarYEsperarAck({ t: 'ruleta.elegir', ronda, jugadorId, hueco });
    expect(((await elegir(999_999, 'POR')).error as { codigo: string }).codigo).toBe('CARTA_NO_OFRECIDA');
    const carta = ofertas[0]!.id;
    const malo = huecos[String(carta)]!.includes('POR') ? 'DC' : 'POR';
    expect(((await elegir(carta, malo)).error as { codigo: string }).codigo).toBe('HUECO_INVALIDO');
    expect(((await elegir(carta, huecos[String(carta)]![0]!, 2)).error as { codigo: string }).codigo).toBe('RONDA_CERRADA');
    expect((await elegir(carta, huecos[String(carta)]![0]!)).ok).toBe(true);
    // Reconexión: la instantánea trae la Ruleta y la tirada en curso.
    const otra = await ClienteWs.conectar(srv.urlWs, id, a.cookie);
    const estado = await otra.esperar('estado');
    expect(estado.fase).toBe('ruleta');
    await otra.cerrar();
    // El resto, por elección automática al vencer cada ronda.
    for (let i = 0; i < 40; i++) {
      const p = (await peticion(srv.url, `/api/partidas/${id}`, { cookie: a.cookie })).cuerpo;
      if (p.estado === 'en_torneo') break;
      srv.reloj.avanzar(40_000);
      await espera(150);
    }
    expect(ws.recibidos.some((m) => m.t === 'ruleta.eleccion_auto')).toBe(true);
    expect(ws.recibidos.some((m) => m.t === 'ruleta.terminada')).toBe(true);
    const c = await srv.gestor.obtenerOError(id);
    expect(c.partida.estado).toBe('en_torneo');
    const plantillas = await srv.gestor.servicios.repoDraft.plantillas(c.participantes.map((p) => p.id));
    const todas = [...plantillas.values()];
    expect(todas).toHaveLength(4);
    for (const ids of todas) {
      expect(ids).toHaveLength(11);
      expect(ids.filter((x) => c.catalogo.jugador(x).demarcacion === 'POR')).toHaveLength(1);
    }
    expect(new Set(todas.flat()).size).toBe(44);
    const repetidas = (await bd.db.execute<{ n: number }>(sql`select count(*)::int as n from tiradas where partida_id = ${id}::uuid and eleccion is not null`)).rows[0]!.n;
    expect(repetidas).toBe(44);
    // Sigue por Duelos: los cruces de la primera ronda son de duelos.
    const tipos = (await bd.db.execute<{ tipo: string }>(sql`select distinct tipo from partidos where partida_id = ${id}::uuid`)).rows.map((f) => f.tipo);
    expect(tipos).toEqual(['duelos']);
    await ws.cerrar();
  });

  it('por turnos con 2 (ronda 5): se ve la tirada y la elección del otro, no se elige fuera de turno y acaba en una final', { timeout: 180_000 }, async () => {
    const a = await crearRegistrado(srv.url);
    const r = await peticion(srv.url, '/api/partidas', {
      cookie: a.cookie,
      cuerpo: { modo: 'ruleta', numParticipantes: 2, plazasHumanas: 1, ruleta: { tipo: 'comun', formacion: '4-3-3', estadoForma: true, turnos: true } },
    });
    expect(r.estado).toBe(201);
    expect(r.cuerpo.duelos).toMatchObject({ turnos: true });
    const id: string = r.cuerpo.id;
    const ws = await ClienteWs.conectar(srv.urlWs, id, a.cookie);
    await ws.esperar('estado');
    await peticion(srv.url, `/api/partidas/${id}/iniciar`, { metodo: 'POST', cookie: a.cookie });
    const estado = await ws.esperar('ruleta.estado');
    expect((estado.turnos as { orden: unknown[] }).orden).toHaveLength(2);

    // Hasta ver un turno del NPC en una ronda en la que aún no he elegido: su tirada llega a todos, marcada como ajena.
    let desde = 0;
    let ajena: Record<string, unknown> | null = null;
    const elegidas = new Set<number>();
    // El reloj avanza a pasos hasta que llega la tirada: el servidor programa la pausa del turno después del ack.
    const siguienteTirada = async () => {
      for (let i = 0; i < 60; i++) {
        const t = ws.recibidos.slice(desde).find((m) => m.t === 'ruleta.tirada');
        if (t) return t;
        srv.reloj.avanzar(1_000);
        await espera(100);
      }
      throw new Error('No llega la siguiente tirada');
    };
    for (let i = 0; i < 8 && !ajena; i++) {
      const t = await siguienteTirada();
      desde = ws.recibidos.indexOf(t) + 1;
      if (t.propia === false) {
        if (!elegidas.has(t.ronda as number)) ajena = t;
      } else {
        elegidas.add(t.ronda as number);
        // Ronda 6: la propia llega sin girar; girarla es idempotente.
        expect(t.girada).toBe(false);
        expect((await ws.enviarYEsperarAck({ t: 'ruleta.girar', ronda: t.ronda })).ok).toBe(true);
        expect((await ws.enviarYEsperarAck({ t: 'ruleta.girar', ronda: t.ronda })).ok).toBe(true);
        const ofertas = t.ofertas as { id: number }[];
        const huecos = t.huecosPosibles as Record<string, string[]>;
        expect((await ws.enviarYEsperarAck({ t: 'ruleta.elegir', ronda: t.ronda, jugadorId: ofertas[0]!.id, hueco: huecos[String(ofertas[0]!.id)]![0]! })).ok).toBe(true);
      }
    }
    expect(ajena).not.toBeNull();
    // La del NPC llega ya girada, y nadie más puede girarla.
    expect(ajena!.girada).toBe(true);
    const giroAjeno = await ws.enviarYEsperarAck({ t: 'ruleta.girar', ronda: ajena!.ronda });
    expect((giroAjeno.error as { codigo: string }).codigo).toBe('NO_ES_TU_TURNO');
    const ofertasAjenas = ajena!.ofertas as { id: number }[];
    const huecosAjenos = ajena!.huecosPosibles as Record<string, string[]>;
    const fuera = await ws.enviarYEsperarAck({ t: 'ruleta.elegir', ronda: ajena!.ronda, jugadorId: ofertasAjenas[0]!.id, hueco: huecosAjenos[String(ofertasAjenas[0]!.id)]![0]! });
    expect((fuera.error as { codigo: string }).codigo).toBe('NO_ES_TU_TURNO');
    // El NPC elige tras dar tiempo a ver su giro, y su elección llega a todos.
    srv.reloj.avanzar(11_000);
    const eleccion = await ws.esperar('ruleta.eleccion', { desde });
    expect((eleccion.participante as { id: string }).id).toBe((ajena!.participante as { id: string }).id);
    expect(eleccion.origen).toBe('npc');

    // El resto, por turnos que vencen solos.
    for (let i = 0; i < 120; i++) {
      const p = (await peticion(srv.url, `/api/partidas/${id}`, { cookie: a.cookie })).cuerpo;
      if (p.estado === 'en_torneo') break;
      srv.reloj.avanzar(40_000);
      await espera(100);
    }
    const c = await srv.gestor.obtenerOError(id);
    expect(c.partida.estado).toBe('en_torneo');
    expect(ws.recibidos.filter((m) => m.t === 'ruleta.eleccion')).toHaveLength(22);
    const partidos = (await bd.db.execute<{ tipo: string }>(sql`select tipo from partidos where partida_id = ${id}::uuid`)).rows;
    expect(partidos).toEqual([{ tipo: 'duelos' }]);
    await ws.cerrar();
  });
});
