/**
 * Tienda (spec 006, contracts/http-api.md «Tienda»). Los pagos en euros son simulados (FR-031).
 */
import type { Nivel } from '@fbd/domain';
import { z } from 'zod';
import type { CartaResumen } from './coleccion';

export interface ResumenCompra {
  idCompra: string;
  cartas: CartaResumen[];
  fragmentos: number;
  duplicados: { id: number; nivel: Nivel; nombreCarta: string; fragmentos: number }[];
  saldo: number;
  /** Cosméticos entregados con la compra: el sobre de regalo de la expansión, o vacío (spec 016, FR-025). */
  cosmeticos: string[];
}

/** Una carta de una expansión en su detalle (spec 016, FR-019). */
export interface CartaExpansion {
  /** Con la identidad de la cuenta (plan B, spec 011). */
  carta: CartaResumen;
  /** Posición dentro de la expansión, 1..N. */
  numero: number;
  poseida: boolean;
  /** Fragmentos que daría al comprar la expansión si `poseida`; 0 si no. */
  compensacion: number;
}

export interface ProductoColeccion {
  id: string;
  nombre: string;
  descripcion: string;
  /** Precio en euros para cuando haya licencia de imagen; no se ofrece (spec 011, FR-002). null en las expansiones (spec 016, FR-020). */
  precioCentimos: number | null;
  /** Único precio de venta mientras no haya licencia de imagen (spec 011, FR-002). */
  precioFragmentos: number;
  numCartas: number;
  porNivel: Record<Nivel, number>;
  muestra: CartaResumen[];
  poseidas: number;
  adquirida: boolean;
  /** Fragmentos que se recibirían si ya se tienen todas sus cartas (US5, escenario 4). */
  soloFragmentos: number | null;
  /** Spec 016: las N cartas en orden de `numero`. */
  cartas: CartaExpansion[];
  /** Suma de `cartas[].compensacion` si se compra ahora. */
  compensacion: number;
  sobreRegalo: { id: string; nombre: string; poseido: boolean } | null;
  /** `/expansiones/<id>/icono-256.webp` */
  icono: string;
  /** `/expansiones/<id>/icono-512.webp` */
  iconoGrande: string;
  /** `/expansiones/<id>/cartel.webp` */
  cartel: string;
}

export interface ProductoSobre {
  precioFragmentos: number;
  precioCentimos: number;
  disponible: boolean;
  motivoNoDisponible?: string;
  /** Fragmentos que faltan para pagarlo con el saldo actual. */
  faltan?: number;
}

export interface ProductoFragmentos {
  id: string;
  fragmentos: number;
  precioCentimos: number;
}

export interface RespuestaTienda {
  saldo: number;
  colecciones: ProductoColeccion[];
  sobre: ProductoSobre;
  paquetes: ProductoFragmentos[];
  /** Spec 017 (FR-028): false mientras no haya pasarela de pago real. */
  pagoEuros: boolean;
  /** Spec 013 (FR-034): pase premium de `dias` días; `estado` null si nunca se compró ni hay cortesía. */
  pasePremium: {
    precioFragmentos: number;
    precioCentimos: number;
    dias: number;
    estado: { activo: boolean; cortesia: boolean; fin: string | null } | null;
  };
  /** Spec 019, ronda 4: modos de juego que se compran aparte (la Ruleta). */
  modos: ProductoModo[];
}

export interface ProductoModo {
  id: 'ruleta';
  precioFragmentos: number;
  precioCentimos: number;
  poseido: boolean;
}

export interface RespuestaCompraModo {
  idCompra: string;
  saldo: number;
  modos: string[];
}

export interface RespuestaCompraPase {
  idCompra: string;
  saldo: number;
  premium: { activo: boolean; cortesia: boolean; fin: string | null };
}

export const CuerpoCompra = z.object({ idCompra: z.string().uuid() });
export type CuerpoCompra = z.infer<typeof CuerpoCompra>;

/** `'eur'` se sigue aceptando al leer el cuerpo para responder 422 `MONEDA_NO_ADMITIDA` (spec 011, FR-002). */
export const CuerpoCompraSobre = CuerpoCompra.extend({ moneda: z.enum(['eur', 'fragmentos']) });
export type CuerpoCompraSobre = z.infer<typeof CuerpoCompraSobre>;

/** `POST /api/tienda/pase-premium` (spec 013). */
export const CuerpoCompraPase = CuerpoCompra.extend({ moneda: z.enum(['eur', 'fragmentos']) });
export type CuerpoCompraPase = z.infer<typeof CuerpoCompraPase>;

/** `POST /api/tienda/modos/:id/comprar` (spec 019, ronda 4): mismo cuerpo que el pase. */
export const CuerpoCompraModo = CuerpoCompraPase;
