/**
 * Reparto del bote (spec 019, T060; FR-033, FR-034).
 */
import { describe, expect, it } from 'vitest';
import { repartirBote } from '../../src/economia/recompensa';

const activos = (...ids: string[]) => new Set(ids);

describe('repartirBote', () => {
  it('campeón humano activo: todo el bote', () => {
    expect(Object.fromEntries(repartirBote([['a'], ['b'], ['c', 'd']], activos('a', 'b', 'c'), 40)!)).toEqual({ a: 40 });
  });

  it('campeón NPC: al mejor humano activo', () => {
    expect(Object.fromEntries(repartirBote([['npc'], ['b'], ['c', 'd']], activos('b', 'c'), 30)!)).toEqual({ b: 30 });
  });

  it('empatados a partes iguales; el resto al que cayó ante el campeón (el primero del grupo)', () => {
    expect(Object.fromEntries(repartirBote([['npc1'], ['npc2'], ['c', 'd']], activos('c', 'd'), 31)!)).toEqual({ c: 16, d: 15 });
    expect(Object.fromEntries(repartirBote([['npc1'], ['npc2'], ['c', 'd', 'e']], activos('c', 'd', 'e'), 20)!)).toEqual({ c: 8, d: 6, e: 6 });
  });

  it('los que abandonaron o pasaron a la IA no cobran (FR-034)', () => {
    expect(Object.fromEntries(repartirBote([['a'], ['b'], ['c']], activos('c'), 30)!)).toEqual({ c: 30 });
    expect(Object.fromEntries(repartirBote([['npc'], ['b', 'c']], activos('c'), 30)!)).toEqual({ c: 30 });
  });

  it('sin ningún humano activo: null (el servidor devuelve las apuestas); sin bote, nada', () => {
    expect(repartirBote([['a'], ['b']], activos(), 20)).toBeNull();
    expect(repartirBote([['a']], activos('a'), 0)!.size).toBe(0);
  });
});
