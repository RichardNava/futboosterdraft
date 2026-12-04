# Research: Últimas implementaciones pre-despliegue (fase 1)

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Fecha**: 2026-12-04

Cada decisión sigue el formato Decisión / Razón / Alternativas. Las lecturas de la spec que necesitaban a la persona
responsable están al final del documento: R7, R9, R11 y R15, decididas el 2026-12-04.

## Emparejamiento (US1, US2; FR-001 a FR-011)

### R1. Lista de torneos públicos: índice en memoria y consulta periódica

- **Decisión**: `GestorPartidas` mantiene un índice en memoria de las partidas públicas en `buscando` (se actualiza en
  crear, unirse, salir, expulsar, empezar y cancelar). `GET /api/partidas/publicas` lo sirve filtrado (modo, expulsado)
  y la pantalla «Buscar torneos» lo consulta cada 3 s mientras está visible.
- **Razón**: el servidor es una sola réplica (017, Constraints), así que el índice cuesta cero consultas a la BD; 3 s de
  sondeo cumplen los 5 s de FR-003 y SC-002 sin canal nuevo. Al arrancar se reconstruye con las partidas públicas que
  se rehidratan.
- **Alternativas**: un canal WebSocket de «vestíbulo» (exige suscripción fuera de una partida, nuevo tipo de conexión
  y su auditoría; se rechaza mientras el sondeo baste); consulta SQL por petición (innecesaria con una réplica).

### R2. Unirse a la última plaza: lo serializa el actor

- **Decisión**: se mantiene `unirse` dentro de `ControladorPartida.ejecutar`, que ya serializa los comandos de una
  partida. Se añaden las comprobaciones nuevas (expulsión, apuesta) en esa misma función.
- **Razón**: las dos peticiones a la vez entran en la cola del actor; la segunda ve la sala llena y recibe
  `PARTIDA_COMPLETA` (FR-010). SC-003 se prueba con 50 uniones simultáneas.
- **Alternativas**: bloqueo de fila en la BD (redundante con el actor).

### R3. Salir, expulsar y no volver

- **Decisión**: tabla `expulsiones` (partida, usuario, por, en). Acción nueva `salir` (cualquier humano no anfitrión)
  y `expulsar` (solo anfitrión, solo en `buscando`). Las dos borran la fila de `participantes`, devuelven la apuesta en
  la misma transacción (R8) y emiten `sala.actualizada`; la expulsión además crea un aviso (`tipo: 'expulsado'`).
  `unirse` y la lista consultan `expulsiones`. Si sale el anfitrión de una sala pública, se cancela (FR-006).
- **Razón**: hoy no existe «salir de la sala» y la spec lo necesita para la apuesta (FR-031). Borrar la fila mantiene
  `plazasLibres` y el cupo de partidas (001) sin cambios.
- **Alternativas**: marcar al participante como «fuera» (obliga a filtrar en todas las vistas).

### R4. Arranque y caducidad de las salas públicas

- **Decisión**: una partida pública no programa `busqueda`; programa dos temporizadores: `caducidad-sala` a los
  60 min de `publicadaEn` y `anfitrion-ausente` a los 10 min de desconectarse el anfitrión (generaliza el patrón de
  `alCambiarConexion` del invitado). Al vencer, `cancelarPartida` (que ya devuelve el cobro de rareza y ahora también
  las apuestas). Se llena → empieza sola. Valores en `PARAMETROS_SALA_PUBLICA` (dominio).
- **Razón**: reutiliza el temporizador persistente y la cancelación existentes.
- **Alternativas**: un barrido periódico de salas (otro mecanismo que mantener).

### R5. Regla del anfitrión

- **Decisión**: no hay cambios de lógica: el pool (`poolCartas`) ya es la foto de la colección activa del anfitrión y
  el nivel de rareza es de la partida (013). Se añaden pruebas de integración para SC-004 (invitado sin expansión ni
  pase recibe cartas de la expansión y no cambia su colección ni su saldo).
- **Razón**: FR-008 describe el comportamiento actual; basta con fijarlo con pruebas.

## Recompensas (US3; FR-020 a FR-027)

### R6. Cálculo puro en el dominio, parámetros versionados

