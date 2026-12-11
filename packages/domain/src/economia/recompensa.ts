/**
 * Recompensa de fragmentos por torneo y reparto del bote (spec 019, FR-020 a FR-025, FR-033; research R6).
 *
 * Funciones puras: el servidor clasifica a cada rival (nivel real, humano válido o degradado por FR-025), aplica el tope
 * diario y persiste. Los valores salen de `PARAMETROS_ECONOMIA.recompensa` (sistema 2 ajustado de recompensas.md).
 */
import { NIVELES_RELLENO_POR_DIFICULTAD, type Dificultad, type NivelNPC } from '../partida/partida';
import { clasificacionActual, type EstadoTorneo } from '../torneo/torneo';
import { PARAMETROS_ECONOMIA, type ParametrosRecompensa, type TipoRivalRecompensa } from './parametros';

export type PuestoRecompensa = 'campeon' | 'subcampeon' | 'semifinal' | 'participa';

/** Cómo cuenta un participante como rival de los demás. */
export interface ParticipanteRecompensa {
  id: string;
  puesto: PuestoRecompensa;
  /** Nivel real del NPC o `humano` si es un humano válido (FR-024); un humano que no lo es cuenta por su NPC. */
  rival: TipoRivalRecompensa;
  /** Humano válido que cobra (FR-024). */
  cobra: boolean;
}

export interface EntradaRecompensas {
  participantes: readonly ParticipanteRecompensa[];
  /** Por receptor, los rivales humanos que ya contaron 3 veces en 24 h y valen como `rivalDegradadoA` (FR-025). */
  degradados?: Readonly<Record<string, readonly string[]>>;
}

export interface DesgloseRecompensa {
  /** Base del campeón de referencia (los demás cobran un porcentaje de ese campeón). */
  base: number;
  porRival: Record<TipoRivalRecompensa, { cuantos: number; valor: number }>;
  /** Lo del campeón superaba el tope por torneo. */
  topeTorneo: boolean;
  /** Porcentaje del campeón (subcampeón y semifinal); null para el campeón y para los que solo participan. */
  porcentaje: number | null;
}

export interface RecompensaHumano {
  id: string;
  fragmentos: number;
  puesto: PuestoRecompensa;
  desglose: DesgloseRecompensa;
  /** Rivales que contaron como humanos (FR-025): los ids de participante. */
  rivalesHumanos: string[];
}

const TIPOS: readonly TipoRivalRecompensa[] = ['amateur', 'intermedio', 'avanzado', 'pro', 'humano'];

/** Tipo de rival de un NPC por su nivel. */
export function tipoRivalNPC(nivel: NivelNPC): TipoRivalRecompensa {
  return nivel === 'PRO' ? 'pro' : nivel;
}

/**
 * Lo que cobra cada humano válido (FR-020). «Lo del campeón» se calcula desde cada receptor, con sus rivales: 10 más el
 * valor de cada rival, con el tope por torneo. El resto de humanos cobra solo si tuvo al menos otro humano rival válido.
 * Sin tope diario: lo aplica el servidor con lo cobrado en las últimas 24 h.
 */
export function calcularRecompensas(
  entrada: EntradaRecompensas,
  p: Readonly<ParametrosRecompensa> = PARAMETROS_ECONOMIA.recompensa,
): RecompensaHumano[] {
  const resultado: RecompensaHumano[] = [];
  for (const yo of entrada.participantes) {
    if (!yo.cobra) continue;
    const degradados = new Set(entrada.degradados?.[yo.id] ?? []);
    const porRival = Object.fromEntries(TIPOS.map((t) => [t, { cuantos: 0, valor: 0 }])) as DesgloseRecompensa['porRival'];
    const rivalesHumanos: string[] = [];
    for (const otro of entrada.participantes) {
      if (otro.id === yo.id) continue;
      const tipo = otro.rival === 'humano' && degradados.has(otro.id) ? p.rivalDegradadoA : otro.rival;
      if (tipo === 'humano') rivalesHumanos.push(otro.id);
      porRival[tipo].cuantos += 1;
      porRival[tipo].valor += p.valorRival[tipo];
    }
    const sinTope = p.baseCampeon + TIPOS.reduce((s, t) => s + porRival[t].valor, 0);
    const campeon = Math.min(p.topeTorneo, sinTope);
    const desglose: DesgloseRecompensa = { base: p.baseCampeon, porRival, topeTorneo: sinTope > p.topeTorneo, porcentaje: null };
    let fragmentos: number;
    if (yo.puesto === 'campeon') fragmentos = campeon;
    else if (rivalesHumanos.length === 0) continue;
    else if (yo.puesto === 'participa') fragmentos = p.participa;
    else {
      desglose.porcentaje = p.porcentaje[yo.puesto];
      fragmentos = Math.floor((campeon * desglose.porcentaje) / 100);
    }
    resultado.push({ id: yo.id, fragmentos, puesto: yo.puesto, desglose, rivalesHumanos });
  }
  return resultado;
}

