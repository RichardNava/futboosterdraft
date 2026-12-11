/**
 * Tiradas, ofertas y elecciones del Modo Ruleta (spec 019, FR-063 a FR-069; R14, R15).
 *
 * Cada ronda, todos los participantes giran a la vez. Las tiradas se calculan en el orden de asiento, que rota cada ronda,
 * para que las ofertas no compartan cartas (FR-066) de forma determinista. «Encajar» es tener posición natural en un hueco
 * libre; una carta que no encaja se coloca fuera de posición, salvo el portero, que solo va al hueco de portero, hueco que
 * solo ocupa un portero (R15). Como cada elección llena un hueco, los huecos libres siempre igualan las rondas que quedan
 * y todas las cartas ofrecidas se pueden colocar (FR-065).
 */
import { formacion, type FormacionId } from '../equipo/formaciones';
import type { TipoRuleta } from '../partida/partida';
import { derivarSemilla, Rng, type Semilla } from '../rng/xoshiro';
import { cumple, type CartaRuleta, type Condicion } from './condiciones';
import { PARAMETROS_RULETA } from './generar';

const indices = new WeakMap<readonly CartaRuleta[], Map<number, CartaRuleta>>();
/** Cartas del pool por id, calculado una vez por pool. */
export function cartasPorId(pool: readonly CartaRuleta[]): Map<number, CartaRuleta> {
  let m = indices.get(pool);
  if (!m) indices.set(pool, (m = new Map(pool.map((j) => [j.id, j]))));
  return m;
}

/** Clave de la ruleta compartida en `restantes` con la ruleta común. */
export const RULETA_COMUN = 'comun';

export interface EstadoRuleta {
  tipo: TipoRuleta;
  formacion: FormacionId;
  /** La ruleta de la partida, en su orden. */
  condiciones: Condicion[];
  /** Índices de `condiciones` que siguen en la ruleta: `comun` o una por participante. */
  restantes: Record<string, number[]>;
  /** Participantes por asiento. */
  participantes: string[];
  /** Once de cada participante: hueco → carta o null. */
  once: Record<string, Record<string, number | null>>;
  /** Cartas ya elegidas en la partida (FR-066). */
  elegidas: number[];
  /** Ronda en curso, 1..11; 12 cuando ha terminado. */
  ronda: number;
}

export interface Tirada {
  participanteId: string;
  ronda: number;
  /** Giros de esta tirada: más de 1 si la condición no tenía cartas suficientes (FR-068). */
  giro: number;
  /** null: oferta sin condición, porque ya no quedaban condiciones válidas. */
  condicion: Condicion | null;
  /** Índice de la condición en la ruleta, o null. */
  indice: number | null;
  /** Condiciones que salieron en los giros repetidos y se quitaron. */
  descartadas: number[];
  ofertas: number[];
  /** Huecos a los que puede ir cada carta ofrecida. */
  huecos: Record<number, string[]>;
}

export function estadoInicial(datos: { tipo: TipoRuleta; formacion: FormacionId; condiciones: Condicion[]; participantes: string[] }): EstadoRuleta {
  const todos = datos.condiciones.map((_, i) => i);
  const huecos = formacion(datos.formacion).casillas.map((c) => c.id);
  return {
    tipo: datos.tipo,
    formacion: datos.formacion,
    condiciones: datos.condiciones,
    restantes: datos.tipo === 'comun' ? { [RULETA_COMUN]: todos } : Object.fromEntries(datos.participantes.map((p) => [p, [...todos]])),
    participantes: [...datos.participantes],
    once: Object.fromEntries(datos.participantes.map((p) => [p, Object.fromEntries(huecos.map((h) => [h, null]))])),
    elegidas: [],
    ronda: 1,
  };
}

/** Huecos libres del once de un participante. */
export function huecosLibres(e: EstadoRuleta, participanteId: string): string[] {
  return Object.entries(e.once[participanteId] ?? {})
    .filter(([, carta]) => carta === null)
    .map(([h]) => h);
}

