/**
 * Gestor de partidas: crea, carga y rehidrata los controladores, y conecta la autenticación y la
 * pasarela WebSocket con la lógica de cada partida.
 */
import { identidadInicial } from './identidad';
import { randomBytes } from 'node:crypto';
import {
  CONFIG_DUELOS_POR_DEFECTO,
  configPorDefecto,
  accesoNivelRareza,
  derivarSemilla,
  ErrorPoolInsuficiente,
  generarMesa,
  PARAMETROS_ECONOMIA,
  parametrosActuales,
  plazasHumanasEfectivas,
  premiumActivo,
  esModoDePago,
  repartoDe,
  rellenarConNPC,
  validarConfigPartida,
  type ConfigPartida,
  type NivelNPC,
  type NivelRareza,
} from '@fbd/domain';
import type { CrearPartida } from '@fbd/protocol';
import { and, eq, inArray, isNotNull, or } from 'drizzle-orm';
import type { Tx } from '../admin/registro';
import { exigirOtroAdministrador } from '../admin/servicio';
import type { UsuarioSesion } from '../auth/auth';
import { errores } from '../http/errores';
import { participantes, partidas, registroAdmin, usuarios } from '../persistencia/esquema/index';
import type { FilaPartida } from '../persistencia/repos/partidas';
import { cerrarMadreSiToca } from './copias';
import { reprogramarTurnos } from './draft';
import { cargarRuleta, reprogramarRuleta } from './ruleta';
import { enPartido } from './partidoRapido';
import { engancharTorneo, reprogramarTorneo, type DependenciasTorneo } from './torneo';
import { nombresNPC } from './nombres';
import { ControladorPartida } from './partida';
import { reanudarAlConectar } from './pausa';
import { abandonarPartidaInvitado, alCambiarConexion, cerrarPartidaAdmin, programarBusqueda, resumenSala } from './sala';
import type { ServiciosPartida } from './servicios';
import { plantillasVisibles, resumenPartida, vistaEstado } from './vistas';

// `en_copias` (spec 019): la madre de una partida independiente sigue en memoria hasta que terminan sus copias.
const ESTADOS_ACTIVOS = ['buscando', 'en_draft', 'en_torneo', 'en_copias'] as const;

/** Controladores de las partidas en memoria: los carga, los cierra y les pasa los comandos. */
export class GestorPartidas {
  private readonly controladores = new Map<string, ControladorPartida>();
  private readonly cargando = new Map<string, Promise<ControladorPartida | undefined>>();
  /** Dependencias del torneo (avisos); se fijan al componer el servidor. */
  depsTorneo: DependenciasTorneo | null = null;

  constructor(readonly servicios: ServiciosPartida) {}

  private registrar(c: ControladorPartida): ControladorPartida {
    this.controladores.set(c.id, c);
    this.servicios.metricas.partidasActivas.set(this.controladores.size);
    return c;
  }

  private quitar(id: string): void {
    this.controladores.get(id)?.cerrar();
    this.controladores.delete(id);
    this.servicios.calculo.olvidar(id);
    this.servicios.metricas.partidasActivas.set(this.controladores.size);
  }

  /** Construye un controlador a partir de la base de datos. */
  private async construir(partida: FilaPartida): Promise<ControladorPartida> {
    const { repoPartidas, repoDraft, repoTorneo, catalogo, db } = this.servicios;
    const participantes = await repoPartidas.participantes(partida.id);
    const ids = [...new Set([partida.anfitrionId, ...participantes.flatMap((p) => (p.usuarioId ? [p.usuarioId] : []))])];
    const filas = await db.select({ id: usuarios.id, apodo: usuarios.name, invitado: usuarios.isAnonymous }).from(usuarios).where(inArray(usuarios.id, ids));
    const apodos = new Map(filas.map((f) => [f.id, f.apodo]));
    const anfitrionEsInvitado = filas.find((f) => f.id === partida.anfitrionId)?.invitado ?? false;
    const mesas = await repoDraft.cargarMesas(partida.id, (cartas) => catalogo.medias(cartas));
    const c = new ControladorPartida(this.servicios, { partida, participantes, apodos, anfitrionEsInvitado, mesas });
    c.partidoEnCurso = (pid) => enPartido(c, pid);
    c.torneo = (await repoTorneo.cargar(partida.id)) ?? null;
    if (this.depsTorneo) engancharTorneo(c, this.depsTorneo);
    await cargarRuleta(c);
    // Spec 019 (R10): copias de la modalidad independiente.
    c.alRepartirCopias = (hijas) => void this.arrancarCopias(hijas);
    c.alCerrarCopia = () => this.revisarMadre(c);
    if (partida.modalidad === 'independiente' && !partida.partidaOrigenId && partida.estado !== 'buscando' && partida.estado !== 'en_draft') {
      c.copias = await this.copiasDe(partida.id);
    }
    return c;
  }

