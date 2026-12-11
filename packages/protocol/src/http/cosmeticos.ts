/**
 * Cosméticos, aspecto del perfil y escudo por partida (spec 011, contracts/http-api.md). Pagos en euros simulados.
 */
import type { DatosCosmetico, ModoIncidencias, TipoCarrusel, TipoCosmetico } from '@fbd/domain';
import { z } from 'zod';
import { CuerpoCompra } from './tienda';

export interface Cosmetico {
  id: string;
  tipo: TipoCosmetico;
  nombre: string;
  gratuito: boolean;
  precioCentimos: number | null;
  precioFragmentos: number | null;
  /** Solo con sesión registrada; los gratuitos siempre `true`. */
  poseido?: boolean;
  /** Celebraciones (spec 012); césped, marco y dorso (spec 019). */
  datos?: DatosCosmetico;
  /** Imagen provisional hasta la definitiva (spec 019, R19). */
  placeholder?: boolean;
  /** false en los sobres de regalo de una expansión (spec 016, FR-026). */
  vendible: boolean;
  /** Expansión que lo regala, si `vendible` es false (el nombre, para «Se consigue con la expansión…»). */
  regaloDe: { id: string; nombre: string } | null;
}

export interface PackCosmeticos {
  id: string;
  tipo: TipoCosmetico;
  nombre: string;
  cosmeticos: string[];
  precioCentimos: number;
  precioFragmentos: number;
  /** Solo con sesión registrada: false si ya tiene alguno (research R10). */
  disponible?: boolean;
}

export interface RespuestaCosmeticos {
  cosmeticos: Cosmetico[];
  packs: PackCosmeticos[];
  saldo?: number;
  /** Spec 017 (FR-028): false mientras no haya pasarela de pago real. */
  pagoEuros: boolean;
}

export interface RespuestaCompraCosmetico {
  idCompra: string;
  cosmeticos: string[];
  saldo: number;
}

export const CuerpoCompraCosmetico = CuerpoCompra.extend({ moneda: z.enum(['eur', 'fragmentos']) });
export type CuerpoCompraCosmetico = z.infer<typeof CuerpoCompraCosmetico>;

// Spec 019, ronda 8: sin `moneda`, euros, como antes de que los packs se pudieran pagar con fragmentos.
export const CuerpoCompraPack = CuerpoCompra.extend({ moneda: z.enum(['eur', 'fragmentos']).default('eur') });
export type CuerpoCompraPack = z.output<typeof CuerpoCompraPack>;

export interface Aspecto {
  /** Elegido o asignado; null solo para invitados. */
  escudo: string | null;
  /** true si `escudo` es el asignado por defecto (la cuenta no ha elegido). */
  escudoAsignado: boolean;
  sobreFavorito: string;
  sobreCarrusel: boolean;
  sobresMarcados: string[];
  /** Diseño para los sobres decorativos (no avanza la baraja). */
  sobreActual: string;
  /** Celebración de gol elegida (spec 012, FR-011); null = la del juego. */
  celebracion: string | null;
  /** Modo de incidencias contra un NPC (spec 012, FR-020). */
  modoIncidencias: ModoIncidencias;
  /** Dorso, marco y césped elegidos (spec 019, FR-082); null = los de por defecto. */
  dorso: string | null;
  marco: string | null;
  cesped: string | null;
  /**
   * Carrusel de cada tipo (spec 019, ronda 3): encendido y con dos o más marcados, cada partida nueva saca uno sin
   * repetir hasta acabar la vuelta, y el campo de ese tipo de arriba es el último que salió.
   */
  carruseles: Record<TipoCarrusel, { activo: boolean; marcados: string[] }>;
}

const idCosmetico = z.string().min(1).max(80);
const carruselCuerpo = z.object({ activo: z.boolean(), marcados: z.array(idCosmetico).max(100) }).partial().strict();

export const CuerpoAspecto = z
  .object({
    escudo: idCosmetico.nullable(),
    sobreFavorito: idCosmetico,
    sobreCarrusel: z.boolean(),
    sobresMarcados: z.array(idCosmetico).max(100),
    celebracion: idCosmetico.nullable(),
    modoIncidencias: z.enum(['automatico', 'control_total']),
    dorso: idCosmetico.nullable(),
    marco: idCosmetico.nullable(),
    cesped: idCosmetico.nullable(),
    carruseles: z
      .object({ escudo: carruselCuerpo, celebracion: carruselCuerpo, dorso: carruselCuerpo, marco: carruselCuerpo, cesped: carruselCuerpo })
      .partial()
      .strict(),
  })
  .partial()
  .strict();
export type CuerpoAspecto = z.infer<typeof CuerpoAspecto>;

export interface RespuestaSobreSiguiente {
  diseno: string;
}

export const CuerpoEscudoPartida = z.object({ escudo: idCosmetico.nullable() }).strict();
export type CuerpoEscudoPartida = z.infer<typeof CuerpoEscudoPartida>;
