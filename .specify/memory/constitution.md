<!--
Sync Impact Report
- Version change: 1.7.0 → 1.8.0 (MINOR: el Principio VII amplía lo que compra el dinero; decisión de la persona
  responsable del 2026-12-11 en la spec 019)
- Principios modificados: VII (el dinero compra cosméticos, modos de juego y mejoras de la experiencia del jugador,
  nunca cartas ni nada con derechos de imagen; deja de depender de que haya licencia de imagen)
- Principios añadidos: ninguno
- Secciones modificadas: Decisiones resueltas (entrada «Qué compra el dinero»)
- Secciones añadidas: ninguna
- Secciones eliminadas: ninguna
- Plantillas dependientes: no se modifican (leen la constitución en tiempo de ejecución)
- Documentos que la citan: `specs/019-pre-despliegue-fase-1/plan.md` (Constitution Check, fila VII), actualizado
- TODOs pendientes: ninguno.
- Enmienda anterior: 1.6.0 → 1.7.0 (Principio VII, fragmentos de betatester; spec 017).
-->
# Fútboosterdraft Constitution

## Visión y propósito

Juego de fútbol manager online centrado en la construcción estratégica de equipos mediante un
*draft de sobres de cartas de jugadores*.

Cada participante construye su plantilla seleccionando jugadores de varios sobres, organiza su once
inicial, asigna posiciones y formación, define una táctica y compite en torneos contra otros
participantes o contra rivales controlados por la inteligencia artificial.

Los partidos se resuelven mediante un motor de simulación que tiene en cuenta las características
individuales de los jugadores, sus virtudes y defectos, la alineación, las posiciones, la táctica
y las circunstancias del encuentro.

El juego ofrece dos formas de visualizar los partidos:

- **Simulación rápida:** presentación resumida de las acciones relevantes y del resultado.
- **Simulación 2D en tiempo real:** representación esquemática del partido, con jugadores y balón,
  inspirada en los juegos de fútbol de botones y con controles de velocidad.

Ambas modalidades utilizan el mismo motor de simulación y producen resultados coherentes bajo las
mismas condiciones.

## Core Principles

### I. La estrategia debe ser determinante

- El resultado de los partidos DEBE depender de la calidad de la plantilla, la selección de
  jugadores, sus posiciones, sus virtudes y defectos, la formación, la táctica y las decisiones
  del participante.
- La aleatoriedad PUEDE introducir variabilidad propia del fútbol, pero NO DEBE sustituir a la
  estrategia ni hacer irrelevantes las decisiones del usuario.
- Toda regla que influya en el resultado DEBE ser explícita, consistente y susceptible de prueba.

**Razón:** es un juego de gestión; si las decisiones no pesan, el juego pierde su sentido.

### II. El draft es el núcleo de la experiencia

El draft es la mecánica principal para construir las plantillas. Reglas iniciales confirmadas:

- Cada participante recibe tres sobres.
- Cada sobre contiene ocho cartas de jugadores.
- En cada turno, todos los participantes seleccionan un jugador de forma **simultánea**.
- Tras cada selección, las cartas restantes de cada sobre se pasan según la dirección de ese sobre:
  primer sobre hacia la **izquierda**, segundo hacia la **derecha**, tercero hacia la **izquierda**.
- El proceso continúa hasta agotar las cartas de los tres sobres.
- Al finalizar, cada participante DEBE tener exactamente 24 jugadores, que forman la plantilla
  disponible para preparar el equipo.

La implementación DEBE definir de forma inequívoca: la resolución de cada turno simultáneo, el
intercambio de sobres, la validación de selecciones y el tratamiento de desconexiones, retrasos o
selecciones no realizadas.

El draft de sobres es el estándar. Un modo de juego PUEDE usar otro método de draft (p. ej. el Modo
Ruleta) si su spec lo define y cumple todas estas reglas:

