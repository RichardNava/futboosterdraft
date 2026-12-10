/**
 * Reparto de los jugadores genéricos de la identidad alternativa (spec 019, FR-104).
 */
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { asignarGenericos, convertirFondos, ESCALA_MINIMA, MAX_USOS, quitarCroma, recolocar, type CartaReparto, type DatosGenericos } from '../src/identidadGenerica';

const RAIZ = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const leer = <T>(f: string) => JSON.parse(readFileSync(resolve(RAIZ, f), 'utf-8')) as T;

const datos: DatosGenericos = {
  genericos: [
    { n: 1, rasgos: 'europa', fondos: [{ variante: '', pais: 'ENG', portero: false }] },
    { n: 2, rasgos: 'africa', fondos: [{ variante: '', pais: null, portero: false }, { variante: 'b', pais: null, portero: true }] },
    { n: 3, rasgos: 'europa', fondos: [{ variante: '', pais: null, portero: false }] },
  ],
  regiones: { SEN: ['africa'], ENG: ['europa'] },
  regiones_por_defecto: ['europa', 'africa'],
};
const carta = (id: number, nacionalidad: string, demarcacion = 'MED'): CartaReparto => ({ id, nacionalidad, demarcacion });

describe('asignarGenericos', () => {
  it('portero con fondo de portero; la equipación de su selección antes que el aspecto', () => {
    const r = asignarGenericos([carta(1, 'ENG', 'POR'), carta(2, 'ENG'), carta(3, 'SEN')], datos);
    expect(r.get(1)).toEqual({ n: 2, variante: 'b' });
    expect(r.get(2)).toEqual({ n: 1, variante: '' });
    expect(r.get(3)).toEqual({ n: 2, variante: '' });
  });

  it('reparte entre los del mismo criterio y nadie pasa de MAX_USOS', () => {
    const cartas = Array.from({ length: MAX_USOS + 3 }, (_, i) => carta(i + 1, 'ENG'));
    const usos = [...asignarGenericos(cartas, datos).values()].map((x) => x.n);
    expect(usos.filter((n) => n === 1)).toHaveLength(MAX_USOS);
    // Pasado el tope, el aspecto (europa) antes que el resto.
    expect(usos.slice(MAX_USOS)).toEqual([3, 3, 3]);
  });

  it('las 396 cartas del catálogo: cada portero con fondo de portero y ningún jugador de campo con uno', () => {
    const genericos = leer<DatosGenericos>('data/identidad-generica.json');
    const cartas = ['data/core-real.json', 'data/expansiones-reales.json'].flatMap((f) => leer<{ jugadores: CartaReparto[] }>(f).jugadores);
    const r = asignarGenericos(cartas, genericos);
    expect(r.size).toBe(396);
    for (const c of cartas) {
      const { n, variante } = r.get(c.id)!;
      const fondo = genericos.genericos.find((g) => g.n === n)!.fondos.find((f) => f.variante === variante)!;
      expect(fondo.portero).toBe(c.demarcacion === 'POR');
    }
  });
});

describe('quitarCroma', () => {
  it('quita el verde del croma y deja una camiseta verde oscura', () => {
    // Fila de 3: croma, camiseta verde, piel.
    const px = new Uint8Array([0, 255, 0, 255, 30, 110, 50, 255, 230, 180, 150, 255]);
    quitarCroma(px, 3);
    expect(px[3]).toBe(0);
    expect(px[7]).toBeGreaterThan(0);
    expect(px[11]).toBe(255);
  });
});

