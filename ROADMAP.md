# Roadmap de Fútboosterdraft

**Estado**: propuesta, pendiente de aprobación · **Fecha**: 2026-10-29 (actualizado el 2026-12-01) · **Constitución**: 1.6.0

Este documento es la *spec de specs* del proyecto: agrupa las especificaciones de `specs/` en iniciativas de
producto, fija su orden y dice cuándo se da por cerrada cada una. No sustituye a las specs: cada iniciativa remite
a la suya, y las que aún no tienen spec DEBEN tenerla antes de implementarse (constitución, Principio X y
"Decisiones aún pendientes").

## Cómo leerlo

- **Identificadores**: `INI-NN`. Son estables: no se renumeran ni se reutilizan. Una iniciativa descartada se queda
  con su id y el estado *Descartada*.
- **Prioridad**: **P0** bloquea la beta abierta · **P1** necesaria para la beta · **P2** después de la beta ·
  **P3** exploratoria.
- **Estado** (se decide por la evidencia de los checklists de validación, no por que exista la spec):

  | Estado | Significado |
  |---|---|
  | **Implementada** | Código en `main` y todos sus criterios de éxito comprobados y registrados. |
  | **Implementada, sin validar** | Código en `main` y pruebas automáticas en verde, pero faltan comprobaciones con personas, en un entorno real o manuales. |
  | **Parcial** | Parte del alcance o de los criterios de éxito no se cumple todavía. |
  | **Pendiente** | Aprobada como necesidad, sin implementar. Puede tener spec o no. |
  | **Idea** | Mencionada en specs o en la constitución como futuro; no aprobada como requisito. |

- **Hecha** significa que se cumplen todos sus criterios de cierre. Al cerrar una iniciativa se actualiza su fila
  y, si procede, la constitución ("Decisiones resueltas").

## Resumen

