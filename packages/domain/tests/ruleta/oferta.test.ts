/**
 * Ofertas de la Ruleta (spec 019, T075; FR-064 a FR-069, R15).
 */
import { describe, expect, it } from 'vitest';
import { formacion } from '../../src/equipo/formaciones';
import { cumple, type Condicion } from '../../src/ruleta/condiciones';
import { aplicarEleccion, eleccionAutomatica, ErrorRuleta, estadoInicial, huecosLibres, tirarRonda, type EstadoRuleta } from '../../src/ruleta/oferta';
import { CORE, S } from './ayudas';

const porId = new Map(CORE.map((j) => [j.id, j]));
const huecos = formacion('4-3-3').casillas.map((c) => c.id);

/** Estado con el once de «a» lleno salvo los huecos dados. */
function conLibres(libres: string[], condiciones: Condicion[], tipo: 'comun' | 'individual' = 'comun'): EstadoRuleta {
  const e = estadoInicial({ tipo, formacion: '4-3-3', condiciones, participantes: ['a', 'b'] });
  const usadas = new Set<number>();
  let i = 0;
  for (const h of huecos) {
    if (libres.includes(h)) continue;
    while (usadas.has(CORE[i]!.id)) i++;
    e.once.a![h] = CORE[i]!.id;
    usadas.add(CORE[i]!.id);
  }
  return { ...e, elegidas: [...usadas], ronda: 11 - libres.length + 1 };
}

describe('ofertas', () => {
  it('último hueco de portero: las 4 cartas son porteros (escenario 6)', () => {
    const e = conLibres(['POR'], [{ tipo: 'nivel', minimo: 'Crack' }]);
    const { tiradas } = tirarRonda(e, CORE, S('semilla'));
    expect(tiradas.a!.ofertas).toHaveLength(4);
    for (const id of tiradas.a!.ofertas) expect(porId.get(id)!.demarcacion).toBe('POR');
    for (const id of tiradas.a!.ofertas) expect(tiradas.a!.huecos[id]).toEqual(['POR']);
  });

  it('nunca un jugador de campo al hueco de portero ni un portero a un hueco de campo', () => {
    const e = estadoInicial({ tipo: 'individual', formacion: '4-3-3', condiciones: [{ tipo: 'nivel', minimo: 'Crack' }], participantes: ['a'] });
    const { tiradas } = tirarRonda(e, CORE, S('x'));
    for (const id of tiradas.a!.ofertas) {
      const portero = porId.get(id)!.demarcacion === 'POR';
      for (const h of tiradas.a!.huecos[id]!) expect(h === 'POR').toBe(portero);
    }
  });

  it('cadena de FR-068: condición sin cartas → nuevo giro (se quita) → 4 cartas sin condición', () => {
    // Sin porteros libres en el pool para «Portero» con solo el hueco de campo: no se puede colocar ninguno.
    const e = conLibres(['DC'], [{ tipo: 'demarcacion', demarcacion: 'POR' }]);
    const { estado, tiradas } = tirarRonda(e, CORE, S('y'));
    const t = tiradas.a!;
    expect(t.descartadas).toEqual([0]);
    expect(t.condicion).toBeNull();
    expect(t.giro).toBe(2);
    expect(t.ofertas).toHaveLength(4);
    expect(estado.restantes.comun).toEqual([]);
  });

  it('común: la condición se quita para todos; individual: solo para quien la sacó', () => {
    const condiciones: Condicion[] = [{ tipo: 'nivel', minimo: 'Crack' }, { tipo: 'demarcacion', demarcacion: 'DEF' }, { tipo: 'demarcacion', demarcacion: 'MED' }];
    const comun = tirarRonda(estadoInicial({ tipo: 'comun', formacion: '4-3-3', condiciones, participantes: ['a', 'b'] }), CORE, S('z'));
    expect(comun.estado.restantes.comun).toHaveLength(1);
    expect(comun.tiradas.a!.indice).not.toBe(comun.tiradas.b!.indice);
    const ind = tirarRonda(estadoInicial({ tipo: 'individual', formacion: '4-3-3', condiciones, participantes: ['a', 'b'] }), CORE, S('z'));
    expect(ind.estado.restantes.a).toHaveLength(2);
    expect(ind.estado.restantes.b).toHaveLength(2);
    expect(ind.estado.restantes.a).not.toContain(ind.tiradas.a!.indice);
  });

  it('las ofertas cumplen la condición y no se repiten entre participantes (FR-066)', () => {
    const condiciones: Condicion[] = [{ tipo: 'nivel', minimo: 'Crack' }];
    const { tiradas } = tirarRonda(estadoInicial({ tipo: 'individual', formacion: '4-3-3', condiciones, participantes: ['a', 'b', 'c', 'd'] }), CORE, S('w'));
    const todas = Object.values(tiradas).flatMap((t) => t.ofertas);
    expect(new Set(todas).size).toBe(16);
    for (const id of todas) expect(cumple(condiciones[0]!, porId.get(id)!)).toBe(true);
  });

  it('elección automática: la de más media que encaja; validación de la elección', () => {
    const e = estadoInicial({ tipo: 'individual', formacion: '4-3-3', condiciones: [{ tipo: 'nivel', minimo: 'Crack' }], participantes: ['a'] });
    const { estado, tiradas } = tirarRonda(e, CORE, S('v'));
    const t = tiradas.a!;
    const auto = eleccionAutomatica(estado, t, CORE);
    const medias = t.ofertas.map((id) => porId.get(id)!.media);
    expect(porId.get(auto.jugadorId)!.media).toBe(Math.max(...medias));
    expect(() => aplicarEleccion(estado, t, 999_999, auto.hueco)).toThrow(ErrorRuleta);
    expect(() => aplicarEleccion(estado, t, auto.jugadorId, 'NO-EXISTE')).toThrow(ErrorRuleta);
    const tras = aplicarEleccion(estado, t, auto.jugadorId, auto.hueco);
    expect(huecosLibres(tras, 'a')).toHaveLength(10);
    expect(() => aplicarEleccion(tras, t, auto.jugadorId, auto.hueco)).toThrow(ErrorRuleta);
  });
});
