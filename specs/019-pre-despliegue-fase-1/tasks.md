---

description: "Lista de tareas de la fase 1 pre-despliegue: emparejamiento, recompensas, apuestas, modalidades, Modo Ruleta, cosméticos de carta y campo e identidad alternativa"
---

# Tasks: Últimas implementaciones pre-despliegue (fase 1)

**Input**: documentos de diseño de `specs/019-pre-despliegue-fase-1/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/) y [quickstart.md](quickstart.md)

**Tests**: se incluyen porque la spec los exige (SC-003, SC-005, SC-007 a SC-010, SC-013, SC-016 a SC-018) y el Principio IX pide una prueba por criterio. Dentro de cada historia se escriben primero y deben fallar antes de implementar.

**Organización**: por historias, en el **orden de implementación del plan** (US3 → US1 + US2 → US7 → US4 → US5 → US6), no en el de prioridad: US4 necesita la salida de la sala (US1) y la modalidad compartida (US7). La identidad alternativa (INI-11) no es una historia y va en su propia fase.

## Formato: `[ID] [P?] [Historia] Descripción`

- **[P]**: se puede hacer en paralelo (ficheros distintos y sin dependencias pendientes).
- **[US1] a [US7]**: historia de la spec.
- **Persona:** la tarea la hace la persona responsable, porque publica en git, aprueba valores, entrega imágenes o revisa nombres. Los agentes no ejecutan `git commit` ni `git push`.

## Correcciones al diseño que aplican estas tareas

Salen de contrastar el plan con el código. Prevalecen sobre el texto de `research.md`, `data-model.md` y los contratos.

1. **Modalidad por defecto (T012)**: con FR-040, una partida privada de varios humanos pasa a ser **independiente** por defecto. Hoy ~28 ficheros de pruebas crean partidas privadas con `plazasHumanas` ≥ 2 y esperan un torneo compartido (`apps/server/tests/{contract,integration,seguridad}/` y `apps/web/tests/e2e/{draft-varios,navegacion,torneo-asincrono}.spec.ts`). Esas pruebas DEBEN pedir `modalidad: 'compartida'` de forma explícita; `partidaTrasDraft` de `apps/server/tests/helpers/partidas.ts` la pone por defecto. `tools/load/beta-100.js` también usa `compartida` salvo con `MODALIDAD=independiente`, para no mover la línea base de INI-07.
2. **`plazoJornadaHoras` (T012)**: el contrato lo da por obsoleto y se ignora, así que las ~15 pruebas que envían `plazoJornadaHoras: 24` pasarían a 60 min sin avisar. Se cambian a `plazoJornadaMin: 1440`, igual que `apps/web/src/pantallas/CrearPartida.tsx`.
3. **`recompensarTorneo` (T023)**: `ServicioEconomia.recompensarTorneo(usuarioId, partidaId, cantidad)` no es solo el pago del torneo: lo usan `/api/dev/fragmentos` (`apps/server/src/servidor.ts`) y las pruebas `recompensa`, `tienda` y `seguridad/economia` para dar saldo. Se conserva tal cual y el pago nuevo es un método aparte, `pagarRecompensasTorneo`.
4. **Tope diario (T023)**: R7 lo calcula con los movimientos `recompensa_torneo` de las últimas 24 h, pero esos movimientos incluyen el saldo de `/api/dev/fragmentos` y bloquearían los e2e. El tope se calcula con la **suma de `recompensas_torneo.fragmentos`** de las últimas 24 h (índice `(usuario_id, creada_en)`), que solo recoge torneos.
5. **Aviso de expulsión (T001)**: `avisos.tipo` tiene un check (0018); la 0020 DEBE añadir `expulsado` a ese check y al tipo de `packages/protocol/src/ws/torneo.ts`.

---

## Fase 1: Preparación (migración y esquema)

**Propósito**: la migración aditiva `0020` y el esquema de Drizzle, de los que dependen todas las historias.

- [X] T001 Crear `apps/server/drizzle/0020_spec019.sql` con todo [data-model.md](data-model.md): en `partidas`, `publica` (boolean, def. false), `publicada_en` (timestamptz null), `modalidad` (text, def. `'compartida'`, check `compartida | independiente`), `apuesta` (integer, def. 0, check `0..20` y "> 0 exige `modalidad = 'compartida'`"), `plazo_jornada_min` (integer, la migración copia `plazo_jornada_horas × 60`), `tipo_ruleta` (text null, `comun | individual`, "obligatorio si `modo = 'ruleta'`"), `partida_origen_id` (uuid null, FK `partidas`); checks `partidas_modo_ck` con `ruleta` y `partidas_num_participantes_ck` con `ruleta = 4`; índices `partidas_publicas_idx (estado) where publica` y `partidas_origen_idx (partida_origen_id)`; en `participantes`, `apuesta_estado` (`retenida | devuelta | perdida | cobrada`, null sin apuesta), `plazos_sin_jugar` (integer, def. 0), `origen_participante_id` (uuid null), `dorso`, `marco`, `cesped` (text null, FK `cosmeticos`); tablas `expulsiones` (PK `(partida_id, usuario_id)`, `partida_id` on delete cascade), `recompensas_torneo` (PK `(partida_id, usuario_id)`, índice `(usuario_id, creada_en)`, `puesto` en `campeon | subcampeon | semifinal | participa`), `ruletas` (PK `partida_id`) y `tiradas` (únicos `(partida_id, ronda, participante_id)` y `(partida_id, eleccion) where eleccion is not null`); motivos `apuesta_retenida`, `apuesta_devuelta` y `bote` en `movimientos_fragmentos_motivo_ck` con sus índices únicos parciales (`(referencia)` para retenida y devuelta, `(usuario_id, motivo, referencia)` para bote); `cosmeticos.tipo` con `dorso | marco | cesped`; `perfiles_usuario` con `dorso`, `marco`, `cesped` y `apuestas_explicadas_en`; `estado` de `partidas` con `en_copias`; `avisos.tipo` con `expulsado` (corrección 5). Registrarla en `apps/server/drizzle/meta/_journal.json` como las anteriores
- [X] T002 Añadir al esquema de Drizzle las columnas y tablas de T001: `partidas`, `participantes`, `expulsiones` y `perfiles_usuario` en `apps/server/src/persistencia/esquema/base.ts`; `recompensas_torneo` y los motivos nuevos en `apps/server/src/persistencia/esquema/coleccion.ts`; tipos nuevos en `apps/server/src/persistencia/esquema/cosmeticos.ts`; `ruletas` y `tiradas` en `apps/server/src/persistencia/esquema/draft.ts`; `expulsado` en `apps/server/src/persistencia/esquema/torneo.ts`; y exportarlas en `apps/server/src/persistencia/esquema/index.ts`
- [X] T003 [P] Prueba de la migración en `apps/server/tests/integration/migracion-0020.test.ts` con `bdHasta('0019_spec017_cumplimiento')` de `apps/server/tests/helpers/migraciones.ts`: una partida en curso queda `compartida`, sin apuesta, con `plazo_jornada_min = plazo_jornada_horas × 60`; los checks rechazan apuesta > 0 en independiente y `ruleta` sin `tipo_ruleta`

**Checkpoint**: `pnpm db:migrate` aplica la 0020 sobre una base con datos y `pnpm test:integration -- migracion-0020` pasa.

---

## Fase 2: Fundacional (dominio, protocolo y pruebas existentes)

**Propósito**: tipos, parámetros y estados que comparten varias historias, y dejar en verde las pruebas que rompe el cambio de valores por defecto.

**⚠️ CRÍTICO**: ninguna historia empieza sin completar esta fase.

- [X] T004 [P] Sustituir `recompensaTorneo: 10` por `recompensa` (`version: 1`, `valorRival: { amateur: 0, intermedio: 1, avanzado: 2, pro: 4, humano: 4 }`, `baseCampeon: 10`, `topeTorneo: 50`, `porcentaje: { subcampeon: 50, semifinal: 25 }`, `participa: 2`, `topeDiario: 300`, `ventanaHoras: 24`, `maxTorneosMismoRival: 3`, `rivalDegradadoA: 'avanzado'`) y añadir `apuestaMaxima: 20` en `packages/domain/src/economia/parametros.ts`
- [X] T005 Ampliar `packages/domain/src/partida/partida.ts`: `Modo` con `'ruleta'` (`numParticipantes = 4`), `Modalidad = 'compartida' | 'independiente'`, `publica`, `apuesta`, `plazoJornadaMin` (en lugar de `plazoJornadaHoras`, validado contra `PLAZOS_JORNADA_MIN = [5, 15, 60, 240, 720, 1440]`, por defecto `PLAZO_JORNADA_MIN_DEFECTO = 60`), `tipoRuleta`; regla "apuesta > 0 exige compartida" y "modalidad por defecto: independiente si privada"; `PARAMETROS_SALA_PUBLICA = { anfitrionAusenteMin: 10, caducidadMin: 60, sondeoListaS: 3 }`; estado `en_copias` con los eventos `repartir_copias` (desde `en_draft`) y `terminar_copias` (a `terminada`), y `cerrar_admin` / `cerrar_version` desde `en_copias` a `abandonada`; helper `esModoDuelos(modo)` (true para `duelos` y `ruleta`). Exportar todo en `packages/domain/src/index.ts`
- [X] T006 [P] Pruebas de T005 en `packages/domain/tests/partida/partida.test.ts`: plazos admitidos y por defecto, apuesta solo en compartida, modalidad por defecto, transiciones nuevas y prohibidas, `esModoDuelos`
- [X] T007 Ampliar `CrearPartida` y `ResumenPartida` en `packages/protocol/src/http/partidas.ts` con los campos de [contracts/http-api.md](contracts/http-api.md) (`modo: 'ruleta'`, `publica`, `modalidad`, `apuesta` int 0..20, `plazoJornadaMin` en `5 | 15 | 60 | 240 | 720 | 1440`, `plazoJornadaHoras` obsoleto e ignorado, `ruleta: { tipo, formacion, estadoForma }` obligatorio con `modo: 'ruleta'`; y en el resumen `publica`, `modalidad`, `apuesta`, `plazoJornadaMin`, `tipoRuleta`, `bote`)
- [X] T008 [P] Ampliar `sala.actualizada` en `packages/protocol/src/ws/draft.ts` con `publica`, `modalidad`, `apuesta`, `bote`, `plazoJornadaMin`, `ruleta`, `caducaEn` y `participantes[].expulsable`, y añadir el mensaje `sala.expulsado { partidaId }` ([contracts/ws.md](contracts/ws.md))
- [X] T009 Guardar y leer los campos nuevos de la partida y del participante en `apps/server/src/persistencia/repos/partidas.ts` (`crear`, lectura y `anadirHumano`) y servirlos en `apps/server/src/actores/vistas.ts`; `apps/server/src/actores/gestor.ts` deja de usar `plazoJornadaHoras` y pasa `modalidad`, `publica`, `apuesta`, `plazoJornadaMin` y `tipoRuleta` al crear
- [X] T010 [P] Cambiar `apps/server/src/actores/torneo.ts` para calcular el vencimiento de jornada con `plazoJornadaMin × 60_000` (hoy `plazoJornadaHoras * 3600_000`, líneas ~168 y ~497)
- [X] T011 [P] Añadir la clave `apuestas: ['apagadas', 'activadas']` (por defecto `apagadas`) a `AJUSTES_CONOCIDOS` en `apps/server/src/ajustes/servicio.ts`; la consola (`apps/server/src/ajustes/cli.ts`) y el panel `/admin` la recogen solos
- [X] T012 Aplicar las correcciones 1 y 2: `partidaTrasDraft` de `apps/server/tests/helpers/partidas.ts` envía `modalidad: 'compartida'` por defecto; las pruebas que crean partidas con `plazasHumanas` ≥ 2 sin el ayudante añaden `modalidad: 'compartida'`, y las que envían `plazoJornadaHoras: 24` pasan a `plazoJornadaMin: 1440`, en `apps/server/tests/{contract,integration,seguridad}/` y en `apps/web/tests/e2e/{draft-varios,navegacion,torneo-asincrono}.spec.ts`; `apps/server/tests/integration/torneo-asincrono.test.ts` y los demás que cuenten horas de plazo se adaptan a minutos
- [X] T013 Añadir las claves `publicas`, `unirse`, `salir` y `expulsar` al `Limitador` de `apps/server/src/http/limitador.ts` (FR-011, R21)

**Checkpoint**: `pnpm test`, `pnpm test:integration` y `pnpm test:equivalence` en verde con la 0020 aplicada y sin ninguna funcionalidad nueva visible.

---

## Fase 3: User Story 3 - Más fragmentos por jugar con personas o en difícil (Priority: P1) 🎯 MVP

**Goal**: al terminar un torneo, cada humano cobra según el nivel real de sus rivales (sistema 2 ajustado), con desglose, topes y medidas contra el abuso.

**Independent Test**: torneos simulados con distinta mezcla de rivales cobran lo que dice la tabla de ejemplos de [recompensas.md](recompensas.md); el cierre repetido paga una sola vez.

### Tests for User Story 3 ⚠️

- [X] T014 [P] [US3] Prueba de tabla en `packages/domain/tests/economia/recompensa.test.ts` con todos los ejemplos del sistema 2 ajustado de `specs/019-pre-despliegue-fase-1/recompensas.md`: liga de 4 en solitario (Fácil ~11, Normal ~13, Difícil ~14, Extrema ~19, FR-022), tope de 50, porcentajes del resto de humanos (50 %, 25 %, 2) con redondeo hacia abajo, sin reparto si no hubo otro humano válido, rival degradado a avanzado (FR-025) y desglose (SC-005, SC-006)
- [X] T015 [P] [US3] Prueba del puesto final en `packages/domain/tests/economia/recompensa.test.ts`: liga por la clasificación con sus desempates; playoff, Duelos y Ruleta por la ronda en que cayó; mixto con la fase final primero (R6)
- [X] T016 [P] [US3] Prueba de integración en `apps/server/tests/integration/recompensas-torneo.test.ts`: un torneo de 4 con dos humanos paga a los dos según la tabla y escribe `recompensas_torneo` con `version_economia`; el humano que abandona no cobra ni cuenta como humano (FR-024); un humano sin correo confirmado cuenta como NPC; repetir `terminarTorneo` (doble comando y reinicio) paga una sola vez (FR-026)
- [X] T017 [P] [US3] Prueba de topes en `apps/server/tests/integration/recompensas-torneo.test.ts`: con 300 cobrados en las últimas 24 h no se cobra más hasta que la ventana baje del tope y el desglose marca `topeDiario`; el 4.º torneo en 24 h contra la misma cuenta la cuenta como NPC avanzado; las apuestas y `/api/dev/fragmentos` no cuentan para el tope (correcciones 3 y 4)

### Implementation for User Story 3

- [X] T018 [US3] Crear `packages/domain/src/economia/recompensa.ts` con `calcularRecompensas(entrada, parametros)`: recibe participantes con su puesto y su tipo de rival (`amateur | intermedio | avanzado | pro | humano | humanoDegradado`) y devuelve por humano `{ fragmentos, puesto, desglose: { base, porRival, topeTorneo, porcentaje }, rivalesHumanos }`; sin tope diario, que aplica el servidor. Exportar en `packages/domain/src/index.ts`
- [X] T019 [US3] Añadir a `packages/domain/src/economia/recompensa.ts` `puestoFinal(...)` por modo (R6) a partir de la clasificación y del cuadro que ya calcula `packages/domain/src/torneo/`
- [X] T020 [P] [US3] Añadir a `packages/domain/src/economia/recompensa.ts` `recompensaCampeonEstimada(plazas, dificultad, parametros)` para la lista pública (FR-002), con los NPC que rellenarían según `003/FR-038a`
- [X] T021 [US3] Repositorio de `recompensas_torneo` (insertar en transacción, leer por partida y usuario, suma de fragmentos y rivales humanos de las últimas 24 h) en `apps/server/src/persistencia/repos/torneo.ts`
- [X] T022 [US3] Clasificar a cada rival en `apps/server/src/actores/torneo.ts`: NPC por su nivel real (incluidos los añadidos a mano, FR-021); humano válido si `usuarios.emailVerified`, plantilla completa y `controladoPorNPC = false` al terminar (FR-024); humano degradado si ya cuenta 3 veces en 24 h para ese usuario (FR-025)
- [X] T023 [US3] Añadir `ServicioEconomia.pagarRecompensasTorneo(partidaId, resultados)` en `apps/server/src/economia/servicio.ts`: una transacción por cuenta con `bloquearSaldo`, tope diario por la suma de `recompensas_torneo` en 24 h (corrección 4), fila de `recompensas_torneo` y movimiento `recompensa_torneo` con la unicidad (usuario, motivo, partida) que ya existe. `recompensarTorneo` se queda como está (corrección 3)
- [X] T024 [US3] En `terminarTorneo` de `apps/server/src/actores/torneo.ts`, sustituir el pago al campeón con `PARAMETROS_ECONOMIA.recompensaTorneo` por `calcularRecompensas` + `pagarRecompensasTorneo` para todos los humanos
- [X] T025 [US3] Ruta `GET /api/partidas/:id/recompensa` en `apps/server/src/http/partidas.ts` con su esquema en `packages/protocol/src/http/partidas.ts` (desglose de FR-023 o `404` si no cobró; `bote` cuando exista)
- [X] T026 [P] [US3] Mostrar el desglose (puesto, cada tipo de rival, topes y, más adelante, bote) en `apps/web/src/pantallas/PantallaCampeon.tsx` y `apps/web/src/pantallas/PantallaDerrota.tsx`, leyendo `/api/partidas/:id/recompensa`; con tope diario, explicar por qué no cobra

**Checkpoint**: la tabla de recompensas.md pasa entera y una liga ganada en Extrema paga más que en Fácil. US3 se puede desplegar sola.

---

## Fase 4: User Story 1 - Hostear un torneo buscando jugadores (Priority: P1)

**Goal**: el anfitrión publica su torneo, ve quién entra, expulsa, empieza cuando quiere y las plazas libres se llenan con NPC; todos juegan con lo suyo.

**Independent Test**: A crea un torneo público, B se une desde la lista y C por código; A expulsa a C, empieza y las plazas restantes son NPC; B recibe cartas de la expansión de A sin que cambien su colección ni su saldo.

### Tests for User Story 1 ⚠️

- [X] T027 [P] [US1] Prueba de integración en `apps/server/tests/integration/sala-publica.test.ts`: crear pública (invitado → `403 SOLO_REGISTRADOS`), no arranca al vencer `busquedaS`, arranca al llenarse o con «Empezar» y rellena NPC por dificultad (FR-005, FR-007); con reloj falso, se cancela a los 60 min o con el anfitrión 10 min desconectado; si el anfitrión sale, se cancela (FR-006)
- [X] T028 [P] [US1] Prueba de integración en `apps/server/tests/integration/expulsar.test.ts`: solo el anfitrión (`403 SOLO_ANFITRION`), no a sí mismo ni a un NPC (`400 NO_EXPULSABLE`), no tras empezar (`409 PARTIDA_INICIADA`); el expulsado recibe `sala.expulsado` y el aviso `expulsado`, y unirse por código responde `403 EXPULSADO` en 100 intentos (SC-003); `salir` libera la plaza y es idempotente (`204`)
- [X] T029 [P] [US1] Prueba de la regla del anfitrión en `apps/server/tests/integration/pool-anfitrion.test.ts` (SC-004, R5): un jugador sin la expansión ni el pase recibe cartas de la expansión con el nivel de rareza del anfitrión, y su colección y su saldo no cambian

### Implementation for User Story 1

- [X] T030 [US1] En `apps/server/src/actores/sala.ts`, una partida pública no programa `busqueda`: programa `caducidad-sala` a `publicadaEn + caducidadMin` y `anfitrion-ausente` a los `anfitrionAusenteMin` de desconectarse el anfitrión (generalizando `alCambiarConexion`), y al vencer llama a `cancelarPartida`; al llenarse empieza sola (R4)
- [X] T031 [US1] Acciones `salir` (humano no anfitrión, en `buscando`; si es el anfitrión de una pública, cancela) y `expulsar` (solo anfitrión, solo en `buscando`) en `apps/server/src/actores/sala.ts`, dentro de `ControladorPartida.ejecutar`: borran la fila de `participantes`, insertan en `expulsiones` (solo expulsar), emiten `sala.actualizada`, envían `sala.expulsado` y crean el aviso con `apps/server/src/avisos/servicio.ts`
- [X] T032 [US1] `unirse` en `apps/server/src/actores/sala.ts` consulta `expulsiones` y responde `EXPULSADO` (R2, R3); repositorio de `expulsiones` en `apps/server/src/persistencia/repos/partidas.ts`
- [X] T033 [US1] Rutas `POST /api/partidas/:id/salir` y `POST /api/partidas/:id/expulsar` (`{ participanteId }`) en `apps/server/src/http/partidas.ts` con sus esquemas en `packages/protocol/src/http/partidas.ts` y las claves del limitador de T013; `POST /api/partidas` acepta `publica` y fija `publicada_en`
- [X] T034 [US1] Enviar en `sala.actualizada` (`apps/server/src/actores/sala.ts`, `resumenSala`) `publica`, `caducaEn` y `expulsable` por participante
- [X] T035 [P] [US1] En `apps/web/src/pantallas/CrearPartida.tsx`, interruptor «Buscar jugadores» solo para registrados ([contracts/ui.md](contracts/ui.md))
- [X] T036 [US1] En `apps/web/src/pantallas/Sala.tsx`, etiqueta de pública con la cuenta atrás de `caducaEn`; para el anfitrión, «Expulsar» por humano con confirmación (`Dialogo`) y «Empezar»; para el resto, «Salir de la sala»; al recibir `sala.expulsado`, aviso y vuelta a `/buscar-torneos`

**Checkpoint**: escenario A del quickstart, pasos 1, 3, 4 y 6.

---

## Fase 5: User Story 2 - Buscar torneos y unirse (Priority: P1)

**Goal**: una persona registrada ve los torneos públicos con todo lo necesario para decidir y se une con un toque.

**Independent Test**: con tres torneos públicos de modos distintos, la lista los muestra con sus datos, se actualiza al llenarse o empezar uno y unirse lleva a su sala.

### Tests for User Story 2 ⚠️

- [X] T037 [P] [US2] Prueba de contrato en `apps/server/tests/contract/publicas.test.ts`: `GET /api/partidas/publicas` devuelve la forma de [contracts/http-api.md](contracts/http-api.md), filtra por `modo`, excluye llenas, empezadas, canceladas y las de las que el usuario fue expulsado, y la ven los invitados
- [X] T038 [P] [US2] Prueba de carrera en `apps/server/tests/integration/union-simultanea.test.ts`: 50 uniones a la última plaza a la vez dejan exactamente las plazas y el resto recibe `409 PARTIDA_COMPLETA` (FR-010, SC-003); unirse respeta el cupo de partidas simultáneas de la cuenta
- [X] T039 [P] [US2] e2e en `apps/web/tests/e2e/buscar-torneos.spec.ts`: desde la portada, encontrar un torneo y llegar a su sala en < 30 s (SC-001); el torneo desaparece en ≤ 5 s al llenarse (SC-002); el invitado ve la lista y al unirse se le pide registrarse

### Implementation for User Story 2

- [X] T040 [US2] Índice en memoria de partidas públicas en `buscando` en `apps/server/src/actores/gestor.ts`, actualizado al crear, unirse, salir, expulsar, empezar y cancelar, y reconstruido al rehidratar al arrancar (R1)
- [X] T041 [US2] Ruta `GET /api/partidas/publicas` (query `modo?`) en `apps/server/src/http/partidas.ts` con su esquema en `packages/protocol/src/http/partidas.ts`: sirve el índice sin consultar la BD salvo las expulsiones del usuario, con plazas, dificultad, nivel de rareza (`no_aplica` en Ruleta), colecciones, Duelos/Ruleta, modalidad, plazo, apuesta y `recompensaCampeonEstimada` (T020)
- [X] T042 [US2] Crear `apps/web/src/pantallas/BuscarTorneos.tsx`: tarjetas con los datos de FR-002, filtro por modo arriba, sondeo cada 3 s solo con la pestaña visible (`document.visibilityState`), «Unirse» (invitado → diálogo de registro), `EstadoVacio` con «Crear partida» y sin desplazamiento en las pantallas de referencia (Principio XI)
- [X] T043 [US2] Registrar la ruta `/buscar-torneos` en `apps/web/src/app/Rutas.tsx` y añadir el botón «Buscar torneos» junto a «Crear partida» en `apps/web/src/pantallas/Inicio.tsx`

**Checkpoint**: escenario A del quickstart completo. US1 + US2 forman el emparejamiento y se pueden desplegar juntas.

---

## Fase 6: User Story 7 - Dos modalidades de torneo: compartida e independiente (Priority: P2)

**Goal**: la compartida pasa a plazos en minutos con regla de inactividad; la independiente da a cada humano su copia del torneo tras el draft.

**Independent Test**: dos partidas iguales de 4 humanos, una en cada modalidad: en la compartida un solo cuadro y jornadas acotadas por el plazo; en la independiente, un humano termina su torneo sin que los demás hagan nada y sus rivales humanos tienen las cartas que draftearon.

### Tests for User Story 7 ⚠️

- [X] T044 [P] [US7] Prueba de integración en `apps/server/tests/integration/plazos-inactividad.test.ts`: con 5 min, cada jornada se cierra a los 5 min y el aviso llega a falta de 1 min 15 s (`min(plazo/4, 2 h)`); tras dos plazos seguidos sin abrir nada el participante pasa a `controlado_por_npc`; abrir un partido o fijar un once pone `plazos_sin_jugar` a 0; una liga de 4 con 1 h termina en ≤ 6 h de reloj falso (SC-017)
- [X] T045 [P] [US7] Prueba de integración en `apps/server/tests/integration/copias.test.ts`: una privada de 3 humanos independiente crea 3 hijas al terminar el draft con semilla `derivarSemilla(semilla, 'copia:<participanteId>')`; en la hija de A, los equipos de B y C son NPC `pro` con exactamente sus cartas, nombre, escudo y equipación (SC-016); A juega su torneo entero sin que B ni C hagan nada; la madre pasa a `terminada` cuando terminan o se abandonan todas; cerrar la madre cierra las hijas; un humano que abandona el draft no tiene copia y su equipo aparece igual
- [X] T046 [P] [US7] Prueba de recompensa en la copia en `apps/server/tests/integration/copias.test.ts` (R11): un rival drafteado por un humano válido vale 4 y cuenta como humano rival para el reparto y para el límite de 3 torneos/24 h; quien no gana su copia cobra su porcentaje

### Implementation for User Story 7

- [X] T047 [US7] Regla de inactividad en `apps/server/src/actores/torneo.ts`: al vencer un plazo, suma 1 a `plazos_sin_jugar` de quien no abrió su partido ni fijó un once; a 2, `controlado_por_npc = true` (y, desde la fase 7, apuesta `perdida`); reiniciar a 0 al abrir un partido o fijar un once; programar el aviso de fin de plazo a `min(plazo/4, 2 h)` del vencimiento (R12)
- [X] T048 [US7] Añadir `plazosSinJugar` (solo para el propio participante) y `dirigidoPorIA` a `torneo.estado` en `packages/protocol/src/ws/torneo.ts` y enviarlos desde `apps/server/src/actores/torneo.ts`
- [X] T049 [US7] Crear `apps/server/src/actores/copias.ts`: en una transacción, una partida hija por humano activo (`partida_origen_id`, `modalidad = 'independiente'`, `plazas_humanas = 1`, semilla derivada), participantes copiados (dueño humano; otros humanos como NPC `pro` con `origen_participante_id`, nombre, escudo, equipaciones y cosméticos; NPC con su nivel) y plantillas copiadas; la hija entra en `en_torneo` por el camino del torneo en solitario y la madre pasa a `en_copias` (R10)
- [X] T050 [US7] Al terminar el draft en `apps/server/src/actores/draft.ts` (y en la preparación de Duelos de `apps/server/src/actores/duelos.ts`), si la partida es independiente con más de un humano activo, llamar a `repartir_copias` en lugar de `terminar_draft`; la recolocación del once ocurre en la hija
- [X] T051 [US7] En `apps/server/src/actores/torneo.ts`, al terminar o abandonarse una hija, comprobar si quedan hermanas abiertas y, si no, `terminar_copias` en la madre; en `apps/server/src/admin/` cerrar la madre cierra sus hijas
- [X] T052 [US7] Recompensa en la hija (R11): en la clasificación de rivales de T022, un NPC con `origen_participante_id` de un humano válido de la madre cuenta como humano rival (`apps/server/src/actores/torneo.ts`)
- [X] T053 [US7] `GET /api/mis-partidas` (`apps/server/src/actores/misPartidas.ts`) muestra la hija en lugar de la madre en `en_copias`, con `modalidad` y `partidaOrigenId`; el cupo de partidas simultáneas cuenta la hija y no la madre (`apps/server/src/actores/gestor.ts`)
- [X] T054 [US7] Ruta `GET /api/partidas/:id/copias` en `apps/server/src/http/partidas.ts` con su esquema en `packages/protocol/src/http/partidas.ts`: solo participantes de la madre; `partidaId` solo para la copia propia; `en_juego` para las abiertas (FR-045)
- [X] T055 [P] [US7] En `apps/web/src/pantallas/CrearPartida.tsx`, selector de modalidad solo con más de una plaza humana (con una línea que explica cada una) y selector de plazo de 6 valores (5 min … 24 h, 1 h por defecto) solo en compartida; enviar `plazoJornadaMin` en lugar de `plazoJornadaHoras`
- [X] T056 [P] [US7] Mostrar la modalidad y el plazo en `apps/web/src/pantallas/Sala.tsx` y en las tarjetas de `apps/web/src/pantallas/BuscarTorneos.tsx`; mostrar «dirigido por la IA» en la vista del torneo (`apps/web/src/pantallas/Torneo.tsx`)
- [X] T057 [P] [US7] Tabla «Cómo le fue a cada uno» en `apps/web/src/pantallas/PantallaCampeon.tsx` y `apps/web/src/pantallas/PantallaDerrota.tsx` cuando la partida tiene `partidaOrigenId`, leyendo `/api/partidas/:origen/copias`
- [X] T058 [US7] Añadir `MODALIDAD=independiente` a `tools/load/beta-100.js` (90 partidas de 8 humanos → 720 copias; `compartida` por defecto, corrección 1) y documentarlo en `tools/load/README.md`
- [X] T059 [US7] **Persona:** ejecutar `MODALIDAD=independiente k6 run tools/load/beta-100.js` contra el entorno de carga y anotar el resultado frente a los umbrales de `tools/load/README.md` en `specs/019-pre-despliegue-fase-1/carga-independiente.md` (FR-046, R13); si falla, abrir la tarea de escalonar la primera jornada NPC contra NPC. **Hecho (2026-12-07, un solo equipo, `LIMITE_PARTIDA_S=3600`):** 100 partidas terminadas, 0 bloqueadas, 0 errores de WebSocket; fallan `entrega_sobre_ms` (2,41 s), `apertura_ms` (4,8 s) y `http_req_failed` (42,9 %, «Siguiente jornada» espera a los NPC contra NPC: T137). **Decisión de Richard (2026-12-11):** la 019 se cierra
  con la p95 de `jornada_npc_ms` (12,9 s tras T141) y `entrega_sobre_ms` sin cumplir en un solo equipo; pasan a la
  spec 020 y a 009/T036 (spec.md, Clarifications, sesión 2026-12-11)

**Checkpoint**: escenario D del quickstart.

---

## Fase 7: User Story 4 - Apostar fragmentos entre jugadores (Priority: P2)

**Goal**: en la compartida, el anfitrión fija una apuesta de 0 a 20; se retiene al unirse y el mejor humano se lleva el bote; apagadas por defecto.

**Independent Test**: un torneo de 4 humanos con apuesta de 10: se retienen 10 a cada uno, el campeón cobra 40 y la suma de saldos de las cuatro cuentas antes y después solo difiere en las recompensas.

### Tests for User Story 4 ⚠️

- [X] T060 [P] [US4] Prueba de `repartirBote` en `packages/domain/tests/economia/bote.test.ts`: campeón humano; campeón NPC → mejor humano activo; empatados a partes iguales con el resto al que cayó ante el campeón o, en liga, al primero por desempates; los que abandonaron o pasaron a la IA no cobran (FR-033, FR-034)
- [X] T061 [P] [US4] Prueba de invariante en `apps/server/tests/integration/apuestas.test.ts` (SC-007): para torneos terminados, cancelados, cerrados por un administrador, con abandonos, con inactividad y con reinicio a mitad de `terminarTorneo`, `Σ retenidas = Σ devueltas + Σ bote` y la suma de saldos antes y después solo difiere en `recompensas_torneo`; ningún bote se paga dos veces. **Retirada (2026-12-11):** las apuestas no se van a activar nunca (decisión de Richard), así que la prueba se borró con T062; la lógica sigue en `apps/server/src/actores/apuestas.ts` y la cubre `tests/seguridad/spec019.test.ts`
- [X] T062 [P] [US4] Prueba de reglas en `apps/server/tests/integration/apuestas.test.ts`: sin saldo → `422 SALDO_INSUFICIENTE`; sin `apuestaAceptada` igual a la apuesta → `409 APUESTA_NO_ACEPTADA`; apuesta en independiente → `400 APUESTA_SOLO_COMPARTIDA`; ajuste apagado → `409 APUESTAS_APAGADAS` y las ya creadas terminan con sus reglas; salir, expulsar y «un solo humano al empezar» devuelven; salir y volver a unirse retiene de nuevo sin chocar con los índices

### Implementation for User Story 4

- [X] T063 [US4] Añadir `repartirBote(participantes, puestos, bote)` a `packages/domain/src/economia/recompensa.ts` (FR-033) y exportarlo
- [X] T064 [US4] Añadir a `apps/server/src/economia/servicio.ts` `retenerApuesta`, `devolverApuesta` y `pagarBote`, que reciben la transacción del cambio de estado, usan `bloquearSaldo` y escriben los movimientos `apuesta_retenida` / `apuesta_devuelta` (referencia = participante) y `bote` (referencia = partida) y `participantes.apuesta_estado` (R8)
- [X] T065 [US4] Retener al crear (anfitrión) en `apps/server/src/actores/gestor.ts` y al unirse en `apps/server/src/actores/sala.ts` (`anadirHumano`), con `apuestaAceptada` obligatoria; rechazar `apuesta > 0` si el ajuste `apuestas` está `apagadas` (lectura sin reiniciar, como `identidad_cartas`)
- [X] T066 [US4] Devolver en salir, expulsar (T031), cancelar y caducar (`cancelarPartida`), cierre de administrador (`apps/server/src/admin/`) y al empezar el draft con un solo humano (FR-032), en la misma transacción que el cambio de estado
- [X] T067 [US4] Marcar `perdida` al abandonar (`abandonar` de `apps/server/src/actores/torneo.ts`) y al pasar a la IA por inactividad (T047)
- [X] T068 [US4] En `terminarTorneo` de `apps/server/src/actores/torneo.ts`, repartir el bote con `repartirBote` + `pagarBote` antes de la recompensa; `GET /api/partidas/:id/recompensa` incluye `bote`; `sala.actualizada` y `ResumenPartida` envían `apuesta` y `bote`
- [X] T069 [US4] `apuestas_explicadas_en` en `apps/server/src/persistencia/repos/perfiles.ts` y en `GET /api/perfil` (`packages/protocol/src/http/perfil.ts`): se fija la primera vez que se acepta una apuesta
- [X] T070 [P] [US4] En `apps/web/src/pantallas/CrearPartida.tsx`, deslizador de apuesta 0..20 con el saldo al lado, oculto con las apuestas apagadas o en independiente; elegir apuesta fija «compartida» y deshabilita la otra
- [X] T071 [P] [US4] Diálogo de FR-037 en `apps/web/src/pantallas/BuscarTorneos.tsx` (y al unirse por código desde `apps/web/src/pantallas/Sala.tsx`): la primera vez, qué se arriesga y cómo se reparte el bote; después, solo el importe; envía `apuestaAceptada`
- [X] T072 [P] [US4] Apuesta y bote en `apps/web/src/pantallas/Sala.tsx`, en las tarjetas de `BuscarTorneos.tsx` y lo cobrado del bote en `PantallaCampeon.tsx` / `PantallaDerrota.tsx`; el historial de fragmentos muestra los tres motivos nuevos con su texto

**Checkpoint**: escenario C del quickstart, con `pnpm --filter @fbd/server ajuste apuestas activadas` y de vuelta a `apagadas`.

---

## Fase 8: User Story 5 - Modo Ruleta (Priority: P2)

**Goal**: hasta 4 humanos arman su once girando una ruleta de condiciones; tras 11 tiradas se juega como Duelos.

**Independent Test**: una Ruleta de 4 humanos termina con 11 cartas por equipo, un portero cada uno y cada carta en un hueco, y sigue por Duelos.

### Tests for User Story 5 ⚠️

- [X] T073 [P] [US5] Pruebas de condiciones y generación en `packages/domain/tests/ruleta/generar.test.ts`: `cumple` para los 7 tipos; solo entran condiciones con ≥ 16 cartas en el pool; tamaño `11 × participantes` (común) u `11` (individual) más un 25 %; 100 semillas → 100 ruletas distintas y la misma semilla → la misma ruleta (SC-009)
- [X] T074 [P] [US5] Prueba de 1000 drafts simulados en `packages/domain/tests/ruleta/draft1000.test.ts` con 4 participantes, formaciones distintas, ruleta común e individual y pools mínimos: 11 cartas, una por hueco, exactamente un portero, ninguna tirada con menos de 4 cartas, ofertas de una ronda sin cartas repetidas y ninguna carta elegida dos veces (SC-008, FR-064 a FR-068); en menos de 30 s
- [X] T075 [P] [US5] Prueba de ofertas en `packages/domain/tests/ruleta/oferta.test.ts`: último hueco de portero → 4 porteros (escenario 6); cadena de FR-068 (fuera de posición → nuevo giro sin gastar ronda → 4 cartas sin condición); nunca un jugador de campo al hueco de portero; condición quitada para todos (común) o solo para quien la sacó (individual); elección automática = mayor media que encaja
- [X] T076 [P] [US5] Prueba de integración en `apps/server/tests/integration/ruleta.test.ts`: crear con `ruleta` (`numParticipantes = 4`, NPC por dificultad), turnos con límite y elección automática, reconexión, `CARTA_NO_OFRECIDA`, `HUECO_INVALIDO`, `RONDA_CERRADA`, `YA_ELEGIDO` idempotente con el mismo `requestId`; al terminar, plantillas de 11 y la partida sigue por la preparación de Duelos
- [X] T077 [P] [US5] e2e de 4 humanos de punta a punta (draft, recolocación y torneo) en `apps/web/tests/e2e/ruleta.spec.ts` (SC-010)

### Implementation for User Story 5

- [X] T078 [P] [US5] Crear `packages/domain/src/ruleta/condiciones.ts`: tipo `Condicion` de [data-model.md](data-model.md) (`seleccion`, `stat` con `minimo`, `virtud`, `defecto`, `demarcacion`, `nivel` con `minimo`, `coleccion`), `cumple(condicion, jugador)` y `textoCondicion` («Jugador inglés», «Regate 85 o más», «Crack o superior»…)
- [X] T079 [US5] Crear `packages/domain/src/ruleta/generar.ts` con `generarRuleta(pool, semilla, tipo, participantes)` (umbrales de stat 80/85/90, filtro ≥ 16 cartas, barajado con la semilla, margen del 25 %) (R14)
- [X] T080 [US5] Crear `packages/domain/src/ruleta/oferta.ts`: `EstadoRuleta`, `tirada` y `ofrecer` con FR-064 a FR-068 y la lectura de R15 (posición natural; fuera de posición como excepción; portero solo al hueco de portero), orden de asiento que rota cada ronda, semillas `derivarSemilla(semilla, 'ruleta:<ronda>:<participante>')`, `aplicarEleccion` y `eleccionAutomatica`
- [X] T081 [US5] Crear `packages/domain/src/ruleta/npc.ts`: elección de los NPC con los errores de su nivel (mismos parámetros `npc.errores` que el draft de sobres, FR-070); y `packages/domain/src/ruleta/index.ts` con las exportaciones, añadidas a `packages/domain/src/index.ts`
- [X] T082 [US5] Crear `packages/protocol/src/ws/ruleta.ts` con `ruleta.estado`, `ruleta.tirada`, `ruleta.elegir`, `ruleta.eleccion_auto`, `ruleta.terminada` y sus errores ([contracts/ws.md](contracts/ws.md)); exportarlo
- [X] T083 [US5] Repositorio de `ruletas` y `tiradas` en `apps/server/src/persistencia/repos/draft.ts` (guardar la ruleta al empezar, cada tirada y cada elección; reconstruir el estado desde la semilla y las elecciones guardadas)
- [X] T084 [US5] Crear `apps/server/src/actores/ruleta.ts` con el esqueleto de `apps/server/src/actores/draft.ts`: 11 rondas simultáneas con el límite de turno del draft, elección automática al vencer, NPC, desconexión, reconexión y abandono (NPC que ocupa la plaza); al terminar, plantillas de 11 en `plantillas`, once en la configuración de Duelos y la partida sigue por `apps/server/src/actores/duelos.ts`
- [X] T085 [US5] Enrutar `modo: 'ruleta'` en `apps/server/src/actores/gestor.ts` y `apps/server/src/actores/sala.ts` (iniciar la Ruleta en lugar del draft de sobres) y sustituir las comprobaciones `modo === 'duelos'` del servidor y de la web por `esModoDuelos(modo)`; los mensajes de `ruleta.elegir` llegan por `apps/server/src/ws/`
- [X] T086 [P] [US5] En `apps/web/src/pantallas/CrearPartida.tsx`, modo Ruleta con formación común y Estado de forma (reutilizando `apps/web/src/componentes/ConfigDuelos.tsx`), tipo de ruleta (común / individual) y nivel de rareza «No aplica» (FR-074); en `SelectorModo.tsx`, el modo nuevo
- [X] T087 [US5] Crear `apps/web/src/pantallas/Ruleta.tsx` en tres columnas sin desplazamiento ([contracts/ui.md](contracts/ui.md)): ruleta con su giro hasta la `condicion` del servidor y las condiciones usadas; las 4 cartas (`CartaMesa`); el once sobre `CampoEquipo` con huecos libres resaltados y el tiempo restante; si la carta encaja en varios huecos, se resaltan y se toca el hueco; con `prefers-reduced-motion`, fundido en lugar de giro. Registrar la ruta en `apps/web/src/app/Rutas.tsx`
- [X] T088 [P] [US5] Mostrar formación, Estado de forma y tipo de ruleta en `apps/web/src/pantallas/Sala.tsx` y en las tarjetas de `BuscarTorneos.tsx`

**Checkpoint**: escenario E del quickstart.

---

## Fase 9: User Story 6 - Dorsos, marcos y césped en la tienda (Priority: P2)

**Goal**: tres tipos nuevos de cosmético que se compran, se eligen en el perfil y se ven en el juego, con placeholders hasta las imágenes definitivas.

**Independent Test**: comprar un dorso, un marco y un césped, elegirlos en el perfil y verlos al abrir un sobre, en la alineación y en un partido 2D.

### Tests for User Story 6 ⚠️

- [X] T089 [P] [US6] Prueba de `contrasteCesped` en `packages/domain/tests/cosmeticos/cesped.test.ts`: fórmula WCAG contra los colores de chapas, nombres y líneas de `docs/diseno/DESIGN.md`; rechaza < 4,5:1 (texto) o < 3:1 (gráficos) (FR-087, SC-013)
- [X] T090 [P] [US6] Prueba de integración en `apps/server/tests/integration/cosmeticos.test.ts`: comprar y elegir los tres tipos; `403 NO_POSEIDO` al elegir uno no poseído; invitados solo con los de por defecto; el participante copia dorso, marco y césped al unirse y el rival los ve; un cosmético retirado se conserva; `pnpm seed` rechaza activar un césped sin contraste
- [X] T091 [P] [US6] e2e en `apps/web/tests/e2e/cosmeticos.spec.ts`: comprar y elegir dorso, marco y césped (< 1 min cada uno, SC-011) y verlos en apertura de sobre, plantilla, duelo, Formación y partido 2D como local; prueba visual que recorre los marcos a la venta con una carta de cada nivel y comprueba que el indicador de rareza queda encima (FR-086)

### Implementation for User Story 6

- [X] T092 [US6] Añadir `'dorso' | 'marco' | 'cesped'` a `TipoCosmetico` en `packages/domain/src/cosmeticos/tipos.ts`, con `datos` del césped `{ colores: string[], contraste: { texto: number, graficos: number } }`, del marco `{ estilo: string }` y `placeholder?: true` en todos (data-model §7)
- [X] T093 [US6] Crear `packages/domain/src/cosmeticos/cesped.ts` con `contrasteCesped(colores)` y exportarlo en `packages/domain/src/cosmeticos/index.ts`; la validación del catálogo de cosméticos que usa `pnpm seed` la aplica
- [X] T094 [US6] Añadir a `data/cosmeticos.json` los gratuitos por defecto `dorso-original`, `marco-original` (solo el color de rareza actual) y `cesped-original`, y 3 placeholders de pago por tipo con `"placeholder": true` (FR-081)
- [X] T095 [US6] Generar los placeholders como SVG propios sencillos en `tools/fixtures/src/cosmeticos.ts` y escribirlos en `apps/web/public/cosmeticos/{dorsos,marcos,cespedes}/`; ampliar el comando `imagenes` con `--dorsos <dir> --marcos <dir> --cespedes <dir>` (WebP, completa `data/cosmeticos.json` sin pisar lo editado, quita `placeholder`) (R19)
- [X] T096 [US6] `PUT /api/perfil/aspecto` acepta `dorso`, `marco` y `cesped` en `apps/server/src/http/aspecto.ts` y `packages/protocol/src/http/perfil.ts`; `GET /api/cosmeticos` y `GET /api/tienda` devuelven los tipos nuevos con `datos` y `placeholder` (`packages/protocol/src/http/cosmeticos.ts`, `apps/server/src/http/tienda.ts`); el participante copia los tres al unirse en `apps/server/src/persistencia/repos/partidas.ts` (R17) y los NPC e invitados llevan null
- [X] T097 [P] [US6] Apartados Dorsos, Marcos y Césped con previsualización grande (dorso sobre carta boca abajo, marco sobre una carta real de cada nivel, césped con una alineación de ejemplo) en `apps/web/src/componentes/TiendaCosmeticos.tsx`
- [X] T098 [P] [US6] Crear `apps/web/src/componentes/SelectorDorso.tsx`, `SelectorMarco.tsx` y `SelectorCesped.tsx` con el patrón de `SelectorEscudo.tsx` y añadirlos a `apps/web/src/pantallas/Perfil.tsx`
- [X] T099 [US6] Aplicar el dorso en `apps/web/src/componentes/AperturaSobre.tsx`, `CartaMesa.tsx` (revelado del draft y de la Ruleta: el del que mira) y `secuenciaDuelos.ts` (el del dueño), con el de por defecto si la imagen no carga (FR-089)
- [X] T100 [US6] Aplicar el marco como capa exterior en `apps/web/src/componentes/CartaJugador.tsx`, `VistaCarta.tsx` y `FichaCartaColeccion.tsx` (las propias), con el indicador de rareza siempre por encima (FR-086), y pasarlo en plantilla, alineación, partido, duelos y resumen
- [X] T101 [US6] Aplicar el césped en `apps/web/src/componentes/CampoEquipo.tsx` (el propio) y en `apps/web/src/pantallas/Partido2D.tsx` (el del equipo local)

**Checkpoint**: escenario F del quickstart, pasos 1 a 3 (con placeholders).

---

## Fase 10: Identidad alternativa de las 396 cartas (INI-11; FR-100 a FR-105)

**Propósito**: plan B de derechos de imagen con buen aspecto y cierre de INI-11. No es una historia: no lleva etiqueta.

**La identidad alternativa es nombre, retrato y fondo**: el fondo de las 396 cartas muestra al futbolista, así que cambiar solo el retrato no basta. Hoy `conIdentidad` ya lo cambia por el fondo genérico de la demarcación; con T119, cada carta tendrá su fondo alternativo.

**La identidad alternativa nunca se ve en la versión original** (FR-105): los nombres, retratos y fondos solo se guardan en `identidad_alternativa` y solo se muestran con `identidad_cartas = alternativa`. Ese ajuste se activa **solo para probar**, en la base de datos de las pruebas de integración o, en el escenario G del quickstart, sobre el servidor de desarrollo y volviendo a `real` al acabar. Nunca se activa en producción sin decisión de la persona responsable. Los retratos y fondos se importan en la fase 12.

- [X] T102 [P] Ampliar la validación de `tools/fixtures/src/coreReal.ts` y `tools/fixtures/src/expansiones.ts` (con lo común en `packages/domain/src/catalogo/validar.ts`): cobertura de `identidad_alternativa` (`nombre`, `apellidos`, `nombre_carta`, `imagen`, `imagen_bg`), que `imagen_bg` alternativo nunca apunte a `/cartas/fondos/jugadores/` (los fondos reales), nombres alternativos repetidos y coincidencias con cualquier nombre real del catálogo (normalizado sin tildes ni mayúsculas); los sumarios `specs/008-datos-reales-core/sumario.md` y `specs/016-expansiones-reales/sumario.md` dicen «N de 396 con identidad alternativa» (FR-103)
- [X] T103 Proponer `identidad_alternativa.nombre`, `apellidos` y `nombre_carta` de las 300 cartas de `data/core-real.json` y las 96 de `data/expansiones-reales.json`, que no identifiquen a nadie real ni se repitan (FR-102), y dejar la validación de T102 en verde para los nombres. Solo se escriben en `identidad_alternativa`: `nombre`, `apellidos` y `nombre_carta` de la identidad real no se tocan
- [X] T104 **Persona:** revisar los 396 nombres alternativos propuestos en T103 y aprobarlos o corregirlos
- [X] T119 [P] Añadir `imagen_bg?: string` a `IdentidadAlternativa` en `packages/domain/src/catalogo/tipos.ts` y aceptarlo en `packages/domain/src/catalogo/validar.ts`; en `conIdentidad` de `packages/domain/src/catalogo/identidad.ts`, con «alternativa», usar `identidad_alternativa.imagen_bg` si existe y, si no, el fondo genérico de la demarcación como hoy (nunca el real); con «real», nada cambia. Pruebas en `packages/domain/tests/catalogo/identidad.test.ts` para los tres casos. El seed y la API ya llevan `identidad_alternativa` donde hoy llevan `imagen`: comprobar que `imagen_bg` viaja igual
- [X] T105 [P] Crear `tools/fixtures/src/identidadAlternativa.ts` y el script `identidad-alternativa` en `tools/fixtures/package.json`, con el mismo mecanismo que `tools/fixtures/src/fondosCore.ts` (id al principio del nombre del fichero; plan con faltan, sobran y repetidos que no se aplica si no cuadra) para las 396 cartas de Core y expansiones: `--retratos <dir>` → WebP en `apps/web/public/cartas/retratos-alternativos/<id>.webp` e `identidad_alternativa.imagen`; `--fondos <dir>` → WebP de 600 × 900, calidad 80, en `apps/web/public/cartas/fondos-alternativos/<id>.webp` e `identidad_alternativa.imagen_bg`; se puede pasar uno solo de los dos; escribe en `data/core-real.json` y `data/expansiones-reales.json` sin tocar nada más. Pruebas del emparejamiento en `tools/fixtures/tests/identidadAlternativa.test.ts` (FR-104)
- [X] T106 [P] Prueba en `apps/server/tests/integration/identidad-cartas.test.ts`, que activa el ajuste solo en su base de datos de pruebas: con `identidad_cartas = real` (el valor por defecto), ningún nombre, retrato ni fondo alternativo aparece en las respuestas de colección, draft, alineación y partido; con `alternativa`, ninguna carta cae en el nombre genérico de reserva, ningún fondo apunta a `/cartas/fondos/jugadores/` y las partidas creadas antes del cambio siguen con la identidad real; y en `packages/engine/tests/` o `pnpm test:equivalence`, un mismo partido con la misma semilla da el mismo resultado con las dos identidades (SC-018)

**Checkpoint**: escenario G del quickstart, pasos 2 a 4, sin retratos ni fondos (las cartas muestran el nombre alternativo con la silueta y el fondo genérico de su demarcación), y de vuelta a `real`.

---

## Fase 11: Pulido, seguridad y cierre

**Propósito**: lo que cruza historias y las condiciones de cierre de la spec.

- [X] T108 [P] Ataques nuevos en `apps/server/tests/seguridad/`: unirse expulsado o por encima del cupo, expulsar sin ser anfitrión, apostar sin saldo o con el ajuste apagado, cobrar dos veces recompensa o bote, elegir en la Ruleta una carta no ofrecida o un hueco ajeno, leer la copia ajena en `/copias` y abusar de `publicas` por encima del límite (R21)
- [X] T109 Ejecutar `pnpm seguridad`, regenerar `specs/017-auditoria-seguridad-roles/verificacion.md` y repetir la auditoría sobre lo nuevo (lista, unirse, salir, expulsar, apuestas, recompensas y Ruleta) en `specs/017-auditoria-seguridad-roles/cumplimiento.md`
- [X] T110 [P] Validación de cierre de cosméticos en `tools/fixtures/src/cosmeticos.ts` (o en `pnpm seed`): falla si queda algún cosmético con `placeholder: true` activo y a la venta (SC-014)
- [X] T113 **Persona:** aceptar o descartar la recomendación de `specs/019-pre-despliegue-fase-1/viabilidad-apuestas-streaming.md` y registrar la decisión en ese fichero (SC-015, FR-050)
- [X] T114 [P] Actualizar `docs/juego/sonidos.md` si la Ruleta o la expulsión añaden sonidos, y `graphify update .` tras los cambios de código
- [X] T115 Ejecutar `pnpm test`, `pnpm test:integration`, `pnpm test:equivalence`, `pnpm e2e` y el [quickstart.md](quickstart.md) salvo F.3, F.4 y G.1, que esperan a las imágenes de la fase 12; la huella `packages/engine/tests/fixtures/huella-018.json` no cambia **Hecho (2026-12-09):** `pnpm test` 1539 de 1539; `pnpm test:equivalence` 134 de 134 y la huella sin cambios; `pnpm test:integration` 332 de 332, tras corregir una carrera de la prueba en `apuestas.test.ts`: desde T142 el campeón se ve antes de `terminada` (se paga primero) y ahora espera ese estado; `pnpm e2e` 135 de 135 (y 2 omitidas que necesitan la imagen de producción), con `identidad_cartas = real`: la base de desarrollo lo tenía en `alternativa` desde el 2026-12-06 y la búsqueda de la colección no encontraba los nombres reales (se dejó como estaba); `pnpm seguridad` 215 ataques bloqueados, tras arreglar `salir` (`apps/server/src/actores/sala.ts`): una cuenta ajena recibía 204 en una partida empezada; ahora, `PARTIDA_INICIADA`, y en la sala abierta sigue siendo idempotente; además, dos ataques de la ronda 4 con el nombre en el formato «SEG-NNN: ataque»; `core-real` y `expansiones` 396 de 396 con identidad alternativa (el sumario de la 016 recoge los sobres renombrados en T123). Los escenarios manuales A a G no los ha repetido el agente a mano: quedan cubiertos por las pruebas de integración y e2e y por las rondas de pruebas de Richard
- [X] T116 Actualizar `ROADMAP.md` (INI-13, INI-14, INI-18 e INI-19 con lo hecho; INI-11 sigue abierta hasta la fase 12) y `CLAUDE.md` (comandos `ajuste apuestas`, `imagenes --dorsos/--marcos/--cespedes` e `identidad-alternativa`)
- [ ] T117 **Persona:** publicar los cambios en git (los agentes sugieren el comando exacto, no lo ejecutan)

---

## Fase 12: Ronda posterior: imágenes definitivas y cierre de la spec

**Propósito**: importar los retratos y fondos alternativos y las imágenes oficiales de los cosméticos cuando la persona responsable las entregue. Las herramientas de importación ya quedan hechas (T095, T105, T110); aquí solo se ejecutan y se revisa el resultado. La spec no se cierra sin esta fase (SC-012, SC-014, SC-018).

- [X] T107 **Persona:** entregar los directorios de retratos y fondos alternativos (id de la carta al principio de cada nombre de fichero), ejecutar `pnpm --filter @fbd/fixtures identidad-alternativa -- --retratos <dir> --fondos <dir>` y revisar que ningún retrato ni fondo se parezca al real (FR-102); los sumarios deben decir 396 de 396 con identidad completa
- [X] T111 **Persona:** entregar los directorios de imágenes definitivas y ejecutar `pnpm --filter @fbd/fixtures imagenes -- --dorsos <dir> --marcos <dir> --cespedes <dir>`; la validación de T110 debe dar 0 placeholders y cada césped debe pasar el contraste (SC-013, SC-014)
- [X] T112 **Persona:** con cada marco definitivo a la venta, identificar la rareza de 20 cartas de los cuatro niveles (SC-012)
- [X] T118 Repetir la prueba visual de marcos de T091 y los pasos F.3, F.4 y G.1 a G.4 del quickstart con las imágenes definitivas (G con `identidad_cartas = alternativa` solo durante la prueba y de vuelta a `real`); cerrar INI-11 en `ROADMAP.md` (FR-100) y marcar la spec 019 como cerrada en `CLAUDE.md`; en `ROADMAP.md`, pasar también INI-13, INI-18 e INI-19 a «Hecha» (sin apuestas, que no van a producción: FR-036), y poner `**Status**: Closed` en `spec.md` **Hecho (2026-12-11):** prueba visual y pasos del quickstart revisados por Richard; `imagenes -- --comprobar-cierre` sin placeholders a la venta; INI-11, 13, 18 y 19 en «Hecho» (la confirmación de correo de FR-024 pasa a INI-10; las apuestas no van a producción), spec y `CLAUDE.md` cerrados

Ronda del 2026-12-05: importados 10 marcos (`marco-<estilo>`, los cuatro niveles juntos, 400 fragmentos), 20 céspedes
a la venta (500 fragmentos) y el de por defecto (`cesped-original`, ahora con imagen), y la identidad alternativa con 54
jugadores genéricos repartidos entre las 396 cartas (`pnpm --filter @fbd/fixtures identidad-generica`, datos en
`data/identidad-generica.json`). Los placeholders de marco y césped se retiran del catálogo. Quedan los dorsos (T111) y
las revisiones de la persona (T107, T112).

Ronda 3 (2026-12-06): importados los 40 dorsos en 8 packs (`pnpm --filter @fbd/fixtures imagenes -- --dorsos <dir>`, con
subcarpetas `pack <n> - <nombre>` y `core.png` como dorso básico); el catálogo queda sin placeholders. Además:

- [X] T120 Dorsos por packs en `tools/fixtures/src/cosmeticos.ts` (`importarDorsos`): `core.png` → `dorso-original`; cada subcarpeta, el pack `pack-dorsos-<n>` con el nombre de la carpeta; precios iguales a los de los sobres (50 céntimos o 250 fragmentos sueltos, 1,99 € el pack); WebP de 400 × 600; el dorso sin elegir es el de Core (`useMisCosmeticos`); la tienda pinta las miniaturas y la vista de los packs de dorsos
- [X] T121 Migración `apps/server/drizzle/0021_spec019_ronda3.sql`: packs de cualquier tipo, `perfiles_usuario.carruseles` y los 39 sobres renombrados conservando dueños, favorito, carrusel, compras, packs y sobre de regalo; prueba en `apps/server/tests/integration/migracion-0021.test.ts`
- [X] T122 Carrusel de escudo, celebración, dorso, marco y césped (como el del sobre): `TIPOS_CARRUSEL`, `siguienteDelCarrusel` y `actualDelCarrusel` en `packages/domain/src/cosmeticos/carrusel.ts`; `carruseles` en `Aspecto` y `CuerpoAspecto`; cada partida nueva saca uno en `identidadInicial` con la fila del perfil bloqueada; interruptor «Carrusel» en cada sección de «Mi perfil»; pruebas en `carrusel.test.ts` y `aspecto.test.ts`
- [X] T123 Sobres renombrados como los dorsos (`sobre-<estilo>`, nombre en inglés) y agrupados en packs por tema: Collectors, Videogames, Museum art, Graphic art, Nature, Matchday y Elements; los cuatro de regalo de las expansiones siguen sin venderse sueltos

Ronda 4 (2026-12-06), tras las pruebas de Richard:

- [X] T124 Dorsos solo en euros: `TIPOS_SOLO_EUROS` en `packages/domain/src/cosmeticos/tipos.ts`; `comprarCosmetico` rechaza los fragmentos con `MONEDA_NO_ADMITIDA` y la tienda no muestra ese botón
- [X] T125 Modo Ruleta de pago: `modosDePago` en los parámetros de la economía (propuesta: 1500 fragmentos o 1,99 €), migración `apps/server/drizzle/0022_spec019_ronda4.sql` (`modos_usuario`, producto `modo`, motivo `compra_modo`), `GET /api/modos`, `POST /api/tienda/modos/:id/comprar`, sección «Modos de juego» de la tienda, loseta bloqueada con «Desbloquear» en «Nueva partida» y `MODO_NO_ADQUIRIDO` al crear sin él
- [X] T126 Apuestas solo con el pase premium (`APUESTA_SOLO_PREMIUM` al crear y al unirse); la apuesta se elige en «Nueva partida» porque su retención y devolución se contabilizan una vez por participante
- [X] T127 «Jugar con personas» pasa a la Sala: `PUT /api/partidas/:id/sala` (solo el anfitrión registrado y en la búsqueda; publicar no se deshace), botones «Copiar enlace», «Ser anfitrión» y «Buscar partidas», conmutador «Modo de sincronía» y plazo; ayuda de cada control en la barra principal; sala rediseñada con la ficha en chips y la mesa en un panel; etiqueta duplicada del nombre de equipo corregida
- [X] T128 Conmutador (`apps/web/src/componentes/Conmutador.tsx`) en lugar del deslizador para el tipo de Ruleta; «Mi perfil» con todos los cosméticos en la columna derecha; pie legal al fondo de Inicio; avisos de Inicio desplegados hacia arriba sin cortarse
- [X] T129 Ruleta grande: `RuedaRuleta` con todas las condiciones que quedan, frenada larga y tic sintetizado (`apps/web/src/sonido/ruleta.ts`); la condición se lee 2,2 s, las cuatro cartas se voltean una a una con el dorso elegido y quedan 30 s (`TIEMPOS_RULETA` y `DURACION_RONDA_RULETA_MS` en `packages/domain/src/ruleta/tiempos.ts`, plazo del servidor incluido); el once en el campo de Formación (`LineasCampo`, césped elegido y fichas de equipo); pruebas en `apps/web/tests/unit/ruedaRuleta.test.ts`, `ruleta.test.ts`, `apuestas.test.ts` y `seguridad/spec019.test.ts`

Ronda 5 (2026-12-07), tras las pruebas de Richard (precio de la Ruleta aceptado: 1500 fragmentos o 1,99 €):

- [X] T130 Arreglo grave: al acabar la Ruleta, «Plantillas» ofrecía instantánea o 2D y la reproducción respondía «Un cruce de duelos no tiene reproducción» en bucle. `vistaPreparacion` envía el `modo`; en los modos de duelos el aviso lleva a «Ir al torneo» sin selector de modo, y `ReproduccionPartido` redirige a los duelos ante `NO_APLICA`
- [X] T131 Ruleta por turnos («Ritmo: Por turnos» en «Nueva partida» y en la Sala): 2 o 4 participantes (final, o semifinales y final; migración `apps/server/drizzle/0023_spec019_ronda5.sql`); cada uno gira, elige y pasa el turno, y los demás ven su tirada y su elección (`ruleta.eleccion`, `turnos` en `ruleta.estado`, `participante` y `propia` en `ruleta.tirada`, `NO_ES_TU_TURNO`); `ConfigDuelos.turnos`, `pausaTurnoMs` y `npcPiensaMs` en `packages/domain/src/ruleta/tiempos.ts`; prueba «por turnos con 2» en `apps/server/tests/integration/ruleta.test.ts`
- [X] T132 Dorso con el escudo siempre centrado: `apps/web/src/componentes/DorsoCarta.tsx` en la apertura de sobres, la tienda, la vista de los packs y la Ruleta
- [X] T133 El marco elegido (y su carrusel) en todas las cartas de la aplicación: `ContextoMarco` en `apps/web/src/app/Marco.tsx`; las cartas compactas siguen sin marco
- [X] T134 Maquetación: cartas de los duelos más arriba; «Jugar con personas» encima de los jugadores en la Sala; losetas de «Modo de juego» más estrechas; avisos de Inicio en texto pequeño; «Celebración de gol» bajo las equipaciones en «Mi perfil»
- [X] T135 Carga independiente (T059, primer intento): los rivales de cada copia son PRO y cada alineación PRO gastaba su límite de 2 s (6 candidatas × 20 partidos de prueba a ~47 ms con el motor 9.0.0 no caben, y con una sola candidata terminada se elige la heurística). `decidirAlineacion` juega ahora un partido de prueba y, si no caben dos candidatas, devuelve la heurística: mismas alineaciones en 20 casos y de 1,73 s a 81 ms; prueba en `packages/ai/tests/niveles.test.ts`. El guion `tools/load/beta-100.js` acepta los términos al registrar (spec 017)
- [X] T136 Carga independiente (T059, segundo intento): la copia del anfitrión de cada partida se quedaba en la jornada 1 (`JORNADA_NO_ABIERTA` al abrir). `GestorPartidas.obtener` no compartía la carga en curso: al repartir las copias, `arrancarCopias` y la reconexión del humano cargaban a la vez la primera copia y la jornada se abría en un controlador huérfano. Ahora dos cargas simultáneas comparten la misma; prueba en `apps/server/tests/integration/gestor-carga.test.ts`
- [X] T137 Carga independiente (T059, R13): `POST /api/partidas/:id/siguiente-jornada` esperaba a que se simularan los partidos NPC contra NPC de la jornada (`resolverPartidosSinHumanos` en `abrirSiguienteJornada`, `apps/server/src/actores/torneo.ts`), y con 720 copias agotaba los 60 s (42,9 % de peticiones fallidas); la jornada abierta tampoco se anunciaba hasta calcular el primero, también la primera tras el draft. Ahora se calculan fuera de la cola de la partida y solo entran en ella para guardarse y anunciarse (`resolverPartidosSinHumanosAparte` en `apps/server/src/actores/preparacion.ts`; `ActorPartida.drenar` espera también ese trabajo); «Simular resto del torneo» los sigue resolviendo en su comando. Prueba en `apps/server/tests/integration/jornada-npc-aparte.test.ts`. **Persona:** volver a medir con `MODALIDAD=independiente k6 run -e LIMITE_PARTIDA_S=3600 -e METRICAS_URL=http://localhost:3000/metrics tools/load/beta-100.js` (ver `carga-independiente.md`). **Medido (2026-12-08):** `http_req_failed` de 42,9 % a 0 %; la espera pasa al cierre de la jornada (`jornada_npc_ms` p95 de 4 s a 3 min 22 s) y `apertura_ms` p95 sube a 10,3 s por la base de datos; los hilos siguen al 98 % **Segunda carga (2026-12-08, 40 partidas):** 11 copias quedan paradas con la jornada cerrada y la siguiente pendiente; el servidor, sin trabajo, abre la jornada al pedirla a mano (200 en 0,3 s), así que la petición de k6 no llegó a abrirla, por motivo aún desconocido. Además, tras el partido del humano, `despuesDePartido` esperaba dentro de su comando los cálculos NPC hechos aparte (unos 70 s con carga) y retenía la cola de la partida: ahora `resolverPartidosSinHumanos(…, { sinEsperarAparte: true })` los deja al trabajo de fuera, que cierra la jornada (prueba ampliada en `jornada-npc-aparte.test.ts`). `tools/load/beta-100.js` anota y reintenta un «Siguiente jornada» que no responde 200 (`errores_ws`, `siguiente_<código>`) y avisa si se cierra una jornada sin otra pendiente. **Persona:** repetir con `-e PARTIDAS=40` **Tercera carga (40 partidas):** 40 terminadas, 0 bloqueadas, 19 min 45 s de mediana; los atascos eran peticiones cortadas por el cierre de conexiones inactivas de Fastify (72 s) y k6 ya las reintenta; fallan `apertura_ms` (5,48 s), `entrega_sobre_ms` (1,21 s), `jornada_npc_ms` (1 min 23 s) y `errores_ws` (los 2 cortes) **Cuarta carga (40 partidas, `APERTURA_MAX_S=60`):** cumplen `apertura_ms` (2,15 s), `entrega_sobre_ms` (0,80 s) y `final_ms` (1,30 s); fallan `jornada_npc_ms` (1 min 22 s; mediana 50 s) y `errores_ws` (1 corte reintentado)
- [X] T138 Carga independiente (T059, R13): el PRO ya no juega partidos de prueba para elegir su alineación, ni contra NPC ni contra humanos (decisión de Richard, 2026-12-08): elige siempre con la heurística, la mejor de las 10 formaciones y la táctica según la fuerza del rival, igual que el avanzado; conserva sus errores, su draft y sus decisiones en el partido. Eran el 64 % del cálculo de la carga independiente. Retirados `simularCandidata`, el límite de 2 s (`LIMITE_PRO_MS`, `limiteMs`, `ahora`), `simulaciones` de los perfiles y el reloj simulado de `@fbd/balance`. **Persona:** repetir la carga con `MODALIDAD=independiente k6 run -e PARTIDAS=40 -e APERTURA_MAX_S=60 -e LIMITE_PARTIDA_S=3600 -e METRICAS_URL=http://localhost:3000/metrics tools/load/beta-100.js`; si `jornada_npc_ms` sigue alto, redactar la spec 020 (motor reducido para NPC contra NPC) **Medido (2026-12-08):** `jornada_npc_ms` de 50 a 5,4 s de mediana (p95 47,6 s) y torneos de 20 a 13,6 min; el cuello de botella pasa a la base de datos: `apertura_ms` p95 16,3 s (fase `bd` de 0,57 a 4,5 s de mediana), `entrega_sobre_ms` 1,62 s, `final_ms` 3,63 s
- [X] T139 Carga independiente (T059): análisis de las consultas a la base de datos por jornada, sin cambiar el comportamiento, en `specs/019-pre-despliegue-fase-1/consultas-t139.md`. Cada jornada de una copia hace 106 consultas: 31 leen plantillas que no cambian tras el draft, 26 guardan torneo, bajas y amarillas (5 escrituras por partido, sin transacción) y 12 construyen la vista del torneo tras cada partido NPC. Cuatro propuestas de bajo riesgo la dejan en unas 60. **Persona:** decidir cuáles se hacen (T140)
- [X] T140 Carga independiente (T139, decisión de Richard del 2026-12-08: las cuatro propuestas de `consultas-t139.md`): (1) plantillas en memoria del controlador tras el draft (`plantillasDe` en `actores/equipo.ts`; los dorsales siguen leyéndose); (2) `RepoTorneo.guardar` escribe torneo, bajas y amarillas en una sola sentencia atómica en vez de cinco consultas sueltas (comparar el contenido no ahorraba: las amarillas cambian casi en cada partido); (3) una tanda de partidos NPC anuncia el torneo una vez al terminar, y el cierre de la jornada en el momento (`aplazarAnuncioTorneo` en `actores/preparacion.ts`); (4) repetir la misma modalidad no reescribe participante ni perfil. Las lecturas dobles de la apertura (fila y alineación) se quedan: la ruta lee fuera del actor y el comando relee dentro para no usar datos viejos. Prueba en `apps/server/tests/integration/torneo-guardado.test.ts`. Medido con la captura de T139: de 106 a 59 consultas por jornada y copia. **Persona:** repetir la carga con `MODALIDAD=independiente k6 run -e PARTIDAS=40 -e APERTURA_MAX_S=60 -e LIMITE_PARTIDA_S=3600 -e METRICAS_URL=http://localhost:3000/metrics tools/load/beta-100.js` **Medido (2026-12-09, séptima y octava carga):** la apertura y el final cumplen (p95 1,38 y 0,74 s; la fase `bd` de la apertura, de 1201 a 497 ms de mediana); siguen fuera `entrega_sobre_ms` (del draft, va y viene alrededor de 1 s) y la p95 de `jornada_npc_ms` (34,5 s). La octava separa la primera jornada del resto: la primera tarda como mucho 988 ms, así que la espera no viene de que todas las copias abran a la vez, sino de que los hilos van al límite durante todo el torneo (`carga-independiente.md`, octava medida).
- [X] T141 Carga independiente (octava medida, decisión de Richard del 2026-12-09): la cola de cálculo NPC atiende primero a las partidas cuyo humano ya ha abierto su partido, que esperan al cierre de la jornada; las demás pueden esperar mientras su humano se decide. No ahorra cálculo: lo hace en el orden en que se necesita. `priorizar` y `olvidar` en `apps/server/src/simulacion/grupo.ts` (cola `urgente` entre `humano` y `npc`); prioriza la ruta de apertura (`apps/server/src/http/partidos.ts`) y olvida el cierre de la jornada y la descarga de la partida. Prueba en `apps/server/tests/unit/grupoHilos.test.ts`. **Persona:** repetir la carga con `MODALIDAD=independiente k6 run -e PARTIDAS=40 -e APERTURA_MAX_S=60 -e LIMITE_PARTIDA_S=3600 -e METRICAS_URL=http://localhost:3000/metrics tools/load/beta-100.js` y comparar la p95 de `jornada_npc_ms{jornada:resto}` (35,5 s en la octava) y `apertura_ms` **Medido (2026-12-09, novena carga):** `jornada_npc_ms` de las jornadas siguientes a la primera, de 35,5 a 12,9 s de p95 y de 42 a 15 s de máximo; la media baja de 11,1 a 8,9 s y la mediana sube de 2,7 a 10 s (casi todas las copias esperan lo mismo); la apertura y el final siguen cumpliendo (p95 1,41 y 1,43 s).
- [X] T142 Auditoría del 2026-12-09 (decisión de Richard): (1) `terminarTorneo` (`apps/server/src/actores/torneo.ts`) marcaba la partida `terminada` antes de repartir el bote y pagar las recompensas, fuera de su transacción, así que una caída o un fallo a medias dejaba las apuestas retenidas y las recompensas sin pagar para siempre (SC-007); ahora paga primero (las dos operaciones son idempotentes) y `reprogramarTorneo` termina al rehidratar la partida que sigue `en_torneo` con campeón. Prueba en `apps/server/tests/integration/torneo-terminar-reinicio.test.ts`. (2) La caché de respuestas de la web no se vaciaba al cerrar sesión: la siguiente cuenta veía al instante la colección y el saldo de la anterior; ahora, al salir de una cuenta (cerrar sesión, sesión perdida o invitado que se registra), `apps/web/src/estado/sesion.ts` vacía la caché y olvida la partida activa. Prueba en `apps/web/tests/unit/sesionPerdida.test.ts`
- [X] T143 Apuestas apagadas y sin rastro (decisión de Richard del 2026-12-09, tras consultarlo con un abogado; la lógica se conserva para activarlas en el futuro): el panel de administración ya no muestra el ajuste `apuestas` (se cambia solo por consola), y la confirmación de expulsar y el aviso al expulsado solo hablan de la apuesta si la partida la tiene. Con el ajuste apagado, «Crear partida» no la ofrece y el servidor rechaza crearla (`APUESTAS_APAGADAS`)