- El método DEBE ser el mismo para todos los participantes de la partida, humanos y NPC.
- El servidor DEBE validar cada selección; el cliente no decide qué cartas se ofrecen ni cuáles se eligen.
- En cada turno, todos los participantes DEBEN seleccionar de forma **simultánea**.
- Al terminar, cada participante DEBE tener una plantilla jugable de un tamaño fijo que define la spec
  del modo.
- Las desconexiones, los retrasos y las selecciones no realizadas DEBEN tratarse con las mismas
  garantías que en el draft de sobres (límite de tiempo, elección automática y reconexión).

### III. Las reglas del dominio deben estar definidas explícitamente

Las entidades y reglas del juego DEBEN representarse mediante modelos de dominio claros y
coherentes que incluyan, como mínimo:

- Jugadores y sus atributos; demarcaciones y posiciones.
- Estadísticas, virtudes, defectos y niveles o categorías de los jugadores.
- Plantillas, alineaciones, formaciones y tácticas.
- Reglas de elegibilidad para ocupar una posición.
- Partidos, acciones y resultados.
- Sobres, colecciones y cartas disponibles.
- Torneos, participantes y clasificaciones.

Las reglas del dominio NO DEBEN quedar dispersas arbitrariamente entre la interfaz, la lógica de
negocio y el motor de simulación. Los valores, fórmulas, excepciones y restricciones concretas se
especifican en los documentos funcionales correspondientes y DEBEN poder probarse de forma
independiente.

### IV. La simulación debe ser coherente, verificable y equilibrada

El motor DEBE combinar las características de los jugadores con las decisiones tácticas y el
contexto del partido para determinar acciones y resultado. Su diseño DEBE contemplar, entre otros:

- Estadísticas individuales según la posición y compatibilidad jugador-posición.
- Virtudes, defectos e interacciones entre jugadores.
- Formaciones, distribución en el campo y sistemas defensivos y ofensivos.
- Desarrollo temporal del encuentro.
- Sustituciones y cambios tácticos cuando estén permitidos.
- Aleatoriedad controlada y reglas para resolver situaciones equivalentes.
- Cada virtud y cada defecto tiene una prueba de unidad y una comprobación estadística de su efecto.

La lógica de simulación DEBE estar separada de su representación visual y DEBE poder probarse sin
depender de la interfaz gráfica. Con las mismas condiciones iniciales y las mismas decisiones, las
dos modalidades DEBEN reflejar el mismo desarrollo subyacente del partido.

### V. Un único motor, dos modalidades de visualización

- Existe **un único motor de simulación compartido**, responsable de calcular el desarrollo, las
  acciones y el resultado del partido. NO se implementan dos sistemas independientes de cálculo.
- Las modalidades de visualización son responsables únicamente de presentar esa información de
  maneras diferentes.
- La simulación rápida muestra resúmenes, eventos relevantes y el resultado final.
- La modalidad 2D representa espacial y temporalmente las acciones, permite observar su evolución y
  ajustar la velocidad de reproducción.
- Las diferencias entre modalidades se limitan a la presentación, el ritmo de reproducción y las
  interacciones expresamente permitidas.
- Si la modalidad 2D reproduce el encuentro a partir de eventos calculados previamente, DEBE
  conservar la coherencia temporal y espacial necesaria para representarlos.
- El motor único resuelve los **partidos**. Un modo de juego que resuelve los cruces sin jugar un
  partido (el modo Duelo de jugadores) usa una función de dominio propia, pura y determinista, y NO
  constituye un segundo motor de partidos.

### VI. La integridad multijugador es obligatoria

- Las reglas competitivas DEBEN aplicarse de forma consistente a todos los participantes.
- El servidor DEBE validar las operaciones relevantes del draft, la configuración de los equipos,
  la participación en torneos y la resolución de los partidos.
- Las decisiones que afecten al estado competitivo NO DEBEN depender exclusivamente de información
  o lógica ejecutada en el cliente.
- DEBEN contemplarse errores de comunicación, desconexiones, solicitudes duplicadas y cualquier
  otra situación que pueda comprometer la integridad de una partida.

### VII. Las colecciones y la monetización deben respetar las reglas comunes de draft

