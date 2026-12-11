/**
 * Esquemas HTTP de partidas (T047; contracts/http-api.md).
 */
import { z } from 'zod';
import { ParticipanteSala } from '../ws/draft';

export const NivelNPC = z.enum(['amateur', 'intermedio', 'avanzado', 'PRO']);
/** Dificultad de la partida: niveles del relleno automático de NPC (spec 003, FR-038a). */
export const Dificultad = z.enum(['facil', 'normal', 'dificil', 'extrema']);
/** Modos de juego; `duelos` es el modo Duelo de jugadores (spec 005, FR-060) y `ruleta` el Modo Ruleta (spec 019). */
export const ModoPartida = z.enum(['liga', 'playoff', 'mixto', 'duelos', 'ruleta']);
/** Modalidad del torneo (spec 019, FR-040). */
export const ModalidadTorneo = z.enum(['compartida', 'independiente']);
export type ModalidadTorneo = z.infer<typeof ModalidadTorneo>;
/** Plazos de jornada admitidos, en minutos (spec 019, R12). */
export const PlazoJornadaMin = z.union([z.literal(5), z.literal(15), z.literal(60), z.literal(240), z.literal(720), z.literal(1440)]);
export const TipoRuleta = z.enum(['comun', 'individual']);
export type TipoRuleta = z.infer<typeof TipoRuleta>;
/** Nivel de rareza del draft (spec 013, FR-012), en el orden de la interfaz. */
export const NivelRareza = z.enum(['pobre', 'escaso', 'moderado', 'abundante', 'rico']);
export type NivelRareza = z.infer<typeof NivelRareza>;
/** Formación común y Estado de forma del modo duelos (spec 005, FR-061, FR-064a). */
export const ConfigDuelosEntrada = z.object({ formacion: z.enum(['3-4-3', '4-3-3', '4-4-2', '4-4-2-diamante', '4-2-3-1', '3-5-2', '5-4-1', '5-3-2', '4-5-1', '3-3-3-1']), estadoForma: z.boolean() }).strict();
export type ConfigDuelosEntrada = z.infer<typeof ConfigDuelosEntrada>;

/**
 * El ritmo ya no se elige: se deduce del número de humanos (research R9). El esquema es estricto, así que
 * un cuerpo con `ritmo` (o con los tiempos de preparación que desaparecen) se rechaza con un 400.
 *
 * El tipo de simulación tampoco (spec 003, FR-034): se elige en cada partido. Los clientes antiguos que aún lo
 * envían no fallan: `tipoSimulacion` se acepta y se ignora.
 */
export const CrearPartida = z
  .object({
  modo: ModoPartida,
  numParticipantes: z.number().int(),
  /** Solo con `modo: 'duelos'`; si falta, `{ formacion: '4-3-3', estadoForma: true }`. */
  duelos: ConfigDuelosEntrada.optional(),
  /** Obsoleto (spec 003): se ignora. */
  tipoSimulacion: z.unknown().optional(),
  /** Obsoleto (spec 019): se ignora; el plazo va en `plazoJornadaMin`. */
  plazoJornadaHoras: z.unknown().optional(),
  /** Spec 019 (R12): por defecto, 60. */
  plazoJornadaMin: PlazoJornadaMin.optional(),
  /** Spec 019 (FR-001): sala pública en «Buscar torneos»; solo registrados. */
  publica: z.boolean().optional(),
  /** Spec 019 (FR-040): por defecto, independiente si es privada y compartida si es pública. */
  modalidad: ModalidadTorneo.optional(),
  /** Spec 019 (FR-030): fragmentos por persona, solo en la compartida. */
  apuesta: z.number().int().min(0).max(20).optional(),
  /** Spec 019 (FR-061): obligatorio con `modo: 'ruleta'`. */
  ruleta: z
    .object({
      tipo: TipoRuleta,
      formacion: ConfigDuelosEntrada.shape.formacion,
      estadoForma: z.boolean(),
      /** Spec 019, ronda 5: por turnos, viendo la tirada y la elección de cada uno. */
      turnos: z.boolean().optional(),
    })
    .strict()
    .optional(),
  npc: z.array(z.object({ nivel: NivelNPC })).optional(),
  plazasHumanas: z.number().int().min(1).optional(),
  /** Por defecto, `'normal'`. */
  dificultad: Dificultad.optional(),
  /**
   * Spec 013 (FR-016, FR-017): por defecto, `'moderado'`. Se acepta cualquier texto para que el servidor responda
   * `400 NIVEL_RAREZA_INVALIDO` en lugar del error genérico de validación.
   */
  nivelRareza: z.string().optional(),
  tiempos: z
    .object({
      busquedaS: z.number().int().positive(),
      turnoDraftS: z.number().int().positive(),
      descansoS: z.number().int().positive(),
    })
    .strict()
    .partial()
    .optional(),
  })
  .strict();
