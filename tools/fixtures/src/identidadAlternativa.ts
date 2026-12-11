/**
 * Retratos y fondos de la identidad alternativa de las 396 cartas (spec 019, FR-104; research R20).
 *
 * Mismo mecanismo que `fondos-core`: el id de la carta va al principio del nombre de cada fichero
 * (`100_lo_que_sea.png`) y, antes de escribir nada, un plan con los que faltan, sobran o se repiten; si no cuadra, no se
 * aplica. Con `--parcial` no exige las 396, pero sí que cada id exista y no se repita.
 *
 * - `--retratos <dir>` → `apps/web/public/cartas/retratos-alternativos/<id>.webp` e `identidad_alternativa.imagen`.
 * - `--fondos <dir>` → `apps/web/public/cartas/fondos-alternativos/<id>.webp` (600 × 900, calidad 80) e
 *   `identidad_alternativa.imagen_bg`.
 *
 * Escribe en `data/core-real.json` y `data/expansiones-reales.json` solo esos dos campos. La identidad alternativa nunca se
 * ve con `identidad_cartas = real` (FR-105). Uso:
 * `pnpm --filter @fbd/fixtures identidad-alternativa -- [--retratos <dir>] [--fondos <dir>] [--parcial]`.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { planificarFondos } from './fondosCore';

const RAIZ = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const CALIDAD = 80;
const FICHEROS_DATOS = ['data/core-real.json', 'data/expansiones-reales.json'] as const;

type Campo = 'imagen' | 'imagen_bg';
const DESTINO: Record<Campo, { carpeta: string; tamano: [number, number]; ajuste: 'inside' | 'cover' }> = {
  imagen: { carpeta: 'retratos-alternativos', tamano: [512, 512], ajuste: 'inside' },
  imagen_bg: { carpeta: 'fondos-alternativos', tamano: [600, 900], ajuste: 'cover' },
};
export const rutaAlternativa = (campo: Campo, id: number) => `/cartas/${DESTINO[campo].carpeta}/${id}.webp`;

interface Ficha {
  id: number;
  identidad_alternativa?: Record<string, unknown>;
}

/**
 * Escribe `identidad_alternativa.<campo>` en las fichas del texto JSON cuyos ids están en `ids`; el resto no cambia. Una
 * ficha sin identidad alternativa (sin nombres) no se toca: la imagen sola no basta (FR-102).
 */
export function escribirImagenes(texto: string, campo: Campo, ids: ReadonlySet<number>): { texto: string; escritas: number[] } {
  const datos = JSON.parse(texto) as { jugadores: Ficha[] };
  const escritas: number[] = [];
  for (const j of datos.jugadores) {
    if (!ids.has(j.id) || !j.identidad_alternativa) continue;
    j.identidad_alternativa = { ...j.identidad_alternativa, [campo]: rutaAlternativa(campo, j.id) };
    escritas.push(j.id);
  }
  return { texto: `${JSON.stringify(datos, null, 2)}\n`, escritas };
}

export interface OpcionesIdentidad {
  retratos?: string;
  fondos?: string;
  parcial?: boolean;
  raiz?: string;
  log?: (m: string) => void;
}

/** Devuelve los errores (vacío si todo fue bien). Con errores de emparejamiento no escribe nada. */
export async function identidadAlternativa(o: OpcionesIdentidad): Promise<string[]> {
  const raiz = o.raiz ?? RAIZ;
  const log = o.log ?? console.log;
  const textos = FICHEROS_DATOS.map((f) => readFileSync(resolve(raiz, f), 'utf-8'));
  const ids = textos.flatMap((t) => (JSON.parse(t) as { jugadores: Ficha[] }).jugadores.map((j) => j.id));
  const pedidos = ([['imagen', o.retratos], ['imagen_bg', o.fondos]] as const).filter((x): x is readonly [Campo, string] => !!x[1]);
  if (pedidos.length === 0) return ['Indica --retratos <dir>, --fondos <dir> o los dos'];
  const planes = pedidos.map(([campo, dir]) => ({ campo, dir, plan: planificarFondos(readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile()), ids) }));
  const errores = planes.flatMap(({ campo, plan }) => [
    ...(o.parcial ? [] : plan.faltan.map((id) => `${campo}: falta el id ${id}`)),
    ...plan.sobran.map((f) => `${campo}: sobra ${f} (su id no es una de las 396 cartas)`),
    ...plan.repetidos.map((r) => `${campo}: id ${r.id} repetido: ${r.ficheros.join(', ')}`),
  ]);
  if (errores.length) return errores;

  const nuevos = [...textos];
  for (const { campo, dir, plan } of planes) {
    const { carpeta, tamano, ajuste } = DESTINO[campo];
    const destino = resolve(raiz, 'apps/web/public/cartas', carpeta);
    mkdirSync(destino, { recursive: true });
    for (const [id, fichero] of plan.porId) {
      await sharp(join(dir, fichero)).resize(tamano[0], tamano[1], { fit: ajuste }).webp({ quality: CALIDAD, alphaQuality: 90 }).toFile(join(destino, `${id}.webp`));
    }
    const conIds = new Set(plan.porId.keys());
    let total = 0;
    for (const [i, t] of nuevos.entries()) {
      const r = escribirImagenes(t, campo, conIds);
      nuevos[i] = r.texto;
      total += r.escritas.length;
    }
    log(`identidad-alternativa: ${plan.porId.size} ${campo === 'imagen' ? 'retratos' : 'fondos'} en ${destino}; ${total} fichas actualizadas.`);
  }
  FICHEROS_DATOS.forEach((f, i) => writeFileSync(resolve(raiz, f), nuevos[i]!));
  return [];
}

async function principal(): Promise<void> {
  const args = process.argv.slice(2).filter((a) => a !== '--');
  const valor = (k: string) => {
    const i = args.indexOf(k);
    return i >= 0 && args[i + 1] ? resolve(process.cwd(), args[i + 1]!) : undefined;
  };
  const errores = await identidadAlternativa({ retratos: valor('--retratos'), fondos: valor('--fondos'), parcial: args.includes('--parcial') });
  if (errores.length) {
    for (const e of errores) console.error(`identidad-alternativa: ${e}`);
    console.error(`identidad-alternativa: ${errores.length} errores; no se ha escrito nada.`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
}
