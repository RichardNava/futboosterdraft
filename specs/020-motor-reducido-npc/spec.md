# Feature Specification: Motor reducido para los partidos NPC contra NPC

**Feature Branch**: `020-motor-reducido-npc`

**Created**: 2026-12-12

**Status**: Draft

**Input**: User description: "Motor reducido para los partidos NPC contra NPC (spec 020). Resolver los partidos en los que no
participa ningún humano con una versión reducida del motor que no simule jugada a jugada, mucho más barata y con un
resultado que siga dependiendo de la fuerza, las alineaciones, las tácticas, los rasgos, las bajas y el cansancio.
Abaratar también la alineación de los NPC en esos partidos. Equivalencia estadística medida con @fbd/balance y
tolerancias que decide Richard. El motor completo y los partidos con algún humano no cambian."

## Contexto

- En la carga de la modalidad independiente de la 019 (T059, [carga-independiente.md](../019-pre-despliegue-fase-1/carga-independiente.md)),
  los partidos NPC contra NPC son la mayor parte del cálculo del servidor: cada copia del torneo juega 3 por jornada y
  nadie los ve en directo.
- Según la octava medida, cada partido NPC cuesta unos 430 ms de hilo: 307 ms el partido y 2 × 61 ms las dos
  alineaciones. Entre los dos suman el 81 % del cálculo del torneo (55 % y 26 %).
- **Punto de partida: la novena medida (T141, 2026-12-09), no la séptima.** Con 40 partidas, 292 humanos y aperturas
  repartidas, la jornada tarda en cerrarse 12,9 s de p95 y 10 s de mediana (umbral: p95 < 10 s). La p95 de 36 s y la
  mediana de 4,9 s son de la séptima medida, antes de ordenar la cola NPC por urgencia.
- La 019 se cerró con este umbral sin cumplir en un solo equipo y lo pasó a esta spec (decisión de Richard del
  2026-12-11).

## Inventario: qué consume hoy el resto del juego de un partido NPC contra NPC

Es lo que el motor reducido debe seguir produciendo. Sale de leer el código a 2026-12-12.

| Qué | Quién lo consume | Dónde se ve |
|---|---|---|
| Marcador, con prórroga y penaltis en las eliminatorias | Clasificación de la liga, avance del cuadro y campeón | Calendario, clasificación, cuadro y resumen del partido |
| Goles con su autor y su asistente; los goles en propia no cuentan | Tabla de goleadores y asistentes del torneo | Pantalla del torneo |
| Quién jugó: los titulares y los que entran desde el banquillo | Partidos jugados de cada jugador en la tabla de goleadores | Pantalla del torneo |
| Amarillas (también la doble amarilla) y rojas, con su autor | Sanciones y contador de amarillas de la liga (spec 012) | Bajas del equipo y avisos de baja |
| Lesiones, con su autor, gravedad y partidos de baja | Bajas de los partidos siguientes (spec 012) | Bajas del equipo, del rival en la preparación y resumen del partido |
| Eventos relevantes del partido, con su minuto (goles, tarjetas, lesiones, ocasiones claras, fueras de juego, sustituciones, penaltis, malestar de Polémico o Rebelde, tanda y final por inferioridad numérica) | Resumen del partido | Resumen del partido, que se abre desde el calendario del torneo |
| Estadísticas de cada equipo: posesión, pases intentados y completados, precisión de pase, centros, tiros, tiros a puerta, córners, faltas, amarillas, rojas y fueras de juego | Resumen del partido | Tabla de estadísticas del resumen |
| Alineaciones iniciales, dorsales, equipaciones y escudos | Resumen del partido | Resumen del partido |
| Decisiones de los NPC durante el partido (cambios y táctica) | Desarrollo del partido y repetición | Sustituciones en el resumen |
| Energía de cada jugador al final y cansancio medio del equipo | Solo las medidas del motor (spec 018) | En ninguna pantalla |

Comprobaciones hechas:

- **La energía no pasa al partido siguiente.** Cada partido empieza con todos los jugadores al 100 (spec 018, FR-005).
  La energía final no la usa ningún otro partido; solo cuenta para medir el motor (`linea-base`). Por tanto, el motor
  reducido no tiene que devolver la energía de cada jugador al juego, pero sí debe reproducir el efecto del cansancio
  en el resultado y en los cambios.
