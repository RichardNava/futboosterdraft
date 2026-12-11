/**
 * Recompensas y bote al terminar un torneo (spec 019, US3 y US4; R6 a R8, R11).
 *
 * Clasifica a cada rival por su nivel real (FR-021): NPC por su nivel, incluidos los añadidos a mano; humano válido si su
 * cuenta está registrada con el correo confirmado, terminó el draft y no lo controla un NPC (FR-024); en una copia de la
 * modalidad independiente, el equipo de otra persona cuenta como humano si quien lo drafteó era válido (R11).
 */
import { puestoFinal, tipoRivalNPC, type NivelNPC, type ParticipanteRecompensa } from '@fbd/domain';
import { inArray } from 'drizzle-orm';
import type { EntradaPagoTorneo } from '../economia/servicio';
import { participantes as tablaParticipantes, usuarios } from '../persistencia/esquema/index';
import type { ControladorPartida } from './partida';

/** Participantes del torneo vistos para la recompensa, con la cuenta de cada humano (o de quien drafteó el equipo). */
export async function entradaRecompensas(c: ControladorPartida): Promise<EntradaPagoTorneo> {
  const { db } = c.servicios;
  const puestos = puestoFinal(c.torneo!);
  // Copias (R11): el participante de la madre de cada equipo copiado.
  const origenes = c.participantes.flatMap((p) => (p.origenParticipanteId ? [p.origenParticipanteId] : []));
  const madre = origenes.length
    ? await db.select({ id: tablaParticipantes.id, usuarioId: tablaParticipantes.usuarioId, controlado: tablaParticipantes.controladoPorNPC }).from(tablaParticipantes).where(inArray(tablaParticipantes.id, origenes))
    : [];
  const porOrigen = new Map(madre.map((m) => [m.id, m]));
  const cuentas = new Map<string, string>();
  for (const p of c.participantes) {
    if (p.tipo === 'humano' && p.usuarioId) cuentas.set(p.id, p.usuarioId);
    const o = p.origenParticipanteId ? porOrigen.get(p.origenParticipanteId) : undefined;
    if (o?.usuarioId && !o.controlado) cuentas.set(p.id, o.usuarioId);
  }
  const ids = [...new Set(cuentas.values())];
  const filas = ids.length ? await db.select({ id: usuarios.id, invitado: usuarios.isAnonymous }).from(usuarios).where(inArray(usuarios.id, ids)) : [];
  // shortcut: el juego aún no confirma correos (nadie tiene `email_verificado`), así que basta con ser cuenta registrada;
  // exigir `u.verificado` (FR-024) en cuanto exista la confirmación de correo.
  const validas = new Set(filas.filter((u) => !u.invitado).map((u) => u.id));
  const lista: ParticipanteRecompensa[] = c.participantes.map((p) => {
    const cuenta = cuentas.get(p.id);
    const humanoActivo = p.tipo === 'humano' && !p.controladoPorNPC && cuenta !== undefined && validas.has(cuenta);
    const copiaDeHumano = p.tipo === 'npc' && p.origenParticipanteId !== null && cuenta !== undefined && validas.has(cuenta);
    const nivel = (p.nivelNPC as NivelNPC | null) ?? 'intermedio';
    return {
      id: p.id,
      puesto: puestos.get(p.id) ?? 'participa',
      rival: humanoActivo || copiaDeHumano ? 'humano' : tipoRivalNPC(nivel),
      cobra: humanoActivo,
    };
  });
  return { participantes: lista, cuentas };
}

/** Paga las recompensas del torneo a todos los humanos (FR-020, FR-026). Idempotente. */
export async function pagarRecompensas(c: ControladorPartida): Promise<void> {
  await c.servicios.economia.pagarRecompensasTorneo(c.id, await entradaRecompensas(c));
}
