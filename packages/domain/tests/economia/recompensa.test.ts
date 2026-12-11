/**
 * Recompensa por torneo (spec 019, T014, T015): la tabla del sistema 2 ajustado de recompensas.md y el puesto final de
 * cada modo (R6).
 */
import { describe, expect, it } from 'vitest';
import {
  calcularRecompensas,
  ordenFinal,
  puestoFinal,
  recompensaCampeonEstimada,
  type ParticipanteRecompensa,
  type PuestoRecompensa,
} from '../../src/economia/recompensa';
import type { TipoRivalRecompensa } from '../../src/economia/parametros';
import type { EstadoTorneo } from '../../src/torneo/torneo';
import { estadoBajasVacio } from '../../src/torneo/bajas';

/** El humano «yo» con sus rivales; los humanos rivales cobran según su puesto. */
function torneo(yo: PuestoRecompensa, rivales: { rival: TipoRivalRecompensa; puesto?: PuestoRecompensa }[]): ParticipanteRecompensa[] {
  return [
    { id: 'yo', puesto: yo, rival: 'humano', cobra: true },
    ...rivales.map((r, i) => ({ id: `r${i}`, puesto: r.puesto ?? 'participa', rival: r.rival, cobra: r.rival === 'humano' })),
  ];
}
const de = (lista: ReturnType<typeof calcularRecompensas>, id: string) => lista.find((r) => r.id === id);
const campeonSolo = (rivales: TipoRivalRecompensa[]) => de(calcularRecompensas({ participantes: torneo('campeon', rivales.map((rival) => ({ rival }))) }), 'yo')!.fragmentos;