- El juego parte de una colección básica de jugadores. Los participantes PUEDEN ampliar el conjunto
  de jugadores disponibles con recursos obtenidos jugando o con colecciones adquiridas con dinero
  real; estas PUEDEN ampliar la variedad de jugadores, sus combinaciones y las posibilidades
  estratégicas de construcción de plantillas.
- Todos los participantes DEBEN competir bajo las **mismas reglas de draft**, con independencia de
  cómo hayan obtenido sus colecciones.
- Poseer una colección más amplia NO DEBE otorgar selecciones adicionales, alterar el número de
  cartas por sobre, cambiar el orden de circulación ni conceder ventajas ajenas a las reglas
  competitivas comunes.
- La disponibilidad de jugadores, la composición de los sobres y los mecanismos de selección DEBEN
  definirse de forma transparente y coherente con el equilibrio del juego.
- Toda decisión futura de monetización DEBE preservar la integridad competitiva y NO DEBE introducir
  ventajas que eludan las reglas comunes de draft.
- El dinero real solo PUEDE comprar cosméticos, modos de juego y mejoras de la experiencia del jugador. NO DEBE
  comprar cartas de juego ni nada que tenga derechos de imagen (sobres, colecciones), ni fragmentos, que se canjean
  por cartas. Lo que sí PUEDE comprar:
  - cosméticos propios (escudos, diseños de sobre, dorsos, marcos, césped…) que no cambian el juego;
  - **modos de juego** (p. ej. el Modo Ruleta): los compra quien crea la partida; quien se une juega sin pagar y con
    las mismas reglas que los demás;
  - acceso a **opciones de partida** (p. ej. el nivel de rareza del draft, mediante el pase premium) que quedan
    fijadas al crear la partida, se aplican por igual a todos sus participantes, humanos y NPC, y se muestran a todos;
  - otras mejoras de la experiencia del jugador que no cambian el resultado de las partidas.
  Ninguna de estas compras entrega cartas, sobres, colecciones ni fragmentos a ninguna cuenta.
- Una cuenta con rol betatester PUEDE recibir fragmentos de un administrador para probar la tienda durante la beta. Es
  la única forma de obtener fragmentos sin jugar, y DEBE cumplir todas estas reglas:
  - cada entrega es manual, con motivo y dentro del tope que fija su spec, y queda registrada;
  - el rol y sus entregas NO DEBEN venderse ni depender de ningún pago;
  - los fragmentos entregados se gastan con los mismos precios y reglas que los demás, sin alterar las reglas de draft.

### VIII. La arquitectura debe favorecer la modularidad

El sistema DEBE organizarse en componentes con responsabilidades delimitadas. Como mínimo se
distinguen conceptualmente:

- Gestión de jugadores y colecciones.
- Sistema de sobres y draft.
- Construcción de plantillas y alineaciones.
- Formaciones y tácticas.
- Motor de simulación.
- Presentación de la simulación rápida.
- Presentación de la simulación 2D.
- Gestión de torneos y clasificaciones.
- Gestión de usuarios y sesiones.
- Persistencia de datos y comunicación cliente-servidor.

La arquitectura DEBE permitir evolucionar las reglas del juego sin reescribir componentes no
relacionados. Las decisiones técnicas concretas se documentan en la fase de planificación.

### IX. La calidad debe demostrarse mediante pruebas

- **Verificable por una persona no técnica:** cada criterio de éxito de una especificación DEBE
  poder comprobarse usando la aplicación, sin leer código. Los criterios estadísticos, que se miden
  sobre series de partidos o de torneos simulados, se comprueban leyendo el informe legible que genera
  la herramienta de equilibrado del proyecto, con cada criterio, su objetivo, el valor medido y si se
  cumple.
- Las funcionalidades relevantes DEBEN acompañarse de pruebas adecuadas a su impacto y complejidad.
- Se priorizan pruebas automatizadas para: reglas y límites del draft; selección simultánea y
  circulación de sobres; cálculo de plantillas y validación de posiciones; aplicación de
  estadísticas, virtudes y defectos; resolución de acciones del partido; coherencia entre las
  dos modalidades de simulación; integridad de los resultados competitivos; y gestión de errores,
  desconexiones y operaciones duplicadas.