export type CrearPartida = z.infer<typeof CrearPartida>;

export const AnadirNPC = z.object({ nivel: NivelNPC });

export const ResumenPartida = z.object({
  id: z.string().uuid(),
  anfitrionId: z.string(),
  modo: ModoPartida,
  numParticipantes: z.number().int(),
  /** Configuración del modo duelos, o null en los demás modos (spec 005). */
  duelos: ConfigDuelosEntrada.nullable(),
  /** Versión del catálogo con que se juega (spec 005, FR-036). */
  versionCatalogo: z.number().int(),
  /** Hay plazos de jornada: la partida tiene 2 o más humanos activos (research R9). */
  conPlazos: z.boolean(),
  plazoJornadaMin: z.number().int(),
  /** Spec 019: sala pública, modalidad, apuesta y bote (suma retenida), tipo de ruleta y partida madre de una copia. */
  publica: z.boolean(),
  modalidad: ModalidadTorneo,
  apuesta: z.number().int(),
  bote: z.number().int(),
  tipoRuleta: TipoRuleta.nullable(),
  partidaOrigenId: z.string().nullable(),
  /** Spec 019 (R10): en una madre en `en_copias`, la copia de quien pregunta. */
  miCopiaId: z.string().nullable(),
  dificultad: Dificultad,
  /** Spec 013 (FR-016): nivel de rareza y fragmentos cobrados por él (null = gratis). */
  nivelRareza: NivelRareza,
  cobroRareza: z.number().int().nullable(),
  estado: z.enum(['buscando', 'en_draft', 'en_torneo', 'en_copias', 'terminada', 'cancelada', 'abandonada']),
  participantes: z.array(ParticipanteSala),
  miParticipanteId: z.string().nullable(),
});
export type ResumenPartida = z.infer<typeof ResumenPartida>;

/** Partida en la lista «Mis partidas» (FR-017; contracts/http-api.md). */
export const PartidaResumen = z.object({
  id: z.string(),
  modo: z.string(),
  /** Estado de la partida: buscando, en_draft, en_torneo, finalizada o abandonada. */
  fase: z.string(),
  nombreEquipo: z.string(),
  rival: z.string().optional(),
  jornadaActual: z.number().int().optional(),
  accionPendiente: z.enum(['elegir', 'jugar', 'ver', 'siguiente_jornada']).optional(),
  actualizadaEn: z.string().datetime(),
  /** Spec 019: modalidad y, en una copia, la partida madre. */
  modalidad: ModalidadTorneo.optional(),
  partidaOrigenId: z.string().nullable().optional(),
});
export type PartidaResumen = z.infer<typeof PartidaResumen>;

/**
 * `GET /api/mis-partidas?antes=&limite=` (spec 013, FR-024): sin `antes`, las en curso y las `limite` terminadas más
 * recientes; con `antes`, `enCurso: []` y las siguientes. `siguiente` es el cursor `"<actualizada_en ISO>|<id>"` de la
 * última fila devuelta, o null si no hay más.
 */
export const ConsultaMisPartidas = z
  .object({
    antes: z
      .string()
      .regex(/^[^|]+\|[0-9a-f-]{36}$/)
      .refine((c) => z.string().datetime().safeParse(c.split('|')[0]).success)
      .optional(),
    limite: z.coerce.number().int().min(1).max(20).default(5),
  })
  .strict();
export type ConsultaMisPartidas = z.infer<typeof ConsultaMisPartidas>;

export const MisPartidas = z.object({ enCurso: z.array(PartidaResumen), terminadas: z.array(PartidaResumen), siguiente: z.string().nullable() });
export type MisPartidas = z.infer<typeof MisPartidas>;

/** Estado del pase premium (spec 013, FR-036). `fin` en ISO, o null si nunca se compró. */
export interface EstadoPremium {
  activo: boolean;
  cortesia: boolean;
  fin: string | null;
}