  /** Copia de cada humano de una madre: participante de la madre → partida hija. */
  private async copiasDe(madreId: string): Promise<Map<string, string>> {
    const filas = await this.servicios.db
      .select({ hija: partidas.id, origen: participantes.origenParticipanteId })
      .from(partidas)
      .innerJoin(participantes, eq(participantes.partidaId, partidas.id))
      .where(and(eq(partidas.partidaOrigenId, madreId), eq(participantes.tipo, 'humano')));
    return new Map(filas.flatMap((f) => (f.origen ? [[f.origen, f.hija] as [string, string]] : [])));
  }

  /** Carga las copias recién creadas y abre su primera jornada (spec 019, R10). */
  private async arrancarCopias(hijas: readonly string[]): Promise<void> {
    for (const id of hijas) {
      try {
        const h = await this.obtenerOError(id);
        await h.ejecutar(async (ctx) => {
          if (!h.torneo) await h.programarPrimeraJornada?.(ctx);
        });
      } catch (err) {
        this.servicios.logger.error({ err, partidaId: id }, 'No se pudo arrancar la copia');
      }
    }
  }

  /** Una copia ha terminado o se ha abandonado: si era la última abierta, la madre termina y sale de memoria. */
  private async revisarMadre(hija: ControladorPartida): Promise<void> {
    const madreId = hija.partida.partidaOrigenId;
    if (!madreId || !(await cerrarMadreSiToca(hija, madreId))) return;
    const madre = this.controladores.get(madreId);
    if (madre) {
      madre.partida = { ...madre.partida, estado: 'terminada' };
      this.quitar(madreId);
    }
  }

  /** Controlador de una partida; las partidas activas quedan en memoria. */
  async obtener(id: string): Promise<ControladorPartida | undefined> {
    const enMemoria = this.controladores.get(id);
    if (enMemoria) return enMemoria;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return undefined;
    // Dos cargas a la vez (al arrancar una copia y reconectarse su humano) darían dos controladores, y uno, huérfano,
    // se quedaría con la jornada: se comparte la carga en curso.
    const enCurso = this.cargando.get(id);
    if (enCurso) return enCurso;
    const carga = (async () => {
      const partida = await this.servicios.repoPartidas.obtener(id);
      if (!partida) return undefined;
      const c = await this.construir(partida);
      return (ESTADOS_ACTIVOS as readonly string[]).includes(partida.estado) ? this.registrar(c) : c;
    })().finally(() => this.cargando.delete(id));
    this.cargando.set(id, carga);
    return carga;
  }

  /** Controlador de la partida; lanza 404 si no existe. */
  async obtenerOError(id: string): Promise<ControladorPartida> {
    const c = await this.obtener(id);
    if (!c) throw errores.noEncontrado('PARTIDA_NO_ENCONTRADA', 'No existe esa partida');
    return c;
  }

  /** Crea los controladores de las partidas activas y reprograma sus temporizadores (tras un reinicio). */
  async rehidratar(): Promise<number> {
    const activas = await this.servicios.repoPartidas.listarPorEstado([...ESTADOS_ACTIVOS]);
    for (const partida of activas) {
      if (this.controladores.has(partida.id)) continue;
      const c = this.registrar(await this.construir(partida));
      programarBusqueda(c);
      reprogramarTurnos(c);
      reprogramarRuleta(c);
      if (this.depsTorneo) await reprogramarTorneo(c, this.depsTorneo);
      // Una copia creada justo antes de un reinicio, sin torneo todavía (spec 019, R10).
      if (partida.partidaOrigenId && partida.estado === 'en_torneo' && !c.torneo) void this.arrancarCopias([partida.id]);
    }
    return activas.length;
  }

