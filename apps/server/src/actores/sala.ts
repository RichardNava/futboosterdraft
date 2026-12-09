/**
 * Sala de una partida (T049; FR-000 a FR-005, FR-059).
 */
import {
  configDuelosValida,
  derivarSemilla,
  esModoDuelos,
  MINUTOS_ABANDONO_INVITADO,
  PARAMETROS_SALA_PUBLICA,
  PLAZOS_JORNADA_MIN,
  premiumActivo,
  rellenarConNPC,
  sortearAsientos,
  transicion,
  type ConfigDuelos,
  type NivelNPC,
} from '@fbd/domain';
import type { Tx } from '../admin/registro';
import type { ServicioAvisos } from '../avisos/servicio';
import { errores } from '../http/errores';
import type { ContextoComando } from './actor';
import { aplicarEstado, devolverApuestas, retenerApuesta } from './apuestas';
import { iniciarDraft } from './draft';
import { iniciarRuleta } from './ruleta';
import { identidadInicial, marcarNombreAjustado, nombresAjustados, nombresUsados } from './identidad';
import { nombresNPC } from './nombres';
import type { ControladorPartida } from './partida';
import type { FilaParticipante } from '../persistencia/repos/partidas';

/** Vista de la sala: configuración, participantes y quién puede empezar. */
export function resumenSala(c: ControladorPartida) {
  return {
    participantes: c.participantes.map((p) => ({
      id: p.id,
      nombre: c.nombreDe(p),
      tipo: p.tipo as 'humano' | 'npc',
      nivelNPC: (p.nivelNPC as NivelNPC | null) ?? null,
      conectado: p.tipo === 'npc' || c.servicios.difusor.estaConectado(c.id, p.id),
      esAnfitrion: p.usuarioId === c.partida.anfitrionId,
      /** Humano cuya plaza ocupa un NPC (abandonó): ya no cuenta como humano activo (research R11). */
      controladoPorNPC: p.controladoPorNPC === true,
      /** El nombre de su perfil lo usaba otro equipo y se le ha dado otro (spec 003, FR-043). */
      nombreAjustado: nombresAjustados.get(c)?.has(p.id) ?? false,
      /** Spec 019 (FR-004): humano ajeno en una sala sin empezar; solo el anfitrión ve el botón. */
      expulsable: c.partida.estado === 'buscando' && p.tipo === 'humano' && p.usuarioId !== c.partida.anfitrionId,
      /** Spec 019 (FR-085): dorso, marco y césped del participante; null = los de por defecto (NPC e invitados). */
      cosmeticos: { dorso: p.dorso ?? null, marco: p.marco ?? null, cesped: p.cesped ?? null },
    })),
    plazasLibres: c.partida.numParticipantes - c.participantes.length,
    modo: c.partida.modo as 'liga' | 'playoff' | 'mixto' | 'duelos' | 'ruleta',
    duelos: (c.partida.configDuelos as ConfigDuelos | null) ?? null,
    nivelRareza: c.partida.nivelRareza,
    publica: c.partida.publica,
    modalidad: c.partida.modalidad,
    apuesta: c.partida.apuesta,
    bote: c.participantes.filter((p) => p.apuestaEstado === 'retenida').length * c.partida.apuesta,
    plazoJornadaMin: c.partida.plazoJornadaMin,
    ruleta:
      c.partida.modo === 'ruleta' && c.partida.tipoRuleta
        ? { tipo: c.partida.tipoRuleta, ...((c.partida.configDuelos as ConfigDuelos | null) ?? { formacion: '4-3-3', estadoForma: true }) }
        : null,
    caducaEn: c.partida.publica && c.partida.estado === 'buscando' ? new Date(caducidadSala(c)).toISOString() : null,
    venceBusquedaEn:
      c.partida.estado === 'buscando'
        ? new Date(c.partida.creadaEn.getTime() + (c.partida.tiempos as { busquedaS: number }).busquedaS * 1000).toISOString()
        : null,
  };
}

function emitirSala(c: ControladorPartida, ctx: ContextoComando): void {
  ctx.emitirATodos({ t: 'sala.actualizada', ...resumenSala(c) });
}

