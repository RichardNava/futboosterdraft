/**
 * Generación de la ruleta de una partida (spec 019, FR-062, R14): candidatas de todos los tipos que cumplen al menos 16
 * cartas del pool, barajadas con la semilla; `11 × participantes` (común) u `11` (individual), más un 25 % de margen.
 */
import { NIVELES } from '../catalogo/tipos';
import { Rng, type Semilla } from '../rng/xoshiro';
import type { TipoRuleta } from '../partida/partida';
import { claveCondicion, cumple, type CartaRuleta, type Condicion } from './condiciones';

export const PARAMETROS_RULETA = {
  version: 1,
  rondas: 11,
  cartasPorOferta: 4,
  /** Cartas del pool que debe cumplir una condición para entrar (4 por participante). */
  minimoCartas: 16,
  umbralesStat: [80, 85, 90],
  /** Casillas de más para los giros repetidos de FR-068. */
  margen: 0.25,
} as const;

/** Colección del pool, para las condiciones «De …» (no se ofrece la básica). */
export interface ColeccionRuleta {
  id: string;
  nombre: string;
}

/** Todas las condiciones posibles en el pool, sin filtrar. */
export function condicionesCandidatas(pool: readonly CartaRuleta[], colecciones: readonly ColeccionRuleta[] = []): Condicion[] {
  const conjunto = <T>(f: (j: CartaRuleta) => readonly T[]) => [...new Set(pool.flatMap(f))].sort();
  const candidatas: Condicion[] = [
    ...conjunto((j) => [j.nacionalidad]).map((codigo): Condicion => ({ tipo: 'seleccion', codigo })),
    ...conjunto((j) => Object.keys(j.stats)).flatMap((stat) => PARAMETROS_RULETA.umbralesStat.map((minimo): Condicion => ({ tipo: 'stat', stat, minimo }))),
    ...conjunto((j) => j.virtudes as readonly string[]).map((rasgo): Condicion => ({ tipo: 'virtud', rasgo })),
    ...conjunto((j) => j.defectos as readonly string[]).map((rasgo): Condicion => ({ tipo: 'defecto', rasgo })),
    ...(['POR', 'DEF', 'MED', 'DEL'] as const).map((demarcacion): Condicion => ({ tipo: 'demarcacion', demarcacion })),
    ...NIVELES.slice(1).map((minimo): Condicion => ({ tipo: 'nivel', minimo })),
    ...colecciones.filter((c) => c.id !== 'core').map((c): Condicion => ({ tipo: 'coleccion', coleccionId: c.id, nombre: c.nombre })),
  ];
  return candidatas;
}

/** Casillas que necesita la ruleta del tipo dado, con el margen. */
export function tamanoRuleta(tipo: TipoRuleta, participantes: number): number {
  const base = PARAMETROS_RULETA.rondas * (tipo === 'comun' ? participantes : 1);
  return Math.ceil(base * (1 + PARAMETROS_RULETA.margen));
}

/** Ruleta de la partida: reproducible con la misma semilla (FR-067, SC-009). */
export function generarRuleta(
  pool: readonly CartaRuleta[],
  semilla: Semilla,
  tipo: TipoRuleta,
  participantes: number,
  colecciones: readonly ColeccionRuleta[] = [],
): Condicion[] {
  const validas = condicionesCandidatas(pool, colecciones).filter((c) => {
    let n = 0;
    for (const j of pool) if (cumple(c, j) && ++n >= PARAMETROS_RULETA.minimoCartas) return true;
    return false;
  });
  // Orden estable antes de barajar: la misma semilla da la misma ruleta aunque cambie el orden del pool.
  validas.sort((a, b) => claveCondicion(a).localeCompare(claveCondicion(b)));
  return new Rng(semilla).barajar(validas).slice(0, tamanoRuleta(tipo, participantes));
}