  /**
   * Crea una partida. Spec 013: valida el nivel de rareza y el acceso a él (FR-017, FR-019), ensaya los sobres antes de
   * guardar nada (FR-020) y, si el nivel se paga, cobra una sola vez en la misma transacción que la crea (FR-033). Con
   * `claveCreacion` (la `Idempotency-Key` del envío), un envío repetido devuelve la misma partida sin cobrar otra vez.
   */
  async crearPartida(usuario: UsuarioSesion, entrada: CrearPartida, claveCreacion?: string): Promise<ControladorPartida> {
    const { db, repoPartidas, economia, ajustes, catalogo } = this.servicios;
    if (claveCreacion) {
      const previa = await repoPartidas.porClaveCreacion(usuario.id, claveCreacion);
      if (previa) return this.obtenerOError(previa.id);
    }
    const base = configPorDefecto();
    const config: ConfigPartida = {
      ...base,
      modo: entrada.modo,
      numParticipantes: entrada.numParticipantes,
      plazoJornadaMin: entrada.plazoJornadaMin ?? base.plazoJornadaMin,
      ...(entrada.publica !== undefined ? { publica: entrada.publica } : {}),
      ...(entrada.modalidad !== undefined ? { modalidad: entrada.modalidad } : {}),
      ...(entrada.apuesta !== undefined ? { apuesta: entrada.apuesta } : {}),
      ...(entrada.ruleta ? { tipoRuleta: entrada.ruleta.tipo } : {}),
      npc: entrada.npc ?? [],
      dificultad: entrada.dificultad ?? base.dificultad,
      nivelRareza: (entrada.nivelRareza ?? base.nivelRareza) as NivelRareza,
      tiempos: { ...base.tiempos, ...entrada.tiempos },
      // Un invitado solo juega contra la IA: una única plaza humana (FR-000).
      plazasHumanas: usuario.tipo === 'invitado' ? (entrada.plazasHumanas ?? 1) : entrada.plazasHumanas,
      // Modo Duelo de jugadores (spec 005, FR-061): formación común y Estado de forma, con sus valores por defecto.
      ...(entrada.modo === 'duelos'
        ? { duelos: entrada.duelos ?? { ...CONFIG_DUELOS_POR_DEFECTO } }
        : entrada.modo === 'ruleta'
          ? {
              duelos: entrada.ruleta
                ? { formacion: entrada.ruleta.formacion, estadoForma: entrada.ruleta.estadoForma, ...(entrada.ruleta.turnos ? { turnos: true } : {}) }
                : { ...CONFIG_DUELOS_POR_DEFECTO },
            }
          : entrada.duelos
            ? { duelos: entrada.duelos }
            : {}),
    };
    const problemas = validarConfigPartida(config, usuario.tipo);
    const prohibido = problemas.find((p) => p.codigo === 'INVITADO_NO_PERMITIDO' || p.codigo === 'SOLO_REGISTRADOS');
    if (prohibido) throw errores.prohibido(prohibido.codigo, prohibido.mensaje);
    const nivelInvalido = problemas.find((p) => p.codigo === 'NIVEL_RAREZA_INVALIDO');
    if (nivelInvalido) throw errores.validacion(nivelInvalido.codigo, nivelInvalido.mensaje);
    const apuestaSoloCompartida = problemas.find((p) => p.codigo === 'APUESTA_SOLO_COMPARTIDA');
    if (apuestaSoloCompartida) throw errores.validacion(apuestaSoloCompartida.codigo, apuestaSoloCompartida.mensaje);
    if (problemas.length) {
      throw errores.regla(problemas[0]!.codigo, problemas[0]!.mensaje, { problemas });
    }

    // Spec 019 (FR-036): con el ajuste apagado no se crean torneos con apuesta; los ya creados siguen sus reglas.
    const apuesta = config.apuesta ?? 0;
    if (apuesta > 0 && !(await ajustes.apuestasActivadas())) throw errores.conflicto('APUESTAS_APAGADAS', 'Las apuestas están desactivadas');
    // Spec 019, ronda 4: apostar exige el pase premium; la Ruleta, haber comprado el modo en la tienda.
    const conPase = async () => usuario.tipo === 'registrado' && premiumActivo(await economia.estadoPremium(usuario.id), this.servicios.reloj.ahora());
    if (apuesta > 0 && !(await conPase())) throw errores.prohibido('APUESTA_SOLO_PREMIUM', 'Las apuestas son para cuentas con el pase premium');
    if (esModoDePago(config.modo) && (usuario.tipo !== 'registrado' || !(await economia.modosDe(usuario.id)).has(config.modo))) {
      throw errores.prohibido('MODO_NO_ADQUIRIDO', 'Este modo de juego se compra en la tienda, en «Modos de juego»');
    }

    // Acceso al nivel (FR-019): el ajuste y el pase se leen ahora; lo que cambie después no afecta a esta partida.
    const acceso = accesoNivelRareza({
      nivel: config.nivelRareza,
      acceso: await ajustes.accesoNivelesRareza(),
      tipoUsuario: usuario.tipo,
      premiumActivo: usuario.tipo === 'registrado' && premiumActivo(await economia.estadoPremium(usuario.id), this.servicios.reloj.ahora()),
      precio: PARAMETROS_ECONOMIA.precioNivelRareza,
    });
    if (!acceso.permitido) {
      throw errores.prohibido('NIVEL_RAREZA_NO_DISPONIBLE', 'Ese nivel de rareza solo está disponible con una cuenta registrada');
    }

    // Foto de la colección activa del anfitrión registrado (spec 006, FR-014); un invitado juega con Core (FR-015).
    const poolCartas = usuario.tipo === 'registrado' ? await economia.poolActivo(usuario.id) : null;
    const identidadCartas = await ajustes.identidadCartas();
    const semilla = randomBytes(16).toString('hex');

    // Ensayo de los sobres (FR-020): mismo pool, participantes y semillas que usará el draft.
    const pool = catalogo.poolPartida({ colecciones: config.colecciones, poolCartas });
    const parametros = parametrosActuales();
    const tamanos = config.numParticipantes === 16 ? [8, 8] : [config.numParticipantes];
    try {
      tamanos.forEach((n, i) => generarMesa(pool, n, derivarSemilla(semilla, `mesa:${i}`), parametros, repartoDe(parametros, config.nivelRareza)));
    } catch (e) {
      if (!(e instanceof ErrorPoolInsuficiente)) throw e;
      throw errores.regla('POOL_INSUFICIENTE', 'Tu colección activa no tiene cartas suficientes para los sobres de este nivel de rareza');
    }

    // Nombre y equipaciones del perfil, o «Equipo de {apodo}» (spec 003, FR-042a). Fuera de la transacción: quien tiene
    // el bloqueo del cupo no debe pedir otra conexión mientras las demás esperan ese bloqueo, o el servidor se cuelga.
    const identidad = await identidadInicial(this.servicios, usuario, []);

    let creada: { id: string; nueva: boolean };
    try {
      creada = await db.transaction(async (tx) => {
        // Las altas del usuario van de una en una: un envío repetido encuentra aquí la partida ya creada y el tope de
        // FR-032a se cumple también con peticiones simultáneas.
        await repoPartidas.bloquearCupo(tx, usuario.id);
        if (acceso.coste > 0) await economia.bloquearSaldo(tx, usuario.id);
        const previa = claveCreacion ? await repoPartidas.porClaveCreacion(usuario.id, claveCreacion, tx) : undefined;
        if (previa) return { id: previa.id, nueva: false };
        await repoPartidas.comprobarCupo(tx, usuario.id, usuario.tipo);
        const partida = await repoPartidas.crear(
          {
            anfitrionId: usuario.id,
            config,
            semilla,
            poolCartas,
            ahora: this.servicios.reloj.ahora(),
            identidad: identidadCartas,
            cobroRareza: acceso.coste > 0 ? acceso.coste : null,
            claveCreacion: claveCreacion ?? null,
          },
          tx,
        );
        if (acceso.coste > 0) await economia.cobrarRareza(tx, usuario.id, partida.id, acceso.coste);
        const anfitrion = await repoPartidas.anadirHumano(partida.id, usuario.id, identidad.nombre, tx, identidad.equipaciones, identidad);
        // Spec 019 (FR-031): la apuesta del anfitrión se retiene al crear.
        if (apuesta > 0) {
          await economia.retenerApuesta(tx, usuario.id, anfitrion.id, apuesta);
          await repoPartidas.fijarApuestaEstado([anfitrion.id], 'retenida', tx);
        }
        const niveles: NivelNPC[] = config.npc.map((n) => n.nivel);
        // En una partida de invitado, el resto de plazas se rellenan con NPC desde el principio.
        const libres = config.numParticipantes - 1 - niveles.length;
        if (plazasHumanasEfectivas(config) === 1 && libres > 0) {
          niveles.push(...rellenarConNPC(libres, derivarSemilla(semilla, 'relleno-inicial'), config.dificultad));
        }
        const nombres = nombresNPC(niveles.length, derivarSemilla(semilla, 'nombres-iniciales'), new Set([identidad.nombre]));
        for (const [i, nivel] of niveles.entries()) await repoPartidas.anadirNPC(partida.id, nivel, nombres[i]!, tx);
        return { id: partida.id, nueva: true };
      });
    } catch (e) {
      // Dos envíos gratis con la misma clave a la vez: el segundo choca con el índice único y devuelve la primera.
      const previa = claveCreacion && esClaveRepetida(e) ? await repoPartidas.porClaveCreacion(usuario.id, claveCreacion) : undefined;
      if (!previa) throw e;
      return this.obtenerOError(previa.id);
    }

    if (!creada.nueva) return this.obtenerOError(creada.id);
    if (apuesta > 0) await this.servicios.repoPerfiles.marcarApuestasExplicadas(usuario.id, this.servicios.reloj.ahora());
    const c = this.registrar(await this.construir((await repoPartidas.obtener(creada.id))!));
    programarBusqueda(c);
    return c;
  }

