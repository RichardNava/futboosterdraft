/**
 * Contraste del césped (spec 019, T089; FR-087, SC-013).
 */
import { describe, expect, it } from 'vitest';
import { validarDatosCosmetico } from '../../src/cosmeticos/celebraciones';
import { cespedLegible, contrasteCesped } from '../../src/cosmeticos/cesped';
import { relacionContraste } from '../../src/equipo/equipaciones';

describe('contrasteCesped', () => {
  it('fórmula de WCAG: negro sobre blanco es 21:1 y un color consigo mismo 1:1', () => {
    expect(relacionContraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(relacionContraste('#2a7a3d', '#2a7a3d')).toBe(1);
  });

  it('el césped del juego (tokens.css) pasa: texto ≥ 4,5 y gráficos ≥ 3', () => {
    const c = contrasteCesped(['#2a7a3d', '#24703a']);
    expect(c.texto).toBeGreaterThanOrEqual(4.5);
    expect(c.graficos).toBeGreaterThanOrEqual(3);
    expect(cespedLegible(['#2a7a3d', '#24703a'])).toBe(true);
  });

  it('rechaza un césped claro (las líneas de cal no se ven) y manda el peor color', () => {
    expect(cespedLegible(['#c8f0c0'])).toBe(false);
    expect(contrasteCesped(['#2a7a3d', '#c8f0c0']).graficos).toBeLessThan(3);
  });

  it('la validación del catálogo exige colores y contraste en el césped y estilo en el marco', () => {
    expect(validarDatosCosmetico('cesped', { colores: ['#2a7a3d'], contraste: { texto: 9, graficos: 3 } })).toEqual([]);
    expect(validarDatosCosmetico('cesped', { colores: ['#c8f0c0'] })).not.toEqual([]);
    expect(validarDatosCosmetico('cesped', null)).not.toEqual([]);
    expect(validarDatosCosmetico('marco', { estilo: 'oro', placeholder: true })).toEqual([]);
    expect(validarDatosCosmetico('marco', {})).not.toEqual([]);
    expect(validarDatosCosmetico('dorso', null)).toEqual([]);
  });

  it('con líneas propias solo cuenta el texto; un marco con niveles los trae todos', () => {
    // Madera clara: la cal blanca no se vería, pero la imagen trae sus líneas.
    expect(cespedLegible(['#b67231'])).toBe(false);
    expect(cespedLegible(['#b67231'], true)).toBe(true);
    expect(validarDatosCosmetico('cesped', { colores: ['#b67231'], lineas: true })).toEqual([]);
    expect(validarDatosCosmetico('marco', { estilo: 'x', lineas: true })).not.toEqual([]);
    const niveles = { Crack: 'a', Superclase: 'b', Legendario: 'c', GOAT: 'd' };
    expect(validarDatosCosmetico('marco', { estilo: 'comic', niveles })).toEqual([]);
    expect(validarDatosCosmetico('marco', { estilo: 'comic', niveles: { ...niveles, GOAT: undefined } })).not.toEqual([]);
  });
});