Ronda 6 (2026-12-09), tras las pruebas de Richard:

- [X] T144 «Nueva partida» ya no tiene «Añadir NPC»: los NPC de un nivel elegido se añaden solo en la Sala (`apps/web/src/pantallas/CrearPartida.tsx`; estilos `.lista-npc` retirados). Un invitado sigue con sus plazas rellenas al crear, según la dificultad
- [X] T145 La Ruleta no gira sola: quien tira pulsa «Tirar», en cualquier parte de la ruleta o cualquier tecla (fase `esperando` en `apps/web/src/pantallas/Ruleta.tsx`, prop `esperando` en `RuedaRuleta`). Mensaje `ruleta.girar` (`procesarGiroRuleta` en `apps/server/src/actores/ruleta.ts`; idempotente; por turnos, solo quien tiene el turno, `NO_ES_TU_TURNO`) y `girada` en `ruleta.tirada` (la de un NPC llega girada). Por turnos, los demás ven el giro al recibir `ruleta.giro` y el plazo del turno empieza de nuevo al girar; a la vez, el plazo de la ronda es común y sigue corriendo. Inventario de la spec 017 con `ruleta.girar`; pruebas en `apps/server/tests/integration/ruleta.test.ts` y `apps/web/tests/e2e/ruleta.spec.ts`
- [X] T146 Esquinas negras en las cartas con marco de la tienda: no venían de los fondos alternativos (recortes con las esquinas transparentes) sino del color de reserva rectangular (84 % × 86 %) que se pinta detrás del marco; los marcos de la tienda recortan sus esquinas más adentro (32 de 40 asomaban) y traen el interior pintado, así que con `data-marco="propio"` ya no se pinta (`apps/web/src/estilos/cartas.css`)
- [X] T147 Retratos en las chapas con la identidad alternativa: Formación y el 2D solo aceptaban `/cartas/retratos-propios/` y caían al dorsal; `retratoChapa` en `apps/web/src/componentes/CartaJugador.tsx` acepta también `/cartas/retratos-alternativos/` (Formación, Ruleta y `Lienzo2D`); prueba en `apps/web/tests/unit/retratoChapa.test.ts`