/**
 * El anfitrión cambia la formación común o el Estado de forma del modo duelos (spec 005, FR-061; contracts/http-api.md):
 * solo mientras la partida está en la sala; al empezar el draft queda fijada. Es idempotente.
 */
export async function configurarDuelos(c: ControladorPartida, ctx: ContextoComando, usuarioId: string, duelos: unknown): Promise<{ duelos: ConfigDuelos }> {
  if (!c.esAnfitrion(usuarioId)) throw errores.prohibido('SOLO_ANFITRION', 'Solo el anfitrión puede elegir la formación y el Estado de forma');
  if (!esModoDuelos(c.partida.modo)) throw errores.conflicto('MODO_NO_DUELOS', 'La partida no es de Duelo de jugadores');
  if (c.partida.estado !== 'buscando') throw errores.conflicto('CONFIG_FIJADA', 'La configuración de los duelos ya no se puede cambiar');
  if (!configDuelosValida(duelos)) throw errores.validacion('CONFIG_INVALIDA', 'Formación desconocida o configuración inválida');
  const previa = c.partida.configDuelos as ConfigDuelos | null;
  // El ritmo de la Ruleta se elige al crearla: cambiar la formación no lo pierde.
  const nueva: ConfigDuelos = { formacion: duelos.formacion, estadoForma: duelos.estadoForma, ...(previa?.turnos ? { turnos: true } : {}) };
  await c.servicios.repoPartidas.guardarConfigDuelos(c.id, nueva);
  c.partida.configDuelos = nueva;
  emitirSala(c, ctx);
  return { duelos: nueva };
}

/** Cambios de la sala que el anfitrión puede hacer antes de empezar (spec 019, ronda 4: «Jugar con personas» en la sala). */
export interface CambiosSala {
  /** Solo `true`: «Ser anfitrión» publica la sala en «Buscar torneos»; no se despublica. */
  publica?: true;
  modalidad?: 'compartida' | 'independiente';
  plazoJornadaMin?: number;
}

/**
 * El anfitrión publica la sala, cambia la modalidad («Modo de sincronía») o el plazo por jornada mientras la partida sigue
 * en la sala (spec 019, ronda 4). La apuesta no cambia aquí: se retiene al crear y al unirse (FR-031). Publicar deja la
 * búsqueda y programa la caducidad de 60 min y la ausencia del anfitrión (R4). Idempotente.
 */
export async function configurarSala(c: ControladorPartida, ctx: ContextoComando, usuarioId: string, cambios: CambiosSala): Promise<void> {
  if (!c.esAnfitrion(usuarioId)) throw errores.prohibido('SOLO_ANFITRION', 'Solo el anfitrión puede cambiar la sala');
  if (c.partida.estado !== 'buscando') throw errores.conflicto('PARTIDA_INICIADA', 'La partida ya ha empezado');
  if (c.anfitrionEsInvitado) throw errores.prohibido('SOLO_REGISTRADOS', 'Regístrate para jugar torneos con otras personas');
  if (cambios.modalidad === 'independiente' && c.partida.apuesta > 0) {
    throw errores.validacion('APUESTA_SOLO_COMPARTIDA', 'Un torneo con apuesta solo puede jugarse en la modalidad compartida');
  }
  if (cambios.plazoJornadaMin !== undefined && !(PLAZOS_JORNADA_MIN as readonly number[]).includes(cambios.plazoJornadaMin)) {
    throw errores.validacion('PLAZO_INVALIDO', 'Plazo por jornada no admitido');
  }
  const publicar = cambios.publica === true && !c.partida.publica;
  const publicadaEn = publicar ? new Date(c.servicios.reloj.ahora()) : c.partida.publicadaEn;
  const nueva = {
    ...c.partida,
    publica: c.partida.publica || publicar,
    publicadaEn,
    modalidad: cambios.modalidad ?? c.partida.modalidad,
    plazoJornadaMin: cambios.plazoJornadaMin ?? c.partida.plazoJornadaMin,
  };
  await c.servicios.repoPartidas.guardarSala(c.id, nueva);
  c.partida = nueva;
  if (publicar) {
    c.servicios.temporizadores.cancelar(c.clave('busqueda'));
    programarBusqueda(c);
  }
  emitirSala(c, ctx);
}

