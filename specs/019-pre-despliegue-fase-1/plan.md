# Implementation Plan: Últimas implementaciones pre-despliegue (fase 1)

**Branch**: `019-pre-despliegue-fase-1` (carpeta de la spec; la rama de git activa sigue siendo `main`) | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/019-pre-despliegue-fase-1/spec.md`

## Summary

Siete historias en cinco bloques, casi todo sobre piezas que ya existen y sin dependencias nuevas:

1. **Emparejamiento** (US1, US2): partidas públicas con un índice en memoria en `GestorPartidas` y una lista que la web
   consulta cada 3 s; salir, expulsar (tabla `expulsiones`) y caducidad de la sala con los temporizadores y la
   cancelación actuales. La regla del anfitrión ya se cumple: solo se fija con pruebas (R1 a R5).
2. **Economía** (US3, US4): `calcularRecompensas` puro en el dominio con los parámetros del sistema 2 ajustado; el
   servidor paga a todos los humanos con topes y medidas contra el abuso en la transacción del saldo. Las apuestas son
   tres motivos nuevos del libro de fragmentos (retener, devolver, bote), con un ajuste para apagarlas, **apagadas por
   defecto** hasta la revisión legal (R6 a R9).
3. **Modalidades** (US7): la independiente crea una **partida hija por humano** al terminar el draft, que se juega
   como un torneo en solitario con los equipos de los demás humanos como NPC PRO; reutiliza todo el torneo actual. La
   compartida pasa a plazos en minutos (5 min a 24 h) con la regla de inactividad (R10 a R13).
4. **Modo Ruleta** (US5): dominio nuevo `ruleta/` (condiciones, generación con semilla, ofertas y NPC), un actor como
   el del draft y, tras el draft, el camino de Duelos (R14 a R16).
5. **Cosméticos e identidad** (US6, INI-11): tres tipos nuevos en el catálogo de la 011 con contraste comprobado en el
   dominio, importación de imágenes ampliada; identidad alternativa completa de las 396 cartas con su validación y su
   importador de retratos y fondos (R17 a R20).

Las cuatro lecturas de la spec que necesitaban a la persona responsable (R7, R9, R11 y R15) se decidieron el
2026-12-04 (final de [research.md](research.md)).

## Technical Context

**Language/Version**: TypeScript 5 sobre Node ≥ 22, ESM.

**Primary Dependencies**: Fastify 5, Better Auth 1.7, Drizzle + `pg`, zod 4, React 19 + Vite, sharp (fixtures). Sin
dependencias nuevas.

**Storage**: PostgreSQL, migración aditiva `0020_spec019.sql` ([data-model.md](data-model.md)).

**Testing**: Vitest (dominio, integración y contrato), Playwright (`pnpm e2e`), `test:equivalence`, `pnpm seguridad`
y k6 (`tools/load/beta-100.js` con `MODALIDAD=independiente`).

**Target Platform**: servidor Linux en contenedor (una réplica) y navegador desde 360 px.

**Project Type**: monorepo web (`apps/server`, `apps/web`, `packages/{domain,protocol,engine,ai}`, `tools/`).

**Performance Goals**:

- la lista pública refleja cambios en ≤ 5 s (sondeo de 3 s sobre memoria, sin consultas a la BD);
- la modalidad independiente se mide frente a los umbrales de INI-07 (R13); la 019 se cierra sin cumplir en un solo
  equipo la p95 de `jornada_npc_ms` ni la de `entrega_sobre_ms` (aclaración del 2026-12-11);
- 1000 drafts de Ruleta simulados en Vitest en menos de 30 s.

**Constraints**:

- el motor no cambia (Fuera de alcance; `test:equivalence` y la huella de la 018 como puerta);
- las apuestas conservan los fragmentos y cada pago es idempotente;
- partidas en curso al desplegar siguen funcionando (migración aditiva, columna de plazo nueva);
- una sola réplica: índice de salas públicas y límites en memoria.

**Scale/Scope**: 7 historias, ~6 rutas HTTP nuevas o cambiadas, 5 mensajes WS nuevos, 2 pantallas nuevas
(Buscar torneos, Ruleta), 4 tablas nuevas y columnas en 4, 3 tipos de cosmético, 396 identidades alternativas.

Sin NEEDS CLARIFICATION: la spec quedó aclarada el 2026-12-04; las decisiones técnicas están en
[research.md](research.md).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Constitución 1.7.0.

| Principio | Antes del diseño | Después del diseño |
|---|---|---|
| I. Estrategia determinante | Recompensas y cosméticos no tocan el partido | Cumple: la IA PRO dirige a los rivales humanos con las reglas de siempre |
| II. Draft como núcleo | Ruleta = draft alternativo | Cumple: mismo método para todos, validado en el servidor, selección simultánea, plantilla fija de 11, límite de tiempo, elección automática y reconexión (R14, R16) |
| III. Reglas de dominio explícitas | Recompensa, bote, ruleta y contraste | Cumple: funciones puras en `packages/domain` con parámetros versionados (R6, R8, R14, R18) |
| IV. Simulación verificable | No se toca el motor | Cumple: `test:equivalence`; misma semilla, mismo partido con las dos identidades (SC-018) |
| V. Un único motor | Ruleta sigue por Duelos | Cumple: la Ruleta solo elige cartas; los cruces usan la función de Duelos |
| VI. Integridad multijugador | Unirse, expulsar, apuestas, copias | Cumple: actor serializado, idempotencia por índices únicos, el servidor calcula ofertas, tiradas y copias (R2, R8, R10, R16) |
| VII. Monetización | Cosméticos, pase y Modo Ruleta con euros | Cumple (constitución 1.8.0): el dinero compra cosméticos, modos de juego y opciones de partida, nunca cartas, sobres, colecciones ni fragmentos; el Modo Ruleta lo compra quien crea la partida y quien se une juega sin pagar (FR-060a); las apuestas no van a producción (FR-036); la regla del anfitrión no entrega nada (R5) |
| VIII. Modularidad | Módulos nuevos | Cumple: `domain/ruleta`, `domain/economia/recompensa`, actor `ruleta.ts` |
| IX. Calidad con pruebas | Cada criterio con su prueba | Cumple: tabla de recompensas, invariante del bote, 1000 drafts, contraste, e2e y quickstart para personas no técnicas |
| X. Incremental y trazable | Siete historias independientes | Cumple: orden por prioridad; decisiones de la persona responsable registradas en research |
| XI. Sin desplazamiento | Dos pantallas nuevas | Cumple: Ruleta en tres columnas; la lista en tarjetas con filtro arriba ([contracts/ui.md](contracts/ui.md)) |
| Flujo de git | Los agentes no confirman | Cumple |

Resultado: **pasa** antes y después del diseño, sin excepciones. Las apuestas exigen revisión legal antes de abrir la
beta (FR-036): no es una violación, es una condición de despliegue y por eso salen apagadas.

## Project Structure

### Documentation (this feature)

```text
specs/019-pre-despliegue-fase-1/
├── plan.md                        # Este fichero
├── research.md                    # Decisiones técnicas (R1 a R22) y decisiones de la persona responsable
├── data-model.md                  # Migración 0020 y entidades
├── quickstart.md                  # Validación de punta a punta
├── contracts/
│   ├── http-api.md                # Rutas nuevas y cambiadas, consola
│   ├── ws.md                      # Sala y Ruleta
│   └── ui.md                      # Pantallas y dónde va cada cosmético
├── asincronia.md, recompensas.md, viabilidad-apuestas-streaming.md   # Documentos de la spec
├── carga-independiente.md         # Resultado de R13 (se crea en la implementación)
└── tasks.md                       # Lo crea /speckit-tasks
```

### Source Code (repository root)

```text
packages/domain/src/
├── economia/parametros.ts         # recompensa (sistema 2 ajustado), apuestaMaxima
├── economia/recompensa.ts         # NUEVO: calcularRecompensas, repartirBote
├── partida/partida.ts             # en_copias, plazos en minutos, sala pública, esModoDuelos
├── ruleta/                        # NUEVO: condiciones, generar, oferta, npc
├── cosmeticos/                    # tipos dorso/marco/cesped, contrasteCesped
└── catalogo/                      # validación de la identidad alternativa

