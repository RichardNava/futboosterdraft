/**
 * Adapta las imágenes de los cosméticos y completa `data/cosmeticos.json` (spec 011, research R3 y R4).
 *
 * - Escudos: `apps/web/public/cosmeticos/escudos/<id>-64.webp`, `<id>-256.webp` y `<id>-512.webp` (previsualización de la tienda).
 * - Sobres: `apps/web/public/cosmeticos/sobres/<id>.webp` (512 × 768) y `<id>-mini.webp` (192 × 288).
 *
 * Los ids son *slugs* sin tildes con el prefijo del tipo (`escudo-flor-de-lis-azul-oro`, `escudo-premium-3`, que
 * corrige la errata «premiun», `sobre-cubismo`, `sobre-7`). `data/cosmeticos.json` conserva lo ya editado: solo se
 * añaden los ids nuevos (con los precios por defecto de research R10) y los packs que falten. Termina con error si
 * lo publicado pesa más del 10 % de los originales (SC-005).
 *
 * Uso: `pnpm --filter @fbd/fixtures imagenes -- --escudos <dir> --sobres <dir>`.
 *
 * Spec 019, ronda 3: los sobres se renombraron a mano como los dorsos (`sobre-<estilo>`, nombre en inglés y packs por
 * tema; migración 0021). `--sobres` sigue leyendo la entrega antigua (`NN_nombre.png`, `sobre_N.png`): con un material
 * nuevo, conviene entregarlo como los dorsos y extender `importarDorsos`.
 *
 * Spec 019 (R19): dorsos, marcos y césped.
 * - `--placeholders`: escribe los placeholders SVG propios (3 dorsos) y añade al catálogo los de por defecto y los
 *   placeholders que falten, con `datos.placeholder: true`.
 * - `--dorsos <dir> --marcos <dir> --cespedes <dir>`: `<id>.png` → `apps/web/public/cosmeticos/{dorsos,marcos,cespedes}/<id>.webp`;
 *   un id que ya existe cambia de imagen y pierde `placeholder`; uno nuevo se añade con los precios por defecto. Los
 *   colores de referencia del césped salen de la imagen y debe pasar el contraste de FR-087 (si en el catálogo lleva
 *   `lineas: true`, solo el del texto); cada césped lleva además su versión horizontal (`<id>-h.webp`) para el partido 2D.
 *   Los marcos llegan como `<estilo>_<nivel>.png` (crack, superclase, legendaria, goat): un solo cosmético `marco-<estilo>`
 *   con los cuatro niveles, que se compra entero; si una imagen no trae alfa, las esquinas negras se vuelven transparentes.
 * - `--comprobar-cierre`: falla si queda algún placeholder activo y a la venta (SC-014).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cespedLegible, contrasteCesped, DORSO_ORIGINAL, NIVELES, type Nivel } from '@fbd/domain';
import sharp from 'sharp';

const RAIZ = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const PUBLICO = resolve(RAIZ, 'apps/web/public/cosmeticos');
const JSON_COSMETICOS = resolve(RAIZ, 'data/cosmeticos.json');
const CALIDAD = 80;

type Tipo = 'escudo' | 'sobre';
type TipoNuevo = 'dorso' | 'marco' | 'cesped';
interface CosmeticoJson {
  id: string;
  tipo: Tipo | TipoNuevo | 'celebracion';
  nombre: string;
  gratuito: boolean;
  precio_centimos?: number;
  precio_fragmentos?: number;
  orden: number;
  activo?: boolean;
  vendible?: boolean;
  datos?: Record<string, unknown>;
}
interface PackJson {
  id: string;
  tipo: Tipo | TipoNuevo;
  nombre: string;
  precio_centimos: number;
  precio_fragmentos: number;
  cosmeticos: string[];
}
interface CatalogoJson {
  version: string;
  cosmeticos: CosmeticoJson[];
  packs: PackJson[];
}

/** Spec 019, ronda 8: los packs también se pagan con fragmentos (los 5 sueltos con un 20 % menos, como en euros). */
const PRECIOS: Record<Tipo, { centimos: number; fragmentos: number; pack: number; packFragmentos: number }> = {
  escudo: { centimos: 25, fragmentos: 250, pack: 99, packFragmentos: 1000 },
  sobre: { centimos: 50, fragmentos: 250, pack: 199, packFragmentos: 1000 },
};

