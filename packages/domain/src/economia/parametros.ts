/**
 * Parámetros de la economía de fragmentos (spec 006, R9; FR-019, FR-020, FR-024). Los precios en dinero van en
 * céntimos de euro.
 */
import type { Nivel } from '../catalogo/tipos';
import type { ParametrosEquilibrado } from '../parametros/index';

export interface PaqueteFragmentos {
  id: string;
  fragmentos: number;
  centimos: number;
}

/** Nivel de un rival a efectos de la recompensa (spec 019, FR-021). */
export type TipoRivalRecompensa = 'amateur' | 'intermedio' | 'avanzado' | 'pro' | 'humano';

/** Recompensa por torneo: sistema 2 ajustado (spec 019, recompensas.md, decidido el 2026-12-04). */
export interface ParametrosRecompensa {
  version: number;
  valorRival: Readonly<Record<TipoRivalRecompensa, number>>;
  baseCampeon: number;
  topeTorneo: number;
  /** Porcentaje de lo del campeón para el resto de humanos, con redondeo hacia abajo. */
  porcentaje: Readonly<{ subcampeon: number; semifinal: number }>;
  /** Fragmentos para los demás humanos que terminan el torneo. */
  participa: number;
  topeDiario: number;
  ventanaHoras: number;
  /** A partir de aquí, la misma cuenta rival cuenta como `rivalDegradadoA` (FR-025). */
  maxTorneosMismoRival: number;
  rivalDegradadoA: TipoRivalRecompensa;
}

export interface ParametrosEconomia {
  recompensa: Readonly<ParametrosRecompensa>;
  /** Apuesta máxima por persona en la modalidad compartida (spec 019, FR-030). */
  apuestaMaxima: number;
  desfragmentar: Readonly<Record<Nivel, number>>;
  precioSobreFragmentos: number;
  precioSobreCentimos: number;
  paquetesFragmentos: readonly PaqueteFragmentos[];
  /** Spec 013 (FR-019): coste de un nivel de rareza distinto de Moderado con el acceso `restringido`. */
  precioNivelRareza: number;
  /** Spec 013 (FR-034): pase premium de `dias` días. */
  pasePremium: { dias: number; fragmentos: number; centimos: number };
  /** Spec 019, ronda 4: modos de juego que se compran aparte en la tienda («Modos de juego»), para siempre. */
  modosDePago: Readonly<Record<ModoDePago, { fragmentos: number; centimos: number }>>;
}

/** Modos que no vienen de serie: hay que comprarlos para crear partidas con ellos (spec 019, ronda 4). */
export const MODOS_DE_PAGO = ['ruleta'] as const;
export type ModoDePago = (typeof MODOS_DE_PAGO)[number];
export const esModoDePago = (modo: string): modo is ModoDePago => (MODOS_DE_PAGO as readonly string[]).includes(modo);

export const PARAMETROS_ECONOMIA: Readonly<ParametrosEconomia> = {
  recompensa: {
    version: 1,
    valorRival: { amateur: 0, intermedio: 1, avanzado: 2, pro: 4, humano: 4 },
    baseCampeon: 10,
    topeTorneo: 50,
    porcentaje: { subcampeon: 50, semifinal: 25 },
    participa: 2,
    topeDiario: 300,
    ventanaHoras: 24,
    maxTorneosMismoRival: 3,
    rivalDegradadoA: 'avanzado',
  },
  apuestaMaxima: 20,
  desfragmentar: { Superclase: 25, Crack: 75, Legendario: 125, GOAT: 175 },
  precioSobreFragmentos: 1000,
  precioSobreCentimos: 99,
  // Retirados por la spec 011 (FR-002): sin licencia de imagen, el dinero real no compra fragmentos.
  paquetesFragmentos: [],
  precioNivelRareza: 100,
  pasePremium: { dias: 30, fragmentos: 2990, centimos: 299 },
  // Propuesta de la ronda 4 (entre el sobre y el pase): la persona responsable fija el precio definitivo.
  modosDePago: { ruleta: { fragmentos: 1500, centimos: 199 } },
};

/**
 * Spec 011, FR-002: mientras no haya licencia de imagen de los futbolistas, el dinero real no compra cartas, sobres,
 * colecciones ni fragmentos (constitución 1.4.0, Principio VII). Solo compra cosméticos propios.
 */
export const VENTA_CARTAS_CON_DINERO = false;

/** Fragmentos que da desfragmentar una carta de ese nivel. */
export function valorDesfragmentar(nivel: Nivel, p: Readonly<ParametrosEconomia> = PARAMETROS_ECONOMIA): number {
  return p.desfragmentar[nivel];
}

/** Fragmentos esperados al desfragmentar un sobre entero: 4 Superclase, 2 Crack, 1 Legendario y la carta alta. */
export function valorEsperadoSobre(p: Readonly<ParametrosEconomia>, equilibrado: ParametrosEquilibrado): number {
  const d = p.desfragmentar;
  const goat = equilibrado.sobres.probGoatEnAlta;
  return 4 * d.Superclase + 2 * d.Crack + d.Legendario + (1 - goat) * d.Legendario + goat * d.GOAT;
}

/** Comprar un sobre y desfragmentarlo nunca puede dar más fragmentos de los que cuesta (FR-024). */
export function validarParametrosEconomia(p: Readonly<ParametrosEconomia>, equilibrado: ParametrosEquilibrado): string[] {
  const esperado = valorEsperadoSobre(p, equilibrado);
  return p.precioSobreFragmentos > esperado
    ? []
    : [`El sobre cuesta ${p.precioSobreFragmentos} fragmentos y desfragmentarlo da ${esperado}: debe costar más`];
}