  /**
   * Salas públicas abiertas (spec 019, R1): las partidas activas están todas en memoria, así que la lista se sirve sin
   * consultar la base de datos. Sin las llenas, las de invitado ni las que no admiten más humanos.
   */
  salasPublicas(): ControladorPartida[] {
    return [...this.controladores.values()].filter(
      (c) =>
        c.partida.publica &&
        c.partida.estado === 'buscando' &&
        !c.anfitrionEsInvitado &&
        c.humanos().length < c.partida.plazasHumanas &&
        c.participantes.length < c.partida.numParticipantes,
    );
  }

  /** Resumen de la partida para un usuario (`GET /api/partidas/:id`). */
  resumen(c: ControladorPartida, usuarioId: string | undefined) {
    return resumenPartida(c, usuarioId);
  }

  // ---------- Pasarela WebSocket ----------

  /** Participante del usuario en la partida, si juega en ella. */
  async resolverParticipante(partidaId: string, usuarioId: string): Promise<string | undefined> {
    const c = await this.obtener(partidaId);
    return c?.participanteDeUsuario(usuarioId)?.id;
  }

  /** Fase y vista de la partida para un participante (instantánea al conectar). */
  async estadoVisible(partidaId: string, participanteId: string): Promise<{ fase: string; vista: unknown }> {
    const c = await this.obtenerOError(partidaId);
    return c.ejecutar(() => vistaEstado(c, participanteId));
  }

