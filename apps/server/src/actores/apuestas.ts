/**
 * Apuestas entre jugadores (spec 019, US4; FR-030 a FR-037, R8). Cada movimiento va en la transacción del cambio de estado
 * que lo provoca y es idempotente por su índice único; `participantes.apuesta_estado` lleva el estado de cada apuesta.
 * Invariante (SC-007): por partida, Σ retenidas = Σ devueltas + Σ bote.
 */
import { ordenFinal, repartirBote } from '@fbd/domain';
import type { Tx } from '../admin/registro';
import type { FilaParticipante } from '../persistencia/repos/partidas';
import type { ControladorPartida } from './partida';

type EstadoApuesta = FilaParticipante['apuestaEstado'];

/** Retiene la apuesta de un humano recién unido (FR-031); `422 SALDO_INSUFICIENTE` si no le alcanza. */
export async function retenerApuesta(c: ControladorPartida, tx: Tx, fila: FilaParticipante): Promise<void> {
  if (c.partida.apuesta <= 0 || !fila.usuarioId) return;
  await c.servicios.economia.retenerApuesta(tx, fila.usuarioId, fila.id, c.partida.apuesta);
  await c.servicios.repoPartidas.fijarApuestaEstado([fila.id], 'retenida', tx);
  fila.apuestaEstado = 'retenida';
}

/**
 * Devuelve las apuestas de los participantes dados que siguen retenidas (y, con `tambienPerdidas`, las perdidas: cierre
 * de administrador o torneo sin ningún humano que pueda cobrar el bote). Devuelve los ids cambiados; la memoria se
 * actualiza con `aplicarEstado` tras confirmar la transacción.
 */
export async function devolverApuestas(
  c: ControladorPartida,
  tx: Tx,
  lista: readonly FilaParticipante[],
  tambienPerdidas = false,
): Promise<string[]> {
  if (c.partida.apuesta <= 0) return [];
  const devueltas: string[] = [];
  for (const p of lista) {
    if (!p.usuarioId || !(p.apuestaEstado === 'retenida' || (tambienPerdidas && p.apuestaEstado === 'perdida'))) continue;
    await c.servicios.economia.devolverApuesta(tx, p.usuarioId, p.id, c.partida.apuesta);
    devueltas.push(p.id);
  }
  await c.servicios.repoPartidas.fijarApuestaEstado(devueltas, 'devuelta', tx);
  return devueltas;
}

/** Cambia en memoria el estado de la apuesta de los participantes. */
export function aplicarEstado(c: ControladorPartida, ids: readonly string[], estado: EstadoApuesta): void {
  const conjunto = new Set(ids);
  for (const p of c.participantes) if (conjunto.has(p.id)) p.apuestaEstado = estado;
}

/** Quien abandona o pasa a la IA por inactividad pierde su apuesta, que sigue en el bote (FR-034). */
export async function perderApuesta(c: ControladorPartida, participanteId: string): Promise<void> {
  const p = c.participante(participanteId);
  if (!p || p.apuestaEstado !== 'retenida') return;
  await c.servicios.repoPartidas.fijarApuestaEstado([p.id], 'perdida');
  p.apuestaEstado = 'perdida';
}

/**
 * Reparte el bote al terminar el torneo (FR-033), antes de la recompensa: al campeón si es un humano activo, si no al
 * mejor humano activo; empatados a partes iguales. Sin ningún humano activo, se devuelve todo. Idempotente.
 */
export async function repartirBoteTorneo(c: ControladorPartida): Promise<void> {
  const conApuesta = c.participantes.filter((p) => p.apuestaEstado === 'retenida' || p.apuestaEstado === 'perdida' || p.apuestaEstado === 'cobrada');
  if (c.partida.apuesta <= 0 || conApuesta.length === 0) return;
  // Un reinicio a mitad: lo ya cobrado no se repite (índice único del bote) y los estados se recalculan igual.
  const bote = conApuesta.length * c.partida.apuesta;
  const activos = new Set(conApuesta.filter((p) => p.tipo === 'humano' && !p.controladoPorNPC && p.apuestaEstado !== 'perdida').map((p) => p.id));
  const reparto = repartirBote(ordenFinal(c.torneo!), activos, bote);
  const { db, economia, repoPartidas } = c.servicios;
  if (reparto === null) {
    const devueltas = await db.transaction((tx) => devolverApuestas(c, tx, conApuesta, true));
    aplicarEstado(c, devueltas, 'devuelta');
    return;
  }
  const cuentas = new Map<string, number>();
  for (const [pid, importe] of reparto) {
    const u = c.participante(pid)?.usuarioId;
    if (u) cuentas.set(u, (cuentas.get(u) ?? 0) + importe);
  }
  const ganadores = [...reparto.keys()];
  const perdedores = conApuesta.filter((p) => !reparto.has(p.id)).map((p) => p.id);
  await db.transaction(async (tx) => {
    await economia.pagarBote(tx, c.id, cuentas);
    await repoPartidas.fijarApuestaEstado(ganadores, 'cobrada', tx);
    await repoPartidas.fijarApuestaEstado(perdedores, 'perdida', tx);
  });
  aplicarEstado(c, ganadores, 'cobrada');
  aplicarEstado(c, perdedores, 'perdida');
}
