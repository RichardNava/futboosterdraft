/**
 * Dorso, marco y césped (spec 019, FR-084 a FR-089): imagen de cada cosmético, el césped como variables CSS del campo y
 * el marco de las cartas propias por contexto. Si la imagen no carga, se ve el de por defecto (el CSS de siempre debajo).
 */
import type { Cosmetico } from '@fbd/protocol';
import { createContext, useContext, useEffect, type CSSProperties } from 'react';
import { useAspecto } from '../estado/aspecto';
import { useCatalogoCosmeticos } from '../estado/cosmeticos';
import { useSesion } from '../estado/sesion';

type Datos = { imagen?: string; colores?: string[]; estilo?: string; placeholder?: boolean };
const datosDe = (c: Cosmetico | undefined) => (c?.datos ?? {}) as Datos;

/** Imagen de un dorso, marco o césped; null para los de por defecto. */
export function imagenCosmetico(lista: readonly Cosmetico[] | undefined, id: string | null | undefined): string | null {
  if (!id) return null;
  return datosDe(lista?.find((c) => c.id === id)).imagen ?? null;
}

/** Colores de un césped para las variables `--cesped` y `--cesped-franja` que usa la textura del campo. */
export function estiloCesped(lista: readonly Cosmetico[] | undefined, id: string | null | undefined): CSSProperties {
  const colores = id ? datosDe(lista?.find((c) => c.id === id)).colores : undefined;
  if (!colores?.length) return {};
  return { '--cesped': colores[0], '--cesped-franja': colores[1] ?? colores[0] } as CSSProperties;
}

/** Colores del césped para el lienzo 2D, o undefined para el del juego. */
export function coloresCesped(lista: readonly Cosmetico[] | undefined, id: string | null | undefined): [string, string] | undefined {
  const colores = id ? datosDe(lista?.find((c) => c.id === id)).colores : undefined;
  return colores?.length ? [colores[0]!, colores[1] ?? colores[0]!] : undefined;
}

/** Dorso, marco y césped de la cuenta que mira. */
export function useMisCosmeticos() {
  const { catalogo } = useCatalogoCosmeticos();
  const registrado = useSesion((s) => s.usuario?.tipo === 'registrado');
  const { aspecto, cargar } = useAspecto();
  useEffect(() => {
    if (registrado) void cargar();
  }, [registrado, cargar]);
  const lista = catalogo?.cosmeticos;
  return {
    catalogo: lista,
    dorso: imagenCosmetico(lista, aspecto?.dorso),
    marco: imagenCosmetico(lista, aspecto?.marco),
    cesped: estiloCesped(lista, aspecto?.cesped),
  };
}

/** Marco de las cartas de quien mira (FR-086): lo dan las pantallas de cartas propias. */
export const ContextoMarco = createContext<string | null>(null);
export const useMarcoCarta = () => useContext(ContextoMarco);