- **El resumen de un partido ajeno sí se puede ver.** En el calendario del torneo, cualquier participante de la
  partida abre el resumen de cualquier partido terminado, también de uno NPC contra NPC. El resumen muestra el marcador,
  los eventos relevantes, la tabla de estadísticas y las alineaciones.
- **La repetición y el directo de un partido ajeno no se pueden ver.** La repetición (rápida o 2D) solo la pide quien
  juega el partido, y un partido NPC contra NPC no tiene directo.
- **Hay una excepción: el humano que ha pasado a NPC.** Al abandonar, o tras varios plazos sin jugar, conserva su
  cuenta en la partida y puede pedir la repetición de los partidos que la IA jugó por él. La repetición vuelve a jugar
  el partido con el motor completo a partir de su semilla, así que, con un partido resuelto por el motor reducido,
  mostraría otro partido. Esto lo resuelve FR-016.
- **El panel de administración no muestra partidos.**

## Clarifications

### Session 2026-12-12

- Q: ¿El motor reducido cabe en el Principio V de la constitución («un único motor de simulación compartido; NO se
  implementan dos sistemas independientes de cálculo»)? → A: [NEEDS CLARIFICATION: el Principio V solo exime al
  modo Duelo de jugadores, que no juega partidos. Un motor reducido que resuelve partidos es otro sistema de cálculo.
  Opciones: (A) enmendar el Principio V con una excepción para los partidos sin ningún humano (versión 1.9.0, MINOR);
  (B) tratarlo como una forma de resolución del mismo motor, con sus mismos parámetros y reglas, sin enmienda; (C) no
  hacer el motor reducido y quedarse con las alineaciones baratas y la medida en máquinas separadas.]

## User Scenarios & Testing *(mandatory)*

### User Story 1 - La jornada se cierra poco después de jugar mi partido (Priority: P1)

Una persona juega sola su copia del torneo (modalidad independiente) mientras cientos de personas juegan las suyas.
Termina su partido y quiere ver enseguida la clasificación de la jornada. Hoy espera unos 10 s de mediana, y hasta
15 s, a que el servidor calcule los otros tres partidos de su jornada, que son todos NPC contra NPC. Con el motor
reducido, esos partidos salen casi al momento y la jornada se cierra en cuanto termina el suyo.

**Why this priority**: es el umbral de la 019 que queda sin cumplir (`jornada_npc_ms`) y lo que más se nota en la
modalidad independiente. Si solo se hace esto, ya se gana el objetivo de la spec.

**Independent Test**: repetir la carga independiente de la 019 con 40 partidas y aperturas repartidas, con el motor
reducido encendido, y leer la espera de la jornada; jugar una copia a mano y cronometrar desde el final del partido
propio hasta que la clasificación se actualiza.

**Acceptance Scenarios**:

1. **Given** una copia de un torneo de liga con un humano y 7 NPC, **When** el humano termina su partido de la jornada,
   **Then** los otros tres partidos ya están resueltos o se resuelven en menos de 10 s en el 95 % de las jornadas de la
   carga de referencia, y la clasificación se actualiza.
2. **Given** un partido NPC contra NPC de cualquier jornada, **When** el servidor lo resuelve, **Then** su cálculo
   (las dos alineaciones y el partido) cuesta al menos 10 veces menos tiempo de hilo que con el motor completo.
3. **Given** el partido de un humano contra un NPC, **When** se juega, **Then** se juega con el motor completo, como
   ahora, y la alineación de su rival NPC se elige como ahora.

---

### User Story 2 - El torneo no se nota distinto (Priority: P1)

Una persona mira la clasificación, la tabla de goleadores, las bajas de sus rivales y el resumen de un partido NPC
contra NPC desde el calendario. No debe poder notar que esos partidos se resolvieron de otra manera: los equipos más
fuertes ganan con la misma frecuencia, los marcadores tienen la misma pinta, hay tarjetas y lesiones en la misma
proporción, marcan sobre todo los delanteros como ahora y el resumen trae sus eventos y estadísticas.

**Why this priority**: sin esto, el ahorro de cálculo cambia el juego. El Principio I exige que la estrategia siga
siendo determinante, también en los partidos que nadie ve.

**Independent Test**: el informe de equivalencia de la herramienta de equilibrado compara los dos motores con la misma
batería de equipos y niveles, y dice para cada medida el objetivo, el valor de cada motor y si cumple.

**Acceptance Scenarios**:

