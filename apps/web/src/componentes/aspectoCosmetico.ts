/**
 * Dorso, marco y césped (spec 019, FR-084 a FR-089): imagen de cada cosmético, el césped como variables CSS del campo y
 * el marco de las cartas propias por contexto. Si la imagen no carga, se ve el de por defecto (el CSS de siempre debajo).
 */
import { DORSO_ORIGINAL, type Nivel } from '@fbd/domain';
import type { Cosmetico } from '@fbd/protocol';
import { createContext, useContext, useEffect, type CSSProperties } from 'react';
import type { CespedLienzo } from '../campo2d/renderizador';
import { useAspecto } from '../estado/aspecto';
import { useCatalogoCosmeticos } from '../estado/cosmeticos';
import { useSesion } from '../estado/sesion';

type Datos = { imagen?: string; colores?: string[]; estilo?: string; niveles?: Record<Nivel, string>; lineas?: boolean; placeholder?: boolean };
/** Marco ilustrado de cada nivel (los de la tienda); null = los del juego. */
export type MarcoNiveles = Record<Nivel, string> | null;
const datosDe = (c: Cosmetico | undefined) => (c?.datos ?? {}) as Datos;

/** Imagen de un dorso, marco o césped; null para los de por defecto. */
export function imagenCosmetico(lista: readonly Cosmetico[] | undefined, id: string | null | undefined): string | null {
  if (!id) return null;
  return datosDe(lista?.find((c) => c.id === id)).imagen ?? null;
}

/** Versión horizontal de la imagen de un césped (la genera `pnpm --filter @fbd/fixtures imagenes`). */
export const imagenHorizontal = (imagen: string) => imagen.replace(/\.webp$/, '-h.webp');

/**
 * Variables CSS de un césped: colores (`--cesped`, `--cesped-franja`) para la textura de reserva, su imagen en vertical y
 * en horizontal y, si la imagen trae sus líneas, `--cesped-lineas: 0` para no pintar las del juego encima. Sin datos, el
 * CSS pone el de por defecto.
 */
export function estiloDatosCesped(datos: Cosmetico['datos'] | undefined): CSSProperties {
  const d = (datos ?? {}) as Datos;
  if (!d.colores?.length) return {};
  return {
    '--cesped': d.colores[0],
    '--cesped-franja': d.colores[1] ?? d.colores[0],
    ...(d.imagen ? { '--cesped-imagen': `url(${d.imagen})`, '--cesped-imagen-h': `url(${imagenHorizontal(d.imagen)})` } : {}),
    ...(d.lineas ? { '--cesped-lineas': 0 } : {}),
  } as CSSProperties;
}

export const estiloCesped = (lista: readonly Cosmetico[] | undefined, id: string | null | undefined): CSSProperties =>
  id ? estiloDatosCesped(lista?.find((c) => c.id === id)?.datos) : {};

/** Césped para el lienzo 2D (colores, imagen horizontal y si trae líneas), o undefined para el del juego. */
export function cespedLienzo(lista: readonly Cosmetico[] | undefined, id: string | null | undefined): CespedLienzo | undefined {
  const d = id ? datosDe(lista?.find((c) => c.id === id)) : undefined;
  if (!d?.colores?.length) return undefined;
  return { colores: [d.colores[0]!, d.colores[1] ?? d.colores[0]!], ...(d.imagen ? { imagen: imagenHorizontal(d.imagen) } : {}), ...(d.lineas ? { lineas: true } : {}) };
}

/** Dorso, marco y césped de la cuenta que mira. */
export function useMisCosmeticos() {
  const { catalogo } = useCatalogoCosmeticos();
  const registrado = useSesion((s) => s.usuario?.tipo === 'registrado');
  const { aspecto, cargar, recargar } = useAspecto();
  // Con algún carrusel encendido, cada partida nueva cambia el que toca: se vuelve a pedir (spec 019, ronda 3).
  const conCarrusel = !!aspecto && Object.values(aspecto.carruseles).some((c) => c.activo);
  useEffect(() => {
    if (registrado) void (conCarrusel ? recargar() : cargar());
  }, [registrado, conCarrusel, cargar, recargar]);
  const lista = catalogo?.cosmeticos;
  return {
    catalogo: lista,
    // Sin elegir (o sin sesión), el dorso básico de Core (spec 019, ronda 3).
    dorso: imagenCosmetico(lista, aspecto?.dorso ?? DORSO_ORIGINAL),
    marco: aspecto?.marco ? (datosDe(lista?.find((c) => c.id === aspecto.marco)).niveles ?? null) : null,
    cesped: estiloCesped(lista, aspecto?.cesped),
  };
}

/** Marco de las cartas de quien mira (FR-086): lo dan las pantallas de cartas propias. */
export const ContextoMarco = createContext<MarcoNiveles>(null);
export const useMarcoCarta = () => useContext(ContextoMarco);
