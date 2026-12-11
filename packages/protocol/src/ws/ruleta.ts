/**
 * Mensajes del Modo Ruleta (spec 019, contracts/ws.md). Mismo sobre, `requestId` e idempotencia que el draft.
 */
import { z } from 'zod';
import { RequestId } from './base';
import { JugadorResumen } from './draft';

/** Condición de la ruleta tal como la ve el cliente: su texto y su tipo. */
export const CondicionVista = z.object({ indice: z.number().int(), tipo: z.string(), texto: z.string() });
export type CondicionVista = z.infer<typeof CondicionVista>;

/** Participante de la Ruleta por turnos (spec 019, ronda 5). */
export const ParticipanteRuleta = z.object({ id: z.string(), nombre: z.string() });

// ---- Servidor → cliente ----

/** Estado de la Ruleta para un participante (al conectar y en cada ronda). */
export const MsgRuletaEstado = z.object({
  t: z.literal('ruleta.estado'),
  ronda: z.number().int(),
  venceEn: z.string().datetime().nullable(),
  tipo: z.enum(['comun', 'individual']),
  formacion: z.string(),
  condicionesUsadas: z.array(CondicionVista),
  condicionesRestantes: z.array(CondicionVista),
  /** Once en construcción: hueco → carta o null. */
  once: z.record(z.string(), JugadorResumen.nullable()),
  /** Cuántos rivales han elegido ya en la ronda. */
  rivales: z.object({ total: z.number().int(), eligieron: z.number().int() }),
  /**
   * Solo por turnos (spec 019, ronda 5): orden de la ronda, a quién le toca y el once de ese participante, que es el
   * que se ve en el campo mientras tira.
   */
  turnos: z
    .object({
      orden: z.array(ParticipanteRuleta),
      actual: ParticipanteRuleta.nullable(),
      onceActual: z.record(z.string(), JugadorResumen.nullable()),
    })
    .optional(),
});
export type MsgRuletaEstado = z.infer<typeof MsgRuletaEstado>;

/** Tirada propia de la ronda: el cliente solo anima el giro hasta `condicion` (FR-067). */
export const MsgRuletaTirada = z.object({
  t: z.literal('ruleta.tirada'),
  ronda: z.number().int(),
  giro: z.number().int(),
  condicion: CondicionVista.nullable(),
  ofertas: z.array(JugadorResumen),
  huecosPosibles: z.record(z.string(), z.array(z.string())),
  /** Ya elegida en esta ronda (al reconectar). */
  elegida: z.object({ jugadorId: z.number().int(), hueco: z.string() }).nullable(),
  /** Por turnos (spec 019, ronda 5): de quién es la tirada; `propia: false` si es la de otro y solo se mira. */
  participante: ParticipanteRuleta.optional(),
  propia: z.boolean().optional(),
  /**
   * Ronda 6: la ruleta ya se ha girado. Quien tira la gira al pulsar (`ruleta.girar`); la de un NPC llega girada.
   * Falta en los servidores anteriores: el cliente la gira sola.
   */
  girada: z.boolean().optional(),
});
export type MsgRuletaTirada = z.infer<typeof MsgRuletaTirada>;

export const MsgRuletaEleccionAuto = z.object({ t: z.literal('ruleta.eleccion_auto'), ronda: z.number().int(), jugadorId: z.number().int(), hueco: z.string() });
export type MsgRuletaEleccionAuto = z.infer<typeof MsgRuletaEleccionAuto>;

/** Por turnos (spec 019, ronda 5): la elección de quien tenía el turno, para todos. */
export const MsgRuletaEleccion = z.object({
  t: z.literal('ruleta.eleccion'),
  ronda: z.number().int(),
  participante: ParticipanteRuleta,
  jugador: JugadorResumen,
  hueco: z.string(),
  origen: z.enum(['manual', 'auto', 'npc']),
});
export type MsgRuletaEleccion = z.infer<typeof MsgRuletaEleccion>;

/** Por turnos (ronda 6): quien tiene el turno acaba de girar la ruleta; los demás ven el giro ahora. */
export const MsgRuletaGiro = z.object({ t: z.literal('ruleta.giro'), ronda: z.number().int(), participante: ParticipanteRuleta });
export type MsgRuletaGiro = z.infer<typeof MsgRuletaGiro>;

export const MsgRuletaTerminada = z.object({ t: z.literal('ruleta.terminada'), once: z.record(z.string(), JugadorResumen.nullable()) });
export type MsgRuletaTerminada = z.infer<typeof MsgRuletaTerminada>;

// ---- Cliente → servidor ----

export const MsgRuletaElegir = z.object({
  t: z.literal('ruleta.elegir'),
  requestId: RequestId,
  ronda: z.number().int().min(1).max(11),
  jugadorId: z.number().int(),
  hueco: z.string().min(1).max(20),
});
export type MsgRuletaElegir = z.infer<typeof MsgRuletaElegir>;

/** Ronda 6: quien tira gira su ruleta al pulsar o con una tecla, no sola. Por turnos, el plazo del turno empieza ahí. */
export const MsgRuletaGirar = z.object({
  t: z.literal('ruleta.girar'),
  requestId: RequestId,
  ronda: z.number().int().min(1).max(11),
});
export type MsgRuletaGirar = z.infer<typeof MsgRuletaGirar>;