Ronda 7 (2026-12-09), tras las pruebas de Richard:

- [X] T148 Todos los cosméticos sueltos se compran también con fragmentos: se retira `TIPOS_SOLO_EUROS` (T124), que dejaba los dorsos solo en euros; el servidor ya no responde `MONEDA_NO_ADMITIDA` con un dorso y la tienda muestra su precio en fragmentos (250). Los packs siguen solo en euros (research R10; superado por T151: los packs también se compran con fragmentos). El ataque de la ronda 4 en `apps/server/tests/seguridad/spec019.test.ts` comprueba ahora que el dorso cobra su precio y no se compra dos veces
- [X] T149 El cartel del próximo partido de «Plantillas» pasa a ser una franja de una línea (`TarjetaPreparacion` con `compacta` en `apps/web/src/componentes/AvisoPartido.tsx`, estilos `.partido-cartel.compacta`): jornada, rival y plazo, y el selector de modo en dos losetas pequeñas; el Torneo conserva el cartel grande
- [X] T150 Verificación de las rondas 6 y 7 (2026-12-10): `pnpm test` 1541 de 1541, `pnpm test:integration` 332 de 332, `pnpm seguridad` 215 ataques bloqueados (`verificacion.md` regenerado) y `pnpm e2e` 134 de 135 (y 2 omitidas), con `identidad_cartas = real` durante la prueba y de vuelta a `alternativa`. El escenario K (`apps/web/tests/e2e/torneo-asincrono.spec.ts`) fallaba cerca de la mitad de las veces con `403 NO_PARTICIPA`: adelantaba el reloj hasta la jornada del cruce entre humanos sin que nadie abriera sus partidos y, cuando el sorteo lo ponía en la jornada 3 o más tarde, la regla de inactividad (FR-041) pasaba los dos equipos a la IA; ahora cada humano abre su partido contra el NPC en las jornadas previas (7 de 7 seguidas). Queda intermitente `navegacion.spec.ts` «con la red lenta… el indicador aparece a los 2 s»: mide tiempos reales y, con el equipo cargado, el indicador llega a 2,83 a 3 s frente al máximo de 2,8 s (pasa 2 de cada 3 veces sola)

