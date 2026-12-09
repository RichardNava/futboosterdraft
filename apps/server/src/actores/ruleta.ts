/**
 * Actor del Modo Ruleta (spec 019, US5; FR-060 a FR-073, R14 a R16), con el esqueleto del draft de sobres: 11 rondas
 * simultáneas con el límite de turno del draft, elección automática al vencer, NPC con los errores de su nivel, reconexión
 * y abandono. El servidor decide la ruleta, las tiradas y las ofertas (todo sale de la semilla) y valida cada elección.
 * Al terminar, las 11 cartas son la plantilla, el once de la ruleta es la alineación de partida y se sigue por Duelos.
 */
import { decidirAlineacionDuelos } from '@fbd/ai';
import {
  aplicarEleccion,
  derivarSemilla,
  eleccionAutomatica,
  eleccionNPC,
  ErrorRuleta,
  estadoInicial,
  generarRuleta,
  huecosLibres,
  parametrosActuales,
  PARAMETROS_RULETA,
  plantillasRuleta,
  siguienteRonda,
  terminada,
  textoCondicion,
  tirarRonda,
  transicion,
  type CartaRuleta,
  type Condicion,
  type ConfigDuelos,
  type EstadoRuleta,
  type FormacionId,
  type NivelNPC,
  type Tirada,
  DURACION_RONDA_RULETA_MS,
  ESPERA_NPC_RULETA_MS,
  ordenRonda,
  TIEMPOS_RULETA,
} from '@fbd/domain';
import { inArray } from 'drizzle-orm';
import { colecciones as tablaColecciones } from '../persistencia/esquema/index';
import type { ContextoComando } from './actor';
import { finalizarDraft } from './draft';
import type { ControladorPartida } from './partida';

/** Estado de la Ruleta en memoria. */
export interface RuletaEnCurso {
  estado: EstadoRuleta;
  tiradas: Record<string, Tirada>;
  venceEn: number;
  pool: CartaRuleta[];
  /** Por turnos (spec 019, ronda 5): quien tira ahora; null a la vez. */
  turno: string | null;
  /** Ronda 6: quienes ya han girado su ruleta en la ronda (pulsando); los NPC no giran. */
  girados: Set<string>;
}

const enCurso = new WeakMap<ControladorPartida, RuletaEnCurso>();

/** Ruleta en curso de la partida, si la hay. */
export function ruletaDe(c: ControladorPartida): RuletaEnCurso | undefined {
  return enCurso.get(c);
}

/** Pool de la Ruleta: el del anfitrión (regla del anfitrión, R5), con las colecciones de cada carta. */
function poolRuleta(c: ControladorPartida): CartaRuleta[] {
  const catalogo = c.catalogo;
  return catalogo.poolPartida(c.partida).map((j) => ({ ...j, colecciones: catalogo.coleccionesDe(j.id) }));
}

const formacionDe = (c: ControladorPartida) => ((c.partida.configDuelos as ConfigDuelos | null)?.formacion ?? '4-3-3') as FormacionId;
const semillaRuleta = (c: ControladorPartida) => derivarSemilla(c.partida.semilla, 'ruleta');
const humanoActivo = (c: ControladorPartida, pid: string) => {
  const p = c.participante(pid);
  return p?.tipo === 'humano' && !p.controladoPorNPC;
};
/** Ruleta por turnos (spec 019, ronda 5): en cada ronda tira uno y los demás miran su tirada y su elección. */
const porTurnos = (c: ControladorPartida) => (c.partida.configDuelos as ConfigDuelos | null)?.turnos === true;
const participanteVista = (c: ControladorPartida, pid: string) => {
  const p = c.participante(pid);
  return { id: pid, nombre: p ? c.nombreDe(p) : pid };
};

