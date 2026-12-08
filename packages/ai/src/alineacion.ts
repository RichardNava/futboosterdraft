/**
 * Alineación y táctica de los NPC antes de cada partido (T126).
 *
 * - amateur e intermedio: la mejor alineación entre unas formaciones básicas, a veces (despiste) otra
 *   al azar; táctica por defecto.
 * - avanzado y PRO: la mejor de las 10 formaciones y una táctica según la fuerza relativa del rival (su plantilla es
 *   visible tras el draft, FR-054a). El PRO ya no prueba candidatas con partidos simulados (spec 019, T138): costaba
 *   mucho cálculo y apenas cambiaba la elección.
 *
 * Spec 003 (FR-037): sobre la alineación elegida, cada nivel puede cometer errores de formación, alineación,
 * colocación, táctica y lanzadores, en ese orden, con la probabilidad de su nivel y el guardarraíl de
 * `esErrorAdmisible` respecto de la decisión correcta.
 */
import {
  autoAlineacion,
  derivarSemilla,
  parametrosActuales,
  Rng,
  tacticaPorDefecto,
  type Alineacion,
  type Jugador,
  type ParametrosEquilibrado,
  type Semilla,
  type Tactica,
} from '@fbd/domain';
import { errorAlineacion, errorColocacion, errorFormacion, errorLanzadores, errorTactica, esErrorAdmisible, type ContextoErrores } from './errores';
import { fuerzaAlineacion, fuerzaPlantilla } from './evaluador';
import { erroresDe, FORMACIONES_BASICAS, PERFILES, TODAS_LAS_FORMACIONES, type FamiliaError, type NivelIA } from './perfiles';
import { ajustarAlineacionPorRasgos } from './rasgos';

export interface OpcionesAlineacion {
  parametros?: ParametrosEquilibrado;
}

export const TACTICA_OFENSIVA: Tactica = {
  sistemaDefensivo: 'zona',
  alturaBloque: 'presion_alta',
  lineaAdelantada: true,
  estiloConBalon: 'combinativo',
  juegoVertical: false,
};

export const TACTICA_DEFENSIVA: Tactica = {
  sistemaDefensivo: 'zona',
  alturaBloque: 'catenaccio',
  lineaAdelantada: false,
  estiloConBalon: 'contraataque',
  juegoVertical: true,
};

/** Táctica según la diferencia de fuerza con el rival: presiona si es mejor, se repliega si es peor. */
export function tacticaSegunRival(fuerzaPropia: number, fuerzaRival: number | null): Tactica {
  if (fuerzaRival === null) return tacticaPorDefecto();
  if (fuerzaPropia > fuerzaRival + 2) return TACTICA_OFENSIVA;
  if (fuerzaRival > fuerzaPropia + 2) return TACTICA_DEFENSIVA;
  return tacticaPorDefecto();
}

/** Alineación de un NPC según su nivel: formación, once, táctica y lanzadores, con sus errores creíbles (spec 003). */
export function decidirAlineacion(
  nivel: NivelIA,
  plantilla: readonly Jugador[],
  bajas: ReadonlySet<number>,
  rivalPlantilla: readonly Jugador[] | null,
  semilla: Semilla,
  opciones: OpcionesAlineacion = {},
): Alineacion {
  return decidirAlineacionDetallada(nivel, plantilla, bajas, rivalPlantilla, semilla, opciones).alineacion;
}