  /** Anota que un participante se conecta o se desconecta de la partida. */
  alCambiarConexion(partidaId: string, participanteId: string, conectado: boolean): void {
    const c = this.controladores.get(partidaId);
    if (!c) return;
    alCambiarConexion(c, participanteId, conectado, () => {
      if (c.partida.estado === 'abandonada') this.quitar(c.id);
    });
    // Al volver, lo que se pausó al salir desde la barra sigue con el tiempo que quedaba (research R10). Va en
    // la cola del actor antes que la instantánea `estado` de la conexión, que ya lo ve reanudado.
    if (conectado) {
      void c
        .ejecutar((ctx) => reanudarAlConectar(c, ctx, participanteId))
        .catch((err: unknown) => this.servicios.logger.error({ err, partidaId }, 'Error al reanudar la partida'));
    }
    // Los demás ven en la sala quién está conectado.
    if (c.partida.estado === 'buscando') {
      void c.ejecutar((ctx) => ctx.emitirATodos({ t: 'sala.actualizada', ...resumenSala(c) }));
    }
  }

  // ---------- Autenticación ----------

  /** Un invitado se registra: sus partidas pasan a su nueva cuenta (ya no se abandonan por desconexión). */
  async alVincularInvitado(invitadoId: string, nuevoUsuarioId: string): Promise<void> {
    await this.servicios.repoPartidas.transferirParticipaciones(invitadoId, nuevoUsuarioId);
    for (const c of this.controladores.values()) {
      let cambia = false;
      for (const p of c.participantes) {
        if (p.usuarioId === invitadoId) {
          p.usuarioId = nuevoUsuarioId;
          cambia = true;
        }
      }
      if (c.partida.anfitrionId === invitadoId) {
        c.partida = { ...c.partida, anfitrionId: nuevoUsuarioId };
        c.anfitrionEsInvitado = false;
        cambia = true;
      }
      if (cambia) {
        const apodo = c.apodos.get(invitadoId);
        if (apodo) c.apodos.set(nuevoUsuarioId, apodo);
        for (const p of c.participantes) this.servicios.temporizadores.cancelar(c.clave(`abandono:${p.id}`));
      }
    }
  }