Ronda 8 (2026-12-10):

- [X] T151 Los packs también se compran con fragmentos: columna `precio_fragmentos` en `packs_cosmeticos` (migración `0024_spec019_ronda8.sql`), 1000 en cada pack de `data/cosmeticos.json` (los cinco sueltos, 1250, con un 20 % menos, como en euros) y en `tools/fixtures/src/cosmeticos.ts` para los packs que genere; el seed lo exige mayor que cero. `POST /api/tienda/packs/:id/comprar` admite `moneda` (sin ella, euros) y cobra con el motivo `compra_cosmetico`; la tienda muestra los dos botones en cada pack con el ahorro de cada moneda. Prueba en `apps/server/tests/integration/cosmeticos.test.ts` (sin saldo, `SALDO_INSUFICIENTE` y nada; con saldo, cargo de 1000 y los 5)
- [X] T152 En la carta completa, con los marcos de la tienda bauhaus, pixel, comic, hilos, papiroflexia y plastilina (los cuatro niveles), la cabecera (media, demarcación, bandera y retrato) pisaba el borde ilustrado: `CartaJugador` pone `data-marco-estilo` (el estilo, sacado de la URL del marco; nunca en las compactas) y `cartas.css` baja `.carta-cabecera` con `translate: 0 3cqi` solo en esos seis. Con 4cqi ya toca el nombre a 280 px. Comprobado a 280 y 200 px con nombres largos; gouache, low-poly, surrealismo y ukiyo-e no cambian. Queda: en comic y hilos la media aún roza la nube y los hilos, y en bauhaus el retrato roza la banda lateral derecha (horizontal, fuera de este cambio)
- [X] T153 La cabeza de cada fondo alternativo, en el hueco libre entre la media y el retrato: en la carta completa el fondo arranca a ~13 % del alto y, según la pose, la cabeza quedaba bajo el retrato, el nombre o la media (generico-12, generico-18). Cada fondo de `data/identidad-generica.json` lleva `cabeza` (centro de la cara, relativo a la imagen de 600 × 900, estimado a ojo y revisado en hoja de contactos), menos generico-16 y generico-53 (chilenas), que se quedan como estaban. `identidad-generica -- --fondos` la lleva a `DESTINO_CABEZA` (0,52; 0,06) con `recolocar` (pura): desplaza y, si la figura no cabe, la gira hasta 30° alrededor de la cabeza o la reduce hasta el 85 %, la combinación que menos figura deja fuera (margen del 0,3 % para puntas de pelo) y, entre las que empatan, la que menos la cambia; por consola, los que pierden más (generico-15, 12,5 %, y generico-19, 5 %: brazos y balón por encima de la cabeza). Sin tocar el CSS ni `fondoDe`. Pruebas en `tools/fixtures/tests/identidadGenerica.test.ts`; revisado con `CartaJugador` y el CSS reales a 280 y 200 px