1. **Given** la misma batería de partidos jugada con los dos motores, **When** se genera el informe de equivalencia,
   **Then** cada medida de FR-010 queda dentro de la tolerancia que ha aprobado Richard.
2. **Given** un partido resuelto con el motor reducido, **When** un participante abre su resumen desde el calendario,
   **Then** ve el marcador, los goles con autor y asistente, las tarjetas, las lesiones, las sustituciones y la tabla de
   estadísticas, con el mismo aspecto que un partido del motor completo y sin ninguna marca distinta.
3. **Given** un jugador que recibe una roja o se lesiona en un partido resuelto con el motor reducido, **When** su
   equipo prepara el partido siguiente, **Then** la baja aparece igual que si el partido se hubiera jugado con el motor
   completo, y la amarilla de la liga suma a su contador.

---

### User Story 3 - Reproducible y verificable (Priority: P2)

Quien investiga un resultado (Richard, o un agente al revisar un fallo) vuelve a resolver un partido NPC contra NPC con
los mismos datos de entrada y la misma semilla y obtiene exactamente el mismo resultado: marcador, eventos, estadísticas
y bajas.

**Why this priority**: el motor actual es determinista y las pruebas y la integridad competitiva (Principio VI)
dependen de ello. No cambia lo que ve el jugador, por eso va detrás de las dos primeras.

**Independent Test**: resolver dos veces el mismo partido con el motor reducido y comparar el resultado; comprobar que
el partido guardado dice con qué motor y con qué versión de parámetros se resolvió.

**Acceptance Scenarios**:

1. **Given** un partido resuelto con el motor reducido, **When** se vuelve a resolver con su entrada, su semilla y su
   versión de parámetros, **Then** el resultado es idéntico.
2. **Given** un humano que ha pasado a NPC, **When** pide la repetición de un partido que la IA jugó por él con el motor
   reducido, **Then** ve su resumen y un aviso de que ese partido no tiene repetición, como con los partidos de una
   versión anterior del motor.

---

### User Story 4 - Volver al motor completo sin reiniciar (Priority: P3)

Si algo sale mal en producción, Richard vuelve a resolver los partidos NPC contra NPC con el motor completo cambiando
un ajuste, sin reiniciar el servidor.

**Why this priority**: es la salida de emergencia; no hace falta para el valor principal, pero da seguridad para
desplegar.

**Independent Test**: cambiar el ajuste durante un torneo y comprobar que los partidos NPC siguientes se resuelven con
el otro motor y los ya resueltos no cambian.

**Acceptance Scenarios**:

1. **Given** el ajuste en «completo», **When** se abre una jornada, **Then** sus partidos NPC contra NPC se resuelven
   con el motor completo, como antes de esta spec.
2. **Given** un cambio del ajuste en mitad de una jornada, **When** se resuelven sus partidos, **Then** cada partido
   usa el motor que marcaba el ajuste al empezar su cálculo, y los ya resueltos no se tocan.

---

### Edge Cases

- **Eliminatoria con empate**: el motor reducido juega la prórroga y, si sigue el empate, la tanda de penaltis, con los
  eventos de la tanda y el marcador de penaltis. Los cambios antes de la prórroga cuentan.
- **Equipo con muchas bajas**: la alineación sale con los disponibles, con las mismas reglas de elegibilidad que hoy,
  aunque falte un portero de oficio o haya menos suplentes.
- **Final por inferioridad numérica**: si un equipo se queda con menos jugadores de los permitidos, el partido termina
  como en el motor completo, con su evento.
- **Doble amarilla**: cuenta como roja y sus amarillas no suman al contador de la liga, como ahora.
- **Gol en propia puerta**: sale en el resumen y en el marcador, pero no cuenta para la tabla de goleadores.
- **Humano que pasa a NPC en mitad de un partido**: el partido ya empezado termina con el motor completo. Sus partidos
  posteriores, si son contra NPC, van con el motor reducido.
- **Partido de un humano resuelto al vencer el plazo**: sigue con el motor completo; tiene un humano y puede verse su
  repetición.
- **Todos los humanos eliminados o fuera** («Simular resto del torneo» o la IA juega hasta el final): todos los
  partidos que quedan son NPC contra NPC y van con el motor reducido.
- **Fallo al resolver un partido con el motor reducido**: se trata como hoy un cálculo fallido: el partido sigue
  programado y se reintenta con el mismo motor (spec 009, FR-008).