/** Empieza la Ruleta (en lugar del draft de sobres): genera la ruleta, sienta a los participantes y abre la ronda 1. */
export async function iniciarRuleta(c: ControladorPartida, ctx: ContextoComando, asientos: string[]): Promise<void> {
  const { db, repoDraft, repoPartidas } = c.servicios;
  const pool = poolRuleta(c);
  const ids = [...new Set(pool.flatMap((j) => j.colecciones ?? []))];
  const nombres = ids.length ? await db.select({ id: tablaColecciones.id, nombre: tablaColecciones.nombre }).from(tablaColecciones).where(inArray(tablaColecciones.id, ids)) : [];
  const tipo = c.partida.tipoRuleta ?? 'comun';
  const condiciones = generarRuleta(pool, semillaRuleta(c), tipo, asientos.length, nombres);
  await db.transaction(async (tx) => {
    await repoPartidas.asignarAsientos(asientos.map((participanteId, asiento) => ({ participanteId, mesaIndice: 0, asiento })), tx);
    await repoDraft.crearRuleta({ partidaId: c.id, tipo, condiciones, version: PARAMETROS_RULETA.version }, tx);
    await repoPartidas.actualizarEstado(c.id, 'en_draft', tx);
  });
  c.partida = { ...c.partida, estado: transicion(c.partida.estado as 'buscando', 'iniciar_draft') };
  for (const p of c.participantes) p.asiento = asientos.indexOf(p.id);
  const estado = estadoInicial({ tipo, formacion: formacionDe(c), condiciones, participantes: asientos });
  enCurso.set(c, { estado, tiradas: {}, venceEn: 0, pool, turno: null, girados: new Set() });
  await abrirRonda(c, ctx);
}

/** Reconstruye la Ruleta desde la semilla y las elecciones guardadas (al cargar la partida o tras un reinicio). */
export async function cargarRuleta(c: ControladorPartida): Promise<void> {
  if (c.partida.modo !== 'ruleta' || c.partida.estado !== 'en_draft') return;
  const { repoDraft } = c.servicios;
  const fila = await repoDraft.ruleta(c.id);
  if (!fila) return;
  const pool = poolRuleta(c);
  const asientos = [...c.participantes].sort((a, b) => (a.asiento ?? 0) - (b.asiento ?? 0)).map((p) => p.id);
  let estado = estadoInicial({ tipo: fila.tipo, formacion: formacionDe(c), condiciones: fila.condiciones as Condicion[], participantes: asientos });
  const elecciones = await repoDraft.eleccionesRuleta(c.id);
  let tiradas: Record<string, Tirada> = {};
  for (let ronda = 1; ronda <= fila.ronda && !terminada(estado); ronda++) {
    const r = tirarRonda(estado, pool, semillaRuleta(c));
    estado = r.estado;
    tiradas = r.tiradas;
    for (const e of elecciones.filter((x) => x.ronda === ronda && x.eleccion !== null)) {
      estado = aplicarEleccion(estado, tiradas[e.participanteId]!, e.eleccion!, e.hueco!);
    }
    if (ronda < fila.ronda) estado = siguienteRonda(estado);
  }
  const ahora = c.servicios.reloj.ahora();
  const turno = porTurnos(c) ? siguienteEnTurno(estado) : null;
  // Por turnos, el turno se abre de nuevo entero: un reinicio en la pausa tras una elección no le quita tiempo al siguiente.
  enCurso.set(c, { estado, tiradas, venceEn: turno !== null ? ahora + DURACION_RONDA_RULETA_MS : (fila.venceEn?.getTime() ?? ahora), pool, turno, girados: new Set() });
}

/** Programa de nuevo el vencimiento de la ronda abierta (tras un reinicio). */
export function reprogramarRuleta(c: ControladorPartida): void {
  if (ruletaDe(c)) programarRonda(c);
}

