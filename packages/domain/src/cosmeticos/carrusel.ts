/**
 * Diseño del sobre en cada apertura: favorito o carrusel con baraja por cuenta (spec 011, data-model §4; research R9).
 */
import type { Rng } from '../rng/xoshiro';
import { SOBRE_ORIGINAL, type PreferenciasSobre, type TipoCosmetico } from './tipos';

/** Tipos con carrusel propio en el perfil (spec 019, ronda 3); el del sobre sigue en sus columnas de la spec 011. */
export const TIPOS_CARRUSEL = ['escudo', 'celebracion', 'dorso', 'marco', 'cesped'] as const satisfies readonly TipoCosmetico[];
export type TipoCarrusel = (typeof TIPOS_CARRUSEL)[number];

/** Carrusel de un tipo: los marcados se alternan sin repetirse, uno por partida nueva. */
export interface Carrusel {
  activo: boolean;
  marcados: string[];
  /** Lo que queda por salir en la vuelta actual. */
  baraja: string[];
  /** Último servido, para no repetirlo al cambiar de vuelta. */
  ultimo: string | null;
}
export type Carruseles = Partial<Record<TipoCarrusel, Carrusel>>;

/** Saca el siguiente de la baraja; al vaciarse, baraja de nuevo los marcados sin empezar por el último. */
function sacar(marcados: readonly string[], baraja: readonly string[], ultimo: string | null, rng: Rng): { id: string; baraja: string[] } {
  let quedan = baraja.filter((id) => marcados.includes(id));
  if (quedan.length === 0) {
    quedan = [...marcados];
    for (let i = quedan.length - 1; i > 0; i--) {
      const j = rng.entero(0, i);
      [quedan[i], quedan[j]] = [quedan[j]!, quedan[i]!];
    }
    if (quedan[0] === ultimo) [quedan[0], quedan[1]] = [quedan[1]!, quedan[0]!];
  }
  const [id, ...resto] = quedan as [string, ...string[]];
  return { id, baraja: resto };
}

/** El carrusel manda si está encendido y tiene al menos dos marcados. */
export const carruselEnUso = (c: Carrusel | undefined): c is Carrusel => !!c && c.activo && c.marcados.length > 1;

/** El que se ve ahora (el último servido); null si el carrusel no está en uso. */
export const actualDelCarrusel = (c: Carrusel | undefined): string | null =>
  carruselEnUso(c) ? (c.ultimo !== null && c.marcados.includes(c.ultimo) ? c.ultimo : c.marcados[0]!) : null;

/** Siguiente del carrusel y su estado nuevo; null si el carrusel no está en uso. */
export function siguienteDelCarrusel(c: Carrusel | undefined, rng: Rng): { id: string; carrusel: Carrusel } | null {
  if (!carruselEnUso(c)) return null;
  const { id, baraja } = sacar(c.marcados, c.baraja, c.ultimo, rng);
  return { id, carrusel: { ...c, baraja, ultimo: id } };
}

/** Descarta los ids que ya no están disponibles para la cuenta. */
export function limpiarCarrusel(c: Carrusel, disponibles: ReadonlySet<string>): Carrusel {
  return { ...c, marcados: c.marcados.filter((id) => disponibles.has(id)), baraja: c.baraja.filter((id) => disponibles.has(id)) };
}

const usaCarrusel = (p: PreferenciasSobre): boolean => p.sobreCarrusel && p.sobresMarcados.length > 1;
const favorito = (p: PreferenciasSobre): string =>
  p.sobreCarrusel ? (p.sobresMarcados[0] ?? SOBRE_ORIGINAL) : (p.sobreFavorito ?? SOBRE_ORIGINAL);

/** Diseño de los sobres decorativos: no avanza la baraja. */
export function sobreActual(p: PreferenciasSobre): string {
  if (!usaCarrusel(p)) return favorito(p);
  return p.sobreBaraja[0] ?? p.sobreUltimo ?? p.sobresMarcados[0]!;
}

/** Saca el diseño de la siguiente apertura y devuelve el estado nuevo de la baraja. */
export function siguienteSobre(p: PreferenciasSobre, rng: Rng): { diseno: string; preferencias: PreferenciasSobre } {
  if (!usaCarrusel(p)) return { diseno: favorito(p), preferencias: p };
  const { id: diseno, baraja } = sacar(p.sobresMarcados, p.sobreBaraja, p.sobreUltimo, rng);
  return { diseno, preferencias: { ...p, sobreBaraja: baraja, sobreUltimo: diseno } };
}

/** Descarta los ids que ya no están disponibles para la cuenta (retirados sin poseerlos). */
export function limpiarPreferenciasSobre(p: PreferenciasSobre, disponibles: ReadonlySet<string>): PreferenciasSobre {
  const ok = (id: string): boolean => disponibles.has(id);
  return {
    sobreFavorito: p.sobreFavorito !== null && ok(p.sobreFavorito) ? p.sobreFavorito : null,
    sobreCarrusel: p.sobreCarrusel,
    sobresMarcados: p.sobresMarcados.filter(ok),
    sobreBaraja: p.sobreBaraja.filter(ok),
    sobreUltimo: p.sobreUltimo,
  };
}
