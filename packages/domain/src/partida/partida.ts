/**
 * Entidad Partida (data-model §2.2): configuración, validación y máquina de estados.
 */
import type { ConfigDuelos } from '../duelos/tipos';
import { esFormacionId } from '../equipo/formaciones';
import { Rng, type Semilla } from '../rng/xoshiro';
import { esNivelRareza, NIVEL_RAREZA_POR_DEFECTO, type NivelRareza } from '../sobres/rareza';

/**
 * `duelos`: modo Duelo de jugadores (spec 005, FR-060), con el cuadro del playoff y cruces resueltos por duelos.
 * `ruleta`: Modo Ruleta (spec 019, FR-060): el once sale de una ruleta de condiciones y luego se juega como Duelos.
 */
export type Modo = 'liga' | 'playoff' | 'mixto' | 'duelos' | 'ruleta';
export const MODOS: readonly Modo[] = ['liga', 'playoff', 'mixto', 'duelos', 'ruleta'];

/** Modos que se juegan con cruces de Duelos tras el draft (spec 019, R16). */
export function esModoDuelos(modo: Modo | string): boolean {
  return modo === 'duelos' || modo === 'ruleta';
}

/** Compartida: un solo torneo con plazos; independiente: una copia del torneo por humano (spec 019, FR-040). */
export type Modalidad = 'compartida' | 'independiente';
export const MODALIDADES: readonly Modalidad[] = ['compartida', 'independiente'];

/** Tipo de ruleta del Modo Ruleta (spec 019, FR-061): común a todos o una por participante. */
export type TipoRuleta = 'comun' | 'individual';
export const TIPOS_RULETA: readonly TipoRuleta[] = ['comun', 'individual'];

/** Plazos de jornada admitidos en minutos (spec 019, FR-041, R12): de 5 min a 24 h. */
export const PLAZOS_JORNADA_MIN = [5, 15, 60, 240, 720, 1440] as const;
export const PLAZO_JORNADA_MIN_DEFECTO = 60;

/** Salas públicas (spec 019, FR-005, FR-006, R4): caducidad, ausencia del anfitrión y sondeo de la lista. */
export const PARAMETROS_SALA_PUBLICA = { anfitrionAusenteMin: 10, caducidadMin: 60, sondeoListaS: 3 } as const;

/** Modalidad por defecto (FR-040): independiente en las privadas, compartida en las públicas. */
export function modalidadPorDefecto(publica: boolean): Modalidad {
  return publica ? 'compartida' : 'independiente';
}

/** Antelación del aviso de fin de plazo (R12): `min(plazo / 4, 2 h)`, en ms. */
export function antelacionAvisoPlazoMs(plazoMin: number): number {
  return Math.min((plazoMin * 60_000) / 4, 2 * 3600_000);
}

/** Plazos vencidos seguidos sin jugar tras los que el participante pasa a la IA (spec 019, FR-041). */
export const PLAZOS_SIN_JUGAR_MAXIMO = 2;

/** Formación común y Estado de forma por defecto del modo Duelo de jugadores (spec 005, FR-061, FR-064a). */
export const CONFIG_DUELOS_POR_DEFECTO: Readonly<ConfigDuelos> = { formacion: '4-3-3', estadoForma: true };

/** Configuración de duelos válida (formación conocida y Estado de forma booleano). */
export function configDuelosValida(c: unknown): c is ConfigDuelos {
  if (typeof c !== 'object' || c === null) return false;
  const { formacion, estadoForma } = c as Record<string, unknown>;
  return esFormacionId(formacion) && typeof estadoForma === 'boolean';
}
/** Modo de simulación de un partido: lo elige cada participante al abrirlo (spec 003, FR-032 a FR-035). */
export type ModoSimulacion = 'rapida' | '2d';
export type NivelNPC = 'amateur' | 'intermedio' | 'avanzado' | 'PRO';
export type EstadoPartida = 'buscando' | 'en_draft' | 'en_torneo' | 'en_copias' | 'terminada' | 'cancelada' | 'abandonada';
export type TipoUsuario = 'registrado' | 'invitado';

export const NIVELES_NPC: readonly NivelNPC[] = ['amateur', 'intermedio', 'avanzado', 'PRO'];
export const NIVELES_RELLENO: readonly NivelNPC[] = ['amateur', 'intermedio', 'avanzado'];

