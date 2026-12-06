/**
 * Identidad alternativa con jugadores genéricos (spec 019, FR-104): 54 retratos manga con su fondo de acción repartidos
 * entre las 396 cartas, que se repiten. Las imágenes se escriben una vez por genérico, no una por carta.
 *
 * - `--retratos <dir>`: hojas `retratos<desde>_<hasta>.png` de 6 × 3 retratos sobre croma verde, numerados de izquierda a
 *   derecha y de arriba abajo → `apps/web/public/cartas/retratos-alternativos/generico-<n>.webp` (sin el verde, recortado).
 * - `--fondos <dir>`: `jugador_<n>[variante].png` (variante: b, c…) → `apps/web/public/cartas/fondos-alternativos/generico-<n><variante>.webp`
 *   (600 × 900, calidad 80).
 * - Sin argumentos de imágenes, solo reparte (las imágenes ya están en `public`).
 *
 * El reparto (`asignarGenericos`) sale de `data/identidad-generica.json` y escribe `identidad_alternativa.imagen` e
 * `imagen_bg` de cada carta en `data/core-real.json` y `data/expansiones-reales.json`. Criterios, por orden: un portero
 * lleva un fondo de portero (y nadie más); la equipación del fondo es la de su selección; el aspecto del retrato encaja
 * con la selección. Dentro de cada criterio, el genérico y la versión menos usados, y nadie más de `MAX_USOS` veces.
 *
 * Uso: `pnpm --filter @fbd/fixtures identidad-generica -- [--retratos <dir>] [--fondos <dir>]`.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const RAIZ = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const CALIDAD = 80;
const FICHEROS_DATOS = ['data/core-real.json', 'data/expansiones-reales.json'] as const;
const PUBLICO = 'apps/web/public/cartas';
/** Unas dos veces la media (396 / 54 ≈ 7,3): la equipación manda, pero sin que unas pocas caras llenen el catálogo. */
export const MAX_USOS = 14;

export interface Generico {
  n: number;
  rasgos: string;
  fondos: { variante: string; pais: string | null; portero: boolean }[];
}
export interface DatosGenericos {
  genericos: Generico[];
  regiones: Record<string, string[]>;
  regiones_por_defecto: string[];
}
export interface CartaReparto {
  id: number;
  nacionalidad: string;
  demarcacion: string;
}
export interface Reparto {
  n: number;
  variante: string;
}

export const rutaRetrato = (n: number) => `/cartas/retratos-alternativos/generico-${n}.webp`;
export const rutaFondo = (r: Reparto) => `/cartas/fondos-alternativos/generico-${r.n}${r.variante}.webp`;

/** Genérico y versión del fondo de cada carta, en orden de id (determinista). */
export function asignarGenericos(cartas: readonly CartaReparto[], datos: DatosGenericos): Map<number, Reparto> {
  const usos = new Map<number, number>();
  const usosFondo = new Map<string, number>();
  const reparto = new Map<number, Reparto>();
  for (const c of [...cartas].sort((a, b) => a.id - b.id)) {
    const portero = c.demarcacion === 'POR';
    const regiones = datos.regiones[c.nacionalidad] ?? datos.regiones_por_defecto;
    let mejor: Reparto | null = null;
    let puntos = -Infinity;
    for (const g of datos.genericos) {
      const u = usos.get(g.n) ?? 0;
      if (u >= MAX_USOS) continue;
      for (const f of g.fondos) {
        if (f.portero !== portero) continue;
        const criterio = (f.pais === c.nacionalidad ? 2 : 0) + (regiones.includes(g.rasgos) ? 1 : 0);
        const p = criterio * 1e6 - u * 1e3 - (usosFondo.get(`${g.n}${f.variante}`) ?? 0);
        if (p > puntos) {
          puntos = p;
          mejor = { n: g.n, variante: f.variante };
        }
      }
    }
    if (!mejor) throw new Error(`No queda ningún genérico libre para la carta ${c.id}`);
    reparto.set(c.id, mejor);
    usos.set(mejor.n, (usos.get(mejor.n) ?? 0) + 1);
    usosFondo.set(`${mejor.n}${mejor.variante}`, (usosFondo.get(`${mejor.n}${mejor.variante}`) ?? 0) + 1);
  }
  return reparto;
}

/**
 * Croma verde → transparente. En el borde (dos píxeles junto a lo quitado), el verde que tiñe el trazo se rebaja; más
 * adentro no se toca: hay camisetas verdes.
 */
export function quitarCroma(px: Uint8Array, w: number): void {
  const fuera = (o: number) => px[o + 3]! < 255;
  for (let o = 0; o < px.length; o += 4) {
    if (px[o + 1]! > 160 && px[o]! < 130 && px[o + 2]! < 130) px[o + 3] = 0;
  }
  for (let paso = 0; paso < 2; paso++) {
    const borde: number[] = [];
    for (let o = 0; o < px.length; o += 4) {
      if (fuera(o)) continue;
      const x = (o / 4) % w;
      if ((x > 0 && fuera(o - 4)) || (x < w - 1 && fuera(o + 4)) || (o >= w * 4 && fuera(o - w * 4)) || (o + w * 4 < px.length && fuera(o + w * 4))) borde.push(o);
    }
    for (const o of borde) {
      px[o + 1] = Math.min(px[o + 1]!, Math.max(px[o]!, px[o + 2]!));
      // El segundo paso trabaja sobre el anillo siguiente: este queda semitransparente para suavizar el recorte.
      if (paso === 0) px[o + 3] = 128;
    }
  }
}