/** `GET /api/partidas/niveles-rareza` (spec 013, FR-019, FR-034): qué cuesta cada nivel a quien va a crear. */
export interface RespuestaNivelesRareza {
  acceso: 'libre' | 'restringido';
  premium: EstadoPremium;
  /** null para invitados. */
  saldo: number | null;
  niveles: { nivel: NivelRareza; estado: 'gratis' | 'pago' | 'no_disponible'; coste?: number; motivo?: 'INVITADO' }[];
  /** Spec 019 (FR-036): se pueden crear torneos con apuesta (ronda 4: solo con el pase premium). */
  apuestas: boolean;
  /** Spec 019, ronda 4: modos de pago comprados (la Ruleta); vacío para invitados. */
  modos: string[];
}

/** `POST /api/partidas/:id/simular-resto` (spec 003, FR-041a). */
export const RespuestaSimularResto = z.object({ ok: z.literal(true), campeon: z.object({ id: z.string(), nombre: z.string() }) });
export type RespuestaSimularResto = z.infer<typeof RespuestaSimularResto>;

/** `POST /api/partidas/:id/pantalla-vista` (spec 003, FR-041). */
export const CuerpoPantallaVista = z.object({ pantalla: z.enum(['derrota', 'campeon']) });
export type CuerpoPantallaVista = z.infer<typeof CuerpoPantallaVista>;

/** `PUT /api/partidas/:id/nombre-equipo` (spec 003, FR-042). */
export const CuerpoNombreEquipo = z.object({ nombre: z.string() });
export type CuerpoNombreEquipo = z.infer<typeof CuerpoNombreEquipo>;

/** Tipos de rival de la recompensa (spec 019, FR-021). */
export type TipoRivalRecompensa = 'amateur' | 'intermedio' | 'avanzado' | 'pro' | 'humano';

/** `GET /api/partidas/:id/recompensa` (spec 019, FR-023): desglose de lo cobrado, o 404 si no cobró. */
export interface RespuestaRecompensa {
  fragmentos: number;
  puesto: 'campeon' | 'subcampeon' | 'semifinal' | 'participa';
  base: number;
  porRival: Record<TipoRivalRecompensa, { cuantos: number; valor: number }>;
  /** Porcentaje de lo del campeón (subcampeón, semifinal); null para el campeón y los que solo participan. */
  porcentaje: number | null;
  topes: { torneo: boolean; diario: boolean };
  /** Fragmentos del bote cobrados (spec 019, FR-033). */
  bote: number;
}

/** `POST /api/partidas/:id/unirse` (spec 019, FR-037): con apuesta, el importe aceptado. */
export const CuerpoUnirse = z.object({ apuestaAceptada: z.number().int().min(0).max(20).optional() }).strict();
export type CuerpoUnirse = z.infer<typeof CuerpoUnirse>;

/** `POST /api/partidas/:id/expulsar` (spec 019, FR-004). */
export const CuerpoExpulsar = z.object({ participanteId: z.string().uuid() }).strict();

/** `PUT /api/partidas/:id/sala` (spec 019, ronda 4): «Ser anfitrión», modo de sincronía y plazo, solo el anfitrión. */
export const CuerpoSala = z
  .object({
    publica: z.literal(true).optional(),
    modalidad: z.enum(['compartida', 'independiente']).optional(),
    plazoJornadaMin: z.union([z.literal(5), z.literal(15), z.literal(60), z.literal(240), z.literal(720), z.literal(1440)]).optional(),
  })
  .strict();
export type CuerpoSala = z.infer<typeof CuerpoSala>;
export type CuerpoExpulsar = z.infer<typeof CuerpoExpulsar>;

/** `GET /api/partidas/publicas?modo=` (spec 019, FR-002). */
export const ConsultaPublicas = z.object({ modo: ModoPartida.optional() }).strict();

/** Torneo de la lista pública (spec 019, FR-002). */
export interface TorneoPublico {
  id: string;
  codigo: string;
  anfitrion: string;
  modo: z.infer<typeof ModoPartida>;
  modalidad: ModalidadTorneo;
  plazas: { total: number; humanos: number; npc: number; libres: number };
  dificultad: z.infer<typeof Dificultad>;
  nivelRareza: NivelRareza | 'no_aplica';
  colecciones: string[];
  duelos: { formacion: string; estadoForma: boolean } | null;
  tipoRuleta: TipoRuleta | null;
  plazoJornadaMin: number;
  apuesta: number;
  recompensaCampeonEstimada: number;
  publicadaEn: string;
}

export interface RespuestaPublicas {
  torneos: TorneoPublico[];
}

/** `GET /api/partidas/:id/copias` (spec 019, FR-045): cómo le fue a cada uno en su copia. */
export interface RespuestaCopias {
  copias: { nombre: string; partidaId?: string; estado: 'en_juego' | 'terminada' | 'abandonada'; resultado: string | null }[];
}