/** Fin de los 60 min de una sala pública sin empezar (spec 019, FR-005). */
function caducidadSala(c: ControladorPartida): number {
  return (c.partida.publicadaEn ?? c.partida.creadaEn).getTime() + PARAMETROS_SALA_PUBLICA.caducidadMin * 60_000;
}

/** Cancela la sala pública desde un temporizador, si sigue en la sala. */
function cancelarDesdeTemporizador(c: ControladorPartida, motivo: string): void {
  void c
    .ejecutar(async (ctx) => {
      if (c.partida.estado === 'buscando') await cancelarPartida(c, ctx, motivo);
    })
    .catch((err: unknown) => c.servicios.logger.error({ err, partidaId: c.id }, 'Error al cancelar la sala pública'));
}

/** El anfitrión de una sala pública lleva 10 min sin conexión: se cancela (spec 019, FR-005, R4). */
function programarAnfitrionAusente(c: ControladorPartida, desde: number): void {
  c.servicios.temporizadores.programar(c.clave('anfitrion-ausente'), desde + PARAMETROS_SALA_PUBLICA.anfitrionAusenteMin * 60_000, () =>
    cancelarDesdeTemporizador(c, 'El anfitrión no ha vuelto a la sala: el torneo se ha cancelado'),
  );
}

/**
 * Programa el temporizador de búsqueda (FR-003): al vencer, se rellenan las plazas y empieza el draft. Una sala pública
 * no tiene búsqueda (spec 019, R4): empieza al llenarse o con «Empezar», y caduca a los 60 min o con el anfitrión 10 min
 * fuera. Hasta que se conecta, el anfitrión cuenta como desconectado.
 */
export function programarBusqueda(c: ControladorPartida): void {
  if (c.partida.estado !== 'buscando') return;
  if (c.partida.publica) {
    c.servicios.temporizadores.programar(c.clave('caducidad-sala'), caducidadSala(c), () =>
      cancelarDesdeTemporizador(c, 'Nadie empezó el torneo en 60 minutos: se ha cancelado'),
    );
    const anfitrion = c.participanteDeUsuario(c.partida.anfitrionId);
    if (anfitrion && !c.servicios.difusor.estaConectado(c.id, anfitrion.id)) programarAnfitrionAusente(c, c.servicios.reloj.ahora());
    return;
  }
  const venceEn = c.partida.creadaEn.getTime() + (c.partida.tiempos as { busquedaS: number }).busquedaS * 1000;
  c.servicios.temporizadores.programar(c.clave('busqueda'), venceEn, () => {
    void c
      .ejecutar(async (ctx) => {
        if (c.partida.estado === 'buscando') await iniciar(c, ctx);
      })
      .catch((err: unknown) => c.servicios.logger.error({ err, partidaId: c.id }, 'Error al vencer la búsqueda'));
  });
}

/**
 * Une a un usuario a la partida (o devuelve su participante si ya está). Spec 019: quien fue expulsado no vuelve (R3); con
 * apuesta, exige haberla aceptado por su importe y la retiene en la misma transacción (FR-031, FR-037). Una sala pública
 * empieza sola al llenarse (R4).
 */