/** Abre la ronda en curso: tiradas, elecciones de los NPC, envío y temporizador. */
async function abrirRonda(c: ControladorPartida, ctx: ContextoComando): Promise<void> {
  const r = ruletaDe(c)!;
  const { reloj, repoDraft, db } = c.servicios;
  const { estado, tiradas } = tirarRonda(r.estado, r.pool, semillaRuleta(c));
  r.estado = estado;
  r.tiradas = tiradas;
  r.girados = new Set();
  // Spec 019, ronda 4: giro, lectura y volteo de las cartas, y después 30 s para elegir.
  r.venceEn = reloj.ahora() + DURACION_RONDA_RULETA_MS;
  await db.transaction(async (tx) => {
    await repoDraft.guardarTiradas(
      c.id,
      Object.values(tiradas).map((t) => ({ ronda: t.ronda, participanteId: t.participanteId, giro: t.giro, condicion: t.condicion, ofertas: t.ofertas })),
      tx,
    );
    await repoDraft.actualizarRuleta(c.id, estado.ronda, r.venceEn, tx);
  });
  if (porTurnos(c)) return abrirTurno(c, ctx);
  // Los NPC (y los humanos que dirige la IA) eligen al abrirse la ronda (FR-070).
  for (const pid of r.estado.participantes) {
    if (humanoActivo(c, pid)) continue;
    const p = c.participante(pid);
    const nivel = ((p?.nivelNPC as NivelNPC | null) ?? 'intermedio') as NivelNPC;
    const e = eleccionNPC(r.estado, tiradas[pid]!, r.pool, parametrosActuales().npc.errores[nivel], derivarSemilla(semillaRuleta(c), `npc:${r.estado.ronda}:${pid}`));
    await anotar(c, pid, e.jugadorId, e.hueco, 'npc');
  }
  if (rondaCerrada(r)) return cerrarRonda(c, ctx);
  for (const p of c.humanos()) if (humanoActivo(c, p.id)) enviarRonda(c, ctx, p.id);
  programarRonda(c);
}

/** Por turnos: el primero del orden de la ronda que aún no ha elegido. */
function siguienteEnTurno(estado: EstadoRuleta): string | null {
  const pend = new Set(pendientes({ estado }));
  return ordenRonda(estado).find((p) => pend.has(p)) ?? null;
}

/** Por turnos: abre el turno del siguiente que no ha elegido (o cierra la ronda) y se lo enseña a todos. */
async function abrirTurno(c: ControladorPartida, ctx: ContextoComando): Promise<void> {
  const r = ruletaDe(c)!;
  const turno = siguienteEnTurno(r.estado);
  if (turno === null) return cerrarRonda(c, ctx);
  r.turno = turno;
  r.venceEn = c.servicios.reloj.ahora() + DURACION_RONDA_RULETA_MS;
  await c.servicios.repoDraft.actualizarRuleta(c.id, r.estado.ronda, r.venceEn);
  for (const p of c.humanos()) if (humanoActivo(c, p.id)) enviarRonda(c, ctx, p.id);
  programarRonda(c);
}

/**
 * Temporizador de la ronda (a la vez) o del turno. Por turnos, un NPC elige cuando ha dado tiempo a ver su giro y sus
 * cartas; un humano, al vencer su turno.
 */
function programarRonda(c: ControladorPartida): void {
  const r = ruletaDe(c)!;
  const ronda = r.estado.ronda;
  const turno = r.turno;
  const npc = turno !== null && !humanoActivo(c, turno);
  const cuando = npc ? r.venceEn - DURACION_RONDA_RULETA_MS + ESPERA_NPC_RULETA_MS : r.venceEn + 1;
  c.servicios.temporizadores.programar(c.clave('ruleta'), cuando, () => {
    void c
      .ejecutar(async (ctx) => {
        const actual = ruletaDe(c);
        if (!actual || actual.estado.ronda !== ronda || actual.turno !== turno || c.partida.estado !== 'en_draft') return;
        if (turno === null) await vencerRonda(c, ctx);
        else await vencerTurno(c, ctx, turno);
      })
      .catch((err: unknown) => c.servicios.logger.error({ err, partidaId: c.id }, 'Error al vencer una ronda de la Ruleta'));
  });
}

