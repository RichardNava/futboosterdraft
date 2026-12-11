/**
 * Mensajes de sala y draft (T046; contracts/realtime-protocol.md).
 */
import { z } from 'zod';
import { RequestId } from './base';

export const JugadorResumen = z.object({
  id: z.number().int(),
  nombre: z.string(),
  apellidos: z.string(),
  /** Spec 006: nombre destacado, selección e imágenes de la carta (FR-043 a FR-047a). */
  nombreCarta: z.string(),
  nacionalidad: z.string(),
  imagen: z.string(),
  imagenBg: z.string(),
  demarcacion: z.enum(['POR', 'DEF', 'MED', 'DEL']),
  posicion: z.array(z.string()),
  media: z.number(),
  nivel: z.enum(['Superclase', 'Crack', 'Legendario', 'GOAT']),
  virtudes: z.array(z.string()),
  /** Spec 005: defectos de la carta (0 a 2). */
  defectos: z.array(z.string()),
  stats: z.record(z.string(), z.number()),
});
export type JugadorResumen = z.infer<typeof JugadorResumen>;

export const ParticipanteSala = z.object({
  id: z.string(),
  nombre: z.string(),
  tipo: z.enum(['humano', 'npc']),
  nivelNPC: z.enum(['amateur', 'intermedio', 'avanzado', 'PRO']).nullable(),
  conectado: z.boolean(),
  esAnfitrion: z.boolean(),
  /** Humano cuya plaza ocupa un NPC tras abandonar (spec 002, research R11). */
  controladoPorNPC: z.boolean().optional(),
  /** Spec 019 (FR-004): el anfitrión puede expulsarlo (humano ajeno, sala sin empezar). */
  expulsable: z.boolean().optional(),
  /** Spec 019 (FR-085): dorso, marco y césped del participante; null = los de por defecto. */
  cosmeticos: z.object({ dorso: z.string().nullable(), marco: z.string().nullable(), cesped: z.string().nullable() }).optional(),
});
export type ParticipanteSala = z.infer<typeof ParticipanteSala>;

// ---- Servidor → cliente ----

export const MsgSalaActualizada = z.object({
  t: z.literal('sala.actualizada'),
  participantes: z.array(ParticipanteSala),
  plazasLibres: z.number().int(),
  venceBusquedaEn: z.string().datetime().nullable(),
  /** Spec 005: modo de juego y, en el modo duelos, su formación común y el Estado de forma. */
  modo: z.enum(['liga', 'playoff', 'mixto', 'duelos', 'ruleta']).optional(),
  duelos: z.object({ formacion: z.string(), estadoForma: z.boolean() }).nullable().optional(),
  /** Spec 013 (FR-016): nivel de rareza del draft, visible en la sala. */
  nivelRareza: z.enum(['pobre', 'escaso', 'moderado', 'abundante', 'rico']).optional(),
  /** Spec 019: sala pública, modalidad, apuesta, bote (suma retenida), plazo y caducidad (60 min de FR-005). */
  publica: z.boolean().optional(),
  modalidad: z.enum(['compartida', 'independiente']).optional(),
  apuesta: z.number().int().optional(),
  bote: z.number().int().optional(),
  plazoJornadaMin: z.number().int().optional(),
  ruleta: z.object({ tipo: z.enum(['comun', 'individual']), formacion: z.string(), estadoForma: z.boolean(), turnos: z.boolean().optional() }).nullable().optional(),
  caducaEn: z.string().datetime().nullable().optional(),
});
export type MsgSalaActualizada = z.infer<typeof MsgSalaActualizada>;

/** Spec 019 (R3): el anfitrión te ha expulsado de la sala; el cliente vuelve a «Buscar torneos». */
export const MsgSalaExpulsado = z.object({ t: z.literal('sala.expulsado'), partidaId: z.string() });
export type MsgSalaExpulsado = z.infer<typeof MsgSalaExpulsado>;

export const MsgDraftTurno = z.object({
  t: z.literal('draft.turno'),
  mesa: z.number().int(),
  ronda: z.number().int().min(1).max(3),
  turno: z.number().int().min(1).max(8),
  direccion: z.enum(['izquierda', 'derecha']),
  sobre: z.object({ id: z.string(), cartas: z.array(JugadorResumen) }),
  venceEn: z.string().datetime(),
  misElecciones: z.array(JugadorResumen),
  /** Primer envío del turno 1 de cada ronda (el sobre propio): animación de apertura (FR-006; research R17). */
  animacion: z.boolean(),
});
export type MsgDraftTurno = z.infer<typeof MsgDraftTurno>;

/** Alguien ha elegido: no incluye qué carta (FR-007). */
export const MsgDraftProgreso = z.object({
  t: z.literal('draft.progreso'),
  ronda: z.number().int(),
  turno: z.number().int(),
  eligieron: z.array(z.string()),
  /** Humanos que aún no han elegido en el turno: «Esperando a…» (FR-013). */
  pendientes: z.array(z.object({ id: z.string(), nombre: z.string() })),
});
export type MsgDraftProgreso = z.infer<typeof MsgDraftProgreso>;

export const MsgDraftEleccionAuto = z.object({
  t: z.literal('draft.eleccion_auto'),
  ronda: z.number().int(),
  turno: z.number().int(),
  jugador: JugadorResumen,
});
export type MsgDraftEleccionAuto = z.infer<typeof MsgDraftEleccionAuto>;

export const MsgDraftTerminado = z.object({
  t: z.literal('draft.terminado'),
  plantillas: z.array(z.object({ participanteId: z.string(), jugadores: z.array(JugadorResumen) })),
});
export type MsgDraftTerminado = z.infer<typeof MsgDraftTerminado>;

// ---- Cliente → servidor ----

export const MsgDraftElegir = z.object({
  t: z.literal('draft.elegir'),
  requestId: RequestId,
  ronda: z.number().int().min(1).max(3),
  turno: z.number().int().min(1).max(8),
  jugadorId: z.number().int(),
});
export type MsgDraftElegir = z.infer<typeof MsgDraftElegir>;
