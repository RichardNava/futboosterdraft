/**
 * Composición del servidor: une base de datos, autenticación, actores, pasarela y rutas.
 * La usan `main.ts` y las pruebas de integración (con `RelojFalso` y una base de datos de pruebas).
 */
import { MsgDraftElegir, MsgRuletaElegir, MsgRuletaGirar, MsgPartidaPausar, MsgPartidoDecision, MsgPartidoDecisiones, MsgPartidoFinalizar, MsgPartidoModoIncidencias, MsgPartidoReproduccion, MsgPartidoSeguir } from '@fbd/protocol';
import { procesarPausar } from './actores/pausa';
import type { FastifyInstance, RouteOptions } from 'fastify';
import { procesarEleccion } from './actores/draft';
import { procesarEleccionRuleta, procesarGiroRuleta } from './actores/ruleta';
import { procesarReproduccion } from './actores/partido2d';
import { procesarDecisionesLote, procesarDecisionPartido, procesarFinalizar, procesarModoIncidencias, procesarSeguir } from './actores/partidoRapido';
import { GestorPartidas } from './actores/gestor';
import { randomUUID } from 'node:crypto';
import { crearAuth, type Auth } from './auth/auth';
import { crearHooksSesion } from './auth/rutas';
import { construirApp } from './http/app';
import { registrarRutasCatalogo } from './http/catalogo';
import { registrarRutasColeccion } from './http/coleccion';
import { registrarRutasTienda } from './http/tienda';
import { registrarRutasCosmeticos } from './http/cosmeticos';
import { ServicioEconomia } from './economia/servicio';
import { errores } from './http/errores';
import { registrarRutasAlineacion } from './http/alineacion';
import { registrarRutasPartidas } from './http/partidas';
import { registrarRutasPartidos } from './http/partidos';
import { crearLogger, type Logger } from './observabilidad/logger';
import { crearMetricas, type Metricas } from './observabilidad/metricas';
import { configurarDesglose } from './observabilidad/desglose';
import type { BaseDatos } from './persistencia/db';
import { AlmacenPeticionesBD, type AlmacenPeticiones } from './persistencia/peticiones';
import { Catalogo } from './persistencia/repos/catalogo';
import { RepoCosmeticos } from './persistencia/repos/cosmeticos';
import { ServicioAjustes } from './ajustes/servicio';
import { RepoDraft } from './persistencia/repos/draft';
import { RepoEquipo } from './persistencia/repos/equipo';
import { RepoPartidos } from './persistencia/repos/partidos';
import { RepoVisionados } from './persistencia/repos/visionados';
import { RepoPerfiles } from './persistencia/repos/perfiles';
import { RepoTorneo } from './persistencia/repos/torneo';
import { ServicioAvisos } from './avisos/servicio';
import { registrarRutasTorneo } from './http/torneo';
import { registrarRutasPerfil } from './http/perfil';
import { registrarRutasCuenta } from './http/cuenta';
import { registrarRutasAspecto } from './http/aspecto';
import { RepoPartidas } from './persistencia/repos/partidas';
import { RelojFalso, type Reloj } from './programador/reloj';
import { Temporizadores } from './programador/temporizadores';
import { Pasarela } from './ws/pasarela';
import { crearCalculo } from './simulacion/grupo';
import { FallosLogin, normalizarCorreo, SIN_LIMITE } from './http/limitador';
import { sesiones, usuarios } from './persistencia/esquema/index';
import { and, eq, gt, inArray, isNull } from 'drizzle-orm';
import { iniciarOrdenes } from './admin/ordenes';
import { RegistroAdmin } from './admin/registro';
import { registrarRutasAdmin } from './admin/rutas';