export async function unirse(c: ControladorPartida, ctx: ContextoComando, usuarioId: string, apuestaAceptada?: number): Promise<string> {
  const existente = c.participantes.find((p) => p.usuarioId === usuarioId);
  if (existente?.controladoPorNPC) throw errores.prohibido('NO_PARTICIPA', 'Abandonaste esta partida');
  if (existente) return existente.id;
  if (c.partida.estado !== 'buscando') throw errores.conflicto('PARTIDA_INICIADA', 'La partida ya ha empezado');
  if (await c.servicios.repoPartidas.estaExpulsado(c.id, usuarioId)) throw errores.prohibido('EXPULSADO', 'El anfitrión te ha expulsado de este torneo');
  const humanos = c.humanos().length;
  if (c.participantes.length >= c.partida.numParticipantes || humanos >= c.partida.plazasHumanas) {
    throw errores.conflicto('PARTIDA_COMPLETA', 'No quedan plazas libres');
  }
  // Spec 019, ronda 4: las apuestas son para cuentas con el pase premium.
  if (c.partida.apuesta > 0 && !premiumActivo(await c.servicios.economia.estadoPremium(usuarioId), c.servicios.reloj.ahora())) {
    throw errores.prohibido('APUESTA_SOLO_PREMIUM', 'Este torneo tiene apuesta: para unirte necesitas el pase premium');
  }
  if (c.partida.apuesta > 0 && apuestaAceptada !== c.partida.apuesta) {
    throw errores.conflicto('APUESTA_NO_ACEPTADA', `Este torneo tiene una apuesta de ${c.partida.apuesta} fragmentos: acéptala para unirte`, { apuesta: c.partida.apuesta });
  }
  const apodo = c.apodos.get(usuarioId) ?? (await c.servicios.repoPartidas.apodos([usuarioId])).get(usuarioId) ?? 'Jugador';
  c.apodos.set(usuarioId, apodo);
  // Solo se unen usuarios registrados (`POST /unirse` lo exige): pueden traer su perfil.
  const identidad = await identidadInicial(c.servicios, { id: usuarioId, apodo, tipo: 'registrado' }, nombresUsados(c));
  const { db, repoPartidas } = c.servicios;
  const fila = await db.transaction(async (tx) => {
    await repoPartidas.bloquearCupo(tx, usuarioId);
    await repoPartidas.comprobarCupo(tx, usuarioId, 'registrado');
    const nueva = await repoPartidas.anadirHumano(c.id, usuarioId, identidad.nombre, tx, identidad.equipaciones, identidad);
    await retenerApuesta(c, tx, nueva);
    return nueva;
  });
  if (c.partida.apuesta > 0) await c.servicios.repoPerfiles.marcarApuestasExplicadas(usuarioId, c.servicios.reloj.ahora());
  c.participantes.push(fila);
  if (identidad.ajustado) marcarNombreAjustado(c, fila.id);
  emitirSala(c, ctx);
  if (c.partida.publica && (c.humanos().length >= c.partida.plazasHumanas || c.participantes.length >= c.partida.numParticipantes)) await iniciar(c, ctx);
  return fila.id;
}

/**
 * Sale de la sala (spec 019, R3): borra su plaza y le devuelve la apuesta en la misma transacción. Si sale el anfitrión,
 * la partida se cancela (FR-006). Idempotente: salir de una sala en la que ya no se está no hace nada.
 */
export async function salir(c: ControladorPartida, ctx: ContextoComando, usuarioId: string): Promise<void> {
  // El estado va antes: una cuenta ajena no recibe 204 de una partida empezada (SEG-000, spec 017).
  if (c.partida.estado !== 'buscando') throw errores.conflicto('PARTIDA_INICIADA', 'La partida ya ha empezado: para dejarla, abandónala');
  const p = c.participanteDeUsuario(usuarioId);
  if (!p) return;
  if (c.esAnfitrion(usuarioId)) {
    await cancelarPartida(c, ctx, 'El anfitrión ha salido de la sala: el torneo se ha cancelado');
    return;
  }
  await quitarDeSala(c, p);
  emitirSala(c, ctx);
}

/**
 * El anfitrión expulsa a un humano de la sala (spec 019, FR-004, R3): pierde la plaza, recupera la apuesta, recibe
 * `sala.expulsado` y un aviso, y no puede volver a unirse.
 */