describe('calcularRecompensas: tabla de recompensas.md (SC-005, FR-020, FR-022)', () => {
  it('liga de 4 en solitario: Fácil 11, Normal 13, Difícil 14, Extrema 19, y nunca menos de 10', () => {
    expect(campeonSolo(['amateur', 'intermedio', 'amateur'])).toBe(11);
    expect(campeonSolo(['amateur', 'intermedio', 'avanzado'])).toBe(13);
    expect(campeonSolo(['intermedio', 'avanzado', 'intermedio'])).toBe(14);
    expect(campeonSolo(['avanzado', 'pro', 'avanzado'])).toBe(18);
    expect(campeonSolo(['pro', 'avanzado', 'pro'])).toBe(20);
    expect(campeonSolo(['amateur', 'amateur', 'amateur'])).toBe(10);
  });

  it('liga de 8 en solitario todo PRO: 38', () => {
    expect(campeonSolo(Array(7).fill('pro'))).toBe(38);
  });

  it('playoff de 4 con 4 personas: 22 · 11 · 5 · 5', () => {
    const lista = calcularRecompensas({
      participantes: torneo('campeon', [
        { rival: 'humano', puesto: 'subcampeon' },
        { rival: 'humano', puesto: 'semifinal' },
        { rival: 'humano', puesto: 'semifinal' },
      ]),
    });
    expect(lista.map((r) => r.fragmentos)).toEqual([22, 11, 5, 5]);
    expect(de(lista, 'r0')!.desglose.porcentaje).toBe(50);
    expect(de(lista, 'yo')!.rivalesHumanos).toEqual(['r0', 'r1', 'r2']);
  });

  it('liga de 8 con 8 personas: 38 · 19 · 9 · 9 · 2 × 4', () => {
    const puestos: PuestoRecompensa[] = ['subcampeon', 'semifinal', 'semifinal', 'participa', 'participa', 'participa', 'participa'];
    const lista = calcularRecompensas({ participantes: torneo('campeon', puestos.map((puesto) => ({ rival: 'humano', puesto }))) });
    expect(lista.map((r) => r.fragmentos)).toEqual([38, 19, 9, 9, 2, 2, 2, 2]);
  });

  it('Duelos de 16 con 16 personas: tope de 50 · 25 · 12 · 12 · 2 × 12', () => {
    const puestos: PuestoRecompensa[] = ['subcampeon', 'semifinal', 'semifinal', ...Array<PuestoRecompensa>(12).fill('participa')];
    const lista = calcularRecompensas({ participantes: torneo('campeon', puestos.map((puesto) => ({ rival: 'humano', puesto }))) });
    expect(lista.map((r) => r.fragmentos)).toEqual([50, 25, 12, 12, ...Array(12).fill(2)]);
    expect(de(lista, 'yo')!.desglose.topeTorneo).toBe(true);
  });

  it('sin otro humano rival válido, el que no gana no cobra', () => {
    const lista = calcularRecompensas({ participantes: torneo('subcampeon', [{ rival: 'pro', puesto: 'campeon' }, { rival: 'avanzado' }, { rival: 'avanzado' }]) });
    expect(lista).toEqual([]);
  });

  it('un humano que no es válido (abandonó o sin correo) cuenta por su NPC y no cobra (FR-024)', () => {
    const lista = calcularRecompensas({
      participantes: [
        { id: 'yo', puesto: 'campeon', rival: 'humano', cobra: true },
        { id: 'fuera', puesto: 'subcampeon', rival: 'intermedio', cobra: false },
        { id: 'npc', puesto: 'participa', rival: 'amateur', cobra: false },
      ],
    });
    expect(lista).toHaveLength(1);
    expect(lista[0]!.fragmentos).toBe(11);
    expect(lista[0]!.rivalesHumanos).toEqual([]);
  });

  it('rival degradado a avanzado tras 3 torneos en 24 h (FR-025)', () => {
    const participantes = torneo('campeon', [{ rival: 'humano', puesto: 'subcampeon' }, { rival: 'amateur' }, { rival: 'amateur' }]);
    const normal = calcularRecompensas({ participantes });
    expect(de(normal, 'yo')!.fragmentos).toBe(14);
    const degradado = calcularRecompensas({ participantes, degradados: { yo: ['r0'] } });
    expect(de(degradado, 'yo')!.fragmentos).toBe(12);
    expect(de(degradado, 'yo')!.rivalesHumanos).toEqual([]);
    expect(de(degradado, 'yo')!.desglose.porRival.avanzado).toEqual({ cuantos: 1, valor: 2 });
    // El otro sí cuenta a «yo» como humano: cobra su 50 % de 14.
    expect(de(degradado, 'r0')!.fragmentos).toBe(7);
  });

  it('desglose: base, cada tipo de rival y redondeo hacia abajo (SC-006)', () => {
    const lista = calcularRecompensas({ participantes: torneo('semifinal', [{ rival: 'humano', puesto: 'campeon' }, { rival: 'intermedio' }, { rival: 'pro' }]) });
    const r = de(lista, 'yo')!;
    expect(r.desglose.base).toBe(10);
    expect(r.desglose.porRival.humano).toEqual({ cuantos: 1, valor: 4 });
    expect(r.desglose.porRival.intermedio).toEqual({ cuantos: 1, valor: 1 });
    expect(r.desglose.porRival.pro).toEqual({ cuantos: 1, valor: 4 });
    // 25 % de 19 = 4,75 → 4.
    expect(r.fragmentos).toBe(4);
  });

  it('recompensa estimada del campeón para la lista pública (FR-002)', () => {
    expect(recompensaCampeonEstimada({ humanos: 1, npc: [], libres: 3 }, 'normal')).toBe(13);
    expect(recompensaCampeonEstimada({ humanos: 4, npc: [], libres: 0 }, 'facil')).toBe(22);
    expect(recompensaCampeonEstimada({ humanos: 2, npc: ['PRO'], libres: 1 }, 'extrema')).toBe(21);
    expect(recompensaCampeonEstimada({ humanos: 16, npc: [], libres: 0 }, 'normal')).toBe(50);
  });
});

const base = { mesas: [], semilla: 's', bajas: estadoBajasVacio(), aportaciones: [] };

