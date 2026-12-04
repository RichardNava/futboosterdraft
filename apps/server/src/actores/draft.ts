/**
 * Draft en el servidor (T050; FR-006 a FR-013).
 *
 * - Genera los sobres de cada mesa al empezar y los persiste.
 * - Abre cada turno: los NPC eligen al instante; a cada humano se le envía su propio sobre.
 * - Procesa las elecciones (validadas por el dominio) y las persiste antes de anunciarlas.
 * - Cada paso (una elección, un vencimiento) se calcula entero con el dominio y se guarda en una sola transacción
 *   (spec 010, R9): la elección que cierra el turno, las automáticas, la mesa resuelta y las elecciones NPC del
 *   turno nuevo. El actor retiene los mensajes hasta que el comando termina, así que salen después del commit.
 * - `draft.progreso` nunca revela qué carta se eligió.
 * - Al vencer el plazo, elige automáticamente por quien falte y se lo comunica (`draft.eleccion_auto`).
 * - Al terminar todas las mesas, guarda las plantillas y pasa la partida a `en_torneo`.
 */
import { elegirCartaDetallada } from '@fbd/ai';
import {
  crearMesa,
  derivarSemilla,
  elegir,
  equipacionesAleatorias,
  ErrorDraft,
  generarMesa,
  parametrosActuales,
  repartoDe,
  plantillas,
  resolverTurno,
  sobreDe,
  todosEligieron,
  transicion,
  vistaParticipante,
  type Eleccion,
  type Mesa,
  type NivelNPC,
  esModoDuelos,
} from '@fbd/domain';
import type { ContextoComando } from './actor';
import { avisarCopias, crearCopias, repartiraCopias } from './copias';
import { alineacionAutomatica, dorsalesIniciales } from './equipo';
import type { ControladorPartida } from './partida';
import { fase, renombrar } from '../observabilidad/desglose';
import type { Ejecutor } from '../persistencia/db';

/** Lo que deja un paso del draft, para guardarlo de una vez (spec 010, R9). */
interface Escrituras {
  elecciones: { mesaId: string; eleccion: Eleccion; registradaEn: number }[];
  /** Último estado de cada mesa cambiada: el turno resuelto y el margen de animación van en una sola escritura. */
  mesas: Map<string, Mesa>;
  /** Inicio de la primera resolución de turno del paso, para `turnoDraftResolucionMs`. */
  inicioResolucion?: number;
}

/**
 * Ejecuta un paso del draft: `paso` calcula sin tocar la base de datos (cambia las mesas en memoria, anota qué
 * guardar y emite) y devuelve si el draft ha terminado. Después se guarda todo y, si toca, se cierra el draft.
 */
async function aplicar(c: ControladorPartida, ctx: ContextoComando, paso: (w: Escrituras) => boolean): Promise<void> {
  const previas = c.mesas.map((m) => m.mesa);
  const w: Escrituras = { elecciones: [], mesas: new Map() };
  let terminado: boolean;
  try {
    terminado = paso(w);
    await guardar(c, w);
  } catch (e) {
    // Lo que no se ha guardado tampoco queda en memoria; los mensajes retenidos se descartan con el comando.
    c.mesas.forEach((m, i) => (m.mesa = previas[i]!));
    throw e;
  }
  if (terminado) await terminarDraft(c, ctx);
  if (w.inicioResolucion !== undefined) c.servicios.metricas.turnoDraftResolucionMs.observe(Date.now() - w.inicioResolucion);
}

async function guardar(c: ControladorPartida, w: Escrituras): Promise<void> {
  const { db, repoDraft } = c.servicios;
  const escribir = async (e: Ejecutor) => {
    await repoDraft.guardarElecciones(w.elecciones, e);
    for (const [id, mesa] of w.mesas) await repoDraft.actualizarMesa(id, mesa, e);
  };
  // Sin mesas que actualizar es una sola consulta (una elección que no cierra el turno): no hace falta transacción.
  if (w.mesas.size === 0) await escribir(db);
  else await db.transaction(escribir);
}