/** Texto en minúsculas, sin tildes y con guiones, para nombres de fichero. */
export function slug(texto: string): string {
  return texto
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

interface Origen {
  fichero: string;
  id: string;
  nombre: string;
  gratuito: boolean;
  numerado: boolean;
  n: number;
}

/** `NN_nombre.png` → gratuito o con nombre; `escudo_premiun_N.png` / `sobre_N.png` → de pago numerado. */
function leerOrigen(dir: string, tipo: Tipo): Origen[] {
  return readdirSync(dir)
    .filter((f) => extname(f).toLowerCase() === '.png')
    .map((f) => {
      const base = basename(f, extname(f));
      const numerado = /^(?:escudo_premiun|escudo_premium|sobre)_(\d+)$/.exec(base);
      if (numerado) {
        const n = Number(numerado[1]);
        const id = tipo === 'escudo' ? `escudo-premium-${n}` : `sobre-${n}`;
        return {
          fichero: join(dir, f),
          id,
          nombre: tipo === 'escudo' ? `Premium ${n}` : `Sobre ${n}`,
          gratuito: false,
          numerado: true,
          n,
        };
      }
      const conNombre = /^(\d+)_(.+)$/.exec(base);
      if (!conNombre) throw new Error(`Nombre de fichero no reconocido: ${f}`);
      const texto = conNombre[2]!.replace(/_/g, ' ');
      return {
        fichero: join(dir, f),
        id: `${tipo}-${slug(texto)}`,
        nombre: texto.charAt(0).toUpperCase() + texto.slice(1),
        // Los escudos con nombre son los gratuitos; los sobres con nombre son de pago (research R10).
        gratuito: tipo === 'escudo',
        numerado: false,
        n: Number(conNombre[1]),
      };
    })
    .sort((a, b) => Number(a.numerado) - Number(b.numerado) || a.n - b.n); // con nombre primero
}

async function generar(origen: Origen, tipo: Tipo): Promise<string[]> {
  const dir = resolve(PUBLICO, tipo === 'escudo' ? 'escudos' : 'sobres');
  mkdirSync(dir, { recursive: true });
  const salidas: [string, number, number][] =
    tipo === 'escudo'
      ? [
          [`${origen.id}-64.webp`, 64, 64],
          [`${origen.id}-256.webp`, 256, 256],
          [`${origen.id}-512.webp`, 512, 512],
        ]
      : [
          [`${origen.id}.webp`, 512, 768],
          [`${origen.id}-mini.webp`, 192, 288],
        ];
  for (const [nombre, ancho, alto] of salidas) {
    await sharp(origen.fichero)
      .resize(ancho, alto, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: CALIDAD, alphaQuality: 90, effort: 6 })
      .toFile(join(dir, nombre));
  }
  return salidas.map(([n]) => join(dir, n));
}

function pesoDir(dir: string): number {
  if (!existsSync(dir)) return 0;
  return readdirSync(dir, { withFileTypes: true }).reduce(
    (t, e) => t + (e.isDirectory() ? pesoDir(join(dir, e.name)) : statSync(join(dir, e.name)).size),
    0,
  );
}

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

// ---------- Spec 019: dorsos, marcos y césped ----------

const CARPETA: Record<TipoNuevo, string> = { dorso: 'dorsos', marco: 'marcos', cesped: 'cespedes' };
const TAMANO: Record<TipoNuevo, [number, number]> = { dorso: [400, 600], marco: [600, 900], cesped: [640, 1000] };
/**
 * Un marco son cuatro (100 fragmentos cada uno); los céspedes, 500. En euros, al cambio de 10 fragmentos por céntimo.
 * Los dorsos cuestan lo mismo que los sobres, sueltos y en packs (spec 019, ronda 3).
 */