- **Decisión**: `packages/domain/src/economia/recompensa.ts` con `calcularRecompensas(entrada, parametros)`: recibe
  los participantes con su puesto final, su tipo de rival (amateur, intermedio, avanzado, PRO, humano válido o humano
  degradado por FR-025) y devuelve, por humano, `{ fragmentos, puesto, desglose, topes }`. Los valores salen de
  `PARAMETROS_ECONOMIA.recompensa` (con su `version`), que sustituye a `recompensaTorneo: 10`.
- **Razón**: Principio III (reglas en el dominio, probables sin BD) y FR-020 («parámetros versionados, no constantes
  repartidas»). La tabla de [recompensas.md](recompensas.md) se convierte en prueba de tabla (SC-005).
- **Puesto final**: liga, por la clasificación con sus desempates; playoff, Duelos y Ruleta, por la ronda en que cayó
  (subcampeón, semifinalistas = 3.º y 4.º); mixto, la fase final manda y la liga ordena a los que no la jugaron.
- **Alternativas**: calcularlo en `terminarTorneo` (mezcla reglas y persistencia).

### R7. Pago, topes y abuso en el servidor

- **Decisión**: `ServicioEconomia.recompensarTorneo` pasa a recibir la partida y paga a todos los humanos en una
  transacción por cuenta: bloquea el saldo (`bloquearSaldo`, ya existe), calcula el tope diario con los movimientos
  `recompensa_torneo` de las últimas 24 h (ventana móvil), comprueba FR-025 con la tabla nueva `recompensas_torneo`
  (rivales humanos de cada pago en las últimas 24 h) y escribe la fila de `recompensas_torneo` y el movimiento. La
  unicidad (usuario, motivo, partida) que ya existe hace el pago idempotente (FR-026).
- **Humano válido** (FR-024): `usuarios.emailVerified`, participante con plantilla completa y `controladoPorNPC =
  false` al terminar.
- **Razón**: misma forma que hoy; el bloqueo del saldo serializa dos torneos que terminan a la vez para la misma
  cuenta y evita pasar del tope.
- **Alternativas**: tope por día natural (Europe/Madrid): más difícil de explicar en el desglose («hasta medianoche»)
  y sin ventaja contra el abuso. Se elige la ventana de 24 h, igual que la de FR-025.

## Apuestas (US4; FR-030 a FR-037)

### R8. Movimientos de fragmentos como libro de la apuesta

- **Decisión**: tres motivos nuevos en `movimientos_fragmentos`: `apuesta_retenida` (−, referencia = id del
  participante), `apuesta_devuelta` (+, misma referencia) y `bote` (+, referencia = partida). Índices únicos parciales
  por referencia (retenida y devuelta) y por (usuario, motivo, referencia) en `bote`. El estado de cada apuesta va en
  `participantes.apuesta_estado` (`retenida`, `devuelta`, `perdida`, `cobrada`). El bote se calcula: suma de
  `retenida` + `perdida`.
- **Retener** en la transacción de `anadirHumano` (y en la de crear la partida para el anfitrión), con
  `bloquearSaldo`; sin saldo, `422 SALDO_INSUFICIENTE`. **Devolver** en salir, expulsar, cancelar, cierre de
  administrador y «un solo humano al empezar» (FR-032), en la misma transacción que el cambio de estado. **Perder** al
  abandonar o pasar a la IA por inactividad. **Repartir** en `terminarTorneo`, antes de la recompensa, con
  `repartirBote` del dominio (FR-033: mejor humano activo; empate a partes iguales; resto al que cayó ante el campeón o
  al primero por desempates).
- **Razón**: la referencia por participante permite salir y volver a unirse (una fila nueva cada vez) sin chocar con
  los índices, y el libro de movimientos ya sobrevive a reinicios y es lo que lee el historial (FR-035). La
  conservación (SC-007) se comprueba con una prueba de invariante: suma de saldos antes = después − recompensas.
- **Alternativas**: tabla `apuestas` aparte (duplica el saldo y el historial).

### R9. Ajuste `apuestas` y aceptación

- **Decisión**: clave nueva en `AJUSTES_CONOCIDOS`: `apuestas: ['apagadas', 'activadas']` (por defecto, apagadas).
  `pnpm --filter @fbd/server ajuste apuestas <activadas|apagadas>`. Apagadas, `POST /api/partidas` con `apuesta > 0`
  devuelve `409 APUESTAS_APAGADAS` y la web oculta el campo; las partidas ya creadas siguen sus reglas (FR-036).