/** Dificultad de la partida: decide los niveles del relleno automático de NPC (spec 003, FR-038a). */
export type Dificultad = 'facil' | 'normal' | 'dificil' | 'extrema';
export const DIFICULTADES: readonly Dificultad[] = ['facil', 'normal', 'dificil', 'extrema'];

/**
 * Niveles del relleno por dificultad. «Normal» y «Extrema» los sortean uno a uno (001/FR-059); «Fácil» y «Difícil» los
 * reparten a partes iguales. Solo «Extrema» usa PRO.
 */
export const NIVELES_RELLENO_POR_DIFICULTAD: Readonly<Record<Dificultad, readonly NivelNPC[]>> = {
  facil: ['amateur', 'intermedio'],
  normal: NIVELES_RELLENO,
  dificil: ['intermedio', 'avanzado'],
  extrema: ['avanzado', 'PRO'],
};

export interface TiemposPartida {
  busquedaS: number;
  turnoDraftS: number;
  /** Ventana del descanso en el directo contra un NPC, como límite frente a un humano ausente. */
  descansoS: number;
}

export interface ConfigPartida {
  modo: Modo;
  numParticipantes: number;
  /** Plazo de cada jornada en minutos; solo se aplica con 2 o más humanos activos (FR-030, research R9; 019/R12). */
  plazoJornadaMin: number;
  /** Sala pública que aparece en «Buscar torneos» (spec 019, FR-001). */
  publica?: boolean;
  /** Modalidad (spec 019, FR-040); por defecto, `modalidadPorDefecto(publica)`. */
  modalidad?: Modalidad;
  /** Apuesta por persona en fragmentos (spec 019, FR-030); solo en la compartida. */
  apuesta?: number;
  /** Solo en el Modo Ruleta (spec 019, FR-061). */
  tipoRuleta?: TipoRuleta;
  /** NPC añadidos explícitamente por el anfitrión (PRO solo por esta vía, FR-059). */
  npc: { nivel: NivelNPC }[];
  /**
   * Plazas reservadas a personas, incluido el anfitrión. Si no se indica, son todas las que no ocupan
   * los NPC añadidos. Las plazas humanas que sigan libres al empezar se rellenan con NPC (FR-003).
   */
  plazasHumanas?: number;
  /** Niveles del relleno automático de NPC (spec 003, FR-038a). */
  dificultad: Dificultad;
  /** Nivel de rareza del draft (spec 013, FR-016): igual para toda la partida. */
  nivelRareza: NivelRareza;
  tiempos: TiemposPartida;
  colecciones: string[];
  /** Solo en los modos de duelos (spec 005, 019): formación común y Estado de forma; por defecto, `CONFIG_DUELOS_POR_DEFECTO`. */
  duelos?: ConfigDuelos;
}

export const TIEMPOS_POR_DEFECTO: TiemposPartida = {
  busquedaS: 180,
  turnoDraftS: 45,
  descansoS: 120,
};

/** Configuración de una partida nueva. */
export function configPorDefecto(): ConfigPartida {
  return {
    modo: 'liga',
    numParticipantes: 4,
    plazoJornadaMin: PLAZO_JORNADA_MIN_DEFECTO,
    npc: [],
    dificultad: 'normal',
    nivelRareza: NIVEL_RAREZA_POR_DEFECTO,
    tiempos: { ...TIEMPOS_POR_DEFECTO },
    colecciones: ['core'],
  };
}

export interface ErrorConfig {
  codigo:
    | 'NUM_PARTICIPANTES_INVALIDO'
    | 'INVITADO_NO_PERMITIDO'
    | 'DEMASIADOS_NPC'
    | 'CONFIG_INVALIDA'
    | 'NIVEL_RAREZA_INVALIDO'
    | 'APUESTA_SOLO_COMPARTIDA'
    | 'SOLO_REGISTRADOS';
  mensaje: string;
}

/** El número de participantes es válido para el modo. */
export function numParticipantesValido(modo: Modo, n: number): boolean {
  if (!Number.isInteger(n)) return false;
  if (modo === 'liga') return n >= 4 && n <= 8;
  if (modo === 'playoff' || modo === 'duelos') return n === 4 || n === 8 || n === 16;
  // Spec 019, ronda 5: con 2 solo hay final; con 4, semifinales y final.
  if (modo === 'ruleta') return n === 2 || n === 4;
  return n === 8;
}