/** Por turnos: elige el NPC del turno o, si es un humano que no eligió a tiempo, la elección automática (FR-069). */
async function vencerTurno(c: ControladorPartida, ctx: ContextoComando, pid: string): Promise<void> {
  const r = ruletaDe(c)!;
  if (!pendientes(r).includes(pid)) return;
  if (humanoActivo(c, pid)) {
    const e = eleccionAutomatica(r.estado, r.tiradas[pid]!, r.pool);
    await anotar(c, pid, e.jugadorId, e.hueco, 'auto');
    ctx.emitirA(pid, { t: 'ruleta.eleccion_auto', ronda: r.estado.ronda, jugadorId: e.jugadorId, hueco: e.hueco });
    return trasElegirEnTurno(c, ctx, pid, e.jugadorId, e.hueco, 'auto');
  }
  const e = eleccionDeNPC(c, r, pid);
  await anotar(c, pid, e.jugadorId, e.hueco, 'npc');
  await trasElegirEnTurno(c, ctx, pid, e.jugadorId, e.hueco, 'npc');
}

function eleccionDeNPC(c: ControladorPartida, r: RuletaEnCurso, pid: string) {
  const p = c.participante(pid);
  const nivel = (p?.tipo === 'npc' ? ((p.nivelNPC as NivelNPC | null) ?? 'intermedio') : 'intermedio') as NivelNPC;
  return eleccionNPC(r.estado, r.tiradas[pid]!, r.pool, parametrosActuales().npc.errores[nivel], derivarSemilla(semillaRuleta(c), `npc:${r.estado.ronda}:${pid}`));
}

/** Por turnos: todos ven la elección; tras una pausa para verla, el turno siguiente (o la ronda siguiente). */
async function trasElegirEnTurno(c: ControladorPartida, ctx: ContextoComando, pid: string, jugadorId: number, hueco: string, origen: 'manual' | 'auto' | 'npc'): Promise<void> {
  const r = ruletaDe(c)!;
  const ronda = r.estado.ronda;
  const { temporizadores, reloj } = c.servicios;
  temporizadores.cancelar(c.clave('ruleta'));
  const eleccion = { t: 'ruleta.eleccion' as const, ronda, participante: participanteVista(c, pid), jugador: c.catalogo.resumen(jugadorId), hueco, origen };
  for (const p of c.humanos()) if (humanoActivo(c, p.id)) ctx.emitirA(p.id, eleccion);
  emitirProgreso(c, ctx);
  temporizadores.programar(c.clave('ruleta'), reloj.ahora() + TIEMPOS_RULETA.pausaTurnoMs, () => {
    void c
      .ejecutar(async (ctx2) => {
        const actual = ruletaDe(c);
        if (!actual || actual.estado.ronda !== ronda || actual.turno !== pid || c.partida.estado !== 'en_draft') return;
        if (rondaCerrada(actual)) await cerrarRonda(c, ctx2);
        else await abrirTurno(c, ctx2);
      })
      .catch((err: unknown) => c.servicios.logger.error({ err, partidaId: c.id }, 'Error al pasar el turno de la Ruleta'));
  });
}

/** Al vencer la ronda, elección automática de quien no eligió (FR-069). */
async function vencerRonda(c: ControladorPartida, ctx: ContextoComando): Promise<void> {
  const r = ruletaDe(c)!;
  for (const pid of pendientes(r)) {
    const e = eleccionAutomatica(r.estado, r.tiradas[pid]!, r.pool);
    await anotar(c, pid, e.jugadorId, e.hueco, 'auto');
    if (humanoActivo(c, pid)) ctx.emitirA(pid, { t: 'ruleta.eleccion_auto', ronda: r.estado.ronda, jugadorId: e.jugadorId, hueco: e.hueco });
  }
  await cerrarRonda(c, ctx);
}

/** Participantes que aún no han elegido en la ronda. */
function pendientes(r: Pick<RuletaEnCurso, 'estado'>): string[] {
  const esperadas = PARAMETROS_RULETA.rondas - r.estado.ronda + 1;
  return r.estado.participantes.filter((p) => huecosLibres(r.estado, p).length >= esperadas);
}

