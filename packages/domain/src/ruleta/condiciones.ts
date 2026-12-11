/**
 * Condiciones de la ruleta del Modo Ruleta (spec 019, FR-062, R14; data-model §6): qué tiene que cumplir una carta.
 */
import { RASGOS } from '../catalogo/rasgos';
import { SELECCIONES, type CodigoSeleccion } from '../catalogo/selecciones';
import { NIVELES, type Demarcacion, type Jugador, type Nivel } from '../catalogo/tipos';

export type Condicion =
  | { tipo: 'seleccion'; codigo: string }
  | { tipo: 'stat'; stat: string; minimo: number }
  | { tipo: 'virtud'; rasgo: string }
  | { tipo: 'defecto'; rasgo: string }
  | { tipo: 'demarcacion'; demarcacion: Demarcacion }
  | { tipo: 'nivel'; minimo: Nivel }
  | { tipo: 'coleccion'; coleccionId: string; nombre: string };

/** Carta del pool con las colecciones a las que pertenece (para las condiciones de colección). */
export type CartaRuleta = Pick<Jugador, 'id' | 'nacionalidad' | 'demarcacion' | 'posicion' | 'stats' | 'media' | 'virtudes' | 'defectos' | 'nivel'> & {
  colecciones?: readonly string[];
};

/** La carta cumple la condición. */
export function cumple(c: Condicion, j: CartaRuleta): boolean {
  switch (c.tipo) {
    case 'seleccion':
      return j.nacionalidad === c.codigo;
    case 'stat':
      return ((j.stats as unknown as Record<string, number>)[c.stat] ?? -1) >= c.minimo;
    case 'virtud':
      return (j.virtudes as readonly string[]).includes(c.rasgo);
    case 'defecto':
      return (j.defectos as readonly string[]).includes(c.rasgo);
    case 'demarcacion':
      return j.demarcacion === c.demarcacion;
    case 'nivel':
      return NIVELES.indexOf(j.nivel) >= NIVELES.indexOf(c.minimo);
    case 'coleccion':
      return j.colecciones?.includes(c.coleccionId) ?? false;
  }
}

/** Nombre de cada stat en la interfaz. */
export const ETIQUETA_STAT: Readonly<Record<string, string>> = {
  agilidad: 'Agilidad',
  colocacion: 'Colocación',
  distribucion: 'Distribución',
  aereo: 'Juego aéreo',
  defensa: 'Defensa',
  liderazgo: 'Liderazgo',
  velocidad: 'Velocidad',
  tecnica: 'Técnica',
  tackling: 'Entrada',
  anticipacion: 'Anticipación',
  marcaje: 'Marcaje',
  pase: 'Pase',
  posicionamiento: 'Posicionamiento',
  vision: 'Visión',
  disparo: 'Disparo',
  regate: 'Regate',
  finalizacion: 'Finalización',
  desmarque: 'Desmarque',
  creatividad: 'Creatividad',
  agresividad: 'Agresividad',
};

const DEMARCACION_TEXTO: Readonly<Record<Demarcacion, string>> = { POR: 'Portero', DEF: 'Defensa', MED: 'Centrocampista', DEL: 'Delantero' };

/** Texto de la condición («Jugador de Inglaterra», «Regate 85 o más», «Crack o superior»…). */
export function textoCondicion(c: Condicion): string {
  switch (c.tipo) {
    case 'seleccion':
      return `Jugador de ${SELECCIONES[c.codigo as CodigoSeleccion]?.nombre ?? c.codigo}`;
    case 'stat':
      return `${ETIQUETA_STAT[c.stat] ?? c.stat} ${c.minimo} o más`;
    case 'virtud':
    case 'defecto':
      return `Con ${RASGOS[c.rasgo as keyof typeof RASGOS]?.nombre ?? c.rasgo}`;
    case 'demarcacion':
      return DEMARCACION_TEXTO[c.demarcacion];
    case 'nivel':
      return `${c.minimo} o superior`;
    case 'coleccion':
      return `De ${c.nombre}`;
  }
}

/** Clave estable de una condición (para comparar ruletas y evitar repetidas). */
export function claveCondicion(c: Condicion): string {
  switch (c.tipo) {
    case 'seleccion':
      return `seleccion:${c.codigo}`;
    case 'stat':
      return `stat:${c.stat}:${c.minimo}`;
    case 'virtud':
    case 'defecto':
      return `${c.tipo}:${c.rasgo}`;
    case 'demarcacion':
      return `demarcacion:${c.demarcacion}`;
    case 'nivel':
      return `nivel:${c.minimo}`;
    case 'coleccion':
      return `coleccion:${c.coleccionId}`;
  }
}