export async function expulsar(c: ControladorPartida, ctx: ContextoComando, usuarioId: string, participanteId: string, avisos?: ServicioAvisos): Promise<void> {
  if (!c.esAnfitrion(usuarioId)) throw errores.prohibido('SOLO_ANFITRION', 'Solo el anfitrión puede expulsar');
  if (c.partida.estado !== 'buscando') throw errores.conflicto('PARTIDA_INICIADA', 'La partida ya ha empezado');
  const p = c.participante(participanteId);
  if (!p || p.tipo !== 'humano' || !p.usuarioId || p.usuarioId === usuarioId) throw errores.validacion('NO_EXPULSABLE', 'Solo se puede expulsar a otra persona de la sala');
  const expulsado = p.usuarioId;
  await quitarDeSala(c, p, (tx) => c.servicios.repoPartidas.expulsar(c.id, expulsado, usuarioId, c.servicios.reloj.ahora(), tx));
  ctx.emitirA(p.id, { t: 'sala.expulsado', partidaId: c.id });
  emitirSala(c, ctx);
  try {
    await avisos?.avisar([{ usuarioId: expulsado, tipo: 'expulsado', partidaId: c.id, texto: `El anfitrión te ha expulsado de la sala del torneo.${c.partida.apuesta > 0 ? ' Se te ha devuelto la apuesta.' : ''}` }]);
  } catch (err) {
    c.servicios.logger.warn({ err, partidaId: c.id }, 'Expulsado, pero no se pudo guardar el aviso');
  }
}

/** Borra la plaza y devuelve la apuesta en una transacción; la memoria cambia al confirmarse. */
async function quitarDeSala(c: ControladorPartida, p: FilaParticipante, ademas?: (tx: Tx) => Promise<void>): Promise<void> {
  await c.servicios.db.transaction(async (tx) => {
    await devolverApuestas(c, tx, [p]);
    await c.servicios.repoPartidas.quitarParticipante(p.id, tx);
    await ademas?.(tx);
  });
  c.participantes = c.participantes.filter((x) => x.id !== p.id);
}

/** El anfitrión añade un NPC del nivel dado. */
export async function anadirNPC(c: ControladorPartida, ctx: ContextoComando, usuarioId: string, nivel: NivelNPC): Promise<string> {
  if (!c.esAnfitrion(usuarioId)) throw errores.prohibido('SOLO_ANFITRION', 'Solo el anfitrión puede añadir NPC');
  if (c.partida.estado !== 'buscando') throw errores.conflicto('PARTIDA_INICIADA', 'La partida ya ha empezado');
  if (c.participantes.length >= c.partida.numParticipantes) {
    throw errores.conflicto('PARTIDA_COMPLETA', 'No quedan plazas libres');
  }
  const usados = new Set(c.participantes.map((p) => p.nombreEquipo));
  const [nombre] = nombresNPC(1, derivarSemilla(c.partida.semilla, `npc:${c.participantes.length}`), usados);
  const fila = await c.servicios.repoPartidas.anadirNPC(c.id, nivel, nombre!);
  c.participantes.push(fila);
  emitirSala(c, ctx);
  return fila.id;
}

/** Rellena las plazas libres con NPC de los niveles que marca la dificultad de la partida (003/FR-038a). */
async function rellenarPlazas(c: ControladorPartida): Promise<void> {
  const libres = c.partida.numParticipantes - c.participantes.length;
  if (libres <= 0) return;
  const niveles = rellenarConNPC(libres, derivarSemilla(c.partida.semilla, `relleno:${c.participantes.length}`), c.partida.dificultad);
  const usados = new Set(c.participantes.map((p) => p.nombreEquipo));
  const nombres = nombresNPC(libres, derivarSemilla(c.partida.semilla, `nombres:${c.participantes.length}`), usados);
  for (const [i, nivel] of niveles.entries()) {
    c.participantes.push(await c.servicios.repoPartidas.anadirNPC(c.id, nivel, nombres[i]!));
  }
}