function anotarElecciones(w: Escrituras, m: { id: string; mesa: Mesa }, desde: number, registradaEn: number): void {
  for (const eleccion of m.mesa.elecciones.slice(desde)) w.elecciones.push({ mesaId: m.id, eleccion, registradaEn });
}

/** Crea las mesas (1, o 2 de 8 en el playoff de 16) a partir de los participantes ya sentados. */
export async function iniciarDraft(c: ControladorPartida, ctx: ContextoComando, asientos: string[][]): Promise<void> {
  const { reloj, repoDraft, repoPartidas, db } = c.servicios;
  const catalogo = c.catalogo;
  const ahora = reloj.ahora();
  // La foto de la colección activa del anfitrión o, si no hay, Core (spec 006, R12; FR-016: los cupos no cambian).
  const pool = catalogo.poolPartida(c.partida);
  const tiempos = c.partida.tiempos as { turnoDraftS: number };

  const nuevas = asientos.map((participantes, indice) => {
    const semilla = derivarSemilla(c.partida.semilla, `mesa:${indice}`);
    // Spec 013 (FR-016): el reparto del nivel de rareza de la partida, igual en todas las mesas.
    const sobres = generarMesa(pool, participantes.length, semilla, parametrosActuales(), repartoDe(parametrosActuales(), c.partida.nivelRareza));
    const mesa = crearMesa({
      participantes,
      sobres,
      medias: catalogo.medias(sobres.flatMap((s) => s.cartas)),
      ahora,
      turnoS: tiempos.turnoDraftS,
    });
    return { indice, semilla, mesa };
  });

  await db.transaction(async (tx) => {
    await repoPartidas.asignarAsientos(
      nuevas.flatMap((m) => m.mesa.participantes.map((participanteId, asiento) => ({ participanteId, mesaIndice: m.indice, asiento }))),
      tx,
    );
    for (const m of nuevas) {
      const id = await repoDraft.crearMesa({ partidaId: c.id, indice: m.indice, semilla: m.semilla, mesa: m.mesa }, tx);
      c.mesas.push({ id, indice: m.indice, semilla: m.semilla, mesa: m.mesa });
    }
    await repoPartidas.actualizarEstado(c.id, 'en_draft', tx);
  });
  c.partida = { ...c.partida, estado: transicion(c.partida.estado as 'buscando', 'iniciar_draft') };
  for (const p of c.participantes) {
    const m = c.mesas.find((x) => x.mesa.participantes.includes(p.id));
    if (m) p.asiento = m.mesa.participantes.indexOf(p.id);
  }

  await aplicar(c, ctx, (w) => c.mesas.map((m) => abrirTurno(c, ctx, m.indice, w)).includes(true));
}