const PRECIOS_NUEVOS: Record<TipoNuevo, { centimos: number; fragmentos: number }> = {
  dorso: { centimos: PRECIOS.sobre.centimos, fragmentos: PRECIOS.sobre.fragmentos },
  marco: { centimos: 40, fragmentos: 400 },
  cesped: { centimos: 50, fragmentos: 500 },
};
/** Nombre del nivel en los ficheros de marcos → nivel del juego. */
const NIVEL_FICHERO: Record<string, Nivel> = { crack: 'Crack', superclase: 'Superclase', legendaria: 'Legendario', legendario: 'Legendario', goat: 'GOAT' };

/** Placeholders propios (`--placeholders`): ya no queda ninguno, todos los tipos tienen sus imágenes definitivas. */
const PLACEHOLDERS: { tipo: TipoNuevo; id: string; nombre: string; colores: [string, string]; estilo?: string }[] = [];

/** SVG del placeholder: dorso con su patrón, marco como borde grueso con el centro transparente, césped a franjas. */
export function svgPlaceholder(tipo: TipoNuevo, [a, b]: readonly [string, string]): string {
  const [w, h] = TAMANO[tipo];
  if (tipo === 'marco') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect x="6" y="6" width="${w - 12}" height="${h - 12}" rx="22" fill="none" stroke="${a}" stroke-width="12"/><rect x="18" y="18" width="${w - 36}" height="${h - 36}" rx="14" fill="none" stroke="${b}" stroke-width="4"/></svg>\n`;
  }
  if (tipo === 'cesped') {
    const franjas = Array.from({ length: 12 }, (_, i) => `<rect y="${(i * h) / 12}" width="${w}" height="${h / 12}" fill="${i % 2 ? b : a}"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${franjas}</svg>\n`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><pattern id="p" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="40" height="40" fill="${a}"/><rect width="16" height="40" fill="${b}"/></pattern></defs><rect width="${w}" height="${h}" rx="24" fill="url(#p)"/><rect x="14" y="14" width="${w - 28}" height="${h - 28}" rx="16" fill="none" stroke="${b}" stroke-width="6"/></svg>\n`;
}

/** Datos del catálogo de un dorso, marco o césped. */
function datosNuevo(tipo: TipoNuevo, colores: readonly string[], imagen: string | null, estilo?: string, placeholder = false): Record<string, unknown> {
  return {
    ...(tipo === 'cesped' ? { colores: [...colores], contraste: contrasteCesped(colores) } : {}),
    ...(tipo === 'marco' ? { estilo: estilo ?? 'liso' } : {}),
    ...(imagen ? { imagen } : {}),
    ...(placeholder ? { placeholder: true } : {}),
  };
}

/** Los tres gratuitos por defecto (FR-081) y los placeholders que falten. */
export function completarPlaceholders(catalogo: CatalogoJson): void {
  const ids = new Set(catalogo.cosmeticos.map((c) => c.id));
  const originales: CosmeticoJson[] = [
    { id: 'dorso-original', tipo: 'dorso', nombre: 'Original', gratuito: true, orden: 0, datos: {} },
    { id: 'marco-original', tipo: 'marco', nombre: 'Original', gratuito: true, orden: 0, datos: { estilo: 'original' } },
    { id: 'cesped-original', tipo: 'cesped', nombre: 'Original', gratuito: true, orden: 0, datos: datosNuevo('cesped', ['#2a7a3d', '#24703a'], null) },
  ];
  for (const o of originales) if (!ids.has(o.id)) catalogo.cosmeticos.push(o);
  PLACEHOLDERS.forEach((p, i) => {
    if (ids.has(p.id)) return;
    catalogo.cosmeticos.push({
      id: p.id,
      tipo: p.tipo,
      nombre: p.nombre,
      gratuito: false,
      precio_centimos: PRECIOS_NUEVOS[p.tipo].centimos,
      precio_fragmentos: PRECIOS_NUEVOS[p.tipo].fragmentos,
      orden: (i % 3) + 1,
      datos: datosNuevo(p.tipo, p.colores, `/cosmeticos/${CARPETA[p.tipo]}/${p.id}.svg`, p.estilo, true),
    });
  });
}