interface ConfigServidor {
  db: BaseDatos;
  reloj: Reloj;
  secreto: string;
  urlPublica: string;
  logger?: Logger;
  peticiones?: AlmacenPeticiones;
  /** Si no se indica, se carga de la base de datos. */
  catalogo?: Catalogo;
  /** Cosméticos y ajustes (spec 011); si no se indican, de la base de datos. */
  cosmeticos?: RepoCosmeticos;
  ajustes?: ServicioAjustes;
  /** Servidor SMTP para los avisos por correo (opcional). */
  smtpUrl?: string;
  /** Remitente de los correos; un proveedor real exige uno de un dominio verificado. */
  smtpRemitente?: string;
  /** Sin límites de uso: pruebas y prueba de carga (el arranque lo rechaza en producción). */
  limitesDesactivados?: boolean;
  /** Proxies delante del servidor (`PROXIES_CONFIANZA`). */
  proxiesConfianza?: number;
  /** Token de `/metrics` en producción. */
  metricasToken?: string | undefined;
  /** Hilos de simulación (spec 009); 0, el valor por defecto, simula en el hilo principal. */
  hilosSimulacion?: number;
  /** Desglose por fases de aperturas y elecciones de draft (spec 010, FR-003); por defecto, activado. */
  medirFases?: boolean;
  /** Recibe cada ruta registrada (prueba del inventario de la spec 017). */
  alRegistrarRuta?: (ruta: RouteOptions) => void;
}

export interface Servidor {
  app: FastifyInstance;
  db: BaseDatos;
  auth: Auth;
  reloj: Reloj;
  logger: Logger;
  metricas: Metricas;
  pasarela: Pasarela;
  gestor: GestorPartidas;
  temporizadores: Temporizadores;
  registroAdmin: RegistroAdmin;
}