/** Plazas para humanos: las pedidas o, si no, las que dejan los NPC. */
export function plazasHumanasEfectivas(c: ConfigPartida): number {
  return c.plazasHumanas ?? c.numParticipantes - c.npc.length;
}

/** Modalidad de la partida: la pedida o la de por defecto (FR-040). */
export function modalidadEfectiva(c: Pick<ConfigPartida, 'modalidad' | 'publica'>): Modalidad {
  return c.modalidad ?? modalidadPorDefecto(c.publica ?? false);
}

/** Errores de la configuración de una partida para el tipo de usuario que la crea. */
export function validarConfigPartida(c: ConfigPartida, anfitrion: TipoUsuario): ErrorConfig[] {
  const errores: ErrorConfig[] = [];
  if (!numParticipantesValido(c.modo, c.numParticipantes)) {
    errores.push({
      codigo: 'NUM_PARTICIPANTES_INVALIDO',
      mensaje: 'Participantes: liga de 4 a 8; playoff y Duelo de jugadores de 4, 8 o 16; mixto, 8; Ruleta, 4',
    });
  }
  if (!MODOS.includes(c.modo)) errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'Modo de juego desconocido' });
  if (c.duelos !== undefined && (!esModoDuelos(c.modo) || !configDuelosValida(c.duelos))) {
    errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'Configuración de duelos inválida' });
  }
  const humanas = plazasHumanasEfectivas(c);
  if (!Number.isInteger(humanas) || humanas < 1) {
    errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'Debe haber al menos una plaza humana (el anfitrión)' });
  }
  if (c.npc.length + humanas > c.numParticipantes) {
    errores.push({ codigo: 'DEMASIADOS_NPC', mensaje: 'Hay más NPC y plazas humanas que participantes' });
  }
  if (c.npc.some((n) => !NIVELES_NPC.includes(n.nivel))) {
    errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'Nivel de NPC desconocido' });
  }
  if (!esNivelRareza(c.nivelRareza)) {
    errores.push({ codigo: 'NIVEL_RAREZA_INVALIDO', mensaje: 'Nivel de rareza desconocido' });
  }
  if (!DIFICULTADES.includes(c.dificultad)) {
    errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'Dificultad desconocida' });
  }
  if (!(PLAZOS_JORNADA_MIN as readonly number[]).includes(c.plazoJornadaMin)) {
    errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'Plazo de jornada: 5 min, 15 min, 1 h, 4 h, 12 h o 24 h' });
  }
  if (c.modalidad !== undefined && !MODALIDADES.includes(c.modalidad)) {
    errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'Modalidad desconocida' });
  }
  const apuesta = c.apuesta ?? 0;
  if (!Number.isInteger(apuesta) || apuesta < 0) errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'Apuesta inválida' });
  else if (apuesta > 0 && modalidadEfectiva(c) !== 'compartida') {
    errores.push({ codigo: 'APUESTA_SOLO_COMPARTIDA', mensaje: 'Solo se puede apostar en la modalidad compartida' });
  }
  if (c.modo === 'ruleta' && (c.tipoRuleta === undefined || !TIPOS_RULETA.includes(c.tipoRuleta))) {
    errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'El Modo Ruleta necesita el tipo de ruleta' });
  }
  if (c.modo !== 'ruleta' && c.tipoRuleta !== undefined) {
    errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'El tipo de ruleta solo se usa en el Modo Ruleta' });
  }
  const t = c.tiempos;
  if (Object.values(t).some((v) => !Number.isFinite(v) || v <= 0)) {
    errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'Los tiempos deben ser positivos' });
  }
  if (c.colecciones.length === 0) errores.push({ codigo: 'CONFIG_INVALIDA', mensaje: 'Debe haber al menos una colección' });
  if (anfitrion === 'invitado') {
    if (c.publica) errores.push({ codigo: 'SOLO_REGISTRADOS', mensaje: 'Solo las cuentas registradas pueden buscar jugadores' });
    if (humanas !== 1) {
      errores.push({
        codigo: 'INVITADO_NO_PERMITIDO',
        mensaje: 'Un invitado solo puede jugar contra la IA: el resto de plazas deben ser NPC',
      });
    }
  }
  return errores;
}

