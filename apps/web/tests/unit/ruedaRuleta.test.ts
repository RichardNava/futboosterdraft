import { describe, expect, it } from 'vitest';
import { casillaBajoIndicador, giroFinal } from '../../src/componentes/RuedaRuleta';

/** Spec 019, ronda 4: la rueda siempre se detiene en la condición que manda el servidor. */
describe('RuedaRuleta', () => {
  it('el giro final deja la casilla ganadora bajo el indicador, con cualquier desvío y número de casillas', () => {
    for (const n of [2, 3, 7, 16, 55]) {
      for (let g = 0; g < n; g++) {
        for (const desvio of [-0.5, -0.2, 0, 0.3, 0.5]) {
          expect(casillaBajoIndicador(giroFinal(n, g, 7, desvio), n)).toBe(g);
        }
      }
    }
  });

  it('sin girar, bajo el indicador está la primera casilla', () => {
    expect(casillaBajoIndicador(0, 12)).toBe(0);
    expect(casillaBajoIndicador(-1, 12)).toBe(0);
    expect(casillaBajoIndicador(1, 12)).toBe(11);
  });
});
