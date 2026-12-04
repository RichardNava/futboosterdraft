/**
 * 1000 drafts de Ruleta simulados (spec 019, T074; SC-008, FR-064 a FR-068): 11 cartas, una por hueco, exactamente un
 * portero, ninguna tirada con menos de 4 cartas, ofertas de una ronda sin cartas repetidas y ninguna carta elegida dos
 * veces.
 */
import { describe, expect, it } from 'vitest';
import { FORMACIONES_IDS, formacion } from '../../src/equipo/formaciones';
import { parametrosActuales } from '../../src/parametros/index';
import { generarRuleta } from '../../src/ruleta/generar';
import { eleccionNPC } from '../../src/ruleta/npc';
import { aplicarEleccion, estadoInicial, plantillasRuleta, siguienteRonda, terminada, tirarRonda } from '../../src/ruleta/oferta';
import { derivarSemilla } from '../../src/rng/xoshiro';
import { CORE, S } from './ayudas';

const porId = new Map(CORE.map((j) => [j.id, j]));
const errores = parametrosActuales().npc.errores;
const NIVELES = ['amateur', 'intermedio', 'avanzado', 'PRO'] as const;

describe('1000 drafts de Ruleta', () => {
  it('cumplen todas las reglas', { timeout: 30_000 }, () => {
    const inicio = Date.now();
    // Se anotan los fallos y se comprueban al final: miles de `expect` en el bucle cuestan más que los drafts.
    const fallos: string[] = [];
    const comprobar = (ok: boolean, que: string) => {
      if (!ok && fallos.length < 20) fallos.push(que);
    };
    for (let n = 0; n < 1000; n++) {
      const semilla = S(`draft-${n}`);
      const tipo = n % 2 === 0 ? 'comun' : 'individual';
      const forma = FORMACIONES_IDS[n % FORMACIONES_IDS.length]!;
      const participantes = ['p0', 'p1', 'p2', 'p3'];
      let e = estadoInicial({ tipo, formacion: forma, condiciones: generarRuleta(CORE, semilla, tipo, 4), participantes });
      while (!terminada(e)) {
        const r = tirarRonda(e, CORE, semilla);
        e = r.estado;
        const ofrecidas = Object.values(r.tiradas).flatMap((t) => t.ofertas);
        comprobar(new Set(ofrecidas).size === ofrecidas.length, `${semilla} r${e.ronda}: ofertas repetidas`);
        for (const [i, p] of participantes.entries()) {
          const t = r.tiradas[p]!;
          comprobar(t.ofertas.length === 4, `${semilla} r${e.ronda} ${p}: ${t.ofertas.length} cartas`);
          const { jugadorId, hueco } = eleccionNPC(e, t, CORE, errores[NIVELES[i]!], derivarSemilla(semilla, `npc:${e.ronda}:${p}`));
          e = aplicarEleccion(e, t, jugadorId, hueco);
        }
        e = siguienteRonda(e);
      }
      const plantillas = plantillasRuleta(e);
      comprobar(new Set(Object.values(plantillas).flat()).size === 44, `${semilla}: cartas repetidas`);
      for (const p of participantes) {
        comprobar(plantillas[p]!.length === 11, `${semilla} ${p}: ${plantillas[p]!.length} cartas`);
        comprobar(plantillas[p]!.filter((id) => porId.get(id)!.demarcacion === 'POR').length === 1, `${semilla} ${p}: porteros`);
        comprobar(Object.keys(e.once[p]!).length === formacion(forma).casillas.length, `${semilla} ${p}: huecos`);
        comprobar(porId.get(e.once[p]!.POR!)?.demarcacion === 'POR', `${semilla} ${p}: hueco de portero`);
      }
    }
    expect(fallos).toEqual([]);
    expect(Date.now() - inicio).toBeLessThan(30_000);
  });
});