/** Abre el turno actual de una mesa: elecciones NPC, envío de sobres y temporizador. Devuelve si el draft ha terminado. */
function abrirTurno(c: ControladorPartida, ctx: ContextoComando, indice: number, w: Escrituras): boolean {
  const m = c.mesas.find((x) => x.indice === indice);
  if (!m || m.mesa.estado !== 'en_turno') return false;
  // Los NPC eligen al abrirse el turno: nunca después de su vencimiento. Entre que se calcula el vencimiento y este
  // punto hay esperas a la base de datos; si mientras tanto el reloj ha avanzado más que la duración del turno (bajo
  // mucha carga o con el reloj simulado), elegir con la hora actual lanzaría TURNO_CERRADO y el draft se quedaría
  // parado. Si el turno ya ha vencido, su temporizador lo resuelve enseguida.
  const ahora = Math.min(c.servicios.reloj.ahora(), m.mesa.venceEn);

  // Los NPC eligen al instante (con el mismo límite de tiempo que los humanos, FR-057).
  const antes = m.mesa.elecciones.length;
  for (const pid of m.mesa.participantes) {
    const p = c.participante(pid);
    if (p?.tipo !== 'npc' && !p?.controladoPorNPC) continue;
    // La IA del NPC calcula en el hilo principal: es la fase `calculo` del desglose (spec 010).
    const jugadorId = fase('calculo', () => eleccionNPC(c, m.mesa, m.semilla, pid, (p.nivelNPC as NivelNPC | null) ?? 'intermedio'));
    m.mesa = elegir(m.mesa, pid, jugadorId, ahora, 'npc');
  }
  anotarElecciones(w, m, antes, ahora);

  if (todosEligieron(m.mesa)) return resolver(c, ctx, indice, w);
  // El turno 1 de cada ronda abre el sobre propio: animación de apertura y su margen de tiempo, que no resta
  // tiempo de elección (FR-006 a FR-008; research R17). Solo en este primer envío, nunca al reconectar.
  const animacion = m.mesa.turno === 1;
  if (animacion) {
    m.mesa = { ...m.mesa, venceEn: m.mesa.venceEn + parametrosActuales().draft.margenAnimacionS * 1000 };
    w.mesas.set(m.id, m.mesa);
  }
  for (const pid of m.mesa.participantes) {
    const p = c.participante(pid);
    if (p?.tipo === 'humano' && !p.controladoPorNPC) ctx.emitirA(pid, { ...mensajeTurno(c, m.indice, m.mesa, pid), animacion });
  }
  emitirProgreso(c, ctx, m.mesa);
  programarTurno(c, indice);
  return false;
}

/** Programa el vencimiento del turno abierto de una mesa (al abrirlo, al reanudarlo o al rehidratar). */
export function programarTurno(c: ControladorPartida, indice: number): void {
  const m = c.mesas.find((x) => x.indice === indice);
  if (!m) return;
  c.servicios.temporizadores.programar(c.clave(`turno:${indice}`), m.mesa.venceEn + 1, () => {
    void c.ejecutar((ctx) => vencerTurno(c, ctx, indice)).catch((err: unknown) =>
      c.servicios.logger.error({ err, partidaId: c.id }, 'Error al vencer un turno de draft'),
    );
  });
}

/**
 * NPC PRO que ya tomaron su decisión dudosa (spec 003, FR-037b), por mesa y participante. Vive en memoria: tras
 * un reinicio, en el peor caso, un PRO podría tomar una segunda (no afecta a la validez del draft).
 */
const dudosasHechas = new WeakMap<ControladorPartida, Set<string>>();

/** Carta que elige un NPC según su nivel (T128): mira su sobre, su plantilla parcial y cuántos quedan en la mesa. */
function eleccionNPC(c: ControladorPartida, mesa: Mesa, semillaMesa: string, pid: string, nivel: NivelNPC): number {
  const catalogo = c.catalogo;
  const sobre = sobreDe(mesa, pid).restantes.map((id) => catalogo.jugador(id));
  const parcial = vistaParticipante(mesa, pid).misElecciones.map((id) => catalogo.jugador(id));
  const semilla = derivarSemilla(semillaMesa, `npc:${pid}:${mesa.ronda}:${mesa.turno}`);
  let hechas = dudosasHechas.get(c);
  if (!hechas) dudosasHechas.set(c, (hechas = new Set()));
  const clave = `${semillaMesa}:${pid}`;
  const r = elegirCartaDetallada(nivel, sobre, parcial, mesa.ronda, mesa.turno, semilla, {
    participantes: mesa.participantes.length,
    semillaDraft: derivarSemilla(semillaMesa, `npc:${pid}:draft`),
    dudosaHecha: hechas.has(clave),
  });
  if (r.error === 'dudosa') hechas.add(clave);
  return r.id;
}

type ResultadoEleccion = { ok: true } | { ok: false; error: { codigo: string; mensaje: string } };