describe('recolocar', () => {
  const [W, H] = [600, 900];
  const circulo = (cx: number, cy: number, r: number) => Array.from({ length: 360 }, (_, g) => [cx + r * Math.cos((g * Math.PI) / 180), cy + r * Math.sin((g * Math.PI) / 180)] as const);
  /** Los puntos ya recolocados caben en el lienzo. */
  const caben = (puntos: readonly (readonly [number, number])[], cabeza: readonly [number, number], r: ReturnType<typeof recolocar>) => {
    const [c, s] = [Math.cos((r.giro * Math.PI) / 180), Math.sin((r.giro * Math.PI) / 180)];
    return puntos.every(([x, y]) => {
      const [ux, uy] = [x - cabeza[0], y - cabeza[1]];
      const [px, py] = [cabeza[0] + r.dx + r.escala * (c * ux - s * uy), cabeza[1] + r.dy + r.escala * (s * ux + c * uy)];
      return px >= -1e-6 && px <= W + 1e-6 && py >= -1e-6 && py <= H + 1e-6;
    });
  };

  it('cabeza a la derecha: se desplaza a la izquierda, sin girar ni escalar', () => {
    const r = recolocar([[420, 100], [480, 100], [420, 700], [480, 700]], [450, 150], W, H);
    expect(r).toEqual({ dx: 312 - 450, dy: 54 - 150, giro: 0, escala: 1, perdida: 0, recorta: false });
  });

  it('se saldría por arriba y girar no ayuda: escala menor que 1 y no menor que la mínima', () => {
    const r = recolocar(circulo(450, 300, 60), [450, 300], W, H);
    expect(r.giro).toBe(0);
    expect(r.escala).toBeCloseTo(54 / 60, 2);
    expect(r.recorta).toBe(false);
  });

  it('muy ladeada: ni al 85 % cabe, pero girando sí', () => {
    // El brazo derecho, 340 px a la derecha de la cabeza, con 288 px libres: 288 / 340 < ESCALA_MINIMA.
    const puntos = [[60, 54], [440, 54], [100, 600]] as const;
    const r = recolocar(puntos, [100, 54], W, H);
    expect(r.giro).toBeGreaterThan(0);
    expect(r.escala).toBeGreaterThanOrEqual(ESCALA_MINIMA);
    expect(r.perdida).toBe(0);
    expect(caben(puntos, [100, 54], r)).toBe(true);
  });

  it('no cabe ni con la escala mínima: recorta, sin girar', () => {
    const r = recolocar(circulo(450, 300, 100), [450, 300], W, H);
    expect(r).toMatchObject({ giro: 0, escala: ESCALA_MINIMA, recorta: true });
  });
});

describe('convertirFondos', () => {
  /** Centro de los píxeles opacos de un WebP. */
  const centro = async (f: string) => {
    const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let [sx, sy, n] = [0, 0, 0];
    for (let i = 0; i < info.width * info.height; i++) {
      if (data[i * 4 + 3]! < 128) continue;
      [sx, sy, n] = [sx + (i % info.width) + 0.5, sy + Math.floor(i / info.width) + 0.5, n + 1];
    }
    return [sx / n, sy / n];
  };

  it('con cabeza la lleva al destino; sin ella, el fondo queda donde estaba', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'fondos-'));
    const bloque = await sharp({ create: { width: 40, height: 40, channels: 4, background: '#c33' } }).png().toBuffer();
    for (const f of ['jugador_1.png', 'jugador_2.png']) {
      await sharp({ create: { width: 600, height: 900, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([{ input: bloque, left: 400, top: 300 }])
        .png()
        .toFile(join(dir, f));
    }
    const datosFondos: DatosGenericos = {
      genericos: [
        { n: 1, rasgos: 'europa', fondos: [{ variante: '', pais: null, portero: false, cabeza: [420 / 600, 320 / 900] }] },
        { n: 2, rasgos: 'europa', fondos: [{ variante: '', pais: null, portero: false }] },
      ],
      regiones: {},
      regiones_por_defecto: [],
    };
    const salida = join(dir, 'salida');
    expect(await convertirFondos(dir, salida, datosFondos, () => {})).toBe(2);
    const [x1, y1] = await centro(join(salida, 'generico-1.webp'));
    const [x2, y2] = await centro(join(salida, 'generico-2.webp'));
    expect(Math.abs(x1! - 312) + Math.abs(y1! - 54)).toBeLessThan(2);
    expect(Math.abs(x2! - 420) + Math.abs(y2! - 320)).toBeLessThan(2);
  });
});
