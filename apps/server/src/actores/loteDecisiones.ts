/**
 * Lote atómico de decisiones de la gestión del equipo (spec 003, research R17; FR-028 a FR-030;
 * contracts/realtime-protocol.md): se validan todas en orden sobre una copia del estado del motor y, solo si todas
 * valen, se encolan en el estado real en el mismo orden. Si una falla, no se aplica ninguna y se indica cuál.
 */
import { encolarLote, type DecisionPartido, type EstadoMotor } from '@fbd/engine';
import { AlineacionEntrada, TacticaEntrada } from '@fbd/protocol';
import { z } from 'zod';

export type DecisionLote = { tipo: DecisionPartido['tipo']; datos: Record<string, unknown> };

type ResultadoLote = { ok: true } | { ok: false; indice: number; codigo: string; mensaje: string };

/**
 * Decisiones de un participante en un partido, aplicadas y pendientes (spec 017, SEG-044). Cada lote copia y reaplica
 * las pendientes: sin tope, un partido 2D en pausa acumula miles y bloquea el servidor. Un humano usa unas decenas.
 */
export const MAX_DECISIONES_PARTIDO = 100;

// Forma de `datos` por tipo (SEG-045): el motor la da por buena, y un dato mal formado acababa en un error interno.
const Asignacion = z.array(z.object({ casillaId: z.string(), jugadorId: z.number().int() })).max(11);
const Colocacion = AlineacionEntrada.shape.colocacion.unwrap();
const DATOS: Record<DecisionLote['tipo'], z.ZodType> = {
  sustitucion: z.object({ sale: z.number().int(), entra: z.number().int() }),
  formacion: z.object({ formacion: z.string(), asignacion: Asignacion.optional(), colocacion: Colocacion.optional() }),
  tactica: z.object({ tactica: TacticaEntrada }),
  lanzadores: z.object({ lanzadores: AlineacionEntrada.shape.lanzadores }),
  recolocacion: z.object({ asignacion: Asignacion, colocacion: Colocacion.optional() }),
};

/** Valida y encola un lote de decisiones del partido: todas o ninguna (spec 003, FR-030). */
export function aplicarLote(motor: EstadoMotor, participanteId: string, decisiones: readonly DecisionLote[]): ResultadoLote {
  const completas: DecisionPartido[] = [];
  for (const [indice, d] of decisiones.entries()) {
    const datos = DATOS[d.tipo].safeParse(d.datos);
    if (!datos.success) return { ok: false, indice, codigo: 'DECISION_INVALIDA', mensaje: 'Decisión mal formada' };
    completas.push({ participanteId, tipo: d.tipo, datos: datos.data } as DecisionPartido);
  }
  const propias = [...motor.decisiones, ...motor.decisionesPendientes].filter((d) => d.participanteId === participanteId).length;
  if (propias + completas.length > MAX_DECISIONES_PARTIDO) {
    return { ok: false, indice: Math.max(0, MAX_DECISIONES_PARTIDO - propias), codigo: 'DEMASIADAS_DECISIONES', mensaje: 'Ya no puedes hacer más cambios en este partido' };
  }
  return encolarLote(motor, completas);
}