packages/protocol/src/
├── http/partidas.ts, perfil.ts, cosmeticos.ts
└── ws/draft.ts (sala), ws/ruleta.ts (NUEVO)

apps/server/
├── drizzle/0020_spec019.sql       # NUEVO
└── src/
    ├── actores/
    │   ├── sala.ts                # pública, salir, expulsar, caducidad, apuestas
    │   ├── gestor.ts              # índice de públicas, copias en mis-partidas y cupo
    │   ├── copias.ts              # NUEVO: crear hijas y cerrar la madre
    │   ├── ruleta.ts              # NUEVO: actor de la Ruleta
    │   └── torneo.ts              # recompensas y bote, plazos en minutos, inactividad
    ├── economia/servicio.ts       # recompensarTorneo nuevo, retener/devolver/repartir
    ├── ajustes/servicio.ts        # clave apuestas
    ├── http/partidas.ts           # publicas, salir, expulsar, copias, recompensa
    ├── persistencia/esquema/      # columnas y tablas nuevas
    └── tests/{integration,seguridad}/

apps/web/src/
├── pantallas/BuscarTorneos.tsx    # NUEVO
├── pantallas/Ruleta.tsx           # NUEVO
├── pantallas/{CrearPartida,Sala,Inicio,PantallaCampeon,PantallaDerrota,Perfil,Tienda}.tsx
└── componentes/                   # Selector{Dorso,Marco,Cesped}, CartaJugador, CartaMesa, AperturaSobre, CampoEquipo