/** Huecos libres a los que puede ir la carta: los de su posición natural o, si no hay, cualquiera de su clase (R15). */
export function huecosPara(e: EstadoRuleta, participanteId: string, carta: CartaRuleta): string[] {
  const casillas = formacion(e.formacion).casillas;
  const libres = new Set(huecosLibres(e, participanteId));
  const portero = carta.demarcacion === 'POR';
  const deSuClase = casillas.filter((c) => libres.has(c.id) && c.posicionesAdmitidas.includes('POR') === portero);
  const naturales = deSuClase.filter((c) => c.posicionesAdmitidas.some((p) => carta.posicion.includes(p)));
  return (naturales.length ? naturales : deSuClase).map((c) => c.id);
}

/** La carta tiene posición natural en algún hueco libre. */
export function encaja(e: EstadoRuleta, participanteId: string, carta: CartaRuleta): boolean {
  const libres = new Set(huecosLibres(e, participanteId));
  return formacion(e.formacion).casillas.some(
    (c) => libres.has(c.id) && c.posicionesAdmitidas.includes('POR') === (carta.demarcacion === 'POR') && c.posicionesAdmitidas.some((p) => carta.posicion.includes(p)),
  );
}

/** Orden de las tiradas de la ronda: el de asiento, rotado una posición por ronda. */
export function ordenRonda(e: EstadoRuleta): string[] {
  const n = e.participantes.length;
  const desde = (e.ronda - 1) % n;
  return [...e.participantes.slice(desde), ...e.participantes.slice(0, desde)];
}

function clave(e: EstadoRuleta, participanteId: string): string {
  return e.tipo === 'comun' ? RULETA_COMUN : participanteId;
}

/**
 * Tiradas de todos los participantes en la ronda en curso. Devuelve el estado con las condiciones quitadas de la ruleta
 * (FR-063) y una tirada por participante. Pura y reproducible: todo sale de `derivarSemilla(semilla, 'ruleta:<ronda>:<id>')`.
 */
export function tirarRonda(e: EstadoRuleta, pool: readonly CartaRuleta[], semilla: Semilla): { estado: EstadoRuleta; tiradas: Record<string, Tirada> } {
  const restantes = Object.fromEntries(Object.entries(e.restantes).map(([k, v]) => [k, [...v]]));
  const estado: EstadoRuleta = { ...e, restantes };
  const elegidas = new Set(e.elegidas);
  const ofrecidas = new Set<number>();
  const tiradas: Record<string, Tirada> = {};
  for (const pid of ordenRonda(e)) {
    const rng = new Rng(derivarSemilla(semilla, `ruleta:${e.ronda}:${pid}`));
    const libre = (j: CartaRuleta) => !elegidas.has(j.id) && !ofrecidas.has(j.id);
    // Equivale a `huecosPara(...).length > 0`, sin recorrer la formación por cada carta del pool.
    const libres = new Set(huecosLibres(estado, pid));
    const casillas = formacion(estado.formacion).casillas.filter((c) => libres.has(c.id));
    const porteroLibre = casillas.some((c) => c.posicionesAdmitidas.includes('POR'));
    const campoLibre = casillas.some((c) => !c.posicionesAdmitidas.includes('POR'));
    const colocable = (j: CartaRuleta) => (j.demarcacion === 'POR' ? porteroLibre : campoLibre);
    // Posiciones naturales de los huecos libres, por clase (portero o campo).
    const naturalesPortero = new Set(casillas.filter((c) => c.posicionesAdmitidas.includes('POR')).flatMap((c) => c.posicionesAdmitidas));
    const naturalesCampo = new Set(casillas.filter((c) => !c.posicionesAdmitidas.includes('POR')).flatMap((c) => c.posicionesAdmitidas));
    const encajaAqui = (j: CartaRuleta) => j.posicion.some((p) => (j.demarcacion === 'POR' ? naturalesPortero : naturalesCampo).has(p));
    const ruleta = restantes[clave(estado, pid)]!;
    const descartadas: number[] = [];
    let tirada: Tirada | null = null;
    for (let giro = 1; tirada === null; giro++) {
      if (ruleta.length === 0) {
        // Sin condiciones válidas: 4 cartas que encajan y, si faltan, que se pueden colocar (FR-068).
        const disponibles = pool.filter((j) => libre(j) && colocable(j));
        const ofertas = elegirOferta(disponibles, encajaAqui, rng);
        tirada = { participanteId: pid, ronda: e.ronda, giro, condicion: null, indice: null, descartadas, ofertas, huecos: {} };
        break;
      }
      const indice = ruleta.splice(rng.entero(0, ruleta.length - 1), 1)[0]!;
      const condicion = e.condiciones[indice]!;
      const disponibles = pool.filter((j) => libre(j) && cumple(condicion, j) && colocable(j));
      if (disponibles.length < PARAMETROS_RULETA.cartasPorOferta) {
        descartadas.push(indice);
        continue;
      }
      const ofertas = elegirOferta(disponibles, encajaAqui, rng);
      tirada = { participanteId: pid, ronda: e.ronda, giro, condicion, indice, descartadas, ofertas, huecos: {} };
    }
    const porId = cartasPorId(pool);
    for (const id of tirada.ofertas) {
      ofrecidas.add(id);
      tirada.huecos[id] = huecosPara(estado, pid, porId.get(id)!);
    }
    tiradas[pid] = tirada;
  }
  return { estado, tiradas };
}