/** Servidor completo: base de datos, servicios, gestor de partidas, HTTP y WebSocket. */
export async function crearServidor(config: ConfigServidor): Promise<Servidor> {
  const logger = config.logger ?? crearLogger();
  const metricas = crearMetricas();
  configurarDesglose({ activo: config.medirFases ?? true, metricas });
  const peticiones = config.peticiones ?? new AlmacenPeticionesBD(config.db);
  const catalogo = config.catalogo ?? (await Catalogo.cargar(config.db));
  const cosmeticos = config.cosmeticos ?? (await RepoCosmeticos.cargar(config.db));
  // Con el reloj del servidor, para que las pruebas puedan hacer caducar la caché (≤ 30 s, FR-018).
  const ajustes = config.ajustes ?? new ServicioAjustes(config.db, () => config.reloj.ahora());
  const temporizadores = new Temporizadores(config.reloj);
  // Spec 017 (FR-028): en producción no se entrega nada pagado en euros hasta que haya una pasarela real.
  const economia = new ServicioEconomia(config.db, catalogo, cosmeticos, ajustes, undefined, () => config.reloj.ahora(), process.env.NODE_ENV !== 'production');
  const fallosLogin = new FallosLogin(config.limitesDesactivados);
  const calculo = crearCalculo(config.hilosSimulacion ?? 0, { metricas, logger });

  // El gestor se crea después de la autenticación y la pasarela, que lo usan a través de esta referencia.
  const ref: { gestor?: GestorPartidas } = {};
  const g = (): GestorPartidas => ref.gestor!;
  const auth = crearAuth(config.db, {
    secreto: config.secreto,
    urlPublica: config.urlPublica,
    alVincularInvitado: (invitadoId, nuevoId) => g().alVincularInvitado(invitadoId, nuevoId),
    // `avisos` se crea más abajo; solo se usa al pedir una recuperación, con el servidor ya montado.
    enviarRecuperacion: (email, enlace) => avisos.enviarRecuperacion(email, enlace),
    alRestablecerContrasena: (email) => fallosLogin.olvidar(normalizarCorreo(email)),
    logger,
  });

  const pasarela = new Pasarela({
    auth,
    reloj: config.reloj,
    logger,
    metricas,
    peticiones,
    origenesPermitidos: [new URL(config.urlPublica).origin],
    ...(config.limitesDesactivados ? { limite: SIN_LIMITE } : {}),
    sesionesVigentes: async (ids) => {
      const filas = await config.db
        .select({ id: sesiones.id })
        .from(sesiones)
        .innerJoin(usuarios, eq(usuarios.id, sesiones.userId))
        .where(and(inArray(sesiones.id, ids), gt(sesiones.expiresAt, new Date()), isNull(usuarios.suspendidaEn)));
      return new Set(filas.map((f) => f.id));
    },
    resolverParticipante: (partidaId, usuarioId) => g().resolverParticipante(partidaId, usuarioId),
    estadoVisible: (partidaId, participanteId) => g().estadoVisible(partidaId, participanteId),
    alConectar: (ctx) => g().alCambiarConexion(ctx.partidaId, ctx.participanteId, true),
    alDesconectar: (ctx, quedan) => {
      if (!quedan) g().alCambiarConexion(ctx.partidaId, ctx.participanteId, false);
    },
  });

  const gestor = new GestorPartidas({
    db: config.db,
    repoPartidas: new RepoPartidas(config.db),
    repoDraft: new RepoDraft(config.db),
    repoEquipo: new RepoEquipo(config.db),
    repoPartidos: new RepoPartidos(config.db),
    repoTorneo: new RepoTorneo(config.db),
    repoVisionados: new RepoVisionados(config.db),
    repoPerfiles: new RepoPerfiles(config.db),
    catalogo,
    cosmeticos,
    ajustes,
    economia,
    reloj: config.reloj,
    temporizadores,
    difusor: pasarela,
    logger,
    metricas,
    calculo,
  });
  ref.gestor = gestor;
  const avisos = new ServicioAvisos(config.db, config.reloj, logger, { url: config.smtpUrl, remitente: config.smtpRemitente }, config.urlPublica, (aviso) => {
    // Envío en vivo al participante del usuario en esa partida, si está conectado.
    void gestor.obtener(aviso.partidaId).then((c) => {
      const p = c?.participanteDeUsuario(aviso.usuarioId);
      if (p) pasarela.enviar(aviso.partidaId, { destino: { tipo: 'participante', participanteId: p.id }, mensaje: { t: 'aviso', ...aviso } });
    });
  });
  gestor.depsTorneo = { avisos };

  pasarela.registrarManejador('draft.elegir', {
    esquema: MsgDraftElegir,
    conAck: true,
    operacion: 'eleccion',
    manejar: async (ctx, msg) => {
      const c = await gestor.obtenerOError(ctx.partidaId);
      return c.ejecutar((cmd) => procesarEleccion(c, cmd, ctx.participanteId, msg));
    },
  });

  // Spec 019 (R16): elección de la Ruleta.
  pasarela.registrarManejador('ruleta.elegir', {
    esquema: MsgRuletaElegir,
    conAck: true,
    operacion: 'eleccion',
    manejar: async (ctx, msg) => {
      const c = await gestor.obtenerOError(ctx.partidaId);
      return c.ejecutar((cmd) => procesarEleccionRuleta(c, cmd, ctx.participanteId, msg));
    },
  });
  // Ronda 6: la ruleta gira cuando lo pide quien tira.
  pasarela.registrarManejador('ruleta.girar', {
    esquema: MsgRuletaGirar,
    conAck: true,
    manejar: async (ctx, msg) => {
      const c = await gestor.obtenerOError(ctx.partidaId);
      return c.ejecutar((cmd) => procesarGiroRuleta(c, cmd, ctx.participanteId, msg));
    },
  });

  pasarela.registrarManejador('partido.seguir', {
    esquema: MsgPartidoSeguir,
    conAck: true,
    manejar: async (ctx, msg) => {
      const c = await gestor.obtenerOError(ctx.partidaId);
      return c.ejecutar((cmd) => procesarSeguir(c, cmd, ctx.participanteId, msg.partidoId));
    },
  });
  // Salir desde la barra en una partida de un humano: se pausa hasta volver (research R10).
  pasarela.registrarManejador('partida.pausar', {
    esquema: MsgPartidaPausar,
    conAck: true,
    manejar: async (ctx) => {
      const c = await gestor.obtenerOError(ctx.partidaId);
      return c.ejecutar((cmd) => procesarPausar(c, cmd, ctx.participanteId));
    },
  });
  pasarela.registrarManejador('partido.finalizar', {
    esquema: MsgPartidoFinalizar,
    conAck: true,
    manejar: async (ctx, msg) => {
      const c = await gestor.obtenerOError(ctx.partidaId);
      return c.ejecutar((cmd) => procesarFinalizar(c, cmd, ctx.participanteId, msg.partidoId));
    },
  });
  pasarela.registrarManejador('partido.decision', {
    esquema: MsgPartidoDecision,
    conAck: true,
    manejar: async (ctx, msg) => {
      const c = await gestor.obtenerOError(ctx.partidaId);
      return c.ejecutar(() => procesarDecisionPartido(c, ctx.participanteId, msg.partidoId, { tipo: msg.tipo, datos: msg.datos }));
    },
  });
  pasarela.registrarManejador('partido.decisiones', {
    esquema: MsgPartidoDecisiones,
    conAck: true,
    manejar: async (ctx, msg) => {
      const c = await gestor.obtenerOError(ctx.partidaId);
      return c.ejecutar(() => procesarDecisionesLote(c, ctx.participanteId, msg.partidoId, msg.decisiones));
    },
  });
  // Spec 012 (FR-024): «Automático» o «Control total» durante el partido contra un NPC.
  pasarela.registrarManejador('partido.modo_incidencias', {
    esquema: MsgPartidoModoIncidencias,
    conAck: true,
    manejar: async (ctx, msg) => {
      const c = await gestor.obtenerOError(ctx.partidaId);
      return c.ejecutar((cmd) => procesarModoIncidencias(c, cmd, ctx.participanteId, msg.partidoId, msg.modo));
    },
  });
  // 2D en directo: reloj de reproducción del cliente (sin requestId: se repite y no cambia el partido).
  pasarela.registrarManejador('partido.reproduccion', {
    esquema: MsgPartidoReproduccion,
    conAck: false,
    manejar: async (ctx, msg) => {
      const c = await gestor.obtenerOError(ctx.partidaId);
      return c.ejecutar((cmd) => procesarReproduccion(c, cmd, ctx.participanteId, msg.partidoId, msg.tick, msg.velocidad));
    },
  });

  const app = await construirApp({
    db: config.db,
    auth,
    reloj: config.reloj,
    logger,
    metricas,
    peticiones,
    urlPublica: config.urlPublica,
    opcionesAuth: {
      alCerrarSesion: (u) => gestor.alCerrarSesion(u),
      alEliminarCuenta: (u) => gestor.eliminarCuenta(u.id),
      fallosLogin,
      alIntentosFallidos: (correo) => void avisos.avisarIntentosFallidos(correo),
      ...(config.limitesDesactivados ? { limitesDesactivados: true } : {}),
    },
    ...(config.limitesDesactivados ? { limitesDesactivados: true } : {}),
    ...(config.proxiesConfianza === undefined ? {} : { proxiesConfianza: config.proxiesConfianza }),
    ...(config.metricasToken ? { metricasToken: config.metricasToken } : {}),
    ...(config.alRegistrarRuta ? { alRegistrarRuta: config.alRegistrarRuta } : {}),
  });
  pasarela.registrarRuta(app);
  // La identidad de las cartas se lee (con caché) antes de cada petición, para que las vistas síncronas la usen.
  app.addHook('onRequest', async () => {
    await ajustes.identidadCartas();
  });
  registrarRutasCatalogo(app, config.db, ajustes);
  registrarRutasPartidas(app, auth, gestor, config.limitesDesactivados);
  registrarRutasAlineacion(app, auth, gestor);
  registrarRutasPartidos(app, auth, gestor);
  registrarRutasTorneo(app, auth, gestor, { avisos });
  registrarRutasPerfil(app, auth, gestor.servicios);
  registrarRutasCuenta(app, auth, config.db);
  registrarRutasAspecto(app, auth, gestor.servicios);
  registrarRutasColeccion(app, auth, economia);
  registrarRutasTienda(app, auth, economia);
  registrarRutasCosmeticos(app, auth, economia, cosmeticos);
  const registroAdmin = new RegistroAdmin(config.db, logger);
  registrarRutasAdmin(app, auth, { db: config.db, gestor, economia, registro: registroAdmin });
  const ordenes = iniciarOrdenes(config.db, gestor, logger);

  // Reloj simulado en desarrollo (quickstart, escenario E): permite adelantar plazos.
  if (config.reloj instanceof RelojFalso) {
    const reloj = config.reloj;
    app.post<{ Body: { ms?: number } }>('/api/dev/reloj/avanzar', async (req) => {
      const ms = req.body?.ms;
      if (typeof ms !== 'number' || ms < 0) throw errores.validacion('MS_INVALIDO', 'Indica "ms" ≥ 0');
      reloj.avanzar(ms);
      return { ahora: new Date(reloj.ahora()).toISOString() };
    });
    // Sin paquetes de fragmentos (spec 011, FR-002), los e2e reciben saldo como si hubieran ganado torneos.
    const { soloRegistrados } = crearHooksSesion(auth);
    app.post<{ Body: { fragmentos?: number } }>('/api/dev/fragmentos', { preHandler: soloRegistrados }, async (req) => {
      const fragmentos = req.body?.fragmentos;
      if (!Number.isInteger(fragmentos) || fragmentos! <= 0) throw errores.validacion('FRAGMENTOS_INVALIDOS', 'Indica "fragmentos" > 0');
      await economia.asegurarColeccion(req.usuario!.id);
      await economia.recompensarTorneo(req.usuario!.id, randomUUID(), fragmentos!);
      return economia.leerSaldo(req.usuario!.id);
    });
    // Spec 012 (e2e de la US4): lesiones mucho más probables en un partido en directo del que pide (sin tocar los
    // parámetros compartidos), para ver la parada de «control total» en pocos minutos de juego.
    app.post<{ Params: { id: string; partidoId: string } }>(
      '/api/dev/partidas/:id/partidos/:partidoId/lesiones',
      { preHandler: crearHooksSesion(auth).requiereSesion },
      async (req) => {
        const c = await gestor.obtenerOError(req.params.id);
        if (!c.participanteDeUsuario(req.usuario!.id)) throw errores.prohibido('NO_PARTICIPA', 'No participas en esta partida');
        await c.ejecutar(() => {
          const p = c.partidosEnCurso.get(req.params.partidoId);
          if (!p) throw errores.noEncontrado('PARTIDO_NO_ENCONTRADO', 'Ese partido no está en juego');
          const l = p.motor.parametros.lesiones;
          p.motor = { ...p.motor, parametros: { ...p.motor.parametros, lesiones: { ...l, probabilidadPorEntrada: 0.6 } } };
        });
        return { ok: true };
      },
    );
    // Spec 012 (e2e de la US5): pone de baja a un jugador del participante que pide, como una lesión de un partido.
    app.post<{ Params: { id: string }; Body: { jugadorId?: number; partidosRestantes?: number } }>(
      '/api/dev/partidas/:id/baja',
      { preHandler: crearHooksSesion(auth).requiereSesion },
      async (req) => {
        const c = await gestor.obtenerOError(req.params.id);
        const p = c.participanteDeUsuario(req.usuario!.id);
        const jugadorId = req.body?.jugadorId;
        if (!p || !Number.isInteger(jugadorId)) throw errores.validacion('BAJA_INVALIDA', 'Indica "jugadorId" de tu plantilla');
        await c.ejecutar(async () => {
          if (!c.torneo) throw errores.conflicto('SIN_TORNEO', 'El torneo no ha empezado');
          c.torneo.bajas.bajas.push({
            participanteId: p.id,
            jugadorId: jugadorId!,
            motivo: 'lesion',
            gravedad: 'media',
            partidoOrigenId: 'dev',
            partidosRestantes: req.body?.partidosRestantes ?? 2,
          });
          await c.servicios.repoTorneo.guardar(c.id, c.torneo);
        });
        return { ok: true };
      },
    );
  }

  // Spec 017 (FR-025): las respuestas guardadas para reintentos caducan a los 7 días.
  const purgaPeticiones = setInterval(() => {
    void peticiones.purgarCaducadas?.().catch((err: unknown) => logger.warn({ err }, 'No se pudieron purgar las peticiones caducadas'));
  }, 3_600_000);
  purgaPeticiones.unref();

  app.addHook('onClose', async () => {
    clearInterval(purgaPeticiones);
    await ordenes.parar();
    await registroAdmin.volcar();
    temporizadores.cancelarTodos();
    gestor.cerrarTodo();
    await calculo.cerrar();
  });

  return { app, db: config.db, auth, reloj: config.reloj, logger, metricas, pasarela, gestor, temporizadores, registroAdmin };
}
