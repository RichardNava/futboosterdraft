/**
 * Rutas de partidas (T051; contracts/http-api.md).
 */
import {
  ConsultaPublicas,
  CuerpoExpulsar,
  CuerpoSala,
  CuerpoUnirse,
  type RespuestaPublicas,
  type RespuestaCopias,
  AnadirNPC, ConfigDuelosEntrada, ConsultaMisPartidas, CrearPartida, type RespuestaNivelesRareza, type RespuestaRecompensa, CuerpoEscudoPartida, CuerpoNombreEquipo } from '@fbd/protocol';
import { accesoNivelRareza, NIVELES_RAREZA, PARAMETROS_ECONOMIA, recompensaCampeonEstimada, type ConfigDuelos, type NivelNPC } from '@fbd/domain';
import type { FastifyInstance } from 'fastify';
import type { GestorPartidas } from '../actores/gestor';
import { cambiarEscudo, cambiarNombreEquipo } from '../actores/identidad';
import { misPartidas } from '../actores/misPartidas';
import { resultadoEnCopia } from '../actores/copias';
import { anadirNPC, configurarDuelos, configurarSala, expulsar, iniciar, salir, unirse, type CambiosSala } from '../actores/sala';
import type { Auth } from '../auth/auth';
import { crearHooksSesion } from '../auth/rutas';
import { errores } from './errores';
import { Limitador, LIMITES_PARTIDAS, SIN_LIMITE } from './limitador';