/** 4 cartas al azar, primero de las que encajan y, si faltan, de las demás (FR-064, FR-068). */
function elegirOferta(disponibles: readonly CartaRuleta[], encajaEn: (j: CartaRuleta) => boolean, rng: Rng): number[] {
  const n = PARAMETROS_RULETA.cartasPorOferta;
  const naturales = rng.barajar(disponibles.filter(encajaEn));
  const resto = rng.barajar(disponibles.filter((j) => !encajaEn(j)));
  return [...naturales, ...resto].slice(0, n).map((j) => j.id);
}

export type ErrorEleccionRuleta = 'CARTA_NO_OFRECIDA' | 'HUECO_INVALIDO' | 'YA_ELEGIDO';

/** Coloca la carta elegida en el hueco; lanza con el código del error si no es válida. */
export function aplicarEleccion(e: EstadoRuleta, tirada: Tirada, jugadorId: number, hueco: string): EstadoRuleta {
  if (!tirada.ofertas.includes(jugadorId)) throw new ErrorRuleta('CARTA_NO_OFRECIDA');
  if (e.elegidas.includes(jugadorId)) throw new ErrorRuleta('YA_ELEGIDO');
  if (!tirada.huecos[jugadorId]?.includes(hueco) || e.once[tirada.participanteId]?.[hueco] !== null) throw new ErrorRuleta('HUECO_INVALIDO');
  return {
    ...e,
    once: { ...e.once, [tirada.participanteId]: { ...e.once[tirada.participanteId], [hueco]: jugadorId } },
    elegidas: [...e.elegidas, jugadorId],
  };
}

export class ErrorRuleta extends Error {
  constructor(readonly codigo: ErrorEleccionRuleta) {
    super(codigo);
    this.name = 'ErrorRuleta';
  }
}

/** Elección automática al vencer el turno (FR-069): la de más media que encaja; si ninguna encaja, la de más media. */
export function eleccionAutomatica(e: EstadoRuleta, tirada: Tirada, pool: readonly CartaRuleta[]): { jugadorId: number; hueco: string } {
  const porId = cartasPorId(pool);
  const cartas = tirada.ofertas.map((id) => porId.get(id)!).sort((a, b) => b.media - a.media || a.id - b.id);
  const mejor = cartas.find((j) => encaja(e, tirada.participanteId, j)) ?? cartas[0]!;
  return { jugadorId: mejor.id, hueco: tirada.huecos[mejor.id]![0]! };
}

/** Todos han elegido en la ronda. */
export function rondaCompleta(e: EstadoRuleta): boolean {
  const esperadas = PARAMETROS_RULETA.rondas - e.ronda + 1;
  return e.participantes.every((p) => huecosLibres(e, p).length < esperadas);
}

/** Pasa a la siguiente ronda (12 = terminado). */
export function siguienteRonda(e: EstadoRuleta): EstadoRuleta {
  return { ...e, ronda: e.ronda + 1 };
}

export function terminada(e: EstadoRuleta): boolean {
  return e.ronda > PARAMETROS_RULETA.rondas;
}

/** Plantilla final de cada participante: las 11 cartas, en el orden de los huecos. */
export function plantillasRuleta(e: EstadoRuleta): Record<string, number[]> {
  return Object.fromEntries(e.participantes.map((p) => [p, Object.values(e.once[p]!).filter((x): x is number => x !== null)]));
}