- Todo cambio en las reglas del dominio DEBE incluir la actualización de pruebas y documentación.

### X. El desarrollo será incremental y trazable

- El proyecto se desarrolla en incrementos funcionales verificables.
- Cada funcionalidad DEBE tener criterios de aceptación claros y trazabilidad entre requisitos,
  diseño, tareas de implementación y pruebas.
- Las especificaciones DEBEN distinguir entre reglas confirmadas, decisiones pendientes y detalles
  técnicos aún no definidos.
- Se prioriza una primera versión funcional que valide el ciclo central del juego (draft →
  alineación → partido) antes de ampliar su complejidad.

### XI. La interfaz debe mostrar lo importante sin desplazarse

- Evitar el desplazamiento es una máxima de experiencia de usuario: en cada pantalla, la información
  principal y la acción principal DEBEN verse sin desplazarse en las pantallas de referencia (portátil y
  escritorio), siempre que quepan.
- El espacio disponible DEBE aprovecharse antes de recurrir al desplazamiento: en pantallas anchas, la
  información se reparte en columnas en lugar de apilarse en una sola.
- El desplazamiento solo se acepta cuando la información es demasiada para la pantalla (por ejemplo, el
  cuadro de un playoff de 16 o una lista larga). En ese caso, lo más importante DEBE quedar arriba.
- En móvil se permite apilar en una sola columna, con el mismo orden de importancia.

## Criterios de aceptación de alto nivel

1. Los participantes pueden completar un draft de tres sobres de ocho cartas, con selección
   simultánea y circulación izquierda, derecha e izquierda, respectivamente.
2. Cada participante obtiene 24 jugadores al completar el draft.
3. Se puede configurar un equipo con alineación, posiciones, formación y táctica conforme a las
   reglas del juego.
4. El motor calcula un partido utilizando las características de los jugadores y las decisiones
   tácticas.
5. El partido puede presentarse mediante simulación rápida y mediante visualización 2D.
6. Las dos modalidades utilizan el mismo motor y no mantienen lógicas independientes de cálculo.
7. Las colecciones obtenidas jugando, mediante pago o con los fragmentos de un betatester amplían
   el conjunto de jugadores disponibles sin modificar las reglas comunes de draft.
8. Las operaciones competitivas relevantes se validan preservando la integridad multijugador.
9. Las reglas principales cuentan con pruebas que verifican su funcionamiento y detectan
   regresiones.
10. La arquitectura y la documentación permiten incorporar nuevas funcionalidades sin comprometer
    las reglas ya establecidas.

## Decisiones pendientes

Las decisiones que esta constitución dejó abiertas se concretan en las especificaciones funcionales y
técnicas, no en este documento. La constitución solo registra su estado y dónde están documentadas.
Esos documentos DEBEN respetar los principios anteriores.

### Decisiones resueltas

Resueltas para el MVP en `specs/001-draft-manager-mvp/`:

- **Participantes y NPC en el draft**: número de participantes por modo de juego y participación de
  los NPC en el draft, con sus niveles → `spec.md` (FR-006, FR-051 a FR-053, FR-057 a FR-060).
- **Turno simultáneo**: resolución, límites de tiempo, elección automática, duplicados,
  desconexiones y reconexiones → `spec.md` (FR-007 a FR-010, FR-062, Edge Cases) y
  `contracts/realtime-protocol.md`.
- **Jugadores y motor**: atributos, estadísticas, virtudes, defectos y niveles (referencia única:
  `docs/juego/virtudes-y-defectos.md`) → `spec.md`
  (FR-016 a FR-024, FR-037). Las fórmulas y magnitudes concretas del motor están en los parámetros de
  equilibrado versionados (`research.md` R7 y R8).