Cierre (2026-12-11):

- [X] T154 Verificación final tras la ronda 8 y el commit `3e3112d` (cabecera, nombres y posiciones de la carta en los marcos): `pnpm test` 1546 de 1546; `pnpm test:equivalence` 134 de 134 y la huella `huella-018.json` sin cambios; `pnpm test:integration` 332 de 333, con un fallo intermitente en `gestion-equipo.test.ts` («antes de la prórroga…»: juega hasta 20 partidos buscando un empate y esa vez no salió ninguno), que pasa 3 de 3 al repetirlo; `pnpm seguridad` 215 ataques bloqueados (`verificacion.md` regenerado); `pnpm e2e` 133 de 135 (y 2 omitidas), con `identidad_cartas = real` durante la prueba y de vuelta a `alternativa`. Los 2 fallos, `cartas.spec.ts` «ninguna carta de Core desborda» a 1280 y 360 px, eran de la prueba: desde `3e3112d` apellidos y nombre de pila bajan con `translate`, lo que alarga el alto de desplazamiento de `.carta-nombre` sin recortar nada; la prueba solo comprueba ya su ancho, como hacía con `.carta-cabecera`, y `cartas.spec.ts` pasa 14 de 14. `imagenes -- --comprobar-cierre`: ningún placeholder a la venta