- **Aceptación** (FR-037): `POST /unirse` exige `apuestaAceptada` igual a la apuesta de la partida cuando es > 0; la
  web muestra la explicación la primera vez (`perfiles_usuario.apuestas_explicadas_en`) y luego solo el importe.
- **Razón**: apagado por defecto mientras no haya revisión legal ([viabilidad](viabilidad-apuestas-streaming.md));
  la persona responsable las enciende. Exigir el importe en el servidor impide unirse sin haber visto lo que se arriesga.

## Asincronía (US7; FR-040 a FR-047)

### R10. Modalidad independiente con partidas hijas

- **Decisión**: al terminar el draft de una partida independiente con más de un humano, el servidor crea, en una
  transacción, una **partida hija** por humano activo (`partidas.partida_origen_id`, `modalidad = 'independiente'`,
  `plazas_humanas = 1`, semilla `derivarSemilla(semilla, 'copia:<participanteId>')`). Sus participantes copian los de
  la madre: el dueño como humano; los demás humanos como NPC `pro` con `origen_participante_id` (nombre, escudo,
  equipaciones y cosméticos copiados); los NPC, con su nivel. Las plantillas se copian. La hija entra en `en_torneo` y
  sigue el camino de un torneo en solitario (sin plazos, `soloUnHumano`). La madre pasa al estado nuevo `en_copias` y
  termina (`terminar_copias`) cuando todas sus hijas terminan o se abandonan.
- **Razón**: todo el torneo (jornadas, partidos, bajas, amarillas, visionados) está indexado por `partida_id`; una
  hija reutiliza el 100 % de ese código y de las pantallas. FR-043 (IA PRO desde el primer partido) sale gratis: es un
  NPC PRO con la plantilla de su dueño, y la IA ya fija alineación, táctica y cambios de los NPC.
- **Duelos y Ruleta**: la preparación (recolocar el once) ocurre en la hija; el once de los rivales humanos lo fija
  la IA, como el de cualquier NPC.
- **Vistas**: `mis-partidas` muestra la hija en lugar de la madre; el cupo de partidas simultáneas cuenta la hija y no
  la madre. La tabla final (FR-045) se sirve desde la madre (`GET /api/partidas/:id/copias`).
- **Cierre de administrador**: cerrar la madre cierra sus hijas; cerrar una hija solo afecta a esa copia.
- **Alternativas**: varios torneos por partida (clave `(partida, copia)` en ocho tablas y en todos los repositorios;
  mucho más invasivo).

### R11. Recompensa en la copia (decidido el 2026-12-04)

- **Decisión**: en la hija, un rival con `origen_participante_id` de un humano válido de la madre vale 4 y
  cuenta como «humano rival válido» a efectos de FR-025 (3 torneos/24 h) y de la condición «al menos otro humano
  rival» del reparto al resto de humanos (FR-020). Así, en una partida independiente entre amigos, quien no gana su
  copia cobra su 50 % / 25 % / 2.
- **Razón**: FR-044 dice que vale 4 «como un PRO» con «las mismas medidas contra el abuso»; si no contara como humano
  para el reparto, la modalidad por defecto de los privados no pagaría nada al que no gana, contra la intención de US3.
- **Alternativa**: contarlo solo como PRO (el no campeón de una copia no cobra).

### R12. Plazos e inactividad en la compartida

- **Decisión**: columna nueva `plazo_jornada_min` (la 0020 copia `plazo_jornada_horas × 60` y deja la antigua sin uso
  hasta una migración posterior). El protocolo solo admite `5, 15, 60, 240, 720, 1440` (por defecto 60). El aviso de
  fin de plazo se programa a `min(plazo / 4, 2 h)` del vencimiento. Inactividad: `participantes.plazos_sin_jugar`;
  se pone a 0 al abrir un partido o fijar un once, y suma 1 por cada plazo que vence sin nada de eso; a 2, el
  participante pasa a `controlado_por_npc` y su apuesta a `perdida` (FR-041, FR-034).
- **Razón**: minutos porque 5 y 15 min no caben en horas; la columna vieja se mantiene para no romper partidas en
  curso durante el despliegue.
- **Alternativas**: convertir la columna en sitio (bloquea la tabla y rompe un despliegue sin parada).

### R13. Coste de la modalidad independiente (FR-046)

- **Decisión**: se mide con una variante de la prueba de carga de INI-07: `tools/load/beta-100.js` con
  `MODALIDAD=independiente` (90 partidas de 8 humanos → 720 copias). Umbrales: los mismos de la tabla de
  `tools/load/README.md`; el resultado se anota en `specs/019-pre-despliegue-fase-1/carga-independiente.md`.
