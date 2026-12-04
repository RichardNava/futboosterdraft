/**
 * Importador de retratos y fondos alternativos (spec 019, T105; FR-104).
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import { escribirImagenes, identidadAlternativa } from '../src/identidadAlternativa';

const ficha = (id: number, alt = true) => ({ id, imagen_bg: `/cartas/fondos/jugadores/${id}.webp`, ...(alt ? { identidad_alternativa: { nombre: 'A', apellidos: `B${id}`, nombre_carta: `B${id}` } } : {}) });
let raiz: string;
let retratos: string;

async function png(dir: string, nombre: string) {
  await sharp({ create: { width: 8, height: 12, channels: 3, background: { r: 10, g: 80, b: 40 } } }).png().toFile(join(dir, nombre));
}

beforeEach(() => {
  raiz = mkdtempSync(join(tmpdir(), 'fbd-identidad-'));
  mkdirSync(join(raiz, 'data'));
  writeFileSync(join(raiz, 'data/core-real.json'), `${JSON.stringify({ version: '2', jugadores: [ficha(1), ficha(2)] }, null, 2)}\n`);
  writeFileSync(join(raiz, 'data/expansiones-reales.json'), `${JSON.stringify({ version: '1', jugadores: [ficha(301)] }, null, 2)}\n`);
  retratos = join(raiz, 'retratos');
  mkdirSync(retratos);
});

const leer = (f: string) => JSON.parse(readFileSync(join(raiz, 'data', f), 'utf-8')).jugadores;

describe('identidad-alternativa', () => {
  it('falta, sobra o se repite un id ⇒ errores y nada cambia', async () => {
    await png(retratos, '1_a.png');
    await png(retratos, '1_b.png');
    await png(retratos, '999_x.png');
    const antes = readFileSync(join(raiz, 'data/core-real.json'), 'utf-8');
    const errores = await identidadAlternativa({ retratos, raiz, log: () => {} });
    expect(errores.some((e) => e.includes('falta el id 2'))).toBe(true);
    expect(errores.some((e) => e.includes('sobra 999_x.png'))).toBe(true);
    expect(errores.some((e) => e.includes('id 1 repetido'))).toBe(true);
    expect(readFileSync(join(raiz, 'data/core-real.json'), 'utf-8')).toBe(antes);
  });

  it('con todas, escribe los WebP y solo el campo de la identidad alternativa en los dos ficheros', async () => {
    for (const id of [1, 2, 301]) await png(retratos, `${id}_retrato.png`);
    expect(await identidadAlternativa({ retratos, raiz, log: () => {} })).toEqual([]);
    expect(readdirSync(join(raiz, 'apps/web/public/cartas/retratos-alternativos')).sort()).toEqual(['1.webp', '2.webp', '301.webp']);
    expect(leer('core-real.json')[0].identidad_alternativa).toEqual({ nombre: 'A', apellidos: 'B1', nombre_carta: 'B1', imagen: '/cartas/retratos-alternativos/1.webp' });
    expect(leer('core-real.json')[0].imagen_bg).toBe('/cartas/fondos/jugadores/1.webp');
    expect(leer('expansiones-reales.json')[0].identidad_alternativa.imagen).toBe('/cartas/retratos-alternativos/301.webp');
  });

  it('parcial: sin exigir todas; una ficha sin nombres alternativos no recibe imagen', () => {
    const texto = JSON.stringify({ jugadores: [ficha(1), ficha(2, false)] });
    const r = escribirImagenes(texto, 'imagen_bg', new Set([1, 2]));
    expect(r.escritas).toEqual([1]);
    expect(JSON.parse(r.texto).jugadores[0].identidad_alternativa.imagen_bg).toBe('/cartas/fondos-alternativos/1.webp');
  });
});