const rondaCerrada = (r: RuletaEnCurso) => pendientes(r).length === 0;

/** Aplica y guarda una elección ya validada. */
async function anotar(c: ControladorPartida, pid: string, jugadorId: number, hueco: string, origen: 'manual' | 'auto' | 'npc'): Promise<void> {
  const r = ruletaDe(c)!;
  const nuevo = aplicarEleccion(r.estado, r.tiradas[pid]!, jugadorId, hueco);
  await c.servicios.repoDraft.guardarEleccionRuleta(c.id, r.estado.ronda, pid, { jugadorId, hueco, origen });
  r.estado = nuevo;
}

type ResultadoEleccion = { ok: true } | { ok: false; error: { codigo: string; mensaje: string } };

const MENSAJES: Record<string, string> = {
  CARTA_NO_OFRECIDA: 'Esa carta no está en tu tirada',
  HUECO_INVALIDO: 'Esa carta no puede ir a ese hueco',
  RONDA_CERRADA: 'La ronda ya está cerrada',
  NO_ES_TU_TURNO: 'Aún no es tu turno',
  NO_HAY_TIRADA: 'No tienes tirada en esta ronda',
  YA_ELEGIDO: 'Ya has elegido en esta ronda',
};

/** Elección manual (mensaje `ruleta.elegir`). Repetir la misma elección es idempotente. */
export async function procesarEleccionRuleta(
  c: ControladorPartida,
  ctx: ContextoComando,
  participanteId: string,
  datos: { ronda: number; jugadorId: number; hueco: string },
): Promise<ResultadoEleccion> {
  const r = ruletaDe(c);
  const error = (codigo: string): ResultadoEleccion => ({ ok: false, error: { codigo, mensaje: MENSAJES[codigo] ?? codigo } });
  if (!r || c.partida.estado !== 'en_draft' || datos.ronda !== r.estado.ronda) return error('RONDA_CERRADA');
  const tirada = r.tiradas[participanteId];
  if (!tirada) return error('CARTA_NO_OFRECIDA');
  const ya = r.estado.once[participanteId] ?? {};
  if (Object.values(ya).includes(datos.jugadorId)) return { ok: true };
  if (!pendientes(r).includes(participanteId)) return error('YA_ELEGIDO');
  if (porTurnos(c) && r.turno !== participanteId) return error('NO_ES_TU_TURNO');
  try {
    await anotar(c, participanteId, datos.jugadorId, datos.hueco, 'manual');
  } catch (e) {
    if (e instanceof ErrorRuleta) return error(e.codigo);
    throw e;
  }
  if (porTurnos(c)) {
    await trasElegirEnTurno(c, ctx, participanteId, datos.jugadorId, datos.hueco, 'manual');
    return { ok: true };
  }
  emitirProgreso(c, ctx);
  if (rondaCerrada(r)) await cerrarRonda(c, ctx);
  return { ok: true };
}

/**
 * Giro de la ruleta (mensaje `ruleta.girar`, ronda 6): quien tira la gira al pulsar. La tirada ya está decidida; el
 * giro solo se anota para la reconexión. Por turnos, los demás ven el giro y el plazo del turno empieza de nuevo, así
 * que esperar para girar no quita tiempo para elegir (antes de girar, el turno vence igual). Repetirlo no hace nada.
 */