describe('puestoFinal y ordenFinal (T015, R6)', () => {
  it('liga: por la clasificación con sus desempates', () => {
    const t = {
      ...base,
      modo: 'liga',
      participantes: ['a', 'b', 'c', 'd', 'e'],
      fase: 'liga',
      cuadro: null,
      campeon: 'c',
      jornadas: [{ numero: 1, tipo: 'liga', cruces: [], estado: 'cerrada' }],
      resultados: [
        { jornada: 1, local: 'c', visitante: 'a', golesLocal: 3, golesVisitante: 0 },
        { jornada: 1, local: 'b', visitante: 'd', golesLocal: 2, golesVisitante: 0 },
        { jornada: 1, local: 'a', visitante: 'e', golesLocal: 1, golesVisitante: 0 },
      ],
    } as unknown as EstadoTorneo;
    // c, b y a con 3 puntos (diferencia +3, +2, −2); e y d con 0 (−1, −2).
    expect(ordenFinal(t)).toEqual([['c'], ['b'], ['a'], ['e'], ['d']]);
    const p = puestoFinal(t);
    expect(p.get('c')).toBe('campeon');
    expect(p.get('b')).toBe('subcampeon');
    expect(p.get('a')).toBe('semifinal');
    expect([...p.values()].filter((x) => x === 'semifinal')).toHaveLength(2);
    expect([...p.values()].filter((x) => x === 'participa')).toHaveLength(1);
  });

  it('playoff, Duelos y Ruleta: por la ronda en que cayó; primero el que cayó ante el campeón', () => {
    for (const modo of ['playoff', 'duelos', 'ruleta']) {
      const t = {
        ...base,
        modo,
        participantes: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
        fase: 'eliminatoria',
        jornadas: [],
        resultados: [],
        campeon: 'a',
        cuadro: {
          rondas: [
            {
              tipo: 'cuartos',
              cruces: [
                { local: 'a', visitante: 'b', ganador: 'a' },
                { local: 'c', visitante: 'd', ganador: 'c' },
                { local: 'e', visitante: 'f', ganador: 'e' },
                { local: 'g', visitante: 'h', ganador: 'g' },
              ],
            },
            {
              tipo: 'semifinal',
              cruces: [
                { local: 'c', visitante: 'a', ganador: 'a' },
                { local: 'e', visitante: 'g', ganador: 'g' },
              ],
            },
            { tipo: 'final', cruces: [{ local: 'g', visitante: 'a', ganador: 'a' }] },
          ],
        },
      } as unknown as EstadoTorneo;
      expect(ordenFinal(t)).toEqual([['a'], ['g'], ['c', 'e'], ['b', 'h', 'd', 'f']]);
      const p = puestoFinal(t);
      expect(Object.fromEntries(p)).toEqual({ a: 'campeon', g: 'subcampeon', c: 'semifinal', e: 'semifinal', b: 'participa', d: 'participa', f: 'participa', h: 'participa' });
    }
  });

  it('mixto: la fase final manda y la liga ordena a los demás', () => {
    const t = {
      ...base,
      modo: 'mixto',
      participantes: ['a', 'b', 'c', 'd', 'e', 'f'],
      fase: 'eliminatoria',
      jornadas: [{ numero: 1, tipo: 'liga', cruces: [], estado: 'cerrada' }],
      resultados: [
        { jornada: 1, local: 'e', visitante: 'f', golesLocal: 1, golesVisitante: 0 },
        { jornada: 1, local: 'a', visitante: 'b', golesLocal: 0, golesVisitante: 0 },
        { jornada: 1, local: 'c', visitante: 'd', golesLocal: 0, golesVisitante: 0 },
      ],
      campeon: 'd',
      cuadro: {
        rondas: [
          {
            tipo: 'semifinal',
            cruces: [
              { local: 'a', visitante: 'd', ganador: 'd' },
              { local: 'b', visitante: 'c', ganador: 'b' },
            ],
          },
          { tipo: 'final', cruces: [{ local: 'd', visitante: 'b', ganador: 'd' }] },
        ],
      },
    } as unknown as EstadoTorneo;
    const orden = ordenFinal(t);
    expect(orden.slice(0, 3)).toEqual([['d'], ['b'], ['a', 'c']]);
    expect(orden.slice(3)).toEqual([['e'], ['f']]);
    expect(puestoFinal(t).get('e')).toBe('participa');
    expect(puestoFinal(t).get('a')).toBe('semifinal');
  });
});