  /** Un invitado que cierra sesión pierde sus partidas (FR-000). */
  async alCerrarSesion(usuario: UsuarioSesion): Promise<void> {
    if (usuario.tipo !== 'invitado') return;
    for (const c of [...this.controladores.values()]) {
      if (c.partida.anfitrionId !== usuario.id) continue;
      await c.ejecutar((ctx) => abandonarPartidaInvitado(c, ctx));
      this.quitar(c.id);
    }
  }

  /**
   * Elimina una cuenta registrada: desaparecen las partidas que creó y, en las ajenas, un NPC ocupa su plaza. Su
   * colección, fragmentos, compras y perfil se borran en cascada con el usuario. Los controladores en memoria de
   * esas partidas se descartan para que se reconstruyan desde la base de datos.
   */
  async eliminarCuenta(usuarioId: string): Promise<void> {
    await this.servicios.db.transaction(async (tx) => {
      await exigirOtroAdministrador(tx, usuarioId);
      await tx.delete(partidas).where(eq(partidas.anfitrionId, usuarioId));
      await tx
        .update(participantes)
        .set({ tipo: 'npc', usuarioId: null, nivelNPC: 'intermedio', controladoPorNPC: true })
        .where(eq(participantes.usuarioId, usuarioId));
      // El registro sobrevive a la cuenta, sin el texto libre de las entradas en las que aparece (spec 017, FR-047).
      await tx
        .update(registroAdmin)
        .set({ motivo: null })
        .where(and(or(and(eq(registroAdmin.objetoTipo, 'cuenta'), eq(registroAdmin.objetoId, usuarioId)), eq(registroAdmin.actorId, usuarioId)), isNotNull(registroAdmin.motivo)));
      await tx.delete(usuarios).where(eq(usuarios.id, usuarioId));
    });
    for (const c of [...this.controladores.values()]) {
      if (c.partida.anfitrionId === usuarioId || c.participantes.some((p) => p.usuarioId === usuarioId)) this.quitar(c.id);
    }
  }

  /**
   * Cierra una partida activa desde el panel o la consola (spec 017, FR-049). `adminId` es null si actúa la consola, que
   * sí puede cerrar una partida en la que juegue un administrador. `anotar` escribe el registro en la transacción del
   * cierre.
   */
  async cerrarPorAdmin(id: string, adminId: string | null, anotar: (tx: Tx, anterior: string) => Promise<void>): Promise<void> {
    const c = await this.obtenerOError(id);
    // Otro cierre acaba de retirar este controlador.
    if (c.actor.estaCerrado) throw errores.conflicto('PARTIDA_NO_ACTIVA', 'Esa partida ya no está activa');
    await c.ejecutar(async (ctx) => {
      if (!(ESTADOS_ACTIVOS as readonly string[]).includes(c.partida.estado)) throw errores.conflicto('PARTIDA_NO_ACTIVA', 'Esa partida ya no está activa');
      if (adminId && (c.partida.anfitrionId === adminId || c.participanteDeUsuario(adminId))) {
        throw errores.conflicto('PARTICIPA_ADMIN', 'Juegas en esta partida: debe cerrarla otro administrador o la consola');
      }
      await cerrarPartidaAdmin(c, ctx, this.depsTorneo?.avisos, anotar);
    });
    this.quitar(c.id);
    // Spec 019 (R10): cerrar la madre cierra sus copias abiertas; el registro es el de la madre.
    for (const hijaId of c.copias.values()) {
      const h = await this.obtener(hijaId);
      if (!h || h.partida.estado !== 'en_torneo') continue;
      await h.ejecutar((ctx) => cerrarPartidaAdmin(h, ctx, this.depsTorneo?.avisos, async () => undefined));
      this.quitar(hijaId);
    }
  }

  /** Plantillas de la partida que se pueden ver. */
  async plantillasVisibles(c: ControladorPartida) {
    return plantillasVisibles(c);
  }

  /** Partidas cargadas en memoria. */
  get activas(): number {
    return this.controladores.size;
  }

  /** Cierra todos los controladores (al apagar el servidor). */
  cerrarTodo(): void {
    for (const c of this.controladores.values()) c.cerrar();
    this.controladores.clear();
  }
}

/** Violación del índice único `partidas_anfitrion_clave_uq` (dos envíos con la misma clave a la vez). */
function esClaveRepetida(e: unknown): boolean {
  const causa = (e as { cause?: unknown })?.cause ?? e;
  return (causa as { code?: string })?.code === '23505' && String((causa as { constraint?: string }).constraint) === 'partidas_anfitrion_clave_uq';
}
