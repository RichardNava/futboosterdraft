/**
 * Reparto de los jugadores genéricos de la identidad alternativa (spec 019, FR-104).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { asignarGenericos, MAX_USOS, quitarCroma, type CartaReparto, type DatosGenericos } from '../src/identidadGenerica';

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
