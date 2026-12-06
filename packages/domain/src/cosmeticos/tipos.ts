/**
 * Cosméticos: escudos y diseños de sobre (spec 011, data-model §1 y §4). Solo presentación: no cambian el juego (FR-016).
 */
import type { Nivel } from '../catalogo/tipos';

/** Añadir un tipo nuevo (FR-022) solo exige ampliar esta unión, el check de la BD y su selector. */
export type TipoCosmetico = 'escudo' | 'sobre' | 'celebracion' | 'dorso' | 'marco' | 'cesped';

/** Datos propios de una celebración de gol (spec 012, data-model §2). */
export interface DatosCelebracion {
  /** `juego`: animada por el cliente (registro de componentes); `secuencia`: vídeo con alfa. */
  clase: 'juego' | 'secuencia';
  /** Duración a ×1. Las de juego, ≤ 3000 (FR-009). */
  duracionMs: number;
  /** Efecto de sonido propio (solo secuencias); si falta, suena el del gol. */
  sonido?: string;
}

/** Datos de un césped (spec 019, data-model §7): colores de referencia y contraste medido (FR-087). */
export interface DatosCesped {
  colores: string[];
  contraste: { texto: number; graficos: number };
  /** Imagen vertical del campo (640 × 1000); la horizontal es la misma ruta con `-h` antes de la extensión. */
  imagen?: string;
  /** La imagen trae sus propias líneas: el juego no pinta las suyas y no se mide su contraste (solo el del texto). */
  lineas?: true;
  placeholder?: true;
}

/** Datos de un marco de carta (spec 019): estilo y, en los de la tienda, el marco ilustrado de cada nivel. */
export interface DatosMarco {
  estilo: string;
  /** Sustituye a `/cartas/marcos/<nivel>.svg`: los cuatro niveles van juntos (un marco se compra entero). */
  niveles?: Record<Nivel, string>;
  /** Previsualización en la tienda y el perfil. */
  imagen?: string;
  placeholder?: true;
}

/** Datos de un dorso de carta (spec 019): solo la marca de placeholder hasta la imagen definitiva (R19). */
export interface DatosDorso {
  placeholder?: true;
}

export type DatosCosmetico = DatosCelebracion | DatosCesped | DatosMarco | DatosDorso;

/** Cosméticos gratuitos por defecto de los tipos de la spec 019 (FR-081). */
export const DORSO_ORIGINAL = 'dorso-original';
export const MARCO_ORIGINAL = 'marco-original';
export const CESPED_ORIGINAL = 'cesped-original';

/** Spec 019, ronda 4: los dorsos sueltos solo se venden en euros (como sus packs). */
export const TIPOS_SOLO_EUROS: ReadonlySet<TipoCosmetico> = new Set<TipoCosmetico>(['dorso']);

/** Celebración por defecto, la de los NPC y la de quien no ha elegido (FR-012). */
export const CELEBRACION_DEL_JUEGO = 'celebracion-clasica';

/** Duración máxima de una celebración de juego (FR-009). */
export const DURACION_MAXIMA_CELEBRACION_JUEGO_MS = 3000;

/** Cómo se resuelven las lesiones y expulsiones propias contra un NPC (spec 012, FR-020). */
export type ModoIncidencias = 'automatico' | 'control_total';
export const MODO_INCIDENCIAS_POR_DEFECTO: ModoIncidencias = 'automatico';

export interface Cosmetico {
  id: string;
  tipo: TipoCosmetico;
  nombre: string;
  gratuito: boolean;
  precioCentimos: number | null;
  precioFragmentos: number | null;
  /** false = retirado: no se vende ni se ofrece a quien no lo tiene. */
  activo: boolean;
  /** false = solo se consigue con su expansión (spec 016, FR-026); ausente = vendible. */
  vendible?: boolean;
  orden: number;
  /** Celebraciones (spec 012); césped, marco y dorso (spec 019). */
  datos?: DatosCosmetico | null;
}

export interface PackCosmeticos {
  id: string;
  tipo: TipoCosmetico;
  nombre: string;
  cosmeticos: string[];
  /** Los packs solo se pagan con euros (research R10). */
  precioCentimos: number;
  activo: boolean;
}

/** Preferencias de sobre de una cuenta (columnas de `perfiles_usuario`). */
export interface PreferenciasSobre {
  sobreFavorito: string | null;
  sobreCarrusel: boolean;
  sobresMarcados: string[];
  /** Lo que queda por salir en la vuelta actual del carrusel. */
  sobreBaraja: string[];
  /** Último diseño servido, para no repetirlo al cambiar de vuelta. */
  sobreUltimo: string | null;
}

/** Sobre por defecto, gratuito y único disponible para los invitados. */
export const SOBRE_ORIGINAL = 'sobre-original';
