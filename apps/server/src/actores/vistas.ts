/**
 * Instantánea visible para cada participante (mensaje `estado`). Se envía al conectar, al reconectar
 * y en cada cambio de fase (contracts/realtime-protocol.md). Solo incluye lo que ese participante
 * puede ver (FR-054a).
 */
import { soloUnHumano } from '@fbd/domain';
import type { ContextoComando } from './actor';
import { vistaDraft } from './draft';
import { detalleBajas } from './equipo';
import type { ControladorPartida } from './partida';
import { equipacionesDe, vistaPartido } from './partidoRapido';
import { escudoDe } from './identidad';
import { modalidadPreferida } from './preparacion';
import { resumenSala } from './sala';
import { tiradaVista, vistaRuleta } from './ruleta';

/** Fragmentos en juego (spec 019, R8): las apuestas retenidas y las perdidas, que siguen en el bote. */
export function boteDe(c: ControladorPartida): number {
  if (c.partida.apuesta === 0) return 0;
  return c.participantes.filter((p) => p.apuestaEstado === 'retenida' || p.apuestaEstado === 'perdida').length * c.partida.apuesta;
}

/** Resumen de la partida para un usuario (estado, modo y su participante). */
export function resumenPartida(c: ControladorPartida, usuarioId: string | undefined) {
  const p = c.partida;
  return {
    id: p.id,
    anfitrionId: p.anfitrionId,
    modo: p.modo,
    numParticipantes: p.numParticipantes,
    conPlazos: !soloUnHumano(c.participantes),
    plazoJornadaMin: p.plazoJornadaMin,
    publica: p.publica,
    modalidad: p.modalidad,
    apuesta: p.apuesta,
    bote: boteDe(c),
    tipoRuleta: p.tipoRuleta ?? null,
    partidaOrigenId: p.partidaOrigenId ?? null,
    miCopiaId: (usuarioId && c.copias.get(c.participanteDeUsuario(usuarioId)?.id ?? '')) || null,
    dificultad: p.dificultad,
    nivelRareza: p.nivelRareza,
    cobroRareza: p.cobroRareza,
    estado: p.estado,
    duelos: p.configDuelos ?? null,
    versionCatalogo: p.versionCatalogo,
    participantes: resumenSala(c).participantes,
    miParticipanteId: (usuarioId && c.participanteDeUsuario(usuarioId)?.id) ?? null,
  };
}

/** Plantillas de todos los participantes, una vez terminado el draft. */
export async function plantillasVisibles(c: ControladorPartida) {
  const { repoDraft } = c.servicios;
  const catalogo = c.catalogo;
  const porParticipante = await repoDraft.plantillas(c.participantes.map((p) => p.id));
  return c.participantes.map((p) => ({
    participanteId: p.id,
    nombre: c.nombreDe(p),
    tipo: p.tipo,
    nivelNPC: p.nivelNPC,
    jugadores: (porParticipante.get(p.id) ?? []).map((id) => catalogo.resumen(id)),
    bajas: detalleBajas(c, p.id),
    // Chapa de la pestaña (spec 012, FR-026): escudo o, sin él, el color principal de la primera equipación.
    nombreEquipo: c.nombreDe(p),
    escudo: escudoDe(c, p.id),
    color: equipacionesDe(c, p.id).primera.colores[0] ?? null,
  }));
}

/** Fase y vista para un participante. Debe llamarse dentro de un comando del actor. */
export async function vistaEstado(c: ControladorPartida, participanteId: string): Promise<{ fase: string; vista: unknown }> {
  const usuarioId = c.participante(participanteId)?.usuarioId ?? undefined;
  const partida = resumenPartida(c, usuarioId);
  if (c.partida.estado === 'buscando') return { fase: 'sala', vista: { partida, sala: resumenSala(c) } };
  // Spec 019 (R16): el draft del Modo Ruleta tiene su propia pantalla.
  if (c.partida.estado === 'en_draft' && c.partida.modo === 'ruleta') {
    return { fase: 'ruleta', vista: { partida, ruleta: vistaRuleta(c, participanteId), tirada: tiradaVista(c, participanteId) } };
  }
  if (c.partida.estado === 'en_draft') return { fase: 'draft', vista: { partida, draft: vistaDraft(c, participanteId) } };
  return {
    fase: 'torneo',
    vista: { partida, plantillas: await plantillasVisibles(c), preparacion: await vistaPreparacion(c, participanteId), partido: vistaPartido(c, participanteId) },
  };
}

/**
 * Partido que el participante tiene por jugar en la jornada abierta (con su rival y, si hay varios humanos,
 * el plazo), si aún no ha empezado.
 */
async function vistaPreparacion(c: ControladorPartida, participanteId: string) {
  if (!c.jornada) return null;
  const venceEn = c.jornada.venceEn === null ? null : new Date(c.jornada.venceEn).toISOString();
  const cruce = c.jornada.cruces.find((x) => x.local === participanteId || x.visitante === participanteId);
  if (!cruce) return { jornada: c.jornada.numero, venceEn, partidoId: null, rival: null };
  const fila = await c.servicios.repoPartidos.obtener(cruce.partidoId);
  if (fila?.estado !== 'programado') return null;
  const rivalId = cruce.local === participanteId ? cruce.visitante : cruce.local;
  const rival = c.participante(rivalId);
  return {
    jornada: c.jornada.numero,
    venceEn,
    partidoId: cruce.partidoId,
    rival: { id: rivalId, nombre: rival ? c.nombreDe(rival) : rivalId, bajas: [...(c.bajasActivas?.(rivalId) ?? [])], humano: rival?.tipo === 'humano' && !rival.controladoPorNPC },
    modalidadPreferida: await modalidadPreferida(c, participanteId),
    // Spec 019, ronda 5: en Duelos y Ruleta no hay partido que simular; la web lleva a confirmar el once.
    modo: c.partida.modo,
  };
}

/** Envía a cada humano su nueva instantánea tras un cambio de fase. */
export async function emitirEstadoATodos(c: ControladorPartida, ctx: ContextoComando): Promise<void> {
  const serverTime = new Date(c.servicios.reloj.ahora()).toISOString();
  for (const p of c.humanos()) {
    const { fase, vista } = await vistaEstado(c, p.id);
    ctx.emitirA(p.id, { t: 'estado', serverTime, fase, vista });
  }
}