Los ID de esta fase conservan su número original para no reordenar la lista; lo mismo T119, añadida en la fase 10.

---

## Dependencies & Execution Order

### Orden de fases

1. **Preparación (T001 a T003)**: sin dependencias.
2. **Fundacional (T004 a T013)**: depende de la preparación y bloquea todas las historias.
3. **US3 (fase 3)**: solo depende de la fundacional. Es el MVP.
4. **US1 (fase 4)** y **US2 (fase 5)**: dependen de la fundacional; US2 usa `recompensaCampeonEstimada` (T020) y la salida/expulsión de US1 para mantener el índice.
5. **US7 (fase 6)**: depende de US3 (la recompensa en la copia, T052) y, para mostrarse en la lista, de US2.
6. **US4 (fase 7)**: depende de US1 (salir y expulsar devuelven), US7 (solo compartida, inactividad) y US3 (orden bote → recompensa).
7. **US5 (fase 8)**: su dominio (T073 a T081) solo depende de la fundacional y puede empezar en cuanto termine; el servidor y la web, de `esModoDuelos` (T005).
8. **US6 (fase 9)**: solo depende de la fundacional.
9. **INI-11 (fase 10)**: independiente de todo lo demás.
10. **Pulido (fase 11)**: al final de esta ronda.
11. **Ronda posterior (fase 12)**: cuando lleguen los retratos alternativos y las imágenes oficiales de los cosméticos; cierra la spec.