export async function procesarGiroRuleta(c: ControladorPartida, ctx: ContextoComando, participanteId: string, datos: { ronda: number }): Promise<ResultadoEleccion> {
  const r = ruletaDe(c);
  const error = (codigo: string): ResultadoEleccion => ({ ok: false, error: { codigo, mensaje: MENSAJES[codigo] ?? codigo } });
  if (!r || c.partida.estado !== 'en_draft' || datos.ronda !== r.estado.ronda) return error('RONDA_CERRADA');
  if (!r.tiradas[participanteId]) return error('NO_HAY_TIRADA');
  if (r.girados.has(participanteId) || !pendientes(r).includes(participanteId)) return { ok: true };
  if (!porTurnos(c)) {
    r.girados.add(participanteId);
    return { ok: true };
  }
  if (r.turno !== participanteId) return error('NO_ES_TU_TURNO');
  r.girados.add(participanteId);
  r.venceEn = c.servicios.reloj.ahora() + DURACION_RONDA_RULETA_MS;
  await c.servicios.repoDraft.actualizarRuleta(c.id, r.estado.ronda, r.venceEn);
  programarRonda(c);
  const giro = { t: 'ruleta.giro' as const, ronda: r.estado.ronda, participante: participanteVista(c, participanteId) };
  for (const p of c.humanos()) if (p.id !== participanteId && humanoActivo(c, p.id)) ctx.emitirA(p.id, giro);
  emitirProgreso(c, ctx);
  return { ok: true };
}

/** Un humano abandona durante la Ruleta: si no había elegido, el NPC que ocupa su plaza elige ya. */
export async function abandonarRuleta(c: ControladorPartida, ctx: ContextoComando, participanteId: string): Promise<void> {
  const r = ruletaDe(c);
  if (!r || !pendientes(r).includes(participanteId)) return;
  if (porTurnos(c)) {
    // Si no era su turno, el NPC que ocupa su plaza elegirá cuando le toque.
    if (r.turno !== participanteId) return;
    const e = eleccionDeNPC(c, r, participanteId);
    await anotar(c, participanteId, e.jugadorId, e.hueco, 'npc');
    return trasElegirEnTurno(c, ctx, participanteId, e.jugadorId, e.hueco, 'npc');
  }
  const e = eleccionNPC(r.estado, r.tiradas[participanteId]!, r.pool, parametrosActuales().npc.errores.intermedio, derivarSemilla(semillaRuleta(c), `npc:${r.estado.ronda}:${participanteId}`));
  await anotar(c, participanteId, e.jugadorId, e.hueco, 'npc');
  if (rondaCerrada(r)) await cerrarRonda(c, ctx);
}

async function cerrarRonda(c: ControladorPartida, ctx: ContextoComando): Promise<void> {
  const r = ruletaDe(c)!;
  c.servicios.temporizadores.cancelar(c.clave('ruleta'));
  r.estado = siguienteRonda(r.estado);
  if (!terminada(r.estado)) {
    await abrirRonda(c, ctx);
    return;
  }
  await terminarRuleta(c, ctx);
}

/** 11 cartas por equipo, una por hueco: plantillas, once de la ruleta como alineación y el camino de Duelos (R16). */
async function terminarRuleta(c: ControladorPartida, ctx: ContextoComando): Promise<void> {
  const r = ruletaDe(c)!;
  const todas = plantillasRuleta(r.estado);
  const { repoEquipo, reloj } = c.servicios;
  const catalogo = c.catalogo;
  for (const p of c.humanos()) {
    ctx.emitirA(p.id, { t: 'ruleta.terminada', once: onceVista(c, r, p.id) });
  }
  enCurso.delete(c);
  await finalizarDraft(c, ctx, todas, async (tx) => {
    // El once de cada uno es el que armó en la ruleta; se puede recolocar una vez, como en Duelos (FR-071).
    for (const pid of r.estado.participantes) {
      const plantilla = (todas[pid] ?? []).map((id) => catalogo.jugador(id));
      const base = decidirAlineacionDuelos(plantilla, r.estado.formacion, parametrosActuales());
      const titulares = Object.entries(r.estado.once[pid] ?? {}).flatMap(([casillaId, jugadorId]) => (jugadorId === null ? [] : [{ casillaId, jugadorId }]));
      await repoEquipo.guardarAlineacion(pid, { ...base, titulares, suplentes: [] }, reloj.ahora(), tx);
    }
  });
}