- **Estimación previa**: una liga de 8 a doble vuelta tiene 56 partidos; con 8 copias son 448 (×8), pero repartidos en
  el tiempo de cada persona y simulados en los hilos de trabajo (009). El riesgo está en los picos tras un draft (8
  copias que arrancan a la vez); si la prueba falla, se escalona la primera jornada de NPC contra NPC.
- **Alternativas**: medir solo con `tools/balance` (no mide concurrencia).

## Modo Ruleta (US5; FR-060 a FR-074)

### R14. Dominio de la Ruleta

- **Decisión**: módulo nuevo `packages/domain/src/ruleta/`:
  - `condiciones.ts`: tipos (selección, stat con umbral, virtud, defecto, demarcación, nivel, colección),
    `cumple(condicion, jugador)` y su texto.
  - `generar.ts`: `generarRuleta(pool, semilla, tipo, participantes)`: candidatas de todos los tipos (umbrales de
    stat 80/85/90; nivel «X o superior»), filtra las que tienen ≥ 16 cartas en el pool, baraja con la semilla y toma
    `11 × participantes` (común) o `11` (individual), más un 25 % de margen.
  - `oferta.ts`: `tirada(estado, participante, semilla)` y `ofrecer(...)` con FR-064 a FR-068; `eleccionAutomatica`
    (mejor media que encaja) y la elección de los NPC con los errores de su nivel (mismos parámetros `npc.errores`).
- **Orden en la ronda**: las tiradas y ofertas se calculan en el orden de asiento, que rota cada ronda; así FR-066
  (ofertas sin cartas repetidas) es determinista y nadie tiene siempre la primera opción.
- **Reproducible** (FR-067, SC-009): todo sale de `derivarSemilla(semilla, 'ruleta:<ronda>:<participante>')`; el
  estado se reconstruye desde la semilla y las elecciones guardadas.
- **Razón**: Principio III y V (función de dominio pura, no un segundo motor); SC-008 se prueba con 1000 drafts
  simulados en Vitest sin servidor.

### R15. Lectura de FR-064, FR-065 y FR-068 (decidido el 2026-12-04)

- Cada carta elegida ocupa siempre un hueco libre, así que «huecos libres = rondas que quedan» se cumple en todas las
  rondas. Se lee «encajar» como **posición natural** en un hueco libre y la excepción de FR-068 como **cartas que se
  colocan fuera de posición** (con la penalización de siempre, FR-071), con dos reglas que nunca se relajan: un
  portero solo va al hueco de portero y un jugador de campo nunca va a él. Con eso, cada once termina con exactamente
  un portero (FR-065, SC-008) y, si el único hueco libre es el de portero, las 4 cartas son porteros (escenario 6).

### R16. Servidor y persistencia de la Ruleta

- **Decisión**: modo `ruleta` en los checks y el protocolo; `numParticipantes = 4`. Tablas `ruletas` (partida,
  tipo, condiciones) y `tiradas` (partida, ronda, participante, condición, ofertas, elección, hueco). Actor
  `apps/server/src/actores/ruleta.ts` con el mismo esqueleto que `draft.ts` (turno con límite de tiempo, elección
  automática, NPC, reconexión). Al terminar, la plantilla de 11 se guarda en `plantillas` y la partida sigue por el
  camino de Duelos (helper `esModoDuelos(modo)` en el dominio para `duelos` y `ruleta`).
- **Razón**: reutiliza resolución, animación y pantallas de Duelos (FR-072).

## Cosméticos (US6; FR-080 a FR-090)

### R17. Tres tipos nuevos sobre el catálogo de la 011

- **Decisión**: `TipoCosmetico` añade `dorso`, `marco` y `cesped`; el check de la BD también. `datos` (jsonb, como la
  celebración) guarda en el césped sus colores de referencia y el contraste medido, y en el marco su estilo. Gratuitos
  por defecto: `dorso-original`, `marco-original` (solo el color de rareza actual) y `cesped-original`. Elección en
  `perfiles_usuario` (`dorso`, `marco`, `cesped`) y copia en `participantes` al unirse, como `escudo` y
  `celebracion`, para que el rival los vea (FR-085) aunque el dueño cambie su perfil después.
