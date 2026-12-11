/**
 * Contraste del césped (spec 019, FR-087, SC-013; R18): con la fórmula de WCAG 2.x, los nombres blancos sobre las fichas
 * del campo y las líneas de cal deben leerse sobre cada color de referencia del césped. Los colores de las fichas y de la
 * cal son los de `apps/web/src/estilos/tokens.css` (`--color-ficha-campo`, `--linea-campo`).
 */
import { relacionContraste } from '../equipo/equipaciones';

/** Fondo de las fichas sobre el césped: `rgb(4 14 9 / 78%)`. */
export const FICHA_CAMPO = { r: 4, g: 14, b: 9, alfa: 0.78 } as const;
/** Líneas de cal: blanco al 62 %. */
export const LINEA_CAMPO = { r: 255, g: 255, b: 255, alfa: 0.62 } as const;
/** Texto de las fichas. */
const TEXTO = { r: 255, g: 255, b: 255 } as const;

/** Mínimos de WCAG: 4,5:1 para texto y 3:1 para gráficos. */
export const CONTRASTE_MINIMO = { texto: 4.5, graficos: 3 } as const;

type Rgb = { r: number; g: number; b: number };

function rgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Color inválido: ${hex}`);
  const n = Number.parseInt(m[1]!, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function sobre(c: Rgb & { alfa: number }, fondo: Rgb): Rgb {
  return { r: c.r * c.alfa + fondo.r * (1 - c.alfa), g: c.g * c.alfa + fondo.g * (1 - c.alfa), b: c.b * c.alfa + fondo.b * (1 - c.alfa) };
}

const hex = ({ r, g, b }: Rgb) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/**
 * Peor contraste del césped entre sus colores de referencia: `texto`, nombre blanco sobre la ficha compuesta con el
 * césped; `graficos`, línea de cal compuesta con el césped frente al propio césped. Redondeado a dos decimales.
 */
export function contrasteCesped(colores: readonly string[]): { texto: number; graficos: number } {
  if (colores.length === 0) throw new Error('Un césped necesita al menos un color');
  let texto = Infinity;
  let graficos = Infinity;
  for (const color of colores) {
    const cesped = rgb(color);
    texto = Math.min(texto, relacionContraste(hex(TEXTO), hex(sobre(FICHA_CAMPO, cesped))));
    graficos = Math.min(graficos, relacionContraste(hex(sobre(LINEA_CAMPO, cesped)), hex(cesped)));
  }
  return { texto: Math.round(texto * 100) / 100, graficos: Math.round(graficos * 100) / 100 };
}

/**
 * El césped cumple los mínimos de FR-087. Con `lineasPropias` (la imagen trae sus líneas y el juego no pinta la cal)
 * solo cuenta el texto de las fichas.
 */
export function cespedLegible(colores: readonly string[], lineasPropias = false): boolean {
  const c = contrasteCesped(colores);
  return c.texto >= CONTRASTE_MINIMO.texto && (lineasPropias || c.graficos >= CONTRASTE_MINIMO.graficos);
}