- **Posiciones, formaciones y tácticas**: elegibilidad posicional, formaciones, tácticas,
  dorsales y equipaciones → `spec.md` (FR-025 a FR-031b, Assumptions). Las equipaciones las
  actualiza `specs/003-mejoras-ux-simulacion/spec.md` (FR-045 a FR-047).
- **Torneos**: formato de torneos, clasificaciones, ritmo en directo o asíncrono, sanciones y
  lesiones → `spec.md` (FR-041 a FR-043, FR-051 a FR-056c). El ritmo lo actualiza
  `specs/002-mejoras-mvp/spec.md` (FR-030): los torneos son siempre asíncronos y, con un solo humano,
  sin plazos.
- **Sobres**: composición de los sobres, distribución de niveles y tamaño de la colección Core →
  `spec.md` (FR-011, FR-014, Assumptions).
- **Tecnología**: pila tecnológica, persistencia y protocolo cliente-servidor → `plan.md` y
  `research.md`.

Actualizadas en `specs/003-mejoras-ux-simulacion/`:

- **Niveles de los NPC**: la dificultad sale solo de la calidad de las decisiones; los niveles bajos
  cometen errores creíbles y el PRO toma alguna decisión dudosa, sin ventajas en el motor → `spec.md`
  (FR-036 a FR-038). Las probabilidades y costes de los errores están en los parámetros de equilibrado
  versionados (`npc.errores`). La dificultad de la partida (Fácil, Normal, Difícil o Extrema) solo
  decide los niveles de los NPC de relleno; «Extrema» los sortea entre avanzado y PRO, y es la única
  que rellena con PRO → `spec.md` (FR-038a).
- **Equipaciones**: diseño (lisa, rayas, franjas, banda o mitades) y de 1 a 3 colores, con una regla de
  parecido que mira todos los colores → `spec.md` (FR-045 a FR-047). Sustituye a la parte de
  equipaciones de 001/FR-031b.
- **Tipo de simulación**: se elige en cada partido, no al crear la partida, y se recuerda por
  participante y en la cuenta → `spec.md` (FR-032). Sustituye a esa parte de 001/FR-001.

Resueltas en `specs/005-virtudes-defectos/`:

- **Virtudes y defectos**: la tabla única de rasgos del dominio y el documento generado
  `docs/juego/virtudes-y-defectos.md` → `spec.md` (FR-050 a FR-055).
- **Modo Duelo de jugadores**: un modo de torneo con el cuadro del playoff en el que cada cruce se decide
  por duelos individuales en una formación común fijada por el anfitrión → `spec.md` (FR-060 a FR-069).

Resuelta en `specs/006-preparacion-bd-cartas/`:

- **Colecciones adicionales a "Core"**: pertenencia de las cartas a varias colecciones, colección propia
  y colección activa con su mínimo, obtención jugando (fragmentos por torneos ganados y por
  desfragmentar), compra de sobres, colecciones y fragmentos (pago simulado en el MVP) y efecto en los
  sobres (el pool del torneo es la colección activa del anfitrión, con los mismos cupos) → `spec.md`
  (FR-001 a FR-033), `plan.md` y `research.md` (R1 a R18).

Resuelta en `specs/011-rework-tienda/`:

- **Derechos de imagen y monetización**: el juego sigue con jugadores reales; el dinero real solo compra
  cosméticos propios (escudos y diseños de sobre), y las cartas, sobres y colecciones se pagan con
  fragmentos. Hay un plan B de identidad alternativa de las cartas (nombres y retratos genéricos) que se
  activa con un ajuste, sin reiniciar y sin cambiar el juego → `spec.md` (FR-001, FR-002, FR-017 a FR-021).

Resuelta en `specs/013-mejora-cartas-rareza-draft/`:

- **Pase premium y opciones de partida de pago**: el pase premium (fragmentos o euros) y el cobro por partida dan
  acceso a los niveles de rareza del draft, que son de la partida y comunes a todos sus participantes; el pase no
  entrega cartas, sobres, colecciones ni fragmentos → `spec.md` (FR-011 a FR-021, FR-033 a FR-036) y `plan.md`
  (Complexity Tracking).