- **Razón**: la 011 dejó escrito que añadir un tipo «solo exige ampliar la unión, el check y su selector».

### R18. Contraste del césped y rareza con marco

- **Decisión**: función de dominio `contrasteCesped(colores)` con la fórmula de WCAG contra los colores de chapas,
  nombres y líneas de la guía; la validación del catálogo (`pnpm seed` y la importación) rechaza activar un césped que
  no llegue a 4,5:1 (texto) y 3:1 (gráficos) (FR-087, SC-013). El marco se pinta como capa exterior y el indicador de
  rareza queda por encima, nunca dentro del arte del marco (FR-086); una prueba visual de Playwright recorre los
  marcos a la venta con una carta de cada nivel (SC-012 se completa con la prueba manual del quickstart).

### R19. Placeholders e importación

- **Decisión**: los placeholders son SVG propios sencillos generados por `tools/fixtures` (3 por tipo). El comando
  `imagenes` gana `--dorsos <dir> --marcos <dir> --cespedes <dir>` y escribe WebP en
  `apps/web/public/cosmeticos/{dorsos,marcos,cespedes}/`, completando `data/cosmeticos.json` sin pisar lo editado
  (mismo mecanismo que escudos y sobres). Un placeholder lleva `"placeholder": true` en el catálogo; la validación de
  cierre falla si queda alguno activo y a la venta (SC-014).

## Catálogo (INI-11; FR-100 a FR-104)

### R20. Identidad alternativa de las 396 cartas

- **Decisión**: los nombres los propone el agente en `data/core-real.json` y `data/expansiones-reales.json`
  (`identidad_alternativa.nombre`, `apellidos`, `nombre_carta`) y los revisa la persona responsable. La validación de
  `core-real` y `expansiones` comprueba cobertura, nombres alternativos repetidos y coincidencias con cualquier nombre
  real del catálogo (normalizado sin tildes ni mayúsculas); los sumarios cuentan «N de 396 con identidad
  alternativa». Comando nuevo `pnpm --filter @fbd/fixtures identidad-alternativa -- [--retratos <dir>]
  [--fondos <dir>]` (WebP en `apps/web/public/cartas/retratos-alternativos/<id>.webp` y
  `apps/web/public/cartas/fondos-alternativos/<id>.webp`, al tamaño de los fondos de Core; escribe
  `identidad_alternativa.imagen` e `identidad_alternativa.imagen_bg`).
- **Fondo** (decidido al generar las tareas): el fondo de las 396 cartas muestra al futbolista; hoy `conIdentidad`
  lo cambia por el fondo genérico de la demarcación (013/FR-006), que es correcto pero deja 4 fondos para 396 cartas.
  `conIdentidad` usa `identidad_alternativa.imagen_bg` cuando existe y, si no, sigue con el genérico; nunca el real.
- **Razón**: el mismo flujo que `fondos-core` (id al principio del nombre del fichero, un plan con faltan, sobran y
  repetidos que no se aplica si no cuadra); lo no automatizable de FR-102 (parecido con personas reales) queda en la
  revisión manual del quickstart.

## Seguridad (FR-011; Assumptions)

### R21. Límites y ataques nuevos

- **Decisión**: claves del `Limitador` para `publicas`, `unirse`, `salir` y `expulsar`; ataques nuevos en
  `apps/server/tests/seguridad/` (unirse expulsado o por encima del cupo, expulsar sin ser anfitrión, apostar sin
  saldo, cobrar dos veces recompensa o bote, elegir en la Ruleta una carta no ofrecida) y repetición de
  `pnpm seguridad` antes del cierre.

## Streaming (FR-050)

### R22. Sin implementación

- El estudio ya está en [viabilidad-apuestas-streaming.md](viabilidad-apuestas-streaming.md). El plan solo añade la
  tarea de registrar la decisión de la persona responsable (SC-015).

## Decisiones de la persona responsable

Decididas el 2026-12-04:

1. **R11**: sí; en la copia independiente, un rival drafteado por un humano válido cuenta como «humano rival» para el
   reparto al resto de humanos y para el límite de 3 torneos/24 h.
2. **R15**: se acepta tal como está escrita: «encajar» es posición natural, la excepción de FR-068 es colocar fuera de
   posición y el portero va siempre a su hueco.
3. **R9**: apuestas **apagadas** por defecto hasta la revisión legal.
4. **R7**: tope diario como ventana móvil de 24 h, no por día natural.