/** Rutas para crear, listar, ver, unirse e iniciar partidas. */
export function registrarRutasPartidas(app: FastifyInstance, auth: Auth, gestor: GestorPartidas, limitesDesactivados = false): void {
  const { requiereSesion, requiereRegistrado } = crearHooksSesion(auth);
  // Spec 019 (FR-011, R21): límites propios de la lista y de entrar y salir de salas, por usuario.
  const limites = Object.fromEntries(
    Object.entries(LIMITES_PARTIDAS).map(([k, o]) => [k, new Limitador(limitesDesactivados ? SIN_LIMITE : o)]),
  ) as Record<keyof typeof LIMITES_PARTIDAS, Limitador>;
  const limitar = (clave: keyof typeof LIMITES_PARTIDAS, usuarioId: string) => {
    if (!limites[clave].permitir(usuarioId)) throw errores.demasiadas();
  };

  // Spec 019 (FR-002, FR-003, R1): torneos públicos abiertos; los ven también los invitados.
  app.get('/api/partidas/publicas', { preHandler: requiereSesion }, async (req): Promise<RespuestaPublicas> => {
    limitar('publicas', req.usuario!.id);
    const { modo } = ConsultaPublicas.parse(req.query);
    const fuera = await gestor.servicios.repoPartidas.expulsionesDe(req.usuario!.id);
    const torneos = gestor
      .salasPublicas()
      .filter((c) => (!modo || c.partida.modo === modo) && !fuera.has(c.id))
      .map((c) => {
        const p = c.partida;
        const humanos = c.humanos().length;
        const npc = c.participantes.filter((x) => x.tipo === 'npc');
        const libres = p.numParticipantes - c.participantes.length;
        const duelos = (p.configDuelos as ConfigDuelos | null) ?? null;
        return {
          id: p.id,
          codigo: p.id.slice(0, 6).toUpperCase(),
          anfitrion: c.apodos.get(p.anfitrionId) ?? 'Anfitrión',
          modo: p.modo as RespuestaPublicas['torneos'][number]['modo'],
          modalidad: p.modalidad,
          plazas: { total: p.numParticipantes, humanos, npc: npc.length, libres },
          dificultad: p.dificultad,
          // Spec 019 (FR-074): la Ruleta no usa sobres.
          nivelRareza: p.modo === 'ruleta' ? ('no_aplica' as const) : p.nivelRareza,
          colecciones: p.colecciones,
          duelos,
          tipoRuleta: p.tipoRuleta ?? null,
          plazoJornadaMin: p.plazoJornadaMin,
          apuesta: p.apuesta,
          recompensaCampeonEstimada: recompensaCampeonEstimada({ humanos, npc: npc.map((x) => x.nivelNPC as NivelNPC), libres }, p.dificultad),
          publicadaEn: (p.publicadaEn ?? p.creadaEn).toISOString(),
        };
      })
      .sort((a, b) => b.publicadaEn.localeCompare(a.publicadaEn));
    return { torneos };
  });

  app.post('/api/partidas', { preHandler: requiereSesion }, async (req, reply) => {
    const entrada = CrearPartida.parse(req.body);
    // Spec 013 (FR-033): la clave del envío del formulario hace idempotente la creación (y su cobro).
    const clave = req.headers['idempotency-key'];
    const c = await gestor.crearPartida(req.usuario!, entrada, typeof clave === 'string' ? clave : undefined);
    return reply.code(201).send(gestor.resumen(c, req.usuario!.id));
  });

  // Spec 013 (FR-019, FR-034): qué cuesta cada nivel de rareza a quien va a crear la partida.
  app.get('/api/partidas/niveles-rareza', { preHandler: requiereSesion }, async (req): Promise<RespuestaNivelesRareza> => {
    const usuario = req.usuario!;
    const { economia, ajustes } = gestor.servicios;
    const acceso = await ajustes.accesoNivelesRareza();
    const registrado = usuario.tipo === 'registrado';
    const premium = registrado ? await economia.premium(usuario.id) : { activo: false, cortesia: false, fin: null };
    return {
      acceso,
      // Spec 019, ronda 4: apostar exige el pase premium.
      apuestas: registrado && premium.activo && (await ajustes.apuestasActivadas()),
      modos: registrado ? [...(await economia.modosDe(usuario.id))] : [],
      premium,
      saldo: registrado ? await economia.saldoDe(usuario.id) : null,
      niveles: NIVELES_RAREZA.map((nivel) => {
        const r = accesoNivelRareza({ nivel, acceso, tipoUsuario: usuario.tipo, premiumActivo: premium.activo, precio: PARAMETROS_ECONOMIA.precioNivelRareza });
        if (!r.permitido) return { nivel, estado: 'no_disponible' as const, motivo: r.motivo };
        return r.coste > 0 ? { nivel, estado: 'pago' as const, coste: r.coste } : { nivel, estado: 'gratis' as const, coste: 0 };
      }),
    };
  });

  app.get<{ Querystring: { estado?: string } }>('/api/partidas', { preHandler: requiereRegistrado }, async (req) => {
    if (req.query.estado && req.query.estado !== 'buscando') {
      throw errores.validacion('FILTRO_INVALIDO', 'Solo se pueden listar partidas abiertas (estado=buscando)');
    }
    const filas = await gestor.servicios.repoPartidas.listarPorEstado(['buscando']);
    const resultado = [];
    for (const fila of filas) {
      const c = await gestor.obtener(fila.id);
      // Las partidas de invitado no admiten más humanos.
      if (c && !c.anfitrionEsInvitado && c.humanos().length < c.partida.plazasHumanas) {
        resultado.push(gestor.resumen(c, req.usuario!.id));
      }
    }
    return resultado;
  });

  // «Mis partidas» (FR-017): en curso y terminadas, con la acción pendiente de cada una.
  // Spec 013 (FR-024): en curso + 5 terminadas, y «Cargar más» con `antes`.
  app.get('/api/mis-partidas', { preHandler: requiereSesion }, async (req) =>
    misPartidas(gestor, req.usuario!.id, ConsultaMisPartidas.parse(req.query)),
  );

  app.get<{ Params: { id: string } }>('/api/partidas/:id', { preHandler: requiereSesion }, async (req) => {
    const c = await gestor.obtenerOError(req.params.id);
    // Spec 017 (SEG-007): quien no participa solo ve las salas abiertas a las que puede unirse.
    const salaAbierta = c.partida.estado === 'buscando' && !c.anfitrionEsInvitado;
    if (!salaAbierta && !c.participanteDeUsuario(req.usuario!.id)) throw errores.prohibido('NO_PARTICIPA', 'No participas en esta partida');
    return gestor.resumen(c, req.usuario!.id);
  });

  app.post<{ Params: { id: string } }>('/api/partidas/:id/unirse', { preHandler: requiereRegistrado }, async (req) => {
    limitar('unirse', req.usuario!.id);
    const cuerpo = CuerpoUnirse.safeParse(req.body ?? {});
    if (!cuerpo.success) throw errores.validacion('CUERPO_INVALIDO', 'Cuerpo de unirse inválido');
    const c = await gestor.obtenerOError(req.params.id);
    if (c.anfitrionEsInvitado) throw errores.conflicto('PARTIDA_COMPLETA', 'Esta partida no admite más jugadores');
    await c.ejecutar((ctx) => unirse(c, ctx, req.usuario!.id, cuerpo.data.apuestaAceptada));
    return gestor.resumen(c, req.usuario!.id);
  });

  // Spec 019 (R3): salir de la sala; si sale el anfitrión, se cancela. Idempotente.
  app.post<{ Params: { id: string } }>('/api/partidas/:id/salir', { preHandler: requiereSesion }, async (req, reply) => {
    limitar('salir', req.usuario!.id);
    const c = await gestor.obtenerOError(req.params.id);
    await c.ejecutar((ctx) => salir(c, ctx, req.usuario!.id));
    return reply.code(204).send();
  });

  // Spec 019 (FR-004): el anfitrión expulsa a un humano de la sala.
  app.post<{ Params: { id: string } }>('/api/partidas/:id/expulsar', { preHandler: requiereSesion }, async (req) => {
    limitar('expulsar', req.usuario!.id);
    const cuerpo = CuerpoExpulsar.safeParse(req.body);
    if (!cuerpo.success) throw errores.validacion('CUERPO_INVALIDO', 'Falta el participante');
    const c = await gestor.obtenerOError(req.params.id);
    await c.ejecutar((ctx) => expulsar(c, ctx, req.usuario!.id, cuerpo.data.participanteId, gestor.depsTorneo?.avisos));
    return gestor.resumen(c, req.usuario!.id);
  });

  app.post<{ Params: { id: string } }>('/api/partidas/:id/npc', { preHandler: requiereSesion }, async (req) => {
    const { nivel } = AnadirNPC.parse(req.body);
    const c = await gestor.obtenerOError(req.params.id);
    await c.ejecutar((ctx) => anadirNPC(c, ctx, req.usuario!.id, nivel));
    return gestor.resumen(c, req.usuario!.id);
  });

  // Formación común y Estado de forma del modo duelos (spec 005, FR-061): solo el anfitrión y antes del draft.
  app.put<{ Params: { id: string } }>('/api/partidas/:id/duelos', { preHandler: requiereSesion }, async (req) => {
    const c = await gestor.obtenerOError(req.params.id);
    const cuerpo = ConfigDuelosEntrada.safeParse(req.body);
    return c.ejecutar((ctx) => configurarDuelos(c, ctx, req.usuario!.id, cuerpo.success ? cuerpo.data : null));
  });

  // Spec 019, ronda 4: «Jugar con personas» en la sala (publicar, modo de sincronía y plazo), solo el anfitrión.
  app.put<{ Params: { id: string } }>('/api/partidas/:id/sala', { preHandler: requiereSesion }, async (req) => {
    const cuerpo = CuerpoSala.safeParse(req.body);
    if (!cuerpo.success) throw errores.validacion('CUERPO_INVALIDO', 'Cambios de la sala no válidos');
    const c = await gestor.obtenerOError(req.params.id);
    await c.ejecutar((ctx) => configurarSala(c, ctx, req.usuario!.id, cuerpo.data as CambiosSala));
    return gestor.resumen(c, req.usuario!.id);
  });

  app.post<{ Params: { id: string } }>('/api/partidas/:id/iniciar', { preHandler: requiereSesion }, async (req) => {
    const c = await gestor.obtenerOError(req.params.id);
    await c.ejecutar((ctx) => iniciar(c, ctx, req.usuario!.id));
    return gestor.resumen(c, req.usuario!.id);
  });

  // Nombre del equipo en la partida (spec 003, FR-042, FR-043): editable hasta que se abre el primer partido.
  app.put<{ Params: { id: string } }>('/api/partidas/:id/nombre-equipo', { preHandler: requiereSesion }, async (req) => {
    const cuerpo = CuerpoNombreEquipo.safeParse(req.body);
    if (!cuerpo.success) throw errores.validacion('CUERPO_INVALIDO', 'Falta el nombre');
    const c = await gestor.obtenerOError(req.params.id);
    const participante = c.participanteDeUsuario(req.usuario!.id);
    if (!participante) throw errores.prohibido('NO_PARTICIPA', 'No participas en esta partida');
    return c.ejecutar((ctx) => cambiarNombreEquipo(c, ctx, participante.id, cuerpo.data.nombre));
  });

  // Escudo del equipo en la partida (spec 011): mismas reglas que el nombre; no cambia el del perfil.
  app.put<{ Params: { id: string } }>('/api/partidas/:id/escudo', { preHandler: requiereSesion }, async (req) => {
    const cuerpo = CuerpoEscudoPartida.safeParse(req.body);
    if (!cuerpo.success) throw errores.validacion('CUERPO_INVALIDO', 'Falta el escudo (o null)');
    const c = await gestor.obtenerOError(req.params.id);
    const participante = c.participanteDeUsuario(req.usuario!.id);
    if (!participante) throw errores.prohibido('NO_PARTICIPA', 'No participas en esta partida');
    return c.ejecutar((ctx) => cambiarEscudo(c, ctx, participante.id, cuerpo.data.escudo));
  });

  // Spec 019 (FR-023): desglose de la recompensa y del bote de quien pregunta.
  app.get<{ Params: { id: string } }>('/api/partidas/:id/recompensa', { preHandler: requiereSesion }, async (req): Promise<RespuestaRecompensa> => {
    const c = await gestor.obtenerOError(req.params.id);
    if (!c.participanteDeUsuario(req.usuario!.id)) throw errores.prohibido('NO_PARTICIPA', 'No participas en esta partida');
    const r = await gestor.servicios.economia.recompensaTorneoDe(req.usuario!.id, c.id);
    if (!r) throw errores.noEncontrado('SIN_RECOMPENSA', 'No has cobrado nada en este torneo');
    const d = r.desglose;
    return {
      fragmentos: r.fragmentos,
      puesto: r.puesto,
      base: d.base,
      porRival: d.porRival,
      porcentaje: d.porcentaje,
      topes: { torneo: d.topeTorneo, diario: d.topeDiario },
      bote: r.bote,
    };
  });

  // Spec 019 (FR-045): «Cómo le fue a cada uno» en una partida independiente; solo los participantes de la madre, y el id
  // de partida solo de la copia propia.
  app.get<{ Params: { id: string } }>('/api/partidas/:id/copias', { preHandler: requiereSesion }, async (req): Promise<RespuestaCopias> => {
    const madre = await gestor.obtenerOError(req.params.id);
    const yo = madre.participanteDeUsuario(req.usuario!.id);
    if (!yo) throw errores.prohibido('NO_PARTICIPA', 'No participas en esta partida');
    const copias: RespuestaCopias['copias'] = [];
    for (const [origenId, hijaId] of madre.copias) {
      const hija = await gestor.obtener(hijaId);
      const dueño = hija?.participantes.find((p) => p.tipo === 'humano');
      if (!hija || !dueño) continue;
      const estado = hija.partida.estado === 'terminada' ? 'terminada' : hija.partida.estado === 'en_torneo' ? 'en_juego' : 'abandonada';
      copias.push({
        nombre: madre.apodos.get(dueño.usuarioId ?? '') ?? hija.nombreDe(dueño),
        ...(origenId === yo.id ? { partidaId: hijaId } : {}),
        estado,
        resultado: estado === 'terminada' ? resultadoEnCopia(hija, dueño.id) : null,
      });
    }
    return { copias };
  });

  app.get<{ Params: { id: string } }>('/api/partidas/:id/plantillas', { preHandler: requiereSesion }, async (req) => {
    const c = await gestor.obtenerOError(req.params.id);
    if (!c.participanteDeUsuario(req.usuario!.id)) throw errores.prohibido('NO_PARTICIPA', 'No participas en esta partida');
    if (c.partida.estado === 'buscando' || c.partida.estado === 'en_draft') {
      throw errores.conflicto('DRAFT_EN_CURSO', 'Las plantillas se ven al terminar el draft');
    }
    return gestor.plantillasVisibles(c);
  });
}