function escribirPlaceholders(): void {
  for (const p of PLACEHOLDERS) {
    const dir = resolve(PUBLICO, CARPETA[p.tipo]);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${p.id}.svg`), svgPlaceholder(p.tipo, p.colores));
  }
}

/** Colores de referencia de un césped: el medio y el de la franja más oscura, sacados de la imagen. */
async function coloresDeImagen(fichero: string): Promise<string[]> {
  const { channels } = await sharp(fichero).stats();
  const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
  const [r, g, b] = channels;
  return [hex(r!.mean, g!.mean, b!.mean), hex(r!.mean - r!.stdev, g!.mean - g!.stdev, b!.mean - b!.stdev)];
}

/** Píxeles negros unidos a las esquinas → transparentes (marcos entregados sin alfa). */
export function transparentarEsquinas(px: Uint8Array, w: number, h: number, umbral = 24): void {
  const visto = new Uint8Array(w * h);
  const pila = [0, w - 1, (h - 1) * w, h * w - 1];
  while (pila.length) {
    const i = pila.pop()!;
    if (visto[i]) continue;
    visto[i] = 1;
    const o = i * 4;
    if (px[o]! > umbral || px[o + 1]! > umbral || px[o + 2]! > umbral) continue;
    px[o + 3] = 0;
    const x = i % w;
    if (x > 0) pila.push(i - 1);
    if (x < w - 1) pila.push(i + 1);
    if (i >= w) pila.push(i - w);
    if (i < (h - 1) * w) pila.push(i + w);
  }
}

async function webpMarco(origen: string, destino: string): Promise<void> {
  const [w, h] = TAMANO.marco;
  const { hasAlpha } = await sharp(origen).metadata();
  let img = sharp(origen);
  if (!hasAlpha) {
    const { data, info } = await sharp(origen).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    transparentarEsquinas(data, info.width, info.height);
    img = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
  }
  await img.resize(w, h, { fit: 'fill' }).webp({ quality: CALIDAD, alphaQuality: 90, effort: 6 }).toFile(destino);
}

/** Alta o actualización de un cosmético nuevo: el que ya existe conserva nombre, precio y orden, y pierde `placeholder`. */
function guardarNuevo(catalogo: CatalogoJson, tipo: TipoNuevo, id: string, nombre: string, datos: Record<string, unknown>): void {
  const previo = catalogo.cosmeticos.find((c) => c.id === id);
  if (previo) {
    const { placeholder: _fuera, ...resto } = previo.datos ?? {};
    previo.datos = { ...resto, ...datos };
    return;
  }
  catalogo.cosmeticos.push({
    id,
    tipo,
    nombre,
    gratuito: false,
    precio_centimos: PRECIOS_NUEVOS[tipo].centimos,
    precio_fragmentos: PRECIOS_NUEVOS[tipo].fragmentos,
    orden: catalogo.cosmeticos.filter((c) => c.tipo === tipo).length,
    datos: { ...(tipo === 'marco' ? { estilo: id.slice('marco-'.length) } : {}), ...datos },
  });
}

const nombreDe = (base: string) => base.replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** Carpeta de un pack: `pack <n> - <nombre>` (el nombre es el que se ve en la tienda). */
const PACK_CARPETA = /^pack\s*(\d+)\s*-\s*(.+)$/i;

/**
 * Dorsos (spec 019, ronda 3): `core.png` en la raíz es el dorso básico (`dorso-original`, gratuito); cada subcarpeta
 * `pack <n> - <nombre>` es el pack `pack-dorsos-<n>` con sus cinco dorsos, que se venden también sueltos. El nombre del
 * pack y el de cada fichero son los que se ven en la tienda. Las imágenes llegan a 2:3, como la carta: se recortan al
 * centro por si no y se comprimen a 400 × 600.
 */
async function importarDorsos(dir: string, catalogo: CatalogoJson): Promise<number> {
  const salida = resolve(PUBLICO, CARPETA.dorso);
  mkdirSync(salida, { recursive: true });
  const [w, h] = TAMANO.dorso;
  const webp = (origen: string, id: string) =>
    sharp(origen).resize(w, h, { fit: 'cover' }).webp({ quality: CALIDAD, effort: 6 }).toFile(join(salida, `${id}.webp`));
  let n = 0;
  for (const f of readdirSync(dir).filter((x) => extname(x).toLowerCase() === '.png')) {
    if (slug(basename(f, extname(f))) !== 'core') throw new Error(`Dorso fuera de un pack que no es core.png: ${f}`);
    await webp(join(dir, f), DORSO_ORIGINAL);
    const original = catalogo.cosmeticos.find((c) => c.id === DORSO_ORIGINAL);
    if (!original) throw new Error(`Falta ${DORSO_ORIGINAL} en el catálogo (ejecuta antes --placeholders)`);
    original.datos = { ...original.datos, imagen: `/cosmeticos/dorsos/${DORSO_ORIGINAL}.webp` };
    n++;
  }
  const packs = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => {
      const m = PACK_CARPETA.exec(e.name);
      if (!m) throw new Error(`Carpeta de dorsos que no es un pack (pack <n> - <nombre>): ${e.name}`);
      return { n: Number(m[1]), nombre: nombreDe(m[2]!.trim()), dir: join(dir, e.name) };
    })
    .sort((a, b) => a.n - b.n);
  const vistos = new Set<string>();
  for (const pack of packs) {
    const ids: string[] = [];
    for (const f of readdirSync(pack.dir).filter((x) => extname(x).toLowerCase() === '.png').sort()) {
      const id = `dorso-${slug(basename(f, extname(f)))}`;
      if (vistos.has(id)) throw new Error(`Dorso repetido en dos packs: ${f}`);
      vistos.add(id);
      await webp(join(pack.dir, f), id);
      guardarNuevo(catalogo, 'dorso', id, nombreDe(basename(f, extname(f))), { imagen: `/cosmeticos/dorsos/${id}.webp` });
      const c = catalogo.cosmeticos.find((x) => x.id === id)!;
      c.orden = pack.n * 10 + ids.length;
      ids.push(id);
      n++;
    }
    if (ids.length !== 5) throw new Error(`El pack «${pack.nombre}» tiene ${ids.length} dorsos; un pack lleva 5`);
    const fila: PackJson = { id: `pack-dorsos-${pack.n}`, tipo: 'dorso', nombre: pack.nombre, precio_centimos: PRECIOS.sobre.pack, precio_fragmentos: PRECIOS.sobre.packFragmentos, cosmeticos: ids };
    const i = catalogo.packs.findIndex((p) => p.id === fila.id);
    if (i >= 0) catalogo.packs[i] = fila;
    else catalogo.packs.push(fila);
  }
  return n;
}

/** Importa las imágenes definitivas de un tipo nuevo; quita `placeholder` de los ids que ya existían. */
async function importarNuevos(tipo: TipoNuevo, dir: string, catalogo: CatalogoJson): Promise<number> {
  if (tipo === 'dorso') return importarDorsos(dir, catalogo);
  const salida = resolve(PUBLICO, CARPETA[tipo]);
  mkdirSync(salida, { recursive: true });
  const [w, h] = TAMANO[tipo];
  const ficheros = readdirSync(dir).filter((f) => extname(f).toLowerCase() === '.png');
  if (tipo === 'marco') {
    const estilos = new Map<string, Partial<Record<Nivel, string>>>();
    for (const f of ficheros) {
      const m = /^(.+)_([a-z]+)$/i.exec(basename(f, extname(f)));
      const nivel = m && NIVEL_FICHERO[m[2]!.toLowerCase()];
      if (!m || !nivel) throw new Error(`Marco sin nivel reconocible (<estilo>_<crack|superclase|legendaria|goat>.png): ${f}`);
      const estilo = slug(m[1]!);
      const id = `marco-${estilo}-${nivel.toLowerCase()}`;
      await webpMarco(join(dir, f), join(salida, `${id}.webp`));
      estilos.set(estilo, { ...estilos.get(estilo), [nivel]: `/cosmeticos/marcos/${id}.webp` });
    }
    for (const [estilo, niveles] of estilos) {
      const faltan = NIVELES.filter((n) => !niveles[n]);
      if (faltan.length) throw new Error(`marco-${estilo}: faltan los niveles ${faltan.join(', ')} (se venden los cuatro juntos)`);
      guardarNuevo(catalogo, tipo, `marco-${estilo}`, nombreDe(estilo), { estilo, niveles, imagen: niveles.GOAT });
    }
    return estilos.size;
  }
  for (const f of ficheros) {
    const base = slug(basename(f, extname(f)));
    const id = base.startsWith(`${tipo}-`) ? base : `${tipo}-${base}`;
    const origen = join(dir, f);
    await sharp(origen).resize(w, h, { fit: 'cover' }).webp({ quality: CALIDAD, alphaQuality: 90, effort: 6 }).toFile(join(salida, `${id}.webp`));
    const imagen = `/cosmeticos/${CARPETA[tipo]}/${id}.webp`;
    if (tipo !== 'cesped') {
      guardarNuevo(catalogo, tipo, id, nombreDe(basename(f, extname(f))), { imagen });
      continue;
    }
    await sharp(origen).rotate(90).resize(h, w, { fit: 'cover' }).webp({ quality: CALIDAD, effort: 6 }).toFile(join(salida, `${id}-h.webp`));
    const colores = await coloresDeImagen(origen);
    const lineas = catalogo.cosmeticos.find((c) => c.id === id)?.datos?.lineas === true;
    if (!cespedLegible(colores, lineas)) {
      const c = contrasteCesped(colores);
      throw new Error(`${id}: el césped no llega al contraste (texto ${c.texto}:1, gráficos ${c.graficos}:1); oscurécelo o, si trae sus líneas, márcalo con "lineas": true`);
    }
    guardarNuevo(catalogo, tipo, id, nombreDe(basename(f, extname(f))), { colores, contraste: contrasteCesped(colores), imagen });
  }
  return ficheros.length;
}

/** Placeholders aún activos y a la venta (SC-014): la spec no se cierra con alguno. */
export function placeholdersEnVenta(catalogo: Pick<CatalogoJson, 'cosmeticos'>): string[] {
  return catalogo.cosmeticos.filter((c) => c.datos?.placeholder === true && c.activo !== false && c.vendible !== false && !c.gratuito).map((c) => c.id);
}

async function main(): Promise<void> {
  const nuevos: Partial<Record<TipoNuevo, string>> = { dorso: argumento('dorsos'), marco: argumento('marcos'), cesped: argumento('cespedes') };
  const placeholders = process.argv.includes('--placeholders');
  if (process.argv.includes('--comprobar-cierre')) {
    const quedan = placeholdersEnVenta(JSON.parse(readFileSync(JSON_COSMETICOS, 'utf8')) as CatalogoJson);
    if (quedan.length) {
      console.error(`imagenes: quedan ${quedan.length} placeholders a la venta: ${quedan.join(', ')} (SC-014).`);
      process.exit(1);
    }
    console.log('imagenes: ningún placeholder a la venta.');
    return;
  }
  if (placeholders || Object.values(nuevos).some(Boolean)) {
    const catalogo = JSON.parse(readFileSync(JSON_COSMETICOS, 'utf8')) as CatalogoJson;
    if (placeholders) {
      escribirPlaceholders();
      completarPlaceholders(catalogo);
      console.log(`imagenes: ${PLACEHOLDERS.length} placeholders escritos.`);
    }
    for (const tipo of ['dorso', 'marco', 'cesped'] as const) {
      const dir = nuevos[tipo];
      if (dir) console.log(`imagenes: ${await importarNuevos(tipo, resolve(process.cwd(), dir), catalogo)} ${CARPETA[tipo]} importados.`);
    }
    writeFileSync(JSON_COSMETICOS, `${JSON.stringify(catalogo, null, 2)}\n`);
    if (!argumento('escudos') && !argumento('sobres')) return;
  }
  await mainEscudosYSobres();
}

async function mainEscudosYSobres(): Promise<void> {
  const dirs: Partial<Record<Tipo, string>> = { escudo: argumento('escudos'), sobre: argumento('sobres') };
  const catalogo: CatalogoJson = existsSync(JSON_COSMETICOS)
    ? (JSON.parse(readFileSync(JSON_COSMETICOS, 'utf8')) as CatalogoJson)
    : {
        version: '1.0.0',
        cosmeticos: [{ id: 'sobre-original', tipo: 'sobre', nombre: 'Original', gratuito: true, orden: 0 }],
        packs: [],
      };
  const existentes = new Set(catalogo.cosmeticos.map((c) => c.id));
  let pesoOrigen = 0;

  for (const tipo of ['escudo', 'sobre'] as const) {
    const dir = dirs[tipo];
    if (!dir) continue;
    const origenes = leerOrigen(resolve(process.cwd(), dir), tipo);
    const ids = new Set<string>();
    let orden = 1;
    for (const o of origenes) {
      if (ids.has(o.id)) throw new Error(`Id repetido: ${o.id}`);
      ids.add(o.id);
      pesoOrigen += statSync(o.fichero).size;
      await generar(o, tipo);
      if (!existentes.has(o.id)) {
        catalogo.cosmeticos.push({
          id: o.id,
          tipo,
          nombre: o.nombre,
          gratuito: o.gratuito,
          ...(o.gratuito
            ? {}
            : { precio_centimos: PRECIOS[tipo].centimos, precio_fragmentos: PRECIOS[tipo].fragmentos }),
          orden,
        });
        existentes.add(o.id);
      }
      orden++;
    }
    // Packs fijos de 5 en 5 en el orden del catálogo (research R10), solo si aún no hay packs de este tipo.
    if (!catalogo.packs.some((p) => p.tipo === tipo)) {
      const dePago = catalogo.cosmeticos
        .filter((c) => c.tipo === tipo && !c.gratuito)
        .sort((a, b) => a.orden - b.orden);
      for (let i = 0; i + 5 <= dePago.length; i += 5) {
        const n = i / 5 + 1;
        catalogo.packs.push({
          id: `pack-${tipo}s-${n}`,
          tipo,
          nombre: `Pack de ${tipo}s ${n}`,
          precio_centimos: PRECIOS[tipo].pack,
          precio_fragmentos: PRECIOS[tipo].packFragmentos,
          cosmeticos: dePago.slice(i, i + 5).map((c) => c.id),
        });
      }
    }
    console.log(`imagenes: ${origenes.length} ${tipo}s procesados.`);
  }

  writeFileSync(JSON_COSMETICOS, `${JSON.stringify(catalogo, null, 2)}\n`);
  // Solo los tipos procesados en esta ejecución: con --escudos solo, los sobres no tienen originales con que compararse.
  const publicado = (['escudo', 'sobre'] as const)
    .filter((t) => dirs[t])
    .reduce((t, tipo) => t + pesoDir(resolve(PUBLICO, tipo === 'escudo' ? 'escudos' : 'sobres')), 0);
  const mb = (b: number): string => `${(b / 1024 / 1024).toFixed(2)} MB`;
  console.log(`imagenes: publicado ${mb(publicado)} frente a ${mb(pesoOrigen)} de originales.`);
  if (pesoOrigen > 0 && publicado > pesoOrigen * 0.1) {
    console.error('imagenes: lo publicado supera el 10 % de los originales (SC-005).');
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
}