Resuelta por la persona responsable el 2026-11-21:

- **Modos de juego adicionales**: un modo nuevo (además de liga, playoff, mixto y Duelo de jugadores) se
  añade con su propia spec, sin enmendar esta constitución, si cumple los principios, en particular I, II
  (incluidas las reglas de un draft alternativo), IV, V, VI y VII. Si no los cumple, DEBE acompañarse de
  una enmienda (ver "Governance"). El primer modo aprobado con esta regla es el **Modo Ruleta** (ROADMAP
  INI-13): hasta 4 jugadores; el draft se hace con tiradas a una ruleta de condiciones sobre los
  futbolistas, y en cada tirada cada participante elige una entre 4 cartas que cumplen la suya → spec
  pendiente.
- **Fragmentos de betatester**: un administrador puede entregar fragmentos a las cuentas con rol betatester
  para probar la tienda durante la beta; al perder el rol o acabar la beta, la cuenta conserva lo comprado y
  el saldo que le quede → `specs/017-auditoria-seguridad-roles/spec.md` (FR-050, FR-050a, D-1).

Resuelta por la persona responsable el 2026-12-11 (spec 019):

- **Qué compra el dinero**: ya no solo cosméticos. El dinero compra cosméticos, modos de juego (el Modo Ruleta,
  1,99 €) y mejoras de la experiencia del jugador, pero nunca cartas de juego ni nada que tenga derechos de imagen
  (Principio VII). Sustituye a «el dinero real solo compra cosméticos propios» de la decisión de la 011 →
  `specs/019-pre-despliegue-fase-1/spec.md` (FR-060a).

### Decisiones aún pendientes

Ninguna por ahora. Lo que se añada aquí NO está aprobado como requisito y DEBE concretarse en una
especificación propia antes de implementarse.

## Flujo de trabajo de desarrollo

### Operaciones de git reservadas a personas

- Un agente de IA (Claude u otro asistente automatizado) NO DEBE ejecutar `git commit` ni
  `git push`, en ninguna de sus variantes (incluidos `--amend`, `--force` y los que se lanzan desde
  scripts, hooks o comandos de Spec Kit). Confirmar y publicar cambios es tarea humana.
- Cuando el agente considere oportuno confirmar o publicar cambios, DEBE sugerirlo al final de su
  respuesta acompañado del comando exacto, listo para que la persona lo copie y lo ejecute si lo
  considera oportuno. Por ejemplo:

  ```
  git add <ficheros>
  git commit -m "<mensaje>"
  git push
  ```

- El agente PUEDE usar las operaciones de git que no crean commits ni modifican el remoto
  (`git status`, `git diff`, `git log`, etc.) para informar su trabajo.

**Razón:** el historial del repositorio y lo que se publica en el remoto son responsabilidad de una
persona, que revisa los cambios antes de confirmarlos.

## Governance

- Esta constitución establece los principios que DEBEN respetarse durante el diseño, la
  implementación y la evolución del proyecto, y prevalece sobre cualquier otra práctica.
  Especificaciones, planes técnicos, tareas y código DEBEN ser coherentes con ella; las revisiones
  DEBEN verificarlo.
- Las decisiones de implementación aún no definidas NO DEBEN tratarse como requisitos aprobados;
  DEBEN concretarse en las especificaciones funcionales o técnicas correspondientes (ver
  "Decisiones pendientes").
- Una propuesta que contradiga un principio DEBE revisarse o acompañarse de una modificación
  explícita de la constitución antes de adoptarse.
- Toda modificación DEBE documentar qué principio cambia y por qué, manteniendo la coherencia
  global del proyecto.
- Versionado semántico: MAJOR para eliminar o redefinir principios de forma incompatible; MINOR para
  añadir principios o secciones, o ampliar materialmente su contenido; PATCH para aclaraciones y
  correcciones de redacción.

**Version**: 1.8.0 | **Ratified**: 2026-10-15 | **Last Amended**: 2026-12-11