/** Elección manual de un participante humano (mensaje `draft.elegir`). */
export async function procesarEleccion(
  c: ControladorPartida,
  ctx: ContextoComando,
  participanteId: string,
  datos: { ronda: number; turno: number; jugadorId: number },
): Promise<ResultadoEleccion> {
  const m = c.mesaDe(participanteId);
  if (!m || c.partida.estado !== 'en_draft') {
    return { ok: false, error: { codigo: 'DRAFT_NO_ACTIVO', mensaje: 'No hay un draft en curso' } };
  }
  const ahora = c.servicios.reloj.ahora();
  if (m.mesa.estado !== 'en_turno' || datos.ronda !== m.mesa.ronda || datos.turno !== m.mesa.turno) {
    return { ok: false, error: { codigo: 'TURNO_CERRADO', mensaje: 'El turno ya está cerrado' } };
  }
  let nueva: Mesa;
  try {
    nueva = elegir(m.mesa, participanteId, datos.jugadorId, ahora, 'manual');
  } catch (e) {
    if (e instanceof ErrorDraft) return { ok: false, error: { codigo: e.codigo, mensaje: e.message } };
    throw e;
  }
  await aplicar(c, ctx, (w) => {
    const antes = m.mesa.elecciones.length;
    m.mesa = nueva;
    anotarElecciones(w, m, antes, ahora);
    emitirProgreso(c, ctx, m.mesa);
    if (!todosEligieron(m.mesa)) return false;
    // Esta elección cierra el turno: en el desglose por fases es una entrega de sobre (spec 010).
    renombrar('entrega_sobre');
    return resolver(c, ctx, m.indice, w);
  });
  return { ok: true };
}

/**
 * Un humano abandona durante el draft (FR-019; research R11): su plaza pasa a un NPC intermedio que, si no
 * había elegido en el turno abierto, elige al instante; el turno se resuelve en cuanto han elegido todos.
 */
export async function abandonarDraft(c: ControladorPartida, ctx: ContextoComando, participanteId: string): Promise<void> {
  const m = c.mesaDe(participanteId);
  if (!m || m.mesa.estado !== 'en_turno') return;
  const yaEligio = m.mesa.elecciones.some((e) => e.participanteId === participanteId && e.ronda === m.mesa.ronda && e.turno === m.mesa.turno);
  await aplicar(c, ctx, (w) => {
    if (!yaEligio) {
      const ahora = Math.min(c.servicios.reloj.ahora(), m.mesa.venceEn);
      const antes = m.mesa.elecciones.length;
      m.mesa = elegir(m.mesa, participanteId, eleccionNPC(c, m.mesa, m.semilla, participanteId, 'intermedio'), ahora, 'npc');
      anotarElecciones(w, m, antes, ahora);
    }
    emitirProgreso(c, ctx, m.mesa);
    return todosEligieron(m.mesa) && resolver(c, ctx, m.indice, w);
  });
}

/** Vencimiento del plazo de un turno. */
async function vencerTurno(c: ControladorPartida, ctx: ContextoComando, indice: number): Promise<void> {
  const m = c.mesas.find((x) => x.indice === indice);
  // Una mesa pausada (research R10) no vence: el turno sigue al reanudarse.
  if (!m || m.pausa || m.mesa.estado !== 'en_turno' || c.servicios.reloj.ahora() <= m.mesa.venceEn) return;
  await aplicar(c, ctx, (w) => resolver(c, ctx, indice, w));
}

/** Resuelve el turno de una mesa y abre el siguiente. Devuelve si el draft ha terminado (todas las mesas). */
function resolver(c: ControladorPartida, ctx: ContextoComando, indice: number, w: Escrituras): boolean {
  const m = c.mesas.find((x) => x.indice === indice)!;
  const { reloj, temporizadores } = c.servicios;
  const catalogo = c.catalogo;
  const ahora = reloj.ahora();
  w.inicioResolucion ??= Date.now();
  temporizadores.cancelar(c.clave(`turno:${indice}`));

  const antes = m.mesa.elecciones.length;
  m.mesa = resolverTurno(m.mesa, ahora);
  const automaticas = m.mesa.elecciones.slice(antes);
  anotarElecciones(w, m, antes, ahora);
  w.mesas.set(m.id, m.mesa);

  for (const e of automaticas) {
    if (c.participante(e.participanteId)?.tipo !== 'humano') continue;
    ctx.emitirA(e.participanteId, {
      t: 'draft.eleccion_auto',
      ronda: e.ronda,
      turno: e.turno,
      jugador: catalogo.resumen(e.jugadorId),
    });
  }

  if (m.mesa.estado === 'terminada') return c.mesas.every((x) => x.mesa.estado === 'terminada');
  return abrirTurno(c, ctx, indice, w);
}

