import { describe, expect, it } from 'vitest';
import { retratoChapa } from '../../src/componentes/CartaJugador';

/** Spec 019, ronda 6: las chapas de Formación, la Ruleta y el 2D llevan también los retratos de la identidad alternativa. */
describe('retratoChapa', () => {
  it('acepta los retratos propios y los alternativos', () => {
    expect(retratoChapa('/cartas/retratos-propios/aaron-ramsey.webp')).toBe('/cartas/retratos-propios/aaron-ramsey.webp');
    expect(retratoChapa('/cartas/retratos-alternativos/generico-1.webp')).toBe('/cartas/retratos-alternativos/generico-1.webp');
  });

  it('descarta las imágenes que no son caras y la ausencia de imagen', () => {
    expect(retratoChapa('/cartas/siluetas/del.svg')).toBeNull();
    expect(retratoChapa('/cartas/fondos-alternativos/generico-1.webp')).toBeNull();
    expect(retratoChapa(undefined)).toBeNull();
    expect(retratoChapa(null)).toBeNull();
  });
});