/** Empieza el draft: rellena plazas, sortea asientos (FR-005) y crea las mesas. */
export async function iniciar(c: ControladorPartida, ctx: ContextoComando, usuarioId?: string): Promise<void> {
  if (usuarioId !== undefined && !c.esAnfitrion(usuarioId)) {
    throw errores.prohibido('SOLO_ANFITRION', 'Solo el anfitrión puede iniciar la partida');
  }
  if (c.partida.estado !== 'buscando') throw errores.conflicto('PARTIDA_INICIADA', 'La partida ya ha empezado');
  c.servicios.temporizadores.cancelar(c.clave('busqueda'));
  c.servicios.temporizadores.cancelar(c.clave('caducidad-sala'));
  c.servicios.temporizadores.cancelar(c.clave('anfitrion-ausente'));
  // FR-032: con un solo humano no hay bote; se le devuelve la apuesta.
  if (c.partida.apuesta > 0 && c.humanos().length === 1) {
    const devueltas = await c.servicios.db.transaction((tx) => devolverApuestas(c, tx, c.humanos()));
    aplicarEstado(c, devueltas, 'devuelta');
  }
  await rellenarPlazas(c);

  const ordenados = [...c.participantes].sort((a, b) => a.id.localeCompare(b.id)).map((p) => p.id);
  const sorteados = sortearAsientos(ordenados, derivarSemilla(c.partida.semilla, 'asientos'));
  // Playoff de 16: dos drafts separados de 8 (FR-052).
  const asientos = c.partida.numParticipantes === 16 ? [sorteados.slice(0, 8), sorteados.slice(8)] : [sorteados];
  emitirSala(c, ctx);
  // Spec 019 (R16): el Modo Ruleta sustituye el draft de sobres.
  if (c.partida.modo === 'ruleta') await iniciarRuleta(c, ctx, sorteados);
  else await iniciarDraft(c, ctx, asientos);
  const { emitirEstadoATodos } = await import('./vistas');
  await emitirEstadoATodos(c, ctx);
}

/**
 * Cancela una partida que aún no ha empezado el draft (transición `cancelar`) y devuelve, una sola vez, lo cobrado por
 * su nivel de rareza (spec 013, FR-033) y las apuestas (spec 019, FR-034), en la transacción del cambio de estado.
 */
export async function cancelarPartida(c: ControladorPartida, ctx: ContextoComando, mensaje = 'La partida se ha cancelado'): Promise<void> {
  if (c.partida.estado !== 'buscando') return;
  const devueltas = await c.servicios.db.transaction(async (tx) => {
    await c.servicios.repoPartidas.actualizarEstado(c.id, 'cancelada', tx);
    if (c.partida.cobroRareza !== null) await c.servicios.economia.devolverCobroRareza(c.id, tx);
    return devolverApuestas(c, tx, c.participantes);
  });
  aplicarEstado(c, devueltas, 'devuelta');
  c.partida = { ...c.partida, estado: transicion('buscando', 'cancelar') };
  c.cancelarTemporizadores();
  ctx.emitirATodos({ t: 'error', codigo: 'PARTIDA_CANCELADA', mensaje });
}

/** Pasa la partida a "abandonada" (partida de invitado). */
export async function abandonarPartidaInvitado(c: ControladorPartida, ctx: ContextoComando): Promise<void> {
  if (!['buscando', 'en_draft', 'en_torneo'].includes(c.partida.estado)) return;
  // Sale de `buscando` sin draft: si el nivel se cobró, se devuelve (spec 013, FR-033).
  if (c.partida.estado === 'buscando' && c.partida.cobroRareza !== null) await c.servicios.economia.devolverCobroRareza(c.id);
  // Spec 019 (SC-007): sin nadie que pueda cobrar el bote, cada uno recupera lo apostado.
  const devueltas = await c.servicios.db.transaction((tx) => devolverApuestas(c, tx, c.participantes, true));
  aplicarEstado(c, devueltas, 'devuelta');
  await c.servicios.repoPartidas.actualizarEstado(c.id, 'abandonada');
  c.partida = { ...c.partida, estado: transicion(c.partida.estado as 'en_draft', 'abandonar_invitado') };
  c.cancelarTemporizadores();
  ctx.emitirATodos({ t: 'error', codigo: 'PARTIDA_ABANDONADA', mensaje: 'La partida se ha abandonado' });
  // Spec 019 (R10): una copia abandonada puede cerrar su madre.
  if (c.partida.partidaOrigenId) await c.alCerrarCopia?.();
}