function onceVista(c: ControladorPartida, r: RuletaEnCurso, pid: string) {
  return Object.fromEntries(Object.entries(r.estado.once[pid] ?? {}).map(([h, id]) => [h, id === null ? null : c.catalogo.resumen(id)]));
}

const condicionVista = (r: RuletaEnCurso, indice: number) => {
  const cond = r.estado.condiciones[indice]!;
  return { indice, tipo: cond.tipo, texto: textoCondicion(cond) };
};

/** Estado para un participante (`ruleta.estado`). */
export function vistaRuleta(c: ControladorPartida, pid: string) {
  const r = ruletaDe(c);
  if (!r) return null;
  // Por turnos se ve la ruleta de quien tira (con ruleta individual, la suya).
  const de = porTurnos(c) && r.turno ? r.turno : pid;
  const restantes = r.estado.restantes[r.estado.tipo === 'comun' ? 'comun' : de] ?? [];
  const usadas = r.estado.condiciones.map((_, i) => i).filter((i) => !restantes.includes(i));
  const pend = pendientes(r);
  return {
    t: 'ruleta.estado' as const,
    ronda: r.estado.ronda,
    venceEn: new Date(r.venceEn).toISOString(),
    tipo: r.estado.tipo,
    formacion: r.estado.formacion,
    condicionesUsadas: usadas.map((i) => condicionVista(r, i)),
    condicionesRestantes: restantes.map((i) => condicionVista(r, i)),
    once: onceVista(c, r, pid),
    rivales: { total: r.estado.participantes.length - 1, eligieron: r.estado.participantes.filter((p) => p !== pid && !pend.includes(p)).length },
    ...(porTurnos(c)
      ? {
          turnos: {
            orden: ordenRonda(r.estado).map((p) => participanteVista(c, p)),
            actual: r.turno ? participanteVista(c, r.turno) : null,
            onceActual: onceVista(c, r, r.turno ?? pid),
          },
        }
      : {}),
  };
}

/**
 * Tirada propia (`ruleta.tirada`), con las cartas en la identidad de la partida. Por turnos, la de quien tira: es
 * pública para todos los de la partida (spec 019, ronda 5).
 */
export function tiradaVista(c: ControladorPartida, pid: string) {
  const r = ruletaDe(c);
  const de = r && porTurnos(c) ? r.turno : pid;
  const t = de ? r?.tiradas[de] : undefined;
  if (!r || !t || !de) return null;
  const elegidaId = t.ofertas.find((id) => Object.values(r.estado.once[de] ?? {}).includes(id));
  const hueco = elegidaId === undefined ? undefined : Object.entries(r.estado.once[de] ?? {}).find(([, id]) => id === elegidaId)?.[0];
  return {
    t: 'ruleta.tirada' as const,
    ronda: t.ronda,
    giro: t.giro,
    condicion: t.indice === null ? null : condicionVista(r, t.indice),
    ofertas: t.ofertas.map((id) => c.catalogo.resumen(id)),
    huecosPosibles: Object.fromEntries(Object.entries(t.huecos).map(([id, h]) => [String(id), h])),
    elegida: elegidaId !== undefined && hueco ? { jugadorId: elegidaId, hueco } : null,
    girada: !humanoActivo(c, de) || r.girados.has(de),
    ...(porTurnos(c) ? { participante: participanteVista(c, de), propia: de === pid } : {}),
  };
}

function enviarRonda(c: ControladorPartida, ctx: ContextoComando, pid: string): void {
  const estado = vistaRuleta(c, pid);
  const tirada = tiradaVista(c, pid);
  if (estado) ctx.emitirA(pid, estado);
  if (tirada) ctx.emitirA(pid, tirada);
}

function emitirProgreso(c: ControladorPartida, ctx: ContextoComando): void {
  for (const p of c.humanos()) {
    const estado = vistaRuleta(c, p.id);
    if (estado && humanoActivo(c, p.id)) ctx.emitirA(p.id, estado);
  }
}