- **Cambio de versión de parámetros entre jornadas**: cada partido guarda la versión con la que se resolvió y se puede
  volver a resolver con ella.
- **Modo Duelo de jugadores**: sus cruces no usan el motor de partidos y no cambian.
- **Modo Ruleta y fase final del mixto**: son partidos de eliminatoria normales y siguen las mismas reglas.
- **Rival NPC de un humano**: su alineación se elige como hoy, porque el partido tiene un humano.

## Requirements *(mandatory)*

### Functional Requirements

**Qué partidos van con el motor reducido**

- **FR-001**: Un partido DEBE resolverse con el motor reducido si y solo si, al empezar su cálculo, ninguno de los dos
  equipos lo controla un humano activo (NPC contra NPC, incluido el humano que ha pasado a NPC) y el ajuste de FR-018
  está en «reducido».
- **FR-002**: Los partidos con algún humano activo, incluidos los que se resuelven al vencer el plazo, DEBEN jugarse con
  el motor completo, igual que ahora, con la alineación de su rival NPC elegida igual que ahora.
- **FR-003**: El motor completo NO DEBE cambiar su comportamiento. La huella `packages/engine/tests/fixtures/huella-018.json`
  NO DEBE regenerarse y DEBE seguir pasando.

**Qué decide el resultado**

- **FR-004**: El resultado de un partido resuelto con el motor reducido DEBE depender de lo mismo que en el motor
  completo: las estadísticas de los jugadores alineados y su adecuación al puesto, la formación, la táctica, las
  virtudes y los defectos, las bajas, el cansancio a lo largo del partido, jugar en casa y las decisiones de los NPC
  durante el partido (cambios y táctica según el marcador). NO DEBE depender solo de la suerte ni solo de la media de
  la plantilla.
- **FR-005**: Cada virtud y cada defecto que cambia el resultado en el motor completo DEBE cambiarlo en el motor
  reducido en el mismo sentido. Su efecto se mide con las comprobaciones estadísticas de rasgos de la herramienta de
  equilibrado jugadas con el motor reducido (Principio IV).
- **FR-006**: La alineación de un NPC en un partido NPC contra NPC DEBE elegirse con un procedimiento más barato que el
  actual, que respete las mismas reglas (elegibilidad por puesto, bajas, número de titulares y suplentes, lanzadores y
  táctica permitida) y el nivel del NPC. Las alineaciones resultantes PUEDEN diferir de las del procedimiento actual;
  lo que DEBE mantenerse es el efecto en los resultados, que mide FR-010.

**Qué produce**

- **FR-007**: El motor reducido DEBE producir todo lo del inventario: marcador (con prórroga y penaltis en las
  eliminatorias), eventos relevantes con minuto y jugadores (goles con autor y asistente, goles en propia, amarillas,
  dobles amarillas, rojas, lesiones con gravedad y partidos de baja, ocasiones claras, fueras de juego, sustituciones,
  penaltis, malestar de Polémico o Rebelde, tanda de penaltis y final por inferioridad numérica), las estadísticas de
  cada equipo que muestra el resumen, las decisiones de los NPC aplicadas y quién jugó.
- **FR-008**: Lo que produce el motor reducido DEBE ser coherente consigo mismo: los goles del marcador coinciden con
  los eventos de gol; las tarjetas y las lesiones de las estadísticas, con sus eventos; un expulsado o un lesionado no
  vuelve a aparecer en eventos posteriores; nadie entra dos veces; los minutos van en orden; no se superan los cambios
  permitidos; los tiros a puerta no superan a los tiros ni los pases completados a los intentados.
- **FR-009**: El resto del juego (clasificación, cuadro, goleadores y asistentes, partidos jugados, bajas, contador de
  amarillas, avisos y resumen del partido) DEBE tratar un partido del motor reducido igual que uno del motor completo,
  sin cambios en su lógica.

**Equivalencia medida**