async function terminarDraft(c: ControladorPartida, ctx: ContextoComando): Promise<void> {
  const todas: Record<string, number[]> = {};
  for (const m of c.mesas) Object.assign(todas, plantillas(m.mesa));
  await finalizarDraft(c, ctx, todas);
}

/**
 * Cierra el draft con las plantillas de cada participante: equipaciones, dorsales, torneo o copias (spec 019, R10). Lo
 * usan el draft de sobres y la Ruleta (spec 019, R16); `antesDeCerrar` escribe en la misma transacción.
 */
export async function finalizarDraft(
  c: ControladorPartida,
  ctx: ContextoComando,
  todas: Record<string, number[]>,
  antesDeCerrar?: (tx: Ejecutor) => Promise<void>,
): Promise<void> {
  const { repoDraft, repoPartidas, db } = c.servicios;
  const catalogo = c.catalogo;
  let copias: Map<string, string> | null = null;
  await db.transaction(async (tx) => {
    await repoDraft.guardarPlantillas(todas, tx);
    // Cada equipo sin equipaciones (las del perfil se conservan, spec 003) recibe unas aleatorias (FR-031b).
    for (const p of c.participantes) {
      if (p.equipaciones) continue;
      const e = equipacionesAleatorias(derivarSemilla(c.partida.semilla, `equipaciones:${p.id}`), parametrosActuales());
      await c.servicios.repoEquipo.guardarEquipaciones(p.id, e, tx);
      p.equipaciones = e;
    }
    // Dorsales de los 24 jugadores de cada equipo, por su posición en la alineación automática, antes de «Preparar
    // equipo» (spec 003, FR-001b).
    for (const p of c.participantes) {
      const plantilla = (todas[p.id] ?? []).map((id) => catalogo.jugador(id));
      if (plantilla.length === 0) continue;
      const automatica = alineacionAutomatica(c, p.id, plantilla, new Set());
      // En el modo duelos no hay dorsales (spec 005, FR-063).
      if (!esModoDuelos(c.partida.modo)) await c.servicios.repoEquipo.guardarDorsales(p.id, dorsalesIniciales(c, p.id, plantilla, automatica), tx);
    }
    await antesDeCerrar?.(tx);
    // Spec 019 (R10): en la independiente con varios humanos, una copia del torneo por humano.
    if (repartiraCopias(c)) copias = await crearCopias(c, tx);
    else await repoPartidas.actualizarEstado(c.id, 'en_torneo', tx);
  });
  // Asignada dentro de la transacción: el compilador no lo ve.
  const reparto = copias as Map<string, string> | null;
  if (reparto) {
    c.partida = { ...c.partida, estado: transicion(c.partida.estado as 'en_draft', 'repartir_copias') };
    c.copias = reparto;
    ctx.emitirATodos({
      t: 'draft.terminado',
      plantillas: Object.entries(todas).map(([participanteId, ids]) => ({ participanteId, jugadores: ids.map((id) => catalogo.resumen(id)) })),
    });
    avisarCopias(ctx, reparto);
    c.alRepartirCopias?.([...reparto.values()]);
    return;
  }
  c.partida = { ...c.partida, estado: transicion(c.partida.estado as 'en_draft', 'terminar_draft') };
  // Primera jornada del torneo: preparación del equipo y, al vencer, los partidos.
  await c.programarPrimeraJornada?.(ctx);
  const { emitirEstadoATodos } = await import('./vistas');
  await emitirEstadoATodos(c, ctx);
  // Al terminar el draft, las plantillas de todos pasan a ser visibles (FR-054a).
  ctx.emitirATodos({
    t: 'draft.terminado',
    plantillas: Object.entries(todas).map(([participanteId, ids]) => ({
      participanteId,
      jugadores: ids.map((id) => catalogo.resumen(id)),
    })),
  });
}