/**
 * Caja de la mayor mancha opaca de la celda (la cabeza); lo demás se vuelve transparente: así no entra el pelo del
 * retrato vecino.
 */
export function manchaPrincipal(px: Uint8Array, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const etiqueta = new Int32Array(w * h);
  const tamanos = [0];
  for (let i = 0; i < w * h; i++) {
    if (etiqueta[i] || px[i * 4 + 3]! === 0) continue;
    const id = tamanos.length;
    let n = 0;
    const pila = [i];
    etiqueta[i] = id;
    while (pila.length) {
      const j = pila.pop()!;
      n++;
      const x = j % w;
      for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) {
        if (k < 0 || k >= w * h || etiqueta[k] || px[k * 4 + 3]! === 0) continue;
        etiqueta[k] = id;
        pila.push(k);
      }
    }
    tamanos.push(n);
  }
  const mayor = tamanos.indexOf(Math.max(...tamanos));
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  for (let i = 0; i < w * h; i++) {
    if (etiqueta[i] !== mayor) {
      px[i * 4 + 3] = 0;
      continue;
    }
    const x = i % w;
    const y = (i - x) / w;
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

async function recortarRetratos(dir: string, destino: string): Promise<number> {
  mkdirSync(destino, { recursive: true });
  let total = 0;
  for (const f of readdirSync(dir)) {
    const m = /^retratos(\d+)_(\d+)\.png$/i.exec(f);
    if (!m) throw new Error(`Hoja de retratos no reconocida (retratos<desde>_<hasta>.png): ${f}`);
    const desde = Number(m[1]);
    if (Number(m[2]) - desde !== 17) throw new Error(`${f}: cada hoja tiene 18 retratos (6 × 3)`);
    const { width: W, height: H } = await sharp(join(dir, f)).metadata();
    for (let i = 0; i < 18; i++) {
      const [c, r] = [i % 6, Math.floor(i / 6)];
      const [x, y] = [Math.round((c * W!) / 6), Math.round((r * H!) / 3)];
      const celda = { left: x, top: y, width: Math.round(((c + 1) * W!) / 6) - x, height: Math.round(((r + 1) * H!) / 3) - y };
      const { data, info } = await sharp(join(dir, f)).extract(celda).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      quitarCroma(data, info.width);
      const caja = manchaPrincipal(data, info.width, info.height);
      await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
        .extract({ left: caja.x, top: caja.y, width: caja.w, height: caja.h })
        .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: CALIDAD, alphaQuality: 90, effort: 6 })
        .toFile(join(destino, `generico-${desde + i}.webp`));
      total++;
    }
  }
  return total;
}

async function convertirFondos(dir: string, destino: string): Promise<number> {
  mkdirSync(destino, { recursive: true });
  const ficheros = readdirSync(dir).filter((f) => /^jugador_\d+[a-z]?\.png$/i.test(f));
  for (const f of ficheros) {
    const [, n, v] = /^jugador_(\d+)([a-z]?)\.png$/i.exec(f)!;
    await sharp(join(dir, f)).resize(600, 900, { fit: 'cover' }).webp({ quality: CALIDAD, alphaQuality: 90, effort: 6 }).toFile(join(destino, `generico-${n}${v!.toLowerCase()}.webp`));
  }
  return ficheros.length;
}

interface Ficha extends CartaReparto {
  identidad_alternativa?: Record<string, unknown>;
}

export async function identidadGenerica(o: { retratos?: string; fondos?: string; raiz?: string; log?: (m: string) => void }): Promise<void> {
  const raiz = o.raiz ?? RAIZ;
  const log = o.log ?? console.log;
  const datos = JSON.parse(readFileSync(resolve(raiz, 'data/identidad-generica.json'), 'utf-8')) as DatosGenericos;
  if (o.retratos) log(`identidad-generica: ${await recortarRetratos(o.retratos, resolve(raiz, PUBLICO, 'retratos-alternativos'))} retratos.`);
  if (o.fondos) log(`identidad-generica: ${await convertirFondos(o.fondos, resolve(raiz, PUBLICO, 'fondos-alternativos'))} fondos.`);

  const ficheros = FICHEROS_DATOS.map((f) => JSON.parse(readFileSync(resolve(raiz, f), 'utf-8')) as { jugadores: Ficha[] });
  const reparto = asignarGenericos(
    ficheros.flatMap((d) => d.jugadores),
    datos,
  );
  for (const [i, d] of ficheros.entries()) {
    for (const j of d.jugadores) {
      const r = reparto.get(j.id);
      // Sin nombres alternativos no hay identidad alternativa: la imagen sola no basta (FR-102).
      if (!r || !j.identidad_alternativa) continue;
      j.identidad_alternativa = { ...j.identidad_alternativa, imagen: rutaRetrato(r.n), imagen_bg: rutaFondo(r) };
    }
    writeFileSync(resolve(raiz, FICHEROS_DATOS[i]!), `${JSON.stringify(d, null, 2)}\n`);
  }
  const usados = new Set([...reparto.values()].map((r) => r.n));
  log(`identidad-generica: ${reparto.size} cartas con ${usados.size} de ${datos.genericos.length} genéricos.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter((a) => a !== '--');
  const valor = (k: string) => {
    const i = args.indexOf(k);
    return i >= 0 && args[i + 1] ? resolve(process.cwd(), args[i + 1]!) : undefined;
  };
  identidadGenerica({ retratos: valor('--retratos'), fondos: valor('--fondos') }).catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
}