- **FR-010**: La herramienta de equilibrado DEBE generar un informe de equivalencia que juegue la misma batería de
  partidos (mismos equipos, niveles de NPC, tácticas y semillas, de liga y de eliminatoria) con los dos motores, al
  menos 5000 partidos por motor, y compare como mínimo:
  - distribución de goles por partido y por equipo, y de diferencias de goles;
  - victorias del favorito según la diferencia de fuerza entre los equipos, por tramos;
  - proporción de empates en liga, de prórrogas y de tandas de penaltis en eliminatoria;
  - ventaja de jugar en casa;
  - amarillas, dobles amarillas, rojas y lesiones por partido, y gravedad de las lesiones;
  - reparto de goles y asistencias por demarcación;
  - sustituciones por partido y minuto en que se hacen;
  - estadísticas del resumen: posesión, pases, precisión de pase, centros, tiros, tiros a puerta, córners, faltas y
    fueras de juego;
  - efecto de la táctica, de la formación y de cada rasgo de FR-005;
  - energía final por rol al 45', 75' y 90' y cansancio medio, como en la línea base de la 018.
- **FR-011**: El informe DEBE mostrar, para cada medida, su objetivo, el valor de cada motor, la diferencia y si cumple
  la tolerancia, en el formato legible del Principio IX.
- **FR-012**: Las tolerancias de cada medida las DECIDE Richard. El proceso: se mide primero, se explica cada diferencia
  y se proponen tolerancias, y Richard las aprueba antes de dar por cumplida la equivalencia. Ni el motor reducido ni
  sus parámetros se ajustan para entrar en una tolerancia que Richard no ha aprobado.

**Coste**

- **FR-013**: Resolver un partido NPC contra NPC completo (las dos alineaciones y el partido) DEBE costar al menos 10
  veces menos tiempo de hilo que hoy, medido en el mismo equipo y con la misma batería: unos 43 ms o menos frente a los
  430 ms de la octava medida.
- **FR-014**: La medida de coste DEBE dar el tiempo por partido de los dos motores y de las dos formas de elegir la
  alineación, por separado, y repetir la carga independiente de la 019 con 40 partidas y aperturas repartidas
  (`MODALIDAD=independiente`, `PARTIDAS=40`, `APERTURA_MAX_S=60`) para ver cuánto bajan la espera de la jornada y la
  ocupación de los hilos. El resultado se añade a [carga-independiente.md](../019-pre-despliegue-fase-1/carga-independiente.md)
  como una medida más.

**Determinismo y trazabilidad**

- **FR-015**: El motor reducido y la alineación barata DEBEN ser deterministas: con la misma entrada, la misma semilla
  y la misma versión de parámetros, el resultado DEBE ser idéntico, en cualquier hilo y en cualquier orden de cálculo.
- **FR-016**: Cada partido DEBE guardar con qué motor se resolvió. Un partido del motor reducido NO DEBE ofrecer
  repetición: si se pide, se muestra su resumen y el aviso de que no tiene repetición, como con un partido de una
  versión anterior del motor.
- **FR-017**: Los parámetros del motor reducido DEBEN versionarse con los parámetros de equilibrado, de modo que un
  partido se pueda volver a resolver con los de su versión.

**Convivencia con lo que ya hay**

- **FR-018**: Un ajuste de administración DEBE elegir entre el motor reducido y el completo para los partidos NPC contra
  NPC. Se aplica sin reiniciar y solo a los partidos que empiezan a calcularse después del cambio.
- **FR-019**: El motor reducido DEBE convivir con la cola de cálculo por prioridades (spec 009), el orden de la cola NPC
  por urgencia (T141), el cálculo fuera de la cola de la partida (T137) y el guardado por tandas (T140). Un partido
  del motor reducido NO DEBE añadir consultas a la base de datos respecto a uno del motor completo.
- **FR-020**: Un cálculo fallido del motor reducido DEBE tratarse como hoy: no guarda nada, el partido sigue programado
  y se reintenta (spec 009, FR-008).

### Key Entities

- **Motor reducido**: forma de resolver un partido sin simular jugada a jugada. Recibe lo mismo que el motor completo
  (alineaciones, tácticas, niveles de los NPC, semilla, parámetros y si es eliminatoria) y devuelve lo mismo que el
  partido terminado (marcador, eventos, estadísticas y decisiones aplicadas).
- **Alineación barata del NPC**: forma de elegir la alineación de un NPC en un partido sin humanos; recibe la plantilla,
  las bajas, el rival, el nivel y la semilla.
- **Partido**: añade con qué motor se resolvió (completo o reducido). Lo demás no cambia.
- **Ajuste del motor NPC**: «reducido» o «completo», como los demás ajustes del servidor.
- **Informe de equivalencia**: lo genera la herramienta de equilibrado; cada medida con su objetivo, el valor de cada
  motor, la diferencia, la tolerancia aprobada y si cumple.