### Dependencias clave

- T001 → T002 → T009; T005 → T007 → T009.
- T018 → T024; T021 + T022 + T023 → T024.
- T031 → T066; T047 → T067; T063 + T064 → T068.
- T049 → T050 → T051; T022 → T052.
- T078 → T079 → T080 → T081 → T084; T082 + T083 → T084.
- T092 → T093 → T094 → T095; T096 → T099 a T101.
- T102 → T103 → T104; T119 → T105 → T107; T095 + T110 → T111 → T112; T107 + T111 → T118.

### Parallel Opportunities

- **Fundacional**: T004, T006, T008, T010 y T011.
- **US3**: pruebas T014 a T017; T020 y T026.
- **US1**: pruebas T027 a T029; T035.
- **US2**: pruebas T037 a T039.
- **US7**: pruebas T044 a T046; T055 a T057.
- **US4**: pruebas T060 a T062; T070 a T072.
- **US5**: pruebas T073 a T077; T078, T086 y T088.
- **US6**: pruebas T089 a T091; T097 y T098.
- **Entre historias**: con el equipo suficiente, US5 (dominio), US6 e INI-11 pueden avanzar a la vez que US3 → US1/US2 → US7 → US4.

Las tareas sin [P] de `apps/server/src/actores/{sala,torneo,gestor}.ts` comparten ficheros muy editados y conviene hacerlas en serie.