| Id | Iniciativa | Specs | Prioridad | Estado | Depende de |
|---|---|---|---|---|---|
| [INI-01](#ini-01-ciclo-central-del-juego) | Ciclo central del juego | 001, 002, 003 | P0 | Implementada, sin validar | — |
| [INI-02](#ini-02-experiencia-de-juego-y-ritmo) | Experiencia de juego y ritmo | 002, 003 | P1 | Implementada, sin validar | INI-01 |
| [INI-03](#ini-03-identidad-visual-y-accesibilidad) | Identidad visual y accesibilidad | 004 | P1 | Implementada, sin validar | INI-02 |
| [INI-04](#ini-04-virtudes-defectos-y-modo-duelo) | Virtudes, defectos y modo Duelo | 005 | P1 | Implementada, sin validar | INI-01 |
| [INI-05](#ini-05-calibración-del-motor-y-de-los-npc) | Calibración del motor y de los NPC | 003, 005, 014, 015 | P0 | Hecho | INI-04 |
| [INI-06](#ini-06-rendimiento-del-motor) | Rendimiento del motor (se resuelve en INI-16) | 001, 002, 018 | P1 | Hecho | INI-05 |
| [INI-07](#ini-07-carga-y-escalabilidad-de-la-beta) | Carga y escalabilidad de la beta | 001, 002, 003, 009, 010 | P0 | Parcial | INI-06, INI-16 |
| [INI-08](#ini-08-colecciones-fragmentos-y-tienda) | Colecciones, fragmentos y tienda | 006 | P1 | Hecho | INI-01 |
| [INI-09](#ini-09-gobernanza-y-documentación-al-día) | Gobernanza y documentación al día | — | P0 | Hecho | — |
| [INI-10](#ini-10-preparación-para-producción) | Preparación para producción | sin spec | P0 | Pendiente | INI-07, INI-09, INI-17 |
| [INI-11](#ini-11-catálogo-de-cartas-definitivo) | Catálogo de cartas definitivo | 008 (fase 0.1), 011, 016, 019 | P1 | Hecho | INI-08, INI-05 |
| [INI-12](#ini-12-pagos-reales) | Pagos reales | sin spec | P0 | Pendiente | INI-10 |
| [INI-13](#ini-13-modos-de-juego-adicionales) | Modos de juego adicionales: Modo Ruleta | 019 | P2 | Hecho | INI-05, INI-09 |
| [INI-14](#ini-14-cosméticos-y-versiones-premium) | Cosméticos y versiones premium de cartas | 011 | P2 | Implementada | INI-08 |
| [INI-15](#ini-15-retoques-visuales-y-sonoros) | Retoques visuales y sonoros | 007, 012, 013 | P1 | Hecho | INI-03, INI-04, INI-08 |
| [INI-16](#ini-16-rework-del-motor-fatiga-tácticas-y-rendimiento) | Rework del motor: fatiga, tácticas y rendimiento | 018 | P0 | Hecho | INI-05 |
| [INI-17](#ini-17-auditoría-de-seguridad-y-roles) | Auditoría de seguridad y roles (RBAC) | 017 | P0 | Hecho | — |
| [INI-18](#ini-18-multijugador-emparejamiento-y-recompensas) | Multijugador: emparejamiento y recompensas | 019 | P2 | Hecho | INI-07, INI-17 |
| [INI-19](#ini-19-cosméticos-de-carta-y-de-campo) | Cosméticos de carta y de campo: dorsos, marcos y césped | 019 | P2 | Hecho | INI-14 |
| [INI-20](#ini-20-decisiones-de-juego-y-draft-de-los-npc) | Decisiones de juego y draft de los NPC | sin spec | P1 | Pendiente | INI-16 |

Los ids siguen el orden en que se registran, no el de prioridad: INI-15 se añadió al aparecer la spec 007.

## Dependencias

```mermaid
graph LR
  INI01[INI-01 Ciclo central] --> INI02[INI-02 UX y ritmo] --> INI03[INI-03 Identidad visual]
  INI01 --> INI04[INI-04 Virtudes y defectos] --> INI05[INI-05 Calibración]
  INI05 --> INI06[INI-06 Rendimiento] --> INI07[INI-07 Carga beta]
  INI01 --> INI08[INI-08 Colecciones y tienda]
  INI07 --> INI10[INI-10 Producción]
  INI09[INI-09 Gobernanza] --> INI10
  INI08 --> INI11[INI-11 Catálogo definitivo]
  INI05 --> INI11
  INI10 --> INI12[INI-12 Pagos reales]
  INI08 --> INI14[INI-14 Cosméticos y premium]
  INI14 --> INI12
  INI05 --> INI13[INI-13 Modos adicionales]
  INI09 --> INI13
  INI03 --> INI15[INI-15 Retoques visuales y sonoros]
  INI04 --> INI15
  INI08 --> INI15
  INI05 --> INI16[INI-16 Rework del motor] --> INI07
  INI06 -.se resuelve en.-> INI16
  INI17[INI-17 Seguridad y roles] --> INI10
  INI07 --> INI18[INI-18 Multijugador]
  INI17 --> INI18
  INI14 --> INI19[INI-19 Cosméticos de carta y campo]
  INI16 --> INI20[INI-20 Decisiones de juego y draft]
```

**Camino crítico a la beta**: INI-16 → INI-07 → INI-10 → INI-12. INI-17, que también bloqueaba INI-10, está hecha (2026-12-03). La beta
no se abre al público hasta cerrar INI-12 ([spec 017](specs/017-auditoria-seguridad-roles/spec.md), D-1). INI-05 e INI-09 están hechas; la carga de INI-07 ya no la limita el
motor (spec 009), sino la apertura de partidos y la entrega de sobres ([spec 010](specs/010-latencia-apertura-sobres/spec.md),
implementada, sin validar en tres máquinas). INI-16 está hecha (2026-11-30): con 100 partidas en un equipo de 8 núcleos
la CPU ya no se satura (~81 %) y la espera pasa a la base de datos ([informe](specs/018-rework-motor/informe-9.0.0.md)).

---

## INI-01 Ciclo central del juego

- **Objetivo**: validar el ciclo draft → preparación → partido → torneo (constitución, Principio X).
- **Alcance**: draft de 3 sobres de 8 cartas con selección simultánea y circulación I-D-I; plantilla de 24;
  formación, once, posiciones y táctica; partido en simulación rápida y 2D con un único motor; torneos liga,
  playoff y mixto (asíncronos desde 002/FR-030); NPC de cuatro niveles; invitados y cuentas.
- **Specs**: [001](specs/001-draft-manager-mvp/spec.md) (US1–US6), [002](specs/002-mejoras-mvp/spec.md) US11
  (torneos asíncronos), [003](specs/003-mejoras-ux-simulacion/spec.md) US3 (modo de simulación por partido).
- **Prioridad / estado**: P0 · **Implementada, sin validar**.
- **Evidencia**: [001/checklists/validacion.md](specs/001-draft-manager-mvp/checklists/validacion.md): lint, typecheck,
  unitarias, integración, equivalencia rápida/2D (SC-008) y e2e en verde. Sin cerrar:
  - 001/SC-003: 5 personas nuevas completan draft y alineación en < 30 min sin ayuda.
  - Correo real de avisos con un proveedor SMTP (solo probado con Mailpit).
  - Reproducción 2D a 60 fps en un portátil medio con el navegador visible (002/FR-025b).
  - ~~T144 sin marcar~~: marcada el 2026-11-20 por decisión de la persona responsable; los tres puntos anteriores
    siguen abiertos como criterios de cierre 1 a 3.
  - 001/SC-017 (carga) se trata en INI-07.
  - **2026-11-20**: el remitente de los correos es configurable (`SMTP_FROM`; antes era fijo en
    `@futboosterdraft.local`, que un proveedor real rechaza) y la guía para cerrar los tres puntos (fragmento de consola
    para medir los fps, pasos del correo y protocolo de la sesión SC-003) está en
    [001/validacion.md](specs/001-draft-manager-mvp/checklists/validacion.md#cómo-cerrar-los-puntos-pendientes-ini-01).
- **Criterios de cierre**:
  1. 001/SC-003 medido con al menos 5 personas y registrado en `validacion.md`.
  2. Aviso de correo recibido en un buzón externo real.
  3. 60 fps (nunca < 30) medidos en un portátil medio.
  4. ~~T144 marcada~~ (2026-11-20).

## INI-02 Experiencia de juego y ritmo

- **Objetivo**: que jugar sea fluido: sin esperas, navegación clara, partido 2D creíble y preparación del equipo cómoda.
- **Alcance**: cartas legibles, botón «Siguiente», 2D fluida, penalizaciones de posición, «Finalizar partido»,
  barra de navegación, colocación libre, dorsales, goleadores, apertura de sobres (002 US1–US10); campo único de
  preparación, botones principales, gestión en el descanso, pantalla de resultado, campeón/eliminado, nombre y
  equipación, dificultad de partida Fácil/Normal/Difícil/Extrema (003 US2, US4–US8, US10, US11, FR-038a).
- **Specs**: [002](specs/002-mejoras-mvp/spec.md), [003](specs/003-mejoras-ux-simulacion/spec.md).
- **Prioridad / estado**: P1 · **Implementada, sin validar**.
- **Evidencia**: hallazgos H1–H14 de la prueba con personas de la 003 corregidos y cubiertos por e2e
  ([003/checklists/validacion.md](specs/003-mejoras-ux-simulacion/checklists/validacion.md)). Sin cerrar:
  - 002: SC-001 (cartas con 5 personas), SC-009 (comparativa con la versión anterior), SC-007a (revisión visual de
    3 partidos a x2), FR-025b (60 fps) — [002/checklists/validacion.md](specs/002-mejoras-mvp/checklists/validacion.md); T159 abierta.
  - 003: SC-008, SC-011, SC-012, SC-013, SC-014, SC-016 y SC-019 pendientes de repetir tras los hallazgos; T133 abierta.
- **Criterios de cierre**:
  1. Los criterios con personas de 002 y 003 listados arriba medidos y registrados.
  2. T159 (002) y T133 (003) marcadas.
  3. Ningún hallazgo crítico abierto en la segunda ronda con personas.

## INI-03 Identidad visual y accesibilidad

- **Objetivo**: una identidad visual coherente, saber siempre qué hacer después y uso cómodo en móvil y con
  tecnologías de apoyo.
- **Alcance**: 004 US1–US5; guía [docs/diseno/DESIGN.md](docs/diseno/DESIGN.md).
- **Specs**: [004](specs/004-mejoras-visuales-diseno/spec.md).
- **Prioridad / estado**: P1 · **Implementada, sin validar**.
- **Evidencia**: lint de tokens, unitarias, 22 e2e de diseño (en CI) e integración en verde; tipografías dentro de
  presupuesto (SC-009). Sin cerrar:
  - ~~T074: recorrer [checklists/visual.md](specs/004-mejoras-visuales-diseno/checklists/visual.md) a 1366 × 768 y 360 × 640~~:
    hecho el 2026-11-20 con capturas del inventario; tres fallos corregidos (bandeja de avisos y marcador de la 2D a 360 px,
    nombres cortados en el borde del campo 2D) y cinco observaciones de diseño anotadas en la lista.
  - T076: SC-003 (prueba de cinco segundos, 10 personas), SC-004 y SC-010 (5 personas); las tablas de
    [004/checklists/validacion.md](specs/004-mejoras-visuales-diseno/checklists/validacion.md) están vacías.
- **Criterios de cierre**: ~~T074~~ (hecha) y T076 hechas, con las tablas de `validacion.md` rellenas y SC-003, SC-004 y SC-010 cumplidos.
- **Nota**: conviene hacer la sesión con personas de INI-01, INI-02, INI-03 e INI-08 a la vez (ver "Decisiones").

## INI-04 Virtudes, defectos y modo Duelo

- **Objetivo**: rasgos positivos y negativos con efecto medible en el partido y un modo de torneo nuevo.
- **Alcance**: 005 US1–US6: «virtudes» en todo el juego, 15 defectos, modo «Duelo de jugadores», penaltis,
  lesiones y tarjetas creíbles, cuatro virtudes nuevas y [docs/juego/virtudes-y-defectos.md](docs/juego/virtudes-y-defectos.md).
- **Specs**: [005](specs/005-virtudes-defectos/spec.md).
- **Prioridad / estado**: P1 · **Implementada, sin validar**. Las 123 tareas están marcadas, pero no toda la
  validación pasa.
- **Evidencia**: [005/checklists/validacion.md](specs/005-virtudes-defectos/checklists/validacion.md): unitarias,
  equivalencia, integración, SC-004, SC-005, SC-010 y SC-011 en verde con n = 1.000. Sin cerrar:
  - 005/FR-051 en virtudes y defectos: cumplido en INI-05 (2026-11-01) con la comprobación por pares y el criterio
    nuevo 005/SC-013 (los stats pesan más que cualquier virtud).
  - Constitución 1.2.0 (vocabulario «virtudes y defectos», modo Duelo): aplicada en INI-09 (2026-11-02).
- **Criterios de cierre**: ~~FR-051 cumplido en virtudes y defectos~~ (cerrado por INI-05) y ~~constitución 1.2.0
  aplicada~~ (cerrado por INI-09). Queda la validación con personas.

## INI-05 Calibración del motor y de los NPC

- **Objetivo**: que el motor 3.0.0 cumpla todos los criterios estadísticos de las specs 001 a 005, de modo que la
  estrategia sea determinante (Principios I y IV) y el CI no necesite excepciones.
- **Alcance**: parámetros de `packages/domain/src/parametros/v3.json`; criterios estadísticos mal planteados;
  comprobaciones que no se pueden medir con el tamaño de muestra actual.
- **Specs**: [003](specs/003-mejoras-ux-simulacion/spec.md) (T033, T034; [calibracion-motor.md](specs/003-mejoras-ux-simulacion/checklists/calibracion-motor.md),
  [calibracion-npc.md](specs/003-mejoras-ux-simulacion/checklists/calibracion-npc.md)), [005](specs/005-virtudes-defectos/spec.md) (FR-051, research R2).
- **Prioridad / estado**: P0 · **Hecho** (2026-11-21): hecho el 2026-11-01 (parámetros 5.0.0); reabierta por
  el motor 7.0.0 y cerrada de nuevo en las estadísticas con la 8.0.0 (spec 015: `pnpm balance --n 1000` 76 de 76 y el
  CI sin `--pendientes` desde el 2026-11-16). ~~Faltan los recorridos a mano de los quickstart de la 014 y la 015~~:
  hechos el 2026-11-21 ([docs/recorrido-manual.md](docs/recorrido-manual.md)).
- **Spec 014 (implementada el 2026-11-13, validada el 2026-11-21)**: [spec](specs/014-mejoras-motor-navegacion-refactor/spec.md).
  Motor 7.0.0: el balón solo se mueve cuando alguien lo juega, fuera de juego y mano a mano por posición (sin
  sorteos), sin ida y vuelta, energía visible en la gestión y más peso de las estadísticas. Navegación sin pestañeo
  (caché de navegación con loaders). Refactorización: knip y jscpd a 0, JSDoc en todo lo exportado
  ([refactorizacion.md](specs/014-mejoras-motor-navegacion-refactor/refactorizacion.md)). `pnpm balance --n 1000`
  pasa 58 de 67 ([informe-7.0.0.md](specs/014-mejoras-motor-navegacion-refactor/informe-7.0.0.md)): fallan 014/SC-008
  (pase, remate y físico), 002/SC-008, 003/SC-005, 003/SC-007 (Matador), 005/SC-004 Mal defensor y 005/SC-011
  (lesiones), así que el CI del balance fallaba. ~~Pendiente: decidir sobre esos criterios~~: resuelto en la spec 015
  con las decisiones del 2026-11-14 al 2026-11-17 (su sección «Clarifications»). Pase, remate y físico se miden con las
  curvas de cada duelo (FR-002, FR-024); velocidad, con +8 %; 002/SC-008, en formaciones con 3 o más medios; Matador,
  en sus goles en el mano a mano; Mal defensor, también en el quite. Con la 8.0.0 pasan las nueve (76 de 76,
  [informe-8.0.0.md](specs/015-peso-individual-estadisticas/informe-8.0.0.md)). ~~El recorrido a mano del
  [quickstart](specs/014-mejoras-motor-navegacion-refactor/quickstart.md)~~, hecho el 2026-11-21.
- **Spec 015 (implementada el 2026-11-17, validada el 2026-11-21)**: [spec](specs/015-peso-individual-estadisticas/spec.md).
  Motor 8.0.0 (la 7.0.0 se sigue simulando igual): una curva por duelo, quite por demarcación, el regateador lo intenta
  más, Cabeceador en cualquier jugador de campo, desmarque contra marcaje, técnica contra presión y liderazgo del
  defensa y del portero, más los añadidos (buscar a la estrella, Juego por las bandas, subida al área, segunda línea y
  balones fuera). Tras las decisiones del 2026-11-17 (portero relativo a 70, la línea medida en 20 escenarios con una
  escala por liderazgo, contraataques 1,5 con la táctica Contraataque obligada a +30 %, velocidad +8 %),
  `pnpm balance --n 1000` pasa 76 de 76 ([informe-8.0.0.md](specs/015-peso-individual-estadisticas/informe-8.0.0.md))
  y la 8.0.0 tarda un 5–6 % más que la 7.0.0. ~~Pendiente: el recorrido a mano del
  [quickstart](specs/015-peso-individual-estadisticas/quickstart.md) (paso 5, en la aplicación)~~ (hecho el 2026-11-21).
- **Para la próxima versión del motor (pedido el 2026-11-19, en la revisión de la spec 016)**: nueva curva de fatiga.
  Primera parte: desde el minuto 30, −1 % de energía por minuto hasta un suelo de 85 %; en el descanso, +10 %; segunda
  parte: desde el minuto 55 (hoy 65), −1 % por minuto. Las virtudes y defectos (Incansable, Motivador, Fatigado) y las
  tácticas (presión alta, marcaje individual) la siguen modulando. Es un modelo nuevo (suelo por parte y recuperación en
  el descanso), no un cambio de umbral: pide versión de parámetros, pruebas de equivalencia y `pnpm balance`.
- **Evidencia**:
  - NPC: 003/SC-010, SC-010a y SC-010b cumplidos en la ronda 4. **Hecho.**
  - Motor: ronda 14 de [calibracion-motor.md](specs/003-mejoras-ux-simulacion/checklists/calibracion-motor.md), estado
    **cerrada**. `pnpm balance --n 1000 --serie todas` pasa 49 de 49 con las semillas 1 y 2. El CI ejecuta `--n 1000` sin
    `--pendientes`. T033, T034 y T036 marcadas.
  - Decisiones: 003/SC-001c relativo al pool (spec 003), FR-051 por pares y 005/SC-013 (spec 005), 002/SC-007a con 9
    centros y 2 contraataques (spec 002).
  - *Histórico (antes de INI-05):*
    - Motor: calibración marcada como **abierta**. El CI pasa a `--pendientes` siete comprobaciones
      ([ci.yml](.github/workflows/ci.yml)): 002/SC-007a, 002/SC-008, 003/SC-009, SC-006a, 003/SC-006, 005/SC-011 y
      005/FR-051. Además falla 003/SC-001c (goles por torneo Core), cuyo criterio no es alcanzable con 28 partidos por torneo.
    - T036 (regenerar escenarios de `tools/fixtures`) está resuelta por el commit `29bf61e` y sus 12 pruebas pasan
      (comprobado el 2026-10-28), pero sigue sin marcar.
- **Criterios de cierre**:
  1. Decisión registrada sobre los criterios no medibles (003/SC-001c, regate de 003/SC-006): reformularlos en su
     spec o aceptar el fallo documentado.
  2. `pnpm balance --n 1000 --serie todas` pasa todas las comprobaciones vigentes con dos semillas.
  3. La lista `--pendientes` de `ci.yml` queda vacía.
  4. T033, T034 y T036 marcadas y `calibracion-motor.md` con estado **cerrada**.

## INI-06 Rendimiento del motor

- **Objetivo**: que el motor cumpla [018/FR-039](specs/018-rework-motor/spec.md) (≤ 69 ms por partido sin fotogramas,
  ≤ 80 ms con fotogramas y ≤ 69 ms con métricas y con `resolverResto`, en el CI con Node 22) para sostener torneos con
  muchos NPC. Sustituye desde el 2026-11-26 al objetivo de 25 / 40 ms de este roadmap y a los 120 ms de 002/FR-028a.
- **Alcance**: optimización de `packages/engine` sin cambiar resultados (la equivalencia y las semillas deben seguir idénticas).
- **Specs**: [002](specs/002-mejoras-mvp/spec.md) FR-028a, T086; [018](specs/018-rework-motor/spec.md) FR-039 a FR-045.
- **Prioridad / estado**: P1 · **Hecho** (2026-11-27). Medido: 82,9 ms (002), 103 ms (004) y 107 ms (005) sin fotogramas. El
  umbral bloqueante del CI se subió a 120 ms (commit `e850c11`) para que no falle, lo que no cumple el requisito.
  Con la 9.0.0 y los objetivos cada 8 ticks, 80,7 ms en el CI antes de optimizar (018/T055). Tras optimizar sin cambiar
  la huella (018/T066 a T068), 53–54 ms en local con ids como los del catálogo y los máximos de FR-039 ya bloquean.
  En el CI (018/T069, 2026-11-27): 43,2 ms sin fotogramas, 49,0 con `resolverResto`, 37,6 con métricas y 45,7 con
  fotogramas; los cuatro criterios de cierre se cumplen.
- **Dependencia**: tras INI-05, porque calibrar cambia el coste por partido y optimizar antes obliga a medir dos veces.
- **2026-11-21**: el trabajo de esta iniciativa se hace dentro de la spec de [INI-16](#ini-16-rework-del-motor-fatiga-tácticas-y-rendimiento)
  (una sola spec para todos los cambios del motor). Sus criterios de cierre no cambian y se comprueban allí.
- **Criterios de cierre**:
  1. ~~`pnpm --filter @fbd/engine bench` ≤ 25 / 40 ms en la máquina de referencia, o FR-028a revisado en su spec con
     un objetivo justificado~~: revisado por 018/FR-039 (60 / 80 ms en el CI con Node 22).
  2. `umbral-motor` del job `rendimiento-motor` del CI con los máximos de 018/FR-039, bloqueante.
  3. `pnpm test:equivalence` en verde sin cambios en los resultados.
  4. T086 marcada.

## INI-07 Carga y escalabilidad de la beta

- **Objetivo**: demostrar 001/SC-017: 100 partidas simultáneas con los tiempos de respuesta del MVP.
- **Alcance**: rehacer `tools/load/beta-100.js` con el protocolo actual (un VU por humano) y medir en un entorno
  parecido al de producción.
- **Specs**: [001](specs/001-draft-manager-mvp/spec.md) SC-017 y SC-009; [002](specs/002-mejoras-mvp/tasks.md) T153;
  [003](specs/003-mejoras-ux-simulacion/tasks.md) T128; [009](specs/009-simulacion-hilos-trabajo/spec.md) (simulación
  en hilos de trabajo; T036 aplazada hasta tener tres máquinas); [010](specs/010-latencia-apertura-sobres/spec.md)
  (latencia de apertura de partidos y de entrega de sobres; implementada, sin validar: T036 aplazada hasta tener tres
  máquinas).
- **Prioridad / estado**: P0 · **Parcial**. En la 001 no se cumplió (entrega del sobre p95 1,99 s frente a < 1 s,
  «Seguir» → final p95 6,2 s frente a < 3 s). Desde la 002 el guion no se ha vuelto a ejecutar con el protocolo
  nuevo, y su resultado de la 002 apunta a un fallo del guion, no del servidor. **2026-10-31**: guion rehecho con un
  VU por humano (T153 y T128 marcadas, criterio 1 cumplido). En la prueba de humo (2 partidas, una máquina) todo
  cumple salvo `apertura_ms` (p95 11,1 s frente a < 3 s): abrir partidos entre humanos a la vez se encola en la
  partida. **2026-11-01**: la causa era esperar el SMTP de los avisos dentro de la partida (arreglado). Con 10
  partidas `apertura_ms` queda en p95 8,7 s: el motor (150–400 ms por partido entre humanos) corre en el hilo
  principal. Ver [003/validacion.md](specs/003-mejoras-ux-simulacion/checklists/validacion.md). **2026-11-02**: con
  la simulación en hilos de trabajo ([009](specs/009-simulacion-hilos-trabajo/spec.md)), 100 partidas (730 humanos,
  todos abren a la vez) en dos máquinas por Wi-Fi: las 100 terminan, 0 errores y ninguna apertura cortada (antes el
  22 %); `final_ms` p95 1,06 s y `jornada_npc_ms` p95 3,41 s cumplen, pero `entrega_sobre_ms` (p95 2,39 s) y
  `apertura_ms` (p95 42 s) no. Las colas de cálculo se quedan vacías: el límite ya no es el motor sino el hilo
  principal y la cola de cada partida. Sin cumplir aún el criterio 2: faltan tres máquinas y red por cable.
  **2026-11-03** ([spec 010](specs/010-latencia-apertura-sobres/spec.md), entorno de referencia: servidor, PostgreSQL
  y k6 en un mismo equipo de 8 núcleos, por cable, sin Docker Desktop; ver
  [diagnostico.md](specs/010-latencia-apertura-sobres/diagnostico.md)): aperturas de una partida resueltas en grupo
  (US2), cierre de turno del draft en una transacción (US3) y consultas del grupo de aperturas de 115 a 39. Con 10
  partidas se cumplen todos los umbrales (`apertura_ms` p95 de 2,93 s a 1,87 s; `entrega_sobre_ms` p95 163 ms). Con
  100 partidas las 100 terminan, sin bloqueos ni errores de WebSocket, pero `apertura_ms` (p95 de 27,17 s a 14,43 s;
  15,93 s al repetir), `entrega_sobre_ms` (p95 de 1,56 s a 1,67 s; 1,49 s al repetir) y `final_ms` (p95 de 1,01 s a
  3,63 s; 3,44 s al repetir) no cumplen, y `jornada_npc_ms` cumple pero empeora (p95 de 2,7 s a 5,1 s). Durante esa prueba el equipo está al 94 % de CPU de media y `node` usa 5,6 núcleos:
  el límite ya no es la base de datos sino el coste de simular los partidos. Sigue sin cumplir el criterio 2; la
  medición en tres máquinas (010/T036) queda aplazada.
- **Trabajo futuro**: abaratar la simulación del motor sin perder experiencia de juego. Motivo: con 100 partidas en un
  equipo de 8 núcleos la CPU está saturada (94 % de media, `node` 5,6 núcleos) y la apertura sigue en ~15 s de p95
  ([010/diagnostico.md](specs/010-latencia-apertura-sobres/diagnostico.md), «Uso de CPU con 100 partidas»). Requiere
  spec propia y se relaciona con [INI-06](#ini-06-rendimiento-del-motor); los resultados deben seguir idénticos
  (`pnpm test:equivalence`) o, si cambian, justificarse con calibración (INI-05). **2026-11-21**: ese trabajo pasa a
  [INI-16](#ini-16-rework-del-motor-fatiga-tácticas-y-rendimiento); la medición en tres máquinas sigue aquí y se
  hace después de INI-16 para no medir dos veces. **2026-11-26**: la spec 018 repite la carga de 100 partidas con
  el motor 9.0.0 ya optimizado (018/T084, FR-052) frente a la referencia del 94 % de CPU y ~15 s de apertura.
  **2026-11-30**: hecha ([informe](specs/018-rework-motor/informe-9.0.0.md)). CPU 82,1 % y 80,2 %, apertura p95 13,67 y
  12,96 s, 0 errores: no empeoran. La espera pasa del cálculo a la base de datos (fase bd, mediana de ~2 a ~8 s) y
  apertura y entrega siguen sin cumplir sus umbrales. Sigue **Parcial**: falta la medida en tres máquinas.
  **2026-12-11**: pendiente de la 019 ([carga-independiente.md](specs/019-pre-despliegue-fase-1/carga-independiente.md)):
  la p95 de `jornada_npc_ms` (12,9 s) y la de `entrega_sobre_ms` (~1 s) en la modalidad independiente. Pasan a la
  spec 020 (abaratar los partidos NPC contra NPC: el partido y sus dos alineaciones), por escribir, y a la medida en
  tres máquinas (009/T036; máquinas en [tools/load/README.md](tools/load/README.md)).
- **Criterios de cierre**:
  1. Guion actualizado al protocolo vigente (T153 y T128 marcadas; son la misma tarea).
  2. 001/SC-017 cumplido, con servidor, base de datos y generador de carga en máquinas separadas, y resultado registrado.
  3. 0 errores de WebSocket atribuibles al servidor.

## INI-08 Colecciones, fragmentos y tienda

- **Objetivo**: la estructura de colecciones y el esqueleto de la monetización, respetando que todos juegan con las
  mismas reglas de draft (Principio VII).
- **Alcance**: 006 US1–US7: colección propia y activa con su mínimo, fragmentos (torneos ganados y desfragmentar),
  tienda de sobres, colecciones y fragmentos con **pago simulado**, cartas con bandera e imagen de fondo.
- **Specs**: [006](specs/006-preparacion-bd-cartas/spec.md).
- **Prioridad / estado**: P1 · **Hecho** (2026-11-21). [validacion.md](specs/006-preparacion-bd-cartas/checklists/validacion.md)
  con las pruebas automáticas (SC-007 incluido) y los escenarios A–O. Lo que piden una persona (SC-009, SC-010 y el corte
  de red real) sigue en la sesión común con personas.
- **Evidencia**: 110 de 112 tareas marcadas; tests de integración estabilizados (commits `c56b889`, `f1ab80b`). Sin cerrar:
  - ~~T103: escenarios manuales A–O de [quickstart.md](specs/006-preparacion-bd-cartas/quickstart.md), incluido 360 px en «Colección» y «Tienda»~~ (hecha el 2026-11-21).
  - ~~T087: escudos oficiales; desactivados (`ESCUDOS_ACTIVOS = false`) por licencia sin revisar. Bloquea producción~~:
    decidido el 2026-11-20 que no hay ni habrá escudos oficiales de ningún club, selección o marca. FR-044 queda solo
    con la bandera, T087 se cierra y deja de bloquear producción.
  - ~~006/SC-007 (idempotencia de compras con dobles pulsaciones y cortes) debe quedar registrado en la validación~~
    (registrado el 2026-11-20).
- **Criterios de cierre**:
  1. ~~`specs/006-preparacion-bd-cartas/checklists/validacion.md` creado con pruebas automáticas y escenarios A–O~~ (hecho).
  2. ~~T103 marcada~~ (2026-11-21).
  3. ~~Escudos con licencia revisada y activados, o retirados de FR-044 por decisión registrada (T087)~~ (retirados
     el 2026-11-20).

## INI-09 Gobernanza y documentación al día

- **Objetivo**: que la constitución, el README y los estados de las specs reflejen lo que hay en `main`.
- **Alcance** (sin código):
  - Aplicar con `/speckit-constitution` las enmiendas pendientes: la PATCH 1.0.5 de la 003
    ([propuesta](specs/003-mejoras-ux-simulacion/propuesta-constitucion-1.0.5.md); su TODO sigue en el Sync Impact
    Report) y la MINOR 1.2.0 de la 005 ([propuesta](specs/005-virtudes-defectos/propuesta-constitucion-1.2.0.md)).
    Ambas se redactaron sobre versiones anteriores (1.0.4 y 1.1.0) y hay que rebasarlas sobre la 1.1.1.
  - Registrar el modo «Duelo de jugadores» (005) como decisión resuelta: hoy la constitución dice que los modos
    adicionales a liga, playoff y mixto están pendientes, y ya hay uno implementado.
  - Actualizar el README: el estado dice «MVP implementado», la tabla de documentación solo enlaza la 001 y la de
    `tools/balance` se queda en la 003.
  - Cambiar `**Status**: Draft` de las specs según este roadmap y añadir este documento al `CLAUDE.md`.
- **Prioridad / estado**: P0 · **Hecho** (2026-11-02).
- **Evidencia**: constitución 1.2.0 con las dos propuestas rebasadas sobre la 1.1.1 (marcadas como aplicadas) y sin
  TODOs; modo Duelo en "Decisiones resueltas"; README con el estado de este roadmap, enlaces a las specs 002–009 y
  `tools/balance` al día; las nueve specs pasan de `Draft` a «Implementada, sin validar» con su iniciativa; este
  documento enlazado desde `CLAUDE.md` y con las specs 008 y 009 en su tabla.
- **Criterios de cierre**: ~~constitución ≥ 1.2.0 sin TODOs en el Sync Impact Report; README con el estado de este
  roadmap; ninguna spec con estado `Draft` si está implementada~~ (cumplidos).

## INI-10 Preparación para producción

- **Objetivo**: poder abrir la beta a personas ajenas al proyecto con datos persistentes y sin riesgos legales abiertos.
- **Alcance propuesto** (a concretar en su spec): despliegue según [docs/despliegue.md](docs/despliegue.md); SMTP
  real; copias de seguridad y restauración probadas; registros y métricas mínimos para diagnosticar partidas
  bloqueadas; textos legales (privacidad, condiciones). La revisión de seguridad (autenticación, tienda y el resto)
  pasa a [INI-17](#ini-17-auditoría-de-seguridad-y-roles) desde el 2026-11-21. Antes de abrir: pasar
  `acceso_niveles_rareza` a `restringido` (`pnpm --filter @fbd/server ajuste acceso_niveles_rareza restringido`); hoy
  vale `libre` por defecto (013/FR-019) y cualquier cuenta nueva elige el nivel de rareza gratis (observado en la
  prueba de 018/T071, 2026-11-28).
  **Desde el 2026-12-03**, lo pendiente de la lista de seguridad y cumplimiento
  ([017/cumplimiento.md](specs/017-auditoria-seguridad-roles/cumplimiento.md)):
  - publicar los textos legales de [docs/legal/](docs/legal/README.md) tras su revisión legal, y volver a pedir la
    aceptación de los términos;
  - elegir los proveedores y añadirlos a la política de privacidad;
  - fijar los plazos de conservación y borrar los datos al cumplirse. Ya decidido (2026-12-11, 019): de cada
    partido, la repetición y la crónica (`entrada`, `eventos` y `decisiones`, unos 9 kB) se borran 72 h después de
    que termine la partida, y quedan el marcador y las estadísticas;
  - con el SMTP real, confirmar el correo de las cuentas y exigirlo para contar como rival humano en las recompensas
    (019/FR-024; hoy basta con cuenta registrada, atajo en `apps/server/src/actores/recompensas.ts`);
  - decidir si hace falta CAPTCHA;
  - redirigir HTTP a HTTPS con un 301 y dar de alta la propiedad en Search Console;
  - cifrar el disco y las copias;
  - revisar los derechos de imagen de los jugadores reales y las condiciones de la herramienta de IA.
- **Specs**: ninguna. **Requiere spec nueva** (la 010 se reserva para la latencia de INI-07).
- **Prioridad / estado**: P0 · **Pendiente**.
- **Dependencias**: INI-07 (la carga debe aguantar), INI-09 e INI-17 (auditoría de seguridad hecha). Desde el 2026-11-20 no depende de INI-08: los escudos
  oficiales se retiraron y ya no hay riesgo de licencias que bloquee producción.
- **Criterios de cierre**: los criterios de éxito de su spec, como mínimo: despliegue reproducible desde la imagen
  Docker, restauración de una copia probada, ningún riesgo abierto que bloquee producción en `docs/despliegue.md`.

## INI-11 Catálogo de cartas definitivo

- **Objetivo**: pasar del Core ficticio de 300 cartas y las 75 de prueba al catálogo real, que es para lo que la 006
  preparó el modelo («fase previa a la creación de la base de datos de las cartas»).
- **Alcance propuesto**: contenido de Core y de las primeras colecciones de pago (40–50 cartas cada una); imágenes
  propias de GOAT y Legendarias; historias de las cartas; validación de equilibrio del nuevo pool con `pnpm balance --serie core`.
- **Specs**: [008](specs/008-datos-reales-core/spec.md) (fase 0.1: las 300 cartas de Core son jugadores reales, con
  retratos; fuente `data/core-real.json`). La base es [006](specs/006-preparacion-bd-cartas/spec.md) FR-001 a FR-012. Las
  historias de las cartas **requieren spec nueva**.
- **Prioridad / estado**: P1 · **Hecho** (2026-12-11, cierre de la 019: identidad alternativa completa de las 396
  cartas, con nombres revisados, retratos y fondos propios; prueba visual de Richard en T118). Historial: 008: T012 y T022 ya están marcadas; falta la spec de las historias de las cartas.
  019 (2026-12-04): nombres alternativos propuestos para las 396 cartas (pendientes de revisión, T104), fondo
  alternativo en `conIdentidad` e importador de retratos y fondos; se cierra al importarlos (T107). La nota de
  economía (R13) la resuelve la recompensa nueva (FR-027).
- **Monetización (decisión del 2026-11-20)**: nada relacionado con los jugadores se monetiza, ni directa ni
  indirectamente. El dinero real solo compra cosméticos y las funciones del pase premium, y las cartas, los sobres y
  las expansiones se consiguen con fragmentos. Los derechos de imagen no bloquean producción (INI-10) ni el cierre de
  esta iniciativa.
- **Hecho (2026-11-03): una sola fuente para la colección Core.** Se retiró `data/core.json`; el seed, los tests y
  `tools/` leen `data/core-real.json` (versión `2.0.0`), y `pnpm --filter @fbd/fixtures core-real` ya solo lo valida y
  regenera `specs/008-datos-reales-core/sumario.md`. Los e2e `cartas`, `coleccion`, `partido-rapido`, `dorsales` y
  `tienda` ya usan el Core real y el nombre de la carta (`nombreCarta`) en lugar del primer apellido. `torneo` no
  fallaba por los datos: el invitado se desconectaba al ir a la portada y su partida se abandonaba a los 10 minutos
  de reloj simulado; ahora lo juega un usuario registrado.
- **Hecho (2026-11-08): [011](specs/011-rework-tienda/spec.md).** Se mantienen los jugadores reales, pero los
  300 retratos de Core pasan a ser propios (estilo manga, entregados por el responsable del juego) y se retiran los de
  terceros. Hay un plan B de **identidad alternativa** (nombres y retratos genéricos) que se activa con
  `pnpm --filter @fbd/server ajuste identidad_cartas alternativa`, sin reiniciar y solo en las partidas nuevas.
  Hecho (2026-11-05): los 300 retratos están en `apps/web/public/cartas/retratos-propios/` y la validación de Core
  rechaza los de terceros («retratos de terceros: 0» en el sumario). Ninguna carta tiene aún identidad alternativa:
  en «alternativa» todas usan el nombre genérico (`Defensa 40`) y la silueta.
- **Hecho (2026-11-20): [016](specs/016-expansiones-reales/spec.md).** Las cuatro primeras
  expansiones de pago (Remontada Histórica, Ídolos Dorados, Saque Ardiente y Estrellas Fulgurantes), de 24 jugadores
  reales cada una, a 2400 fragmentos y con un sobre de regalo; Kimmich entra en el Core y Verratti pasa a Estrellas
  Fulgurantes; se retiran las cartas y colecciones de prueba (en el seed, repetible). El catálogo queda en 396 cartas.
  Siete selecciones nuevas (AUT, CRI, ISL, KOR, PER, PRY y XKX). Retratos y carteles revisados y recorridos a mano
  del quickstart aprobados; en la revisión se añadieron la carta ampliable en el detalle, el sobre de regalo ampliable
  y el sonido de compra. El material de origen (`./expansiones/`) se retiró; quedan las listas y rarezas en
  `specs/016-expansiones-reales/fuentes/`.
- **Nota de economía (spec 016, R13)**: desfragmentar pasa a 25 / 75 / 125 / 175, así que un sobre de la tienda
  devuelve de media 510 de los 1000 que cuesta (antes 355). Sigue por debajo del precio, pero acelera los fragmentos de
  quien desfragmenta: a revisar en la spec de economía ([INI-18](#ini-18-multijugador-emparejamiento-y-recompensas)).
- **Dependencias**: INI-08 (modelo de colecciones) e INI-05 (el equilibrio del catálogo se mide con el motor ya calibrado).
- **Criterios de cierre**: los de su spec, como mínimo: `pnpm seed` carga el catálogo nuevo; validación del catálogo
  en verde; serie Core dentro de los criterios estadísticos.

## INI-12 Pagos reales

- **Objetivo**: sustituir el pago simulado (006/FR-031) por una pasarela real con facturas para lo único que se vende
  con dinero real: cosméticos y el pase premium.
- **Alcance propuesto**: pasarela, facturación, reembolsos y auditoría de compras.
- **Specs**: ninguna. **Requiere spec nueva**; debe respetar el Principio VII (sin ventajas fuera de las reglas de draft).
- **Prioridad / estado**: P0 · **Pendiente** (antes P2; desde el 2026-11-21 es condición para abrir la beta al público,
  [spec 017](specs/017-auditoria-seguridad-roles/spec.md), D-1).
- **Dependencias**: INI-10 (entorno de producción). Lo que se vende ya existe: cosméticos (INI-14) y pase premium (013).
- **Criterios de cierre**: los de su spec, como mínimo: 006/SC-007 (cada compra se cobra una vez) con la pasarela real
  en su entorno de pruebas, y revisión de seguridad aprobada.

## INI-13 Modos de juego adicionales

- **Objetivo**: nuevos modos además de liga, playoff, mixto y Duelo.
- **Alcance (2026-11-21)**: **Modo Ruleta**, para hasta 4 jugadores. El draft no se hace con sobres sino con tiradas
  a una ruleta cuyas casillas son condiciones sobre los futbolistas (un atributo, una descripción, una virtud, un
  defecto…). En cada tirada, cada jugador elige una entre 4 cartas que cumplen la condición que le ha salido.
- **A concretar en la spec**: número de tiradas y su relación con la plantilla de 24; si la tirada es común o de cada
  jugador; si una carta elegida por un jugador puede salirle a otro; qué pasa cuando menos de 4 cartas cumplen la
  condición (con 396 cartas, una virtud rara puede no llegar); cómo se garantiza un once jugable (porteros); si hay
  NPC cuando faltan jugadores; y qué torneo sigue al draft.
- **Specs**: [019](specs/019-pre-despliegue-fase-1/spec.md) (US5). La constitución 1.6.0 (2026-11-21) ya aprueba los modos adicionales
  con su propia spec y registra el Modo Ruleta en "Decisiones resueltas". Su draft debe cumplir las reglas de un draft
  alternativo del Principio II: igual para todos, validado por el servidor, selección simultánea, plantilla de tamaño
  fijo y las mismas garantías ante desconexiones.
- **Prioridad / estado**: P2 · **Hecho** (2026-12-11, cierre de la 019: e2e de 4 humanos en T077; de pago en la
  tienda, FR-060a). Historial: implementada (019, 2026-12-04): dominio `ruleta/` con 1000 drafts
  simulados (11 cartas, un portero, ninguna tirada sin 4 cartas), actor con turnos, elección automática, NPC y
  reconexión, y pantalla en tres columnas; tras el draft sigue por Duelos. Falta la e2e de 4 humanos (T077).
- **Dependencias**: INI-05 (sin calibrar, un modo nuevo hereda los desequilibrios) e INI-09 (registrar Duelo primero),
  ambas hechas. No toca el motor del partido, así que no depende de INI-16.
- **Criterios de cierre**: los de su spec, como mínimo: partida completa de 4 humanos en e2e; ninguna tirada sin 4
  cartas válidas o con una regla definida para ese caso; reglas del draft alternativo (Principio II) cumplidas.

## INI-14 Cosméticos y versiones premium de cartas

- **Objetivo**: ampliar la tienda con cosméticos (006/FR-033) y versiones premium de las cartas (006/FR-003).
- **Specs**: [011](specs/011-rework-tienda/spec.md) (monetización cosmética: 38 escudos y 31 diseños de sobre, sueltos
  o en packs fijos, con fragmentos o euros simulados). El dinero real solo compra cosméticos y el pase premium
  (constitución 1.4.0, Principio VII, y decisión del 2026-11-20); las versiones premium de cartas quedan fuera.
- **Prioridad / estado**: P2 · **Implementada** (011, cerrada el 2026-11-08). Hecho: catálogo de cosméticos en
  `data/cosmeticos.json`, escudos en el marcador, el resumen y el 2D, sobres con carrusel y rasgadura propia, venta en
  la tienda (por secciones y con previsualización a tamaño grande) y tienda de cartas solo en fragmentos. Recorridos
  manuales 1–17 del quickstart aprobados (T068, T077) y `pnpm e2e` en verde. Las versiones premium de cartas siguen
  fuera.
- **Riesgo (economía de fragmentos, 011 research R11)**: sin venta de fragmentos, solo entran por torneos ganados (10),
  duplicados y desfragmentar; un cosmético de 250 fragmentos equivale a unos 25 torneos ganados y una colección a
  cientos. Requiere una spec de economía que revise `recompensaTorneo`; desde el 2026-11-21 se trata en
  [INI-18](#ini-18-multijugador-emparejamiento-y-recompensas).
- **Dependencias**: INI-08 (tienda y fragmentos). Los pagos reales (INI-12) solo hacen falta para cobrar de verdad.
- **Criterios de cierre**: los de la 011 (SC-001 a SC-009); debe respetar el Principio VII.

## INI-15 Retoques visuales y sonoros

- **Objetivo**: pulir la presentación antes de la beta: marca, cartas, sobre y sonido.
- **Alcance**: 007 US1–US6: cartas con marcos y fondos por rareza (Superclase, Crack, Legendaria, GOAT), sonidos más
  suaves (−20 %) y cuatro momentos sonoros nuevos (choque y ruleta de forma en los duelos, campeón, derrota), logo
  oficial en SVG, seis fondos de página nuevos, sin tablas de goleadores en el modo Duelos y nuevo sobre con su
  animación. Los recursos de origen están en `temp/`, que debe desaparecer al cerrar la spec (FR-021).
- **Specs**: [007](specs/007-retoques-visuales/spec.md), [012](specs/012-mejoras-simulacion-2d/spec.md), [013](specs/013-mejora-cartas-rareza-draft/spec.md).
- **Spec 012 (implementada el 2026-11-08, validada el 2026-11-21)**: sonidos del partido, del draft, del botón principal y de la
  tienda (síntesis propia; público y caja registradora provisionales, a sustituir por CC0), celebraciones de gol como
  cosmético (4 gratuitas + 1 de prueba de clase secuencia), franja de la 2D de altura fija y tarjetas con su color,
  «Gestionar equipo» con la mesa de Formación, «Control total» de lesiones y expulsiones contra un NPC (el motor resuelve
  los lances al terminar el paso: partido 14 de `equivalencia-005.json` regenerado), alineación confirmada respetada
  con bloqueo `409 BAJA_PENDIENTE` y avisos del equipo, escudos en Plantillas y botones de sesión. ~~Pendiente: los
  recorridos a mano del [quickstart](specs/012-mejoras-simulacion-2d/quickstart.md), SC-009 con 5 personas~~ (hechos el
  2026-11-21) ~~y la comparación del informe de `pnpm balance` con `balance-antes/`~~: ya estaba hecha (T039, T082;
  [LEEME.md](specs/012-mejoras-simulacion-2d/balance-antes/LEEME.md)). Antes y después de mover los lances al final del
  paso, 47 de 47 comprobaciones. Con la 6.2.0 de la ronda 2, 46 de 47: Frágil dio ×4,96 lesiones frente al ×3 ± 20 %,
  que era ruido de muestra (con otras semillas, ×2,50 y ×4,55) y no efecto del cambio. Con el motor 8.0.0, Frágil da
  ×3,15 y el informe pasa 76 de 76.
- **Spec 012, ronda 2 (2026-11-08)**: grabaciones CC0 reales para pitidos, público y caja; celebraciones elaboradas y
  sin rótulo «¡Gol!», de igual duración a cualquier velocidad; en la 2D con control total, parada en cada gol; sin
  control total en la simulación rápida; arreglo del bloqueo de «Confirmar alineación» con bajas en el banquillo;
  avisos arriba a la derecha; ficha del equipo en Plantillas; motor 6.2.0 (el que gana de mucho baja la intensidad y
  salen más porteros en los sobres) tras un 41-5 en 5 partidos. ~~Pendiente: T089 (recorrido a mano)~~ (hecha el 2026-11-21).
- **Spec 012, ronda 3 (2026-11-09)**: Formación con los 7 suplentes a la vista a 17" y sin huecos en el banquillo;
  letras de Estadio y Pizarra; modo de «eventos trascendentales» con ayuda tras el icono, anclado y con «Lo que ha
  pasado» siguiendo al último evento; ambiente de público sintetizado en la 2D; tarjetas con color en «Gestionar
  equipo»; ayuda resumida en la barra principal y cronómetro en la de la 2D; Estadio y Neón a la venta en la tienda;
  retratos en las chapas de la 2D. Las 300 imágenes de fondo de las cartas, a una spec nueva. ~~Pendiente: T100
  (recorrido a mano)~~ (hecha el 2026-11-21).
- **Spec 012, ronda 4 (2026-11-09)**: ambiente de público con grabaciones CC0 (rumor del Millerntor, bombo, cánticos
  y vuvuzelas) en lugar del sintetizado; celebraciones nuevas Discoteca y Fuegos artificiales, de pago en la tienda
  (Estadio y Neón vuelven a ser gratis); selector de modo de la 2D con aspecto de panel; ayuda de la barra con letra
  más grande y en los enlaces; «Nueva partida» en cuatro recuadros sin desplazar, con las explicaciones en la barra.
  ~~Pendiente: T106 (recorrido a mano)~~ (hecha el 2026-11-21).
- **Spec 013 (implementada el 2026-11-10, validada el 2026-11-21)**: las 300 cartas de Core con su ilustración propia de fondo
  (WebP, 57,5 KB de media; genérico con la identidad alternativa); rasgos y stats con contraste ≥ 4,5:1 en el peor
  caso; nivel de rareza del draft (Pobre, Escaso, Moderado, Alto y Rico; parámetros 6.3.0, Moderado al 30 % de
  GOAT en la alta) con acceso por el ajuste `acceso_niveles_rareza`, cobro idempotente de 100 fragmentos y pase
  premium de 30 días (fragmentos o euros, y de cortesía por CLI); la pestaña se recupera sola cuando vuelve el
  servidor; «Mis partidas» paginada; aviso de inicio de sesión arriba; descripción de rasgo sin parpadeo; media del
  equipo entera con zoom y «Mi perfil» en dos columnas. `pnpm balance` («Rareza del draft») en verde. Pendiente: el
  recorrido a mano del [quickstart](specs/013-mejora-cartas-rareza-draft/quickstart.md). `jugadores_bg/` ya está
  borrado (lo borró la persona responsable). La recuperación de contraseña que pide 013/FR-027 se hizo el 2026-11-20 (013/T086:
  enlace por correo, de un solo uso y que caduca en una hora).
- **Prioridad / estado**: P1 · **Hecho** (cerrada por decisión el 2026-11-20). 007: 62 de 63 tareas marcadas, incluida
  la segunda ronda de correcciones (T054–T063). Lo que quedaba con personas (007/SC-002, SC-003 y SC-004; 012/SC-009)
  pasa a la sesión común de INI-01 a INI-03, y los recorridos a mano de la 012 y la 013 siguen en "Comprobaciones
  pendientes", pero ya no impiden cerrar esta iniciativa.
- **Decisión (2026-11-20) sobre 007/SC-004b**: la carpeta de sonidos (1,26 MB por las specs 012 y 013) entra en el
  límite. Si complica el paso a producción, se intentará reducir entonces.
- **Dependencias**: INI-03 (sistema de diseño y [DESIGN.md](docs/diseno/DESIGN.md)), INI-04 (modo Duelos) e INI-08
  (rarezas y presentación de la carta de la 006).
- **Evidencia**: [007/validacion.md](specs/007-retoques-visuales/checklists/validacion.md) (2026-11-20). Sin cerrar:
  - ~~007/SC-007~~: `temp/` se borró en el commit `368a990`; T050 marcada el 2026-11-02 y `test ! -d temp` en verde.
  - ~~T052: `pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm e2e` completos~~: en verde el 2026-11-20 y registrada en
    [007/validacion.md](specs/007-retoques-visuales/checklists/validacion.md). SC-002, SC-003 y SC-004 con personas
    pasan a la sesión común; ~~decidir el alcance de SC-004b~~ (decidido el 2026-11-20: entra en el límite).
  - 007/SC-004 (ningún efecto agudo o molesto en una escucha de prueba) y SC-003 (carga no más lenta) necesitan
    una comprobación con personas; entran en la sesión común de INI-01 a INI-03.
  - ~~Trazabilidad: el botón «Abandonar» en la barra de navegación (T062) se implementó en la segunda ronda sin
    requisito en la spec 007~~: recogido como 007/FR-022 y SC-009 (2026-11-20).
- **Criterios de cierre**:
  1. ~~`temp/` eliminado del repositorio (T050) y T051 repetida en verde~~ (cumplido).
  2. ~~T052 en verde y registrada en `specs/007-retoques-visuales/checklists/validacion.md`~~ (cumplido).
  3. ~~SC-001 a SC-008 comprobados en esa validación~~ (cerrada por decisión el 2026-11-20; los criterios con
     personas pasan a la sesión común de INI-01 a INI-03).
  4. ~~«Abandonar» recogido como requisito con su criterio de aceptación~~ (cumplido).

## INI-16 Rework del motor: fatiga, tácticas y rendimiento

- **Objetivo**: reunir en una sola spec todos los cambios del motor: que la fatiga y las tácticas pesen de verdad
  en el partido y que simular cueste lo bastante poco para sostener la beta.
- **Alcance propuesto**:
  - Rework de la fatiga.
  - Más impacto de las tácticas en el resultado.
  - [INI-06](#ini-06-rendimiento-del-motor): 018/FR-039 (≤ 69 ms por partido sin fotogramas y ≤ 80 ms con
    fotogramas), que sustituye a los 25 / 40 ms; la 8.0.0 medía unos 107 ms con el CI tolerando 120 ms.
  - El trabajo futuro de [INI-07](#ini-07-carga-y-escalabilidad-de-la-beta): con 100 partidas en 8 núcleos la CPU
    está al 94 % y la apertura de partidos sigue en ~15 s de p95.
- **Orden dentro de la spec**: primero fatiga y tácticas, luego recalibrar y por último optimizar ("Decisiones",
  punto 3: calibrar antes que optimizar). La fatiga y las tácticas cambian los resultados, así que la equivalencia
  y las semillas se regeneran una vez, y la optimización posterior no debe volver a cambiarlos.
- **Specs**: [018](specs/018-rework-motor/spec.md).
- **Prioridad / estado**: P0 · **Hecho** (2026-11-30). Estaba en el camino crítico: el límite de INI-07 era el coste del motor.
  A 2026-11-26: motor 9.0.0 con fatiga y tácticas nuevas, calibrado con los umbrales aprobados (`pnpm balance`, 79 de
  79), huella 018 congelada, cierre de partidas al desplegar y efecto documentado en
  [enfrentamientos.md](docs/juego/enfrentamientos.md). Optimización confirmada en el CI (T069: 43,2 ms por
  partido sin fotogramas; INI-06 hecha), fluidez de la 2D (T071, 2026-11-28) y carga
  (T084, 2026-11-30: SC-012 cumplido). Cerrada por Richard.
- **Riesgo**: cambiar fatiga y tácticas puede romper la calibración de INI-05 (76 de 76 en `pnpm balance`). Los
  umbrales nuevos los decide la persona responsable a partir de las mediciones.
- **Dependencias**: INI-05 (hecha). Desbloquea la medición final de INI-07.
- **Criterios de cierre**: los de su spec, como mínimo: los de INI-06 (bench dentro de FR-028a o FR-028a revisado
  con un objetivo justificado, `umbral-motor` del CI con ese objetivo, T086 marcada); `pnpm balance` en verde con los
  umbrales aprobados; `pnpm test:equivalence` en verde tras la optimización; efecto de fatiga y tácticas medido y
  documentado en [docs/juego/enfrentamientos.md](docs/juego/enfrentamientos.md).

## INI-17 Auditoría de seguridad y roles

- **Objetivo**: abrir la beta sin vulnerabilidades conocidas y con una administración controlada.
- **Alcance propuesto**:
  - Auditoría a fondo: autenticación y sesiones, recuperación de contraseña, WebSocket, tienda e idempotencia de
    compras, validación de entradas, cabeceras, límites de peticiones, dependencias y secretos. Después, implementar
    todo lo que salga.
  - Gestión de roles (RBAC). Hoy no hay roles: la administración se hace por CLI (`ajuste`, `premium`).
  - Crear `robots.txt` (no existe en `apps/web/public/`).
- **Specs**: [017](specs/017-auditoria-seguridad-roles/spec.md), con su [informe](specs/017-auditoria-seguridad-roles/auditoria.md).
- **Prioridad / estado**: P0 · **Hecho** (2026-12-03): 46 hallazgos corregidos, 204 ataques bloqueados, roles,
  panel y `robots.txt`. Richard aprobó el informe el 2026-12-01 (T110). La tercera pasada, sobre lo integrado por INI-16,
  encontró y corrigió SEG-044 (crítico: tope de 100 decisiones por partido, decidido por Richard) y SEG-045. Además, se
  revisó contra la lista de seguridad y cumplimiento ([cumplimiento.md](specs/017-auditoria-seguridad-roles/cumplimiento.md)):
  SEG-046, descarga de datos, baja de los correos, edad mínima de 14 años, aceptación de términos, borradores legales y
  licencias. Lo que queda pasa a INI-10. Recoge la revisión de seguridad que antes estaba en INI-10.
- **Dependencias**: ninguna. Puede ir en paralelo a INI-16. Bloquea INI-10 y debe repetirse en lo que añada INI-18.
- **Criterios de cierre**: los de su spec, como mínimo: informe de la auditoría con cada hallazgo cerrado o aceptado
  por decisión registrada; ningún hallazgo crítico o alto abierto; roles con pruebas de acceso denegado; `robots.txt`
  publicado.

## INI-18 Multijugador: emparejamiento y recompensas

- **Objetivo**: que jugar contra otras personas sea fácil y compense.
- **Alcance propuesto**:
  - Revisar el planteamiento actual de la asincronía (torneos asíncronos desde 002/FR-030): qué funciona, qué no y
    qué cambia con el emparejamiento.
  - Modo «Buscar jugadores / Buscar partidas».
  - Recompensa de fragmentos según el número de oponentes reales y la dificultad de la IA, y apuestas de fragmentos.
    Es la spec de economía que pedían INI-11 (nota R13) e INI-14 (riesgo R11), y revisa `recompensaTorneo`.
- **Specs**: [019](specs/019-pre-despliegue-fase-1/spec.md) (US1 a US4 y US7).
- **Prioridad / estado**: P2 · **Hecho** (2026-12-11, cierre de la 019). Las apuestas no van a producción: legado
  apagado, solo para uso local (019/FR-036). Pasa a INI-10 la confirmación de correo que FR-024 da por hecha (hoy
  basta con cuenta registrada; atajo anotado en `apps/server/src/actores/recompensas.ts`). Pasan a la spec 020 y a
  INI-07 los dos umbrales de carga de la independiente. Historial (2026-12-04): salas públicas con lista, salir,
  expulsar y caducidad; recompensa del sistema 2 ajustado a todos los humanos con tope diario y rival repetido;
  apuestas (apagadas por defecto hasta la revisión legal); modalidades compartida (plazos de 5 min a 24 h e
  inactividad) e independiente (una copia por humano). Pendiente: prueba de carga de la independiente (T059), decisión
  sobre el streaming (T113) y confirmación de correo, que FR-024 da por hecha (hoy basta con cuenta registrada).
- **Riesgo (apuestas)**: hoy los fragmentos no se compran con dinero real (decisión del 2026-11-20). Si eso cambiara,
  las apuestas pasarían a ser juego con valor económico y harían falta una revisión legal y probablemente su
  retirada. La spec debe dejar escrita esa dependencia.
- **Dependencias**: INI-07 (el emparejamiento junta a más humanos a la vez) e INI-17 (abuso: cuentas múltiples para
  inflar las recompensas o las apuestas).
- **Criterios de cierre**: los de su spec.

## INI-19 Cosméticos de carta y de campo

- **Objetivo**: ampliar los cosméticos de la 011 con tres tipos nuevos.
- **Alcance propuesto**:
  - Dorsos de carta: lo que se ve cuando la carta está boca abajo (sobres, draft, Duelos).
  - Marcos de carta.
  - Dibujos de césped para el campo de Formación y la simulación 2D.
- **A concretar en la spec**: cómo convive un marco cosmético con el marco por rareza de la 007 sin que se deje de
  leer la rareza; contraste de chapas, nombres y líneas sobre cada césped (accesibilidad de INI-03); si el rival ve
  los cosméticos del otro.
- **Specs**: [019](specs/019-pre-despliegue-fase-1/spec.md) (US6), sobre el modelo de la 011. Solo cosmético: no
  cambia el partido (Principio VII).
- **Prioridad / estado**: P2 · **Hecho** (2026-12-11, cierre de la 019: imágenes definitivas importadas, ningún
  placeholder a la venta según `--comprobar-cierre`, prueba visual de Richard en T118). Historial (2026-12-04): tres tipos en la tienda y el
  perfil; dorso en la apertura de sobres, marco como capa exterior de las cartas propias (la rareza sigue a la vista)
  y césped en Formación y en el 2D del local, con contraste comprobado. Se cierra al importar las imágenes definitivas
  (T111, T112).
- **Dependencias**: INI-14 (catálogo de cosméticos y tienda). Le afecta el riesgo de la economía de fragmentos (INI-18).
- **Criterios de cierre**: los de su spec.

## INI-20 Decisiones de juego y draft de los NPC

- **Objetivo**: que los jugadores en el partido y los NPC en el draft tomen decisiones que tengan sentido futbolístico.
- **Origen**: la prueba de la simulación 2D de 018/T071 (2026-11-28). La 2D va fluida; estos fallos son del motor y de
  la IA del draft, no de la animación.
- **Alcance propuesto**:
  - Polémico: que su efecto empiece a partir del minuto 60.
  - Resumen del partido: informar de las faltas peligrosas (las que dan falta directa cerca del área). Hoy el evento
    `falta` no es relevante y no lleva la zona, así que no llega al resumen.
  - Posesión estancada: un mismo jugador retiene el balón 3–4 minutos de juego sin avanzar, sin pasar y sin regatear.
    Debe resolver (pase, conducción o pérdida) en un tiempo realista.
  - Decisiones erráticas en ataque: un delantero que llega al área sin nadie delante, con el defensa sin estar
    encima, pasa hacia atrás. Con vía libre a portería debe conducir o tirar.
  - Draft de los NPC: subir la calidad de los picks en **todos** los niveles de dificultad. Ejemplo observado: en
    Extrema, una carta de la segunda media más alta del juego llega como 3.ª–4.ª elección del tercer sobre. Una carta
    de élite no debe pasar aunque la posición esté cubierta.
- **A concretar en la spec**: cómo medir la posesión estancada y el pase atrás con vía libre (métricas de
  `pnpm balance`); la diferencia entre niveles de dificultad del draft; los umbrales nuevos los decide la persona
  responsable a partir de las mediciones.
- **Specs**: ninguna. **Requiere spec nueva**. Cambia los resultados: huella nueva (la 018 queda congelada), versión
  nueva del motor y recalibración con `pnpm balance`.
- **Prioridad / estado**: P1 · **Pendiente**.
- **Dependencias**: INI-16 (motor 9.0.0 cerrado).
- **Criterios de cierre**: los de su spec.

---

## Decisiones tomadas en esta propuesta

1. **Iniciativas por objetivo de producto, no una por spec.** Las specs 002 y 003 mezclan UX, motor y calibración;
   separarlas (INI-02, INI-05) deja ver que lo que bloquea la beta es la calibración, no la interfaz.
2. **«Implementada, sin validar» como estado propio.** Casi todas las specs tienen las tareas de código hechas y solo
   faltan las de validación con personas o en entorno real. Contarlas como hechas ocultaría trabajo; contarlas como
   parciales mezclaría eso con requisitos que no se cumplen (FR-028a, SC-017).
3. **Calibración antes que rendimiento.** Optimizar el motor y luego recalibrarlo obliga a medir dos veces.
4. **Una única sesión con personas** para INI-01, INI-02, INI-03 e INI-08: comparten perfil de participantes y
   equipo, y la 004 ya prevé comparar con una versión anterior.
5. **Criterios no medibles se reformulan en su spec**, no se aflojan en el CI. Hoy el CI tolera siete comprobaciones
   con `--pendientes` y un umbral de 120 ms frente a los 25 ms del requisito: este roadmap no las da por cumplidas.
  (2026-11-26: el objetivo pasa a 60 / 80 ms con 018/FR-039 y no se da por cumplido hasta que el job
  `rendimiento-motor` pase con él.)
6. **Lo que no tiene spec no se implementa** (INI-10 a INI-14 e INI-16 a INI-19): primero `/speckit-specify`.

## Decisiones de la persona responsable (2026-11-20)

1. **Sin escudos oficiales**: no hay ni habrá escudos oficiales de ningún club, selección o marca. 006/FR-044 queda
   solo con la bandera, T087 se cierra y deja de bloquear producción (INI-08, INI-10).
2. **Monetización**: nada relacionado con los jugadores se monetiza, ni directa ni indirectamente. El dinero real solo
   compra cosméticos y las funciones del pase premium. Los derechos de imagen no bloquean ninguna iniciativa.
3. **Sonidos (007/SC-004b)**: los 1,26 MB entran en el límite; si complican el paso a producción, se intentará reducirlos.
   INI-15 se cierra.

## Comprobaciones pendientes (resumen)

| Comprobación | Dónde | Iniciativa |
|---|---|---|
| ~~7 comprobaciones de `balance` en `--pendientes` y 003/SC-001c~~: el CI ya no usa `--pendientes` (2026-11-16, spec 015; 76 de 76) | `.github/workflows/ci.yml` | INI-05 |
| ~~Recorridos a mano de los quickstart de la 014 y la 015 (paso 5)~~: hechos el 2026-11-21 | `specs/014-…/quickstart.md`, `specs/015-…/quickstart.md` | INI-05 |
| ~~Recorridos a mano de la 012 (T076, T089, T100, T106, T116) y la 013 (T073), y los quickstart de la 006 (T103, escenarios A–O), la 014 y la 015~~: pre-recorrido automático el 2026-11-20 y recorrido de la persona responsable el 2026-11-21 ([docs/recorrido-manual.md](docs/recorrido-manual.md)); tareas marcadas | `tasks.md` y `quickstart.md` de cada spec | INI-05, INI-08 (los de la 012 y la 013 ya no bloquean INI-15, cerrada) |
| 018/FR-039 (sustituye a FR-028a): 60 / 80 ms por partido en el CI con Node 22 | job `rendimiento-motor` (`umbral-motor`) | INI-06 (en INI-16) |
| 001/SC-017: carga de 100 partidas | `tools/load/beta-100.js` | INI-07 |
| Pruebas con personas: 001/SC-003; 002/SC-001, SC-009, SC-007a; 003/SC-008, SC-011–SC-014, SC-016, SC-019; 004/SC-003, SC-004, SC-010 | checklists `validacion.md` | INI-01 a INI-03 |
| 60 fps en un portátil medio con el navegador visible | 002/FR-025b | INI-01, INI-02 |
| Correo con SMTP real | 001 escenario E | INI-01, INI-10 |
| ~~Escenarios manuales A–O de la 006~~: hechos el 2026-11-21 | `specs/006-preparacion-bd-cartas/quickstart.md` | INI-08 |
| ~~Licencia de los escudos~~: no habrá escudos oficiales (2026-11-20) | 006/FR-044, T087 | INI-08, INI-10 |
| ~~Tests intermitentes~~: `torneo.spec.ts` y la regla de 10 minutos, arreglado el 2026-11-03 (lo juega un usuario registrado, INI-11); `torneo-asincrono` no se reproduce (2026-11-20: 27 de 27 en tres pasadas con 14 hilos de carga ocupando los 12 núcleos) | 002, 003 y 004 `validacion.md` | INI-07 |
| ~~T144 (001)~~: marcada el 2026-11-20 | `tasks.md` | INI-01 |
| ~~Batería completa tras la 007 (T052)~~: en verde el 2026-11-20 | `pnpm typecheck`, `lint`, `test`, `e2e` | INI-15 |
| Escucha de prueba de los sonidos (007/SC-004) | sesión con personas | Sesión común (INI-01 a INI-03) |