- **Tolerancias de equivalencia**: valor aprobado por Richard para cada medida, con la fecha de su decisión.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En la carga independiente de referencia (40 partidas, 292 humanos, aperturas repartidas, un solo equipo),
  la jornada se cierra en menos de 10 s en el 95 % de los casos (hoy: 12,9 s), y la primera jornada no empeora.
- **SC-002**: Un partido NPC contra NPC completo, alineaciones incluidas, cuesta al menos 10 veces menos tiempo de hilo
  que con el motor completo (de unos 430 ms a 43 ms o menos).
- **SC-003**: En esa misma carga, el cálculo de los partidos NPC deja de ocupar los hilos casi todo el torneo: la
  ocupación media de los hilos baja del 88 % y la cola NPC se vacía entre jornadas.
- **SC-004**: Todas las medidas del informe de equivalencia cumplen la tolerancia aprobada por Richard.
- **SC-005**: Al repetir 1000 partidos del motor reducido con su entrada y su semilla, los 1000 dan el mismo resultado.
- **SC-006**: Ninguna prueba del motor completo cambia: la huella de la 018 pasa sin regenerarla.
- **SC-007**: En un torneo jugado a mano, una persona no encuentra en la clasificación, las bajas, la tabla de goleadores
  ni el resumen de un partido NPC contra NPC nada que delate que se resolvió con otro motor.

## Assumptions

- **Objetivo de coste**: el «al menos 10 veces menos» de la descripción se fija para el partido NPC entero (dos
  alineaciones y partido), no por separado, para dejar libertad sobre dónde ahorrar. Con un 81 % del cálculo del
  torneo en esos partidos, 10 veces menos libera unas tres cuartas partes de los hilos.
- **Umbral de la jornada**: se usa el de la 019 (p95 < 10 s), que Richard ya aprobó; no es una tolerancia nueva.
- **El resumen se mantiene completo**: como la descripción pide que la diferencia sea imperceptible al mirar las
  estadísticas, el motor reducido produce también la tabla de estadísticas y los eventos del resumen, y no se oculta
  nada en los partidos NPC. Si eso resultara caro o difícil de igualar, la alternativa sería ocultar la tabla de
  estadísticas en esos partidos, pero cambiaría lo que ve la persona y lo tendría que decidir Richard.
- **Sin repetición**: un partido del motor reducido no tiene repetición. Solo podría pedirla el humano que ha pasado a
  NPC, y ya existe el mismo trato para los partidos de una versión anterior del motor.
- **Energía**: no pasa de un partido a otro (spec 018, FR-005), así que el motor reducido no la entrega al resto del
  juego. Se compara solo en el informe de equivalencia, porque decide cuándo se hacen los cambios y el rendimiento al
  final del partido.
- **Batería**: la de `@fbd/balance` que ya usan la línea base y las comprobaciones de la 018, con equipos de Core y de
  las expansiones y los niveles de NPC del juego.
- **Ajuste por defecto**: «reducido» cuando la equivalencia esté aprobada; mientras tanto, «completo».
- **Rama**: no hay hooks de Spec Kit para crear la rama. Si hace falta, se crea a mano con el nombre de la cabecera.

## Fuera de alcance

Posibles complementos, anotados para más adelante y sin hacer en esta spec:

- Precalcular los partidos NPC de la jornada siguiente en cuanto se cierra la anterior.
- Subir de prioridad los partidos NPC de las copias cuyo humano ya ha jugado. Nota: T141 ya pasa delante los de las
  copias cuyo humano ha *abierto* su partido. Lo pendiente sería afinarlo al humano que ya ha *terminado*.
- Mostrar una clasificación provisional mientras llegan los resultados.
- Usar el motor reducido en los partidos con algún humano, o para que los NPC prueben alineaciones.
- La medida de los umbrales de latencia con servidor, base de datos y k6 en máquinas separadas (spec 009, T036).

## Dependencias

- Spec 018 (motor actual, fatiga y huella), spec 012 (bajas y amarillas), spec 009 (cola de cálculo y cálculos
  fallidos), spec 019 (T137, T140, T141 y la carga independiente) y `@fbd/balance` (línea base y comprobaciones de
  rasgos).
- La aclaración pendiente sobre el Principio V de la constitución, antes de planificar.