export type EventoPartida =
  | 'iniciar_draft'
  | 'terminar_draft'
  | 'repartir_copias'
  | 'terminar_copias'
  | 'terminar_torneo'
  | 'cancelar'
  | 'abandonar_invitado'
  | 'cerrar_admin'
  | 'cerrar_version';

const TRANSICIONES: Readonly<Record<EstadoPartida, Partial<Record<EventoPartida, EstadoPartida>>>> = {
  buscando: { iniciar_draft: 'en_draft', cancelar: 'cancelada', abandonar_invitado: 'abandonada', cerrar_admin: 'abandonada' },
  // `cerrar_version`: cierre único al desplegar el motor 9.0.0 (spec 018, FR-046).
  en_draft: {
    terminar_draft: 'en_torneo',
    // Modalidad independiente con más de un humano activo (spec 019, R10).
    repartir_copias: 'en_copias',
    abandonar_invitado: 'abandonada', cerrar_admin: 'abandonada', cerrar_version: 'abandonada' },
  en_copias: { terminar_copias: 'terminada', cerrar_admin: 'abandonada', cerrar_version: 'abandonada' },
  en_torneo: { terminar_torneo: 'terminada', abandonar_invitado: 'abandonada', cerrar_admin: 'abandonada', cerrar_version: 'abandonada' },
  terminada: {},
  cancelada: {},
  abandonada: {},
};

/** Siguiente estado de la partida ante un evento; lanza si la transición no está permitida. */
export function transicion(estado: EstadoPartida, evento: EventoPartida): EstadoPartida {
  const siguiente = TRANSICIONES[estado][evento];
  if (!siguiente) throw new Error(`Transición no permitida: ${estado} --${evento}-->`);
  return siguiente;
}

/**
 * Niveles para rellenar plazas según la dificultad (001/FR-059, 003/FR-038a). «Normal» y «Extrema» sortean cada
 * nivel; «Fácil» y «Difícil» reparten sus dos niveles a partes iguales, con el sobrante y el orden sorteados. Solo
 * «Extrema» rellena con PRO.
 */
export function rellenarConNPC(cantidad: number, semilla: Semilla, dificultad: Dificultad = 'normal'): NivelNPC[] {
  const rng = new Rng(semilla);
  const niveles = NIVELES_RELLENO_POR_DIFICULTAD[dificultad];
  if (dificultad === 'normal' || dificultad === 'extrema') return Array.from({ length: cantidad }, () => rng.elegir(niveles));
  const inicio = rng.entero(0, niveles.length - 1);
  const reparto = Array.from({ length: cantidad }, (_, i) => niveles[(inicio + i) % niveles.length]!);
  return rng.barajar(reparto);
}

/** Asientos sorteados con la semilla de la partida (FR-005). */
export function sortearAsientos<T>(participantes: readonly T[], semilla: Semilla): T[] {
  return new Rng(semilla).barajar(participantes);
}

/** Participante visto desde el ritmo de la partida: solo importa si es humano y si sigue controlándolo él. */
export interface ParticipanteRitmo {
  /** `'humano'` o `'npc'`. */
  tipo: string;
  controladoPorNPC: boolean;
}

/** Humanos que siguen jugando la partida (los que han abandonado los controla un NPC). */
export function humanosActivos(participantes: readonly ParticipanteRitmo[]): number {
  return participantes.filter((p) => p.tipo === 'humano' && !p.controladoPorNPC).length;
}

/**
 * Ritmo deducido (research R9): con un solo humano activo no hay plazos y la siguiente jornada se abre
 * cuando él lo pide; con varios, cada jornada tiene plazo.
 */
export function soloUnHumano(participantes: readonly ParticipanteRitmo[]): boolean {
  return humanosActivos(participantes) <= 1;
}

/** Minutos seguidos sin conexión tras los que se abandona una partida de invitado. */
export const MINUTOS_ABANDONO_INVITADO = 10;

/** Un invitado desconectado lleva tanto tiempo fuera que se le da por abandonado. */
export function debeAbandonarsePorDesconexion(desconectadoDesde: number | null, ahora: number): boolean {
  return desconectadoDesde !== null && ahora - desconectadoDesde >= MINUTOS_ABANDONO_INVITADO * 60_000;
}
