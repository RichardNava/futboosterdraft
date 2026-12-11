/**
 * Iconos SVG en línea (spec 004, research R7). Toman el color del texto (`currentColor`) y sustituyen a los emojis
 * de la barra, los avisos y los eventos. Sin `etiqueta` son decorativos (`aria-hidden`); con ella, `role="img"`.
 */
import type { ReactNode } from 'react';

export type NombreIcono =
  | 'gol'
  | 'amarilla'
  | 'roja'
  | 'cambio'
  | 'lesion'
  | 'informacion'
  | 'exito'
  | 'advertencia'
  | 'error'
  | 'menu'
  | 'cerrar'
  | 'sonido'
  | 'sinSonido'
  | 'inicio'
  | 'partidas'
  | 'nueva'
  | 'perfil'
  | 'trofeo'
  | 'flecha'
  | 'cartas'
  | 'escudo'
  | 'balon'
  | 'rayo'
  | 'campo'
  | 'defecto'
  | 'duelo'
  | 'estrella'
  | 'penalti'
  | 'tienda'
  | 'lupa'
  | 'candado'
  | 'ruleta';

/** Contorno del perfil de una cara mirando a la derecha (frente, nariz, boca, barbilla y cuello), para el icono `duelo`. */
const PERFIL_DUELO = 'M5.5 2.5C8 3 9.2 4.6 9.2 6.6c0 .6-.1 1.1-.3 1.5l1.8 2.6-1.5.6.6 1-.7.6.6.8c0 1.6-1 2.3-2.2 2.3 0 2.3 1.1 4.2 2.6 5.5';

const TRAZOS: Record<NombreIcono, ReactNode> = {
  // Spec 019: Modo Ruleta, una rueda con sus radios y el indicador arriba.
  ruleta: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 5v16M4 13h16M6.3 7.3l11.4 11.4M17.7 7.3L6.3 18.7" />
      <path d="M10 2h4l-2 3z" fill="currentColor" stroke="none" />
    </>
  ),
  gol: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5l4.3 3.1-1.6 5H9.3l-1.6-5z" fill="currentColor" stroke="none" />
      <path d="M12 3v4.5M20.6 9.3l-4.3 1.3M17.3 19.4l-2.6-3.8M6.7 19.4l2.6-3.8M3.4 9.3l4.3 1.3" />
    </>
  ),
  amarilla: <rect x="7" y="4" width="10" height="16" rx="1.5" fill="currentColor" stroke="none" />,
  roja: (
    <>
      <rect x="7" y="4" width="10" height="16" rx="1.5" />
      <path d="M7 20L17 4" />
    </>
  ),
  cambio: <path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" />,
  lesion: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      {/* Cruz roja y más gruesa: el botiquín se distingue a simple vista (spec 012, ronda 5). */}
      <path d="M12 7v10M7 12h10" style={{ stroke: 'var(--color-tarjeta-roja)' }} strokeWidth={3} />
    </>
  ),
  informacion: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.5" />
    </>
  ),
  exito: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.7 2.7L16 9.8" />
    </>
  ),
  advertencia: (
    <>
      <path d="M12 3.5L21.5 20h-19z" />
      <path d="M12 10v4.5M12 17v.5" />
    </>
  ),
  error: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9 9l6 6M15 9l-6 6" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  cerrar: <path d="M6 6l12 12M18 6L6 18" />,
  sonido: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11" />
    </>
  ),
  sinSonido: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9.5l5 5M20.5 9.5l-5 5" />
    </>
  ),
  inicio: <path d="M4 11l8-6.5 8 6.5V20h-5.5v-5.5h-5V20H4z" />,
  partidas: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  nueva: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  perfil: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20a7 7 0 0114 0" />
    </>
  ),
  flecha: <path d="M19 12H5M11 6l-6 6 6 6" />,
  cartas: (
    <>
      <rect x="8" y="4" width="12" height="16" rx="2" />
      <path d="M5 7.5L4 18a2 2 0 002 2.2l2 .2" />
    </>
  ),
  escudo: <path d="M7 3h10l3 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" />,
  balon: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5l4.3 3.1-1.6 5H9.3l-1.6-5z" />
    </>
  ),
  rayo: <path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" />,
  campo: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <path d="M12 5v14" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M3 9.5h2.5v5H3M21 9.5h-2.5v5H21" />
    </>
  ),
  trofeo: <path d="M8 4h8v5a4 4 0 01-8 0zM8 6H5a3 3 0 003 4M16 6h3a3 3 0 01-3 4M12 13v4M9 20h6v-3H9z" />,
  // Defecto de una carta (spec 005, FR-021): triángulo hacia abajo, para no depender del color.
  // Bolsa de la tienda (spec 006).
  tienda: <path d="M5 8h14l-1.2 12H6.2zM9 8V6.5a3 3 0 016 0V8" />,
  // Ver detalle (spec 016, contracts/ui.md §2).
  lupa: <path d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.2 15.2L20 20" />,
  // Cosmético bloqueado (spec 011, contracts/ui.md §3).
  candado: <path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3M12 15v2" />,
  defecto: <path d="M5 6h14l-7 12z" />,
  // Modo Duelo de jugadores (spec 005, FR-060): solo el contorno de dos perfiles enfrentados, como en el jarrón de
  // Rubin, sin la parte trasera de las cabezas. El de la derecha es el reflejo del de la izquierda.
  duelo: (
    <>
      <path d={PERFIL_DUELO} />
      <path d={PERFIL_DUELO} transform="matrix(-1 0 0 1 24 0)" />
    </>
  ),
  // Ganador de un duelo en el resumen (spec 005, ronda 2).
  estrella: <path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor" />,
  // Penalti (spec 005, FR-071): balón en el punto de penalti, delante de la portería.
  penalti: (
    <>
      <path d="M4 10V5h16v5" />
      <path d="M4 5l3 3h10l3-3" />
      <circle cx="12" cy="16" r="3" />
      <path d="M8 21h8" />
    </>
  ),
};

interface Props {
  nombre: NombreIcono;
  /** Texto alternativo; si falta, el icono es decorativo y lo acompaña un texto visible. */
  etiqueta?: string;
  /** Lado en píxeles (por defecto, 1 em). */
  tamano?: number;
  className?: string;
}

/** Icono SVG propio; con `etiqueta` es una imagen accesible, sin ella es decorativo. */
export function Icono({ nombre, etiqueta, tamano, className }: Props) {
  const lado = tamano ?? '1em';
  return (
    <svg
      className={['icono', className].filter(Boolean).join(' ')}
      viewBox="0 0 24 24"
      width={lado}
      height={lado}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      {...(etiqueta ? { role: 'img', 'aria-label': etiqueta } : { 'aria-hidden': true })}
    >
      {TRAZOS[nombre]}
    </svg>
  );
}
