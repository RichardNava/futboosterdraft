/**
 * Condiciones y generación de la ruleta (spec 019, T073; FR-062, SC-009).
 */
import { describe, expect, it } from 'vitest';
import { claveCondicion, cumple, textoCondicion, type CartaRuleta, type Condicion } from '../../src/ruleta/condiciones';
import { generarRuleta, PARAMETROS_RULETA, tamanoRuleta } from '../../src/ruleta/generar';
import { CORE, S } from './ayudas';

const carta: CartaRuleta = {
  id: 1,
  nacionalidad: 'ENG',
  demarcacion: 'DEL',
  posicion: ['DC', 'SD'],
  stats: { velocidad: 80, regate: 86, finalizacion: 90, desmarque: 70, creatividad: 75, agresividad: 60 },
  media: 82,
  virtudes: ['Capitania'],
  defectos: ['Polemico'],
  nivel: 'Legendario',
  colecciones: ['core', 'remontada-historica'],
};

describe('cumple y textoCondicion: los 7 tipos', () => {
  const casos: [Condicion, boolean, boolean][] = [
    [{ tipo: 'seleccion', codigo: 'ENG' }, true, false],
    [{ tipo: 'stat', stat: 'regate', minimo: 85 }, true, false],
    [{ tipo: 'virtud', rasgo: 'Capitania' }, true, false],
    [{ tipo: 'defecto', rasgo: 'Polemico' }, true, false],
    [{ tipo: 'demarcacion', demarcacion: 'DEL' }, true, false],
    [{ tipo: 'nivel', minimo: 'Crack' }, true, false],
    [{ tipo: 'coleccion', coleccionId: 'remontada-historica', nombre: 'Remontada Histórica' }, true, false],
  ];
  const otra: CartaRuleta = { ...carta, nacionalidad: 'ESP', stats: { ...carta.stats, regate: 84 }, virtudes: [], defectos: [], demarcacion: 'MED', nivel: 'Superclase', colecciones: ['core'] };
  it.each(casos)('%j', (c, conCarta, conOtra) => {
    expect(cumple(c, carta)).toBe(conCarta);
    expect(cumple(c, otra)).toBe(conOtra);
    expect(textoCondicion(c).length).toBeGreaterThan(3);
  });
  it('textos legibles', () => {
    expect(textoCondicion({ tipo: 'stat', stat: 'regate', minimo: 85 })).toBe('Regate 85 o más');
    expect(textoCondicion({ tipo: 'nivel', minimo: 'Crack' })).toBe('Crack o superior');
    expect(textoCondicion({ tipo: 'virtud', rasgo: 'Capitania' })).toBe('Con Capitanía');
  });
});

describe('generarRuleta', () => {
  it('solo entran condiciones con 16 cartas o más en el pool', () => {
    const r = generarRuleta(CORE, S('semilla-1'), 'comun', 4);
    for (const c of r) expect(CORE.filter((j) => cumple(c, j)).length).toBeGreaterThanOrEqual(PARAMETROS_RULETA.minimoCartas);
  });

  it('tamaño: 11 × participantes (común) u 11 (individual) más un 25 %', () => {
    expect(tamanoRuleta('comun', 4)).toBe(55);
    expect(tamanoRuleta('individual', 4)).toBe(14);
    expect(generarRuleta(CORE, S('s'), 'individual', 4)).toHaveLength(14);
    expect(generarRuleta(CORE, S('s'), 'comun', 4).length).toBeLessThanOrEqual(55);
  });

  it('100 semillas dan 100 ruletas distintas y la misma semilla la misma ruleta (SC-009)', () => {
    const vistas = new Set<string>();
    for (let i = 0; i < 100; i++) vistas.add(generarRuleta(CORE, S(`s-${i}`), 'comun', 4).map(claveCondicion).join('|'));
    expect(vistas.size).toBe(100);
    expect(generarRuleta(CORE, S('misma'), 'individual', 4)).toEqual(generarRuleta([...CORE].reverse(), S('misma'), 'individual', 4));
  });
});