---

## Parallel Example: User Story 3

```bash
# Pruebas de la US3, en paralelo y antes de implementar:
Task: "T014 Tabla de recompensas.md en packages/domain/tests/economia/recompensa.test.ts"
Task: "T016 Pago e idempotencia en apps/server/tests/integration/recompensas-torneo.test.ts"
```

## Parallel Example: User Story 5

```bash
# Dominio de la Ruleta, en paralelo con otras historias:
Task: "T073 Generación en packages/domain/tests/ruleta/generar.test.ts"
Task: "T074 1000 drafts en packages/domain/tests/ruleta/draft1000.test.ts"
Task: "T075 Ofertas en packages/domain/tests/ruleta/oferta.test.ts"
Task: "T078 Condiciones en packages/domain/src/ruleta/condiciones.ts"
```

---

## Implementation Strategy

### MVP

Fases 1 a 3: migración, fundacional y **US3**. Es desplegable sola: no cambia ninguna pantalla salvo el desglose final y resuelve la nota de economía de INI-11 e INI-14. El MVP de emparejamiento suma **US1 + US2** (todas las P1).

### Entrega incremental

1. Migración y fundacional: todo en verde sin cambios visibles.
2. US3: recompensas nuevas.
3. US1 + US2: emparejamiento.
4. US7: plazos, inactividad y copias; medida de carga.
5. US4: apuestas, apagadas por defecto.
6. US5: Modo Ruleta.
7. US6: cosméticos con placeholders.
8. INI-11: nombres alternativos, fondo alternativo en `conIdentidad`, validación e importador de retratos y fondos.
9. Pulido: seguridad, quickstart y ROADMAP.
10. Ronda posterior: retratos y fondos alternativos e imágenes oficiales de los cosméticos; cierre de INI-11 y de la spec.

### Puntos de parada para la persona responsable

En esta ronda: T059 (carga), T104 (nombres), T113 (streaming) y T117 (git). En la ronda posterior: T107 (retratos y fondos), T111 (imágenes) y T112 (rareza con marcos). Las apuestas no se encienden en la beta sin la revisión legal (FR-036).

---

## Notes

- El motor no cambia: `pnpm test:equivalence` y la huella de la 018 son la puerta de cada fase.
- Cada movimiento de fragmentos (recompensa, retención, devolución y bote) va en la transacción del cambio de estado y es idempotente por su índice único.
- Valores de la economía, de la sala pública y de los plazos solo en los parámetros del dominio (T004, T005), no repartidos por el código.
- Sin tildes en identificadores, valores ni datos; con tildes en los textos de la interfaz.
- Los agentes sugieren `git commit` y `git push` con el comando exacto, pero no los ejecutan.