/** Humanos activos de la mesa que aún no han elegido en el turno (los NPC eligen al abrirlo; FR-013, FR-014). */
function pendientesDeMesa(c: ControladorPartida, mesa: Mesa): { id: string; nombre: string }[] {
  return mesa.participantes
    .filter((pid) => {
      const p = c.participante(pid);
      return p?.tipo === 'humano' && !p.controladoPorNPC && !mesa.elecciones.some((e) => e.participanteId === pid && e.ronda === mesa.ronda && e.turno === mesa.turno);
    })
    .map((pid) => ({ id: pid, nombre: c.nombreDe(c.participante(pid)!) }));
}

function emitirProgreso(c: ControladorPartida, ctx: ContextoComando, mesa: Mesa): void {
  const eligieron = mesa.participantes.filter((p) => mesa.elecciones.some((e) => e.participanteId === p && e.ronda === mesa.ronda && e.turno === mesa.turno));
  // «Esperando a…»: quién falta, sin revelar qué carta ha elegido nadie.
  const pendientes = pendientesDeMesa(c, mesa);
  for (const pid of mesa.participantes) {
    const p = c.participante(pid);
    if (p?.tipo === 'humano' && !p.controladoPorNPC) {
      ctx.emitirA(pid, { t: 'draft.progreso', ronda: mesa.ronda, turno: mesa.turno, eligieron, pendientes });
    }
  }
}

/** Mensaje `draft.turno` de un participante: su sobre, sus elecciones y el plazo. */
export function mensajeTurno(c: ControladorPartida, indice: number, mesa: Mesa, participanteId: string) {
  const v = vistaParticipante(mesa, participanteId);
  const catalogo = c.catalogo;
  return {
    t: 'draft.turno',
    mesa: indice,
    ronda: v.ronda,
    turno: v.turno,
    direccion: v.direccion,
    sobre: { id: v.sobre.id, cartas: v.sobre.cartas.map((id) => catalogo.resumen(id)) },
    venceEn: new Date(v.venceEn).toISOString(),
    misElecciones: v.misElecciones.map((id) => catalogo.resumen(id)),
    animacion: false,
  };
}

/** Vista completa del draft para el mensaje `estado` (al conectar o reconectar). */
export function vistaDraft(c: ControladorPartida, participanteId: string) {
  const m = c.mesaDe(participanteId);
  if (!m) return null;
  const v = vistaParticipante(m.mesa, participanteId);
  const catalogo = c.catalogo;
  return {
    mesa: m.indice,
    ronda: v.ronda,
    turno: v.turno,
    direccion: v.direccion,
    terminada: v.terminada,
    sobre: { id: v.sobre.id, cartas: v.sobre.cartas.map((id) => catalogo.resumen(id)) },
    venceEn: new Date(v.venceEn).toISOString(),
    misElecciones: v.misElecciones.map((id) => catalogo.resumen(id)),
    eleccionActual: v.eleccionActual === null ? null : catalogo.resumen(v.eleccionActual),
    eligieron: v.eligieron,
    pendientes: pendientesDeMesa(c, m.mesa),
    participantes: m.mesa.participantes.map((pid) => {
      const p = c.participante(pid);
      return { id: pid, nombre: p ? c.nombreDe(p) : pid, tipo: p?.tipo ?? 'npc', asiento: m.mesa.participantes.indexOf(pid) };
    }),
  };
}

/** Rehidratación: reprograma los temporizadores de turno y deja que venzan si ya pasó el plazo. */
export function reprogramarTurnos(c: ControladorPartida): void {
  for (const m of c.mesas) if (m.mesa.estado === 'en_turno' && !m.pausa) programarTurno(c, m.indice);
}