/** Como `decidirAlineacion`, pero dice además qué errores se aplicaron (para la revisión de SC-010b). */
export function decidirAlineacionDetallada(
  nivel: NivelIA,
  plantilla: readonly Jugador[],
  bajas: ReadonlySet<number>,
  rivalPlantilla: readonly Jugador[] | null,
  semilla: Semilla,
  opciones: OpcionesAlineacion = {},
): { alineacion: Alineacion; errores: FamiliaError[] } {
  const p = opciones.parametros ?? parametrosActuales();
  // Los rasgos (spec 005) los tienen en cuenta todos los niveles salvo el amateur, que no se fija en ellos. Se ajustan
  // también tras los errores: uno de formación rehace la alineación desde la plantilla.
  const ajustar = (a: Alineacion) => (nivel === 'amateur' ? a : ajustarAlineacionPorRasgos(a, plantilla, bajas, p));
  const correcta = ajustar(alineacionCorrecta(nivel, plantilla, bajas, rivalPlantilla, semilla, opciones));
  const r = conErrores(nivel, correcta, plantilla, bajas, rivalPlantilla, semilla, p);
  return { ...r, alineacion: ajustar(r.alineacion) };
}

/**
 * Errores de la preparación, en el orden de T094 y con un PRNG propio. Cada uno se comprueba contra la
 * decisión correcta, así que el coste acumulado nunca supera `costeMaximo`.
 */
function conErrores(
  nivel: NivelIA,
  correcta: Alineacion,
  plantilla: readonly Jugador[],
  bajas: ReadonlySet<number>,
  rival: readonly Jugador[] | null,
  semilla: Semilla,
  p: ParametrosEquilibrado,
): { alineacion: Alineacion; errores: FamiliaError[] } {
  const perfil = erroresDe(nivel, p);
  const rng = new Rng(derivarSemilla(semilla, 'errores'));
  const ctx: ContextoErrores = { plantilla, bajas, p, costeMaximo: perfil.costeMaximo };
  const pasos: [FamiliaError, (a: Alineacion) => Alineacion | null][] = [
    ['formacion', (a) => errorFormacion(a, ctx, rng)],
    ['alineacion', (a) => errorAlineacion(a, ctx, rng)],
    ['colocacion', (a) => errorColocacion(a, ctx, rng)],
    ['tactica', (a) => errorTactica(a, ctx, rival, rng)],
    ['lanzadores', (a) => errorLanzadores(a, ctx, rng)],
  ];
  let actual = correcta;
  const errores: FamiliaError[] = [];
  for (const [familia, error] of pasos) {
    if (!rng.probabilidad(perfil.probabilidad[familia])) continue;
    const otra = error(actual);
    if (otra && esErrorAdmisible(correcta, otra, ctx)) {
      actual = otra;
      errores.push(familia);
    }
  }
  return { alineacion: actual, errores };
}

function alineacionCorrecta(
  nivel: NivelIA,
  plantilla: readonly Jugador[],
  bajas: ReadonlySet<number>,
  rivalPlantilla: readonly Jugador[] | null,
  semilla: Semilla,
  opciones: OpcionesAlineacion,
): Alineacion {
  const perfil = PERFILES[nivel];
  const p = opciones.parametros ?? parametrosActuales();
  const rng = new Rng(semilla);
  const porId = new Map(plantilla.map((j) => [j.id, j]));

  if (perfil.alcanceFormaciones === 'basicas') {
    const formaciones = rng.probabilidad(perfil.despisteFormacion) ? [rng.elegir(FORMACIONES_BASICAS)] : FORMACIONES_BASICAS;
    return autoAlineacion(plantilla, bajas, p, { formaciones });
  }

  // Avanzado y PRO: todas las formaciones, ordenadas por fuerza.
  const candidatas = TODAS_LAS_FORMACIONES.map((f) => {
    const alineacion = autoAlineacion(plantilla, bajas, p, { formaciones: [f] });
    return { alineacion, fuerza: fuerzaAlineacion(alineacion, porId, p) };
  }).sort((a, b) => b.fuerza - a.fuerza || a.alineacion.formacion.localeCompare(b.alineacion.formacion));
  const rival = rivalPlantilla?.length ? fuerzaPlantilla(rivalPlantilla, new Set(), TODAS_LAS_FORMACIONES, p) : null;
  const mejor = candidatas[0]!;
  return { ...mejor.alineacion, tactica: tacticaSegunRival(mejor.fuerza, rival?.fuerza ?? null) };
}