apps/web/public/cosmeticos/{dorsos,marcos,cespedes}/, apps/web/public/cartas/{retratos,fondos}-alternativos/
tools/fixtures/src/                # cosmeticos.ts (tipos nuevos), identidadAlternativa.ts (NUEVO)
tools/load/beta-100.js             # MODALIDAD=independiente
data/core-real.json, data/expansiones-reales.json, data/cosmeticos.json
```

**Structure Decision**: se mantiene el monorepo. Las reglas nuevas (recompensa, bote, ruleta, contraste) van en
`packages/domain` para probarse sin servidor; el servidor las aplica y persiste. La modalidad independiente no crea
estructuras nuevas de torneo: reutiliza la partida como unidad (partida hija).

## Orden de implementación

1. **Migración y dominio** (parámetros, recompensa, bote, estados, ruleta, contraste) con sus pruebas de tabla.
2. **US3 Recompensas**: es independiente y desbloquea la economía de INI-11/14.
3. **US1 + US2 Emparejamiento**: pública, lista, salir, expulsar, caducidad.
4. **US7 Modalidades**: plazos e inactividad; después copias; prueba de carga (R13).
5. **US4 Apuestas**: sobre la sala y la compartida; ajuste apagado por defecto.
6. **US5 Ruleta**: dominio ya hecho; actor, protocolo y pantalla.
7. **US6 Cosméticos**: tipos, selectores, aplicación en pantallas, placeholders; importación al llegar las imágenes.
8. **INI-11**: nombres alternativos (propuesta del agente → revisión), validación, importador de retratos y fondos;
   la importación, en una ronda posterior.
9. **Cierre**: `pnpm seguridad`, auditoría sobre lo nuevo, quickstart, ROADMAP y decisión de streaming.

## Riesgos

| Riesgo | Efecto | Mitigación |
|---|---|---|
| Picos de simulación al arrancar 8 copias a la vez | Jornadas NPC lentas | Prueba de carga R13 (`carga-independiente.md`): la primera jornada no es el problema; los hilos van al límite todo el torneo. Pasa a la spec 020 (abaratar los partidos NPC) y a la prueba con máquinas separadas (009/T036) |
| Bote que no cuadra tras un reinicio o una cancelación | Fragmentos creados o perdidos | Índices únicos por referencia, todo en la transacción del cambio de estado, prueba de invariante (SC-007) |
| Abuso con cuentas múltiples | Inflación de fragmentos | FR-024/025 en la transacción con el saldo bloqueado; tope diario; ataques en `pnpm seguridad` |
| Ruletas sin cartas suficientes en pools pequeños | Rondas sin 4 cartas | Filtro ≥ 16 cartas, cadena de FR-068 y 1000 drafts con pools mínimos (SC-008) |
| Placeholders o identidades alternativas sin entregar | La spec no se cierra | Validación de cierre que cuenta placeholders e identidades; depende de los directorios de la persona responsable |
| Revisión legal de las apuestas | No se pueden abrir en la beta | Apagadas por defecto (R9) |

## Complexity Tracking

Sin violaciones de la constitución que justificar.