/**
 * Cierre por un administrador (spec 017, FR-049, R21): sin premios, con un aviso genérico; el motivo queda solo en el
 * registro. Como en cualquier salida de `buscando`, devuelve el cobro del nivel de rareza. Estado, devolución y registro
 * van en una transacción (SEG-034); la memoria solo cambia si se confirma.
 */
export async function cerrarPartidaAdmin(
  c: ControladorPartida,
  ctx: ContextoComando,
  avisos: ServicioAvisos | undefined,
  anotar: (tx: Tx, anterior: string) => Promise<void>,
): Promise<void> {
  const anterior = c.partida.estado;
  const estado = transicion(anterior as 'en_draft', 'cerrar_admin');
  const devueltas = await c.servicios.db.transaction(async (tx) => {
    if (anterior === 'buscando' && c.partida.cobroRareza !== null) await c.servicios.economia.devolverCobroRareza(c.id, tx);
    // Spec 019 (FR-034): cada humano recupera lo que apostó, también quien la había perdido, porque no hay bote.
    const ids = await devolverApuestas(c, tx, c.participantes, true);
    await c.servicios.repoPartidas.actualizarEstado(c.id, estado, tx);
    await anotar(tx, anterior);
    return ids;
  });
  aplicarEstado(c, devueltas, 'devuelta');
  c.partida = { ...c.partida, estado };
  c.cancelarTemporizadores();
  if (c.jornada) {
    c.servicios.temporizadores.cancelar(c.clave(`plazo:${c.jornada.numero}`));
    c.servicios.temporizadores.cancelar(c.clave(`aviso-plazo:${c.jornada.numero}`));
  }
  // Lo que ya estaba en la cola no puede abrir ni seguir partidos de una partida cerrada.
  c.jornada = null;
  c.partidosEnCurso.clear();
  const texto = 'Un administrador ha cerrado esta partida. No se reparten premios.';
  const usuarioIds = c.participantes.flatMap((p) => (p.tipo === 'humano' && p.usuarioId ? [p.usuarioId] : []));
  try {
    await avisos?.avisar(usuarioIds.map((usuarioId) => ({ usuarioId, tipo: 'partida_cerrada' as const, partidaId: c.id, texto })));
  } catch (err) {
    c.servicios.logger.warn({ err, partidaId: c.id }, 'Partida cerrada, pero no se pudo guardar el aviso');
  }
  ctx.emitirATodos({ t: 'error', codigo: 'PARTIDA_CERRADA', mensaje: texto });
}

/**
 * Seguimiento de la conexión del invitado: tras 10 minutos seguidos sin conexión, su partida se
 * abandona; si vuelve antes, continúa donde lo dejó.
 */
export function alCambiarConexion(
  c: ControladorPartida,
  participanteId: string,
  conectado: boolean,
  alAbandonar: () => void,
): void {
  const p = c.participante(participanteId);
  if (!p || p.tipo !== 'humano') return;
  const clave = c.clave(`abandono:${participanteId}`);
  if (conectado) {
    c.desconectados.delete(participanteId);
    c.servicios.temporizadores.cancelar(clave);
    if (p.usuarioId === c.partida.anfitrionId) c.servicios.temporizadores.cancelar(c.clave('anfitrion-ausente'));
    return;
  }
  const ahora = c.servicios.reloj.ahora();
  c.desconectados.set(participanteId, ahora);
  // Spec 019 (FR-005): el anfitrión de una sala pública tiene 10 min para volver.
  if (c.partida.publica && c.partida.estado === 'buscando' && p.usuarioId === c.partida.anfitrionId) programarAnfitrionAusente(c, ahora);
  if (!c.anfitrionEsInvitado || p.usuarioId !== c.partida.anfitrionId) return;
  c.servicios.temporizadores.programar(clave, ahora + MINUTOS_ABANDONO_INVITADO * 60_000, () => {
    void c
      .ejecutar(async (ctx) => {
        if (c.desconectados.has(participanteId)) await abandonarPartidaInvitado(c, ctx);
      })
      .then(alAbandonar)
      .catch((err: unknown) => c.servicios.logger.error({ err, partidaId: c.id }, 'Error al abandonar la partida'));
  });
}