/**
 * Orden final del torneo del mejor al peor, en grupos de empatados (R6). Liga: la clasificación con sus desempates, uno
 * por grupo. Cuadro (playoff, Duelos, Ruleta y la fase final del mixto): campeón, finalista y los eliminados de cada ronda
 * hacia atrás, primero el que cayó ante el mejor clasificado; en el mixto, los que no jugaron la fase final, por la
 * clasificación de la liga.
 */
export function ordenFinal(t: EstadoTorneo): string[][] {
  const liga = clasificacionActual(t).map((f) => f.participanteId);
  if (!t.cuadro) return liga.map((id) => [id]);
  const posicion = new Map<string, number>();
  const grupos: string[][] = [];
  const final = t.cuadro.rondas.at(-1)!.cruces[0];
  const campeon = t.campeon ?? final?.ganador;
  if (campeon) {
    grupos.push([campeon]);
    posicion.set(campeon, 0);
  }
  for (let r = t.cuadro.rondas.length - 1; r >= 0; r--) {
    const caidos: { id: string; ante: number }[] = [];
    for (const c of t.cuadro.rondas[r]!.cruces) {
      if (!c.ganador || !c.local || !c.visitante) continue;
      const perdedor = c.ganador === c.local ? c.visitante : c.local;
      if (!posicion.has(perdedor)) caidos.push({ id: perdedor, ante: posicion.get(c.ganador) ?? Number.MAX_SAFE_INTEGER });
    }
    if (caidos.length === 0) continue;
    caidos.sort((a, b) => a.ante - b.ante);
    const grupo = caidos.map((x) => x.id);
    for (const id of grupo) posicion.set(id, grupos.length);
    grupos.push(grupo);
  }
  // Mixto: los que no entraron en el cuadro, por la liga, uno a uno.
  for (const id of liga) if (!posicion.has(id)) grupos.push([id]);
  return grupos;
}

/** Puesto de recompensa de cada participante (R6). */
export function puestoFinal(t: EstadoTorneo): Map<string, PuestoRecompensa> {
  const grupos = ordenFinal(t);
  const puestos = new Map<string, PuestoRecompensa>();
  if (!t.cuadro) {
    grupos.forEach(([id], i) => puestos.set(id!, i === 0 ? 'campeon' : i === 1 ? 'subcampeon' : i <= 3 ? 'semifinal' : 'participa'));
    return puestos;
  }
  const rondas = t.cuadro.rondas;
  const ronda = (tipo: string) => rondas.find((r) => r.tipo === tipo);
  const perdedores = (tipo: string) =>
    (ronda(tipo)?.cruces ?? []).flatMap((c) => (c.ganador && c.local && c.visitante ? [c.ganador === c.local ? c.visitante : c.local] : []));
  for (const g of grupos) for (const id of g) puestos.set(id, 'participa');
  for (const id of perdedores('semifinal')) puestos.set(id, 'semifinal');
  for (const id of perdedores('final')) puestos.set(id, 'subcampeon');
  const campeon = grupos[0]?.[0];
  if (campeon && (t.campeon ?? ronda('final')?.cruces[0]?.ganador) === campeon) puestos.set(campeon, 'campeon');
  return puestos;
}

/**
 * Reparto del bote (FR-033): al primer grupo del orden final con algún humano activo; entre varios, a partes iguales, y
 * el resto del redondeo al primero del grupo (el que cayó ante el campeón o, en liga, el primero por los desempates).
 * null si no queda ningún humano activo: el servidor devuelve las apuestas para conservar los fragmentos.
 */
export function repartirBote(grupos: readonly (readonly string[])[], activos: ReadonlySet<string>, bote: number): Map<string, number> | null {
  if (bote <= 0) return new Map();
  for (const grupo of grupos) {
    const ganadores = grupo.filter((id) => activos.has(id));
    if (ganadores.length === 0) continue;
    const parte = Math.floor(bote / ganadores.length);
    const reparto = new Map(ganadores.map((id) => [id, parte]));
    reparto.set(ganadores[0]!, parte + (bote - parte * ganadores.length));
    return reparto;
  }
  return null;
}

/**
 * Recompensa estimada del campeón para la lista pública (FR-002), con las plazas actuales: los humanos que hay valen como
 * humanos, los NPC por su nivel y las plazas libres por la media de los niveles de relleno de la dificultad (003/FR-038a).
 */
export function recompensaCampeonEstimada(
  plazas: { humanos: number; npc: readonly NivelNPC[]; libres: number },
  dificultad: Dificultad,
  p: Readonly<ParametrosRecompensa> = PARAMETROS_ECONOMIA.recompensa,
): number {
  const relleno = NIVELES_RELLENO_POR_DIFICULTAD[dificultad];
  const mediaRelleno = relleno.reduce((s, n) => s + p.valorRival[tipoRivalNPC(n)], 0) / relleno.length;
  const valor =
    Math.max(0, plazas.humanos - 1) * p.valorRival.humano +
    plazas.npc.reduce((s, n) => s + p.valorRival[tipoRivalNPC(n)], 0) +
    plazas.libres * mediaRelleno;
  return Math.min(p.topeTorneo, Math.floor(p.baseCampeon + valor));
}
