# Feature Specification: Últimas implementaciones pre-despliegue (fase 1)

**Feature Branch**: `019-pre-despliegue-fase-1`

**Created**: 2026-12-04

**Status**: Closed (2026-12-11)

**Input**: User description: "Spec 019 - Últimas implementaciones pre-despliegue. Fase 1. INI-11, INI-13, INI-14,
INI-18 e INI-19: revisión de la asincronía; modo «Buscar jugadores / Buscar torneos»; recompensa de fragmentos según
oponentes reales y dificultad de la IA; apuestas de fragmentos entre jugadores y estudio de viabilidad de las apuestas
de espectadores en Twitch y Kick; Modo Ruleta; dorsos, marcos y césped en la tienda, con placeholders que se
sustituyen por las imágenes definitivas antes de cerrar la spec."

**Documentos de la spec**: [asincronia.md](asincronia.md) (planteamiento actual y preguntas), [recompensas.md](recompensas.md)
(sistemas de recompensa propuestos) y [viabilidad-apuestas-streaming.md](viabilidad-apuestas-streaming.md) (estudio).

## Iniciativas cubiertas

| Iniciativa ([ROADMAP](../../ROADMAP.md)) | Qué cubre esta spec |
|---|---|
| INI-18 Multijugador: emparejamiento y recompensas | US1, US2, US3, US4, US7 y el estudio de streaming (FR-050) |
| INI-13 Modos de juego adicionales | US5: Modo Ruleta |
| INI-19 Cosméticos de carta y de campo | US6: dorsos, marcos y césped |
| INI-14 Cosméticos y versiones premium | Su riesgo de economía (011, R11) se resuelve con US3; US6 amplía su tienda |
| INI-11 Catálogo de cartas definitivo | Su nota de economía (016, R13) se resuelve en US3; identidad alternativa completa (FR-100 a FR-104); se cierra con esta spec |

## Clarifications

### Session 2026-12-04

- Q: ¿Qué sistema de recompensa de fragmentos se usa al terminar un torneo? → A: El sistema 2 ajustado: rivales
  amateur 0, intermedio 1, avanzado 2, PRO 4 y humano 4; campeón 10 + suma con tope de 50 (un cosmético de 250 son 5
  torneos en el tope); el reparto al resto de humanos, igual que el sistema 2 (FR-020).
- Q: En el Modo Ruleta, ¿cómo se gira la ruleta en cada ronda, sabiendo que todos eligen a la vez? → A: Lo elige el
  anfitrión al configurar: ruleta común (lo que sale se quita para todos) o individual (cada uno gira su copia y
  lo que sale se quita solo de la suya) (FR-061, FR-063).
- Q: ¿Qué hace esta spec con INI-11, sabiendo que las historias ya existen y la nota R13 la cubre FR-027? → A: Cerrar
  INI-11 con esta spec y, además, completar la identidad alternativa (nombre ficticio, retrato y fondo propios) de las
  396 cartas para que el plan B tenga buen aspecto (FR-100 a FR-104).
- Q: En la modalidad compartida, ¿entre qué plazos por jornada puede elegir el anfitrión? → A: 5 min, 15 min, 1 h,
  4 h, 12 h y 24 h, con 1 h por defecto (FR-041).
- Q: ¿Se aceptan tal cual las demás propuestas de asincronía (P2 a P9 de asincronia.md)? → A: Sí. Inactividad: dos
  plazos seguidos sin jugar y su equipo pasa a la IA; independiente por defecto en privados, y la apuesta obliga a la
  compartida; modalidad fija; en la independiente, la IA PRO dirige los equipos de los demás humanos desde el primer
  partido, valen 4 y cada uno cobra en su copia; tabla final de copias; sin partidos en directo (FR-034, FR-040, FR-041,
  FR-043 a FR-045, FR-047).
- Q (plan, R11): En la independiente, ¿un rival drafteado por un humano válido cuenta como «humano rival» para el
  reparto al resto de humanos y para el límite de 3 torneos cada 24 h? → A: Sí (FR-044).
- Q (plan, R15): ¿Cómo se lee «encajar» en FR-064, FR-065 y FR-068, si cada carta elegida ocupa siempre un hueco?
  → A: «Encajar» es tener posición natural en un hueco libre; la excepción de FR-068 coloca la carta fuera de
  posición, y un portero solo va al hueco de portero (y ningún jugador de campo a él) (FR-068).
- Q (plan, R9): ¿Las apuestas salen encendidas o apagadas? → A: Apagadas por defecto hasta la revisión legal (FR-036).
- Q (plan, R7): ¿El tope diario de fragmentos cuenta por día natural o por las últimas 24 h? → A: Las últimas 24 h,
  igual que el límite de rival repetido (FR-025).
- Q (tareas): ¿Basta con cambiar el retrato, si el fondo de la carta también muestra al futbolista? → A: No. La
  identidad alternativa incluye también un fondo propio por carta, que entrega la persona responsable junto con los
  retratos; hasta entonces se usa el fondo genérico de la demarcación, como hoy (FR-101, FR-102, FR-104).
- Q (tareas): ¿Se activa la identidad alternativa para probarla? → A: Solo en las pruebas y volviendo a «real» al
  acabar; con «real», ningún nombre, retrato ni fondo alternativo se ve en ninguna parte (FR-105).

### Session 2026-12-11

- Q (cierre, T059): Tras T141, la p95 de `jornada_npc_ms` sigue fallando en un solo equipo (12,9 s frente a < 10 s).
  ¿Se cierra la 019 aceptándolo? → A: Sí. El umbral queda sin cumplir en la 019 y pasa a la spec 020 (abaratar los
  partidos NPC contra NPC) y a la medida con máquinas separadas (009/T036), como `entrega_sobre_ms` (FR-046).
- Q (cierre, volumen de escritura): Cada partido guarda unos 10 kB: alineaciones (`entrada`, 6,3 kB), crónica
  (`eventos`, 2,5 kB), estadísticas y marcador (0,8 kB) y decisiones (0,5 kB). Hoy no se borran nunca (3 GB de los
  3,9 GB de la base local). ¿Qué se conserva? → A: La repetición y la crónica de cada partido (`entrada`, `eventos` y
  `decisiones`) se guardan solo **72 h** desde que termina la partida; después quedan el marcador y las estadísticas.
  No es trabajo de la 019: entra en los plazos de conservación de INI-10. Si la base de datos frena, se ve en la
  medida con máquinas separadas (009/T036).
- Q (cierre): PostgreSQL usa 128 MB de memoria para sus tablas (`shared_buffers` por defecto), con una base de
  3,9 GB. ¿Cuándo se ajusta? → A: En la prueba con máquinas separadas (009/T036): una cuarta parte de la RAM de la
  máquina de la base de datos, y el mismo criterio en producción ([docs/despliegue.md](../../docs/despliegue.md)). En
  este equipo no se toca.
- Q (cierre): ¿Qué base de datos se usa en la prueba con máquinas separadas, si la local acumula unos 10.700 usuarios
  de carga y miles de partidas abandonadas o a medias? → A: Una base nueva desde cero en la máquina de la base de
  datos (migraciones y `pnpm seed`); la base local de desarrollo no se toca. Las máquinas: servidor de 4 a 8
  núcleos, base de datos y k6 aparte, por cable ([tools/load/README.md](../../tools/load/README.md)).
- Q (análisis): Apostar exige el pase premium, que se paga en euros (ronda 4). ¿Qué se hace? → A: Nada en el código:
  las apuestas no van a producción, se quedan como legado apagado para uso local, y no se cubren con pruebas,
  historias ni reglas de la constitución. Queda un candado en FR-036.
- Q (análisis): El Modo Ruleta se vende con dinero (ronda 4), y la constitución decía que el dinero solo compra
  cosméticos. → A: Se enmienda la constitución (1.8.0): el dinero compra cosméticos, modos de juego y mejoras de la
  experiencia del jugador, nunca cartas ni nada con derechos de imagen (FR-060a).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Hostear un torneo buscando jugadores (Priority: P1)

Quien crea un torneo puede, además de pasar el código a sus amigos, publicarlo para que cualquiera se una. Espera lo
que quiera, ve quién entra, expulsa a quien no quiera y, cuando decide empezar, las plazas libres se rellenan con
NPC. Todos juegan con las cartas y opciones del anfitrión.

**Why this priority**: es lo que hace posible jugar con personas sin tener amigos conectados; sin esto, el resto de
INI-18 (recompensas por rivales reales y apuestas) apenas se usa.

**Independent Test**: una persona crea un torneo público y otra se une desde la lista (o con el código); el anfitrión
expulsa a una tercera, empieza y las plazas que faltan son NPC; las cartas del draft salen de la colección del anfitrión.

**Acceptance Scenarios**:

1. **Given** una persona registrada creando un torneo, **When** marca «Buscar jugadores», **Then** el torneo aparece en
   la lista pública y el código sigue sirviendo para unirse.
2. **Given** un torneo público en la sala, **When** pasa el tiempo, **Then** no empieza solo: espera hasta que el
   anfitrión pulse «Empezar» (o hasta el límite de FR-005).
3. **Given** una sala con un humano que el anfitrión no quiere, **When** el anfitrión lo expulsa, **Then** sale de la
   sala, se le avisa, su plaza queda libre y no puede volver a unirse a ese torneo.
4. **Given** una sala con 2 humanos de 8 plazas, **When** el anfitrión empieza, **Then** las 6 plazas libres se
   rellenan con NPC del nivel que marca la dificultad.
5. **Given** un anfitrión con una expansión en su colección activa y el pase premium, **When** un jugador sin la
   expansión ni el pase se une, **Then** su draft incluye cartas de esa expansión y juega con el nivel de rareza que
   eligió el anfitrión, sin que esas cartas pasen a su colección ni se le cobre nada.

---

### User Story 2 - Buscar torneos y unirse (Priority: P1)

Una persona registrada abre «Buscar torneos», ve los torneos que esperan jugadores con todo lo necesario para decidir
(modo, plazas, dificultad, nivel de rareza, colecciones, plazo, apuesta y lo que da ganar) y se une a uno con un toque.

**Why this priority**: es la otra mitad de US1; juntas son el emparejamiento.

**Independent Test**: con tres torneos públicos de modos distintos, la lista los muestra con sus datos, se actualiza
al llenarse o empezar uno, y unirse lleva a la sala de ese torneo.

**Acceptance Scenarios**:

1. **Given** torneos públicos en la sala, **When** una persona registrada abre «Buscar torneos», **Then** ve cada uno
   con: anfitrión, modo, plazas ocupadas y libres (humanos y NPC), dificultad, nivel de rareza, colecciones,
   formación (Duelos y Ruleta), plazo por jornada, apuesta y recompensa estimada del campeón.
2. **Given** la lista abierta, **When** un torneo se llena, empieza o se cancela, **Then** desaparece de la lista en
   pocos segundos sin recargar.
3. **Given** dos personas que pulsan «Unirse» a la última plaza a la vez, **When** el servidor resuelve, **Then** entra
   una sola y la otra recibe «No quedan plazas libres».
4. **Given** un invitado, **When** abre «Buscar torneos», **Then** ve la lista pero, para unirse, se le pide registrarse.
5. **Given** una persona que fue expulsada de un torneo, **When** abre la lista, **Then** ese torneo no aparece.

---

### User Story 3 - Más fragmentos por jugar con personas o en difícil (Priority: P1)

Al terminar un torneo, los fragmentos dependen de con quién se ha jugado: rivales humanos y NPC de nivel alto dan más
que NPC flojos. La pantalla final explica de dónde sale cada fragmento.

**Why this priority**: es la spec de economía que piden INI-11 (R13), INI-14 (R11) e INI-18; hoy un cosmético cuesta 25
torneos ganados y da igual cómo se gane.

**Independent Test**: se juegan (o simulan) torneos con distinta mezcla de rivales y se comprueba que lo cobrado
coincide con la tabla de ejemplos del sistema elegido en [recompensas.md](recompensas.md).

**Acceptance Scenarios**:

1. **Given** dos torneos en solitario iguales salvo la dificultad (Fácil y Extrema), **When** los gana el humano,
   **Then** cobra más en Extrema, según la tabla del sistema elegido.
2. **Given** un torneo con humanos rivales, **When** termina, **Then** el campeón cobra más que en un torneo igual con
   NPC de nivel Normal, y el desglose dice cuánto viene de cada tipo de rival.
3. **Given** un rival humano que abandonó el torneo, **When** se calcula la recompensa, **Then** no cuenta como humano.
4. **Given** una cuenta que ya ha cobrado el tope diario, **When** gana otro torneo, **Then** no recibe más fragmentos
   por torneos hasta que lo cobrado en las últimas 24 h baje del tope, y se le dice por qué.
5. **Given** un torneo terminado, **When** se repite el cierre (reinicio o doble comando), **Then** la recompensa se
   paga una sola vez.

---

### User Story 4 - Apostar fragmentos entre jugadores (Priority: P2)

> **Fuera de producción** (FR-036): legado apagado, solo para uso local.

El anfitrión fija una apuesta de 0 a 20 fragmentos al crear el torneo. Quien se une la acepta y se le retiene. Al
terminar, el mejor humano se lleva todo el bote.

**Why this priority**: da interés a los torneos con personas, pero depende de US1 y US2 y tiene riesgo legal
([viabilidad](viabilidad-apuestas-streaming.md), sección 1): debe poder apagarse.

**Independent Test**: un torneo de 4 humanos con apuesta de 10: al unirse se retienen 10 a cada uno, el campeón cobra 40
y la suma de fragmentos de las cuatro cuentas es la misma antes y después.

**Acceptance Scenarios**:

1. **Given** un torneo con apuesta de 10, **When** una persona con 8 fragmentos intenta unirse, **Then** no puede y se
   le explica por qué.
2. **Given** un humano que se une y luego sale de la sala (o es expulsado), **When** sale, **Then** recupera su apuesta.
3. **Given** un torneo con apuesta en el que gana un NPC, **When** termina, **Then** el bote se lo lleva el humano
   mejor clasificado que siga en el torneo.
4. **Given** un torneo con apuesta en el que al empezar solo queda un humano, **When** empieza el draft, **Then** se le
   devuelve su apuesta y el torneo se juega sin bote.
5. **Given** un torneo con apuesta cerrado por un administrador o cancelado, **When** se cierra, **Then** cada humano
   recupera lo que apostó.
6. **Given** las apuestas apagadas por el ajuste, **When** alguien crea un torneo, **Then** no aparece la opción de
   apostar y los torneos con apuesta ya empezados terminan con sus reglas.

---

### User Story 5 - Modo Ruleta (Priority: P2)

Hasta 4 personas (el resto, NPC) arman su once girando una ruleta de condiciones sobre los futbolistas («Jugador
inglés», «Regate 85 o más», «Con Capitanía»…). En cada tirada salen 4 cartas que cumplen la condición y caben en un
hueco libre de la formación, y se elige una. Tras 11 tiradas, cada uno tiene su once y se juega como en Duelos.

**Why this priority**: es un modo nuevo aprobado (INI-13, constitución 1.6.0) que no depende del emparejamiento y da
variedad; va después de lo que se necesita para la beta con personas.

**Independent Test**: una partida de Ruleta con 4 humanos termina el draft con 11 cartas cada uno, un portero cada uno
y cada carta en un hueco de la formación, y sigue con el torneo de Duelos.

**Acceptance Scenarios**:

1. **Given** una partida de Ruleta en la sala, **When** el anfitrión la configura, **Then** elige la formación común y
   el Estado de forma, como en Duelos.
2. **Given** una ronda de la ruleta, **When** gira, **Then** cada participante ve su condición y 4 cartas que la cumplen,
   todas con alguna posición libre en su once, y elige una a la vez que los demás.
3. **Given** una condición que ya ha salido, **When** se gira de nuevo, **Then** ya no está en la ruleta de nadie (ruleta
   común) o ya no está en la de quien la sacó (ruleta individual).
4. **Given** un participante que no elige a tiempo, **When** vence el turno, **Then** se le elige una carta
   automáticamente, como en el draft de sobres.
5. **Given** dos partidas de Ruleta distintas, **When** se comparan sus ruletas, **Then** tienen condiciones distintas.
6. **Given** el último hueco libre es el de portero, **When** llega la última tirada, **Then** las 4 cartas ofrecidas son
   porteros.
7. **Given** una persona que no ha comprado el Modo Ruleta, **When** abre «Nueva partida», **Then** lo ve bloqueado con
   «Desbloquear», y si se une a una Ruleta ajena juega sin pagar (FR-060a).

---

### User Story 6 - Dorsos, marcos y césped en la tienda (Priority: P2)

En la tienda hay tres tipos nuevos de cosmético: el dorso de las cartas (lo que se ve cuando están boca abajo), el marco
de las cartas y el césped del campo de Formación y de la simulación 2D. Se compran como los escudos, se eligen en el
perfil y se ven en el juego. Al principio son placeholders; antes de cerrar la spec se cambian por las imágenes
definitivas.

**Why this priority**: amplía lo que se vende con dinero real (lo único que se puede vender, Principio VII) y lo que se
compra con los fragmentos nuevos de US3.

**Independent Test**: comprar un dorso, un marco y un césped, elegirlos en el perfil y verlos al abrir un sobre, en la
alineación y en un partido 2D.

**Acceptance Scenarios**:

1. **Given** la tienda, **When** se abre la sección de cosméticos, **Then** hay apartados de dorsos, marcos y césped con
   previsualización a tamaño grande y precio en fragmentos y en euros.
2. **Given** un dorso comprado y elegido, **When** se abre un sobre, **Then** las cartas boca abajo muestran ese dorso.
3. **Given** un marco elegido, **When** se ve la plantilla, la alineación o un duelo, **Then** las cartas del equipo
   llevan ese marco y la rareza de cada carta se sigue distinguiendo.
4. **Given** un césped elegido, **When** se abre Formación, **Then** el campo usa ese césped y chapas, nombres y líneas
   se leen bien.
5. **Given** un partido 2D, **When** se reproduce, **Then** el campo usa el césped del equipo local.
6. **Given** las imágenes definitivas en un directorio, **When** se ejecuta el comando de importación, **Then** sustituyen
   a los placeholders sin tocar lo editado a mano en el catálogo.

---

### User Story 7 - Dos modalidades de torneo: compartida e independiente (Priority: P2)

Con varios humanos, el torneo se juega en una de dos modalidades que se fijan al crear la partida
([asincronia.md](asincronia.md)):

- **Compartida**: lo de hoy, un solo torneo para todos, pero con plazos más cortos y una regla para quien no aparece.
  Es la única que admite apuestas, porque es la única con un solo campeón.
- **Independiente**: la idea original del juego (estilo *Super Auto Pets* o *Backpack Battles*). Tras el draft, cada
  humano juega su propia copia del torneo, a su ritmo y sin plazos, contra los equipos que draftearon los demás,
  dirigidos por la IA. Sin apuestas.

**Why this priority**: la modalidad independiente quita las esperas, que es lo que más pesa al jugar con desconocidos;
la compartida acotada hace viables las apuestas. Depende de US1 y condiciona US4.

**Independent Test**: dos partidas iguales de 4 humanos, una en cada modalidad. En la compartida, todos ven el mismo
cuadro y un solo campeón, y cada jornada se cierra como mucho al vencer su plazo. En la independiente, un humano juega
su torneo entero sin que los demás hagan nada, sus rivales humanos aparecen con los equipos que draftearon y cada
humano termina con su propio campeón.

**Acceptance Scenarios**:

1. **Given** un torneo con varios humanos en la sala, **When** se crea, **Then** la modalidad (compartida o
   independiente) queda fijada y se muestra en la sala y en la lista de torneos.
2. **Given** la modalidad independiente, **When** termina el draft, **Then** cada humano empieza su torneo al momento,
   sin plazos y sin esperar a nadie.
3. **Given** la copia de un humano, **When** juega contra el equipo de otra persona, **Then** ese equipo tiene las
   cartas que ella drafteó, su nombre, escudo y equipación, y lo dirige la IA.
4. **Given** la modalidad independiente, **When** el anfitrión configura el torneo, **Then** no puede fijar una apuesta.
5. **Given** la modalidad compartida, **When** un humano deja vencer el plazo sin abrir su partido, **Then** se le
   juega en automático y, al segundo plazo seguido sin jugar, su equipo pasa a dirigirlo la IA (FR-041).
6. **Given** la modalidad independiente, **When** terminan todas las copias, **Then** cada humano ve cómo le fue a cada
   uno en la suya (FR-045).

---

### Edge Cases

- **El anfitrión sale de la sala pública**: el torneo se cancela, desaparece de la lista y se devuelven las apuestas
  (FR-006, FR-034).
- **Sala pública abandonada**: si el anfitrión no está conectado durante 10 minutos o la sala lleva 60 minutos sin
  empezar, se cancela (FR-005).
- **Expulsar en pleno draft**: no se puede; la expulsión solo existe en la sala (FR-004).
- **Varias salas a la vez**: unirse a un torneo público respeta el cupo de partidas simultáneas de la cuenta (001).
- **Recompensa con NPC que sustituye a un humano**: el humano que abandonó no cobra nada y no cuenta como rival humano
  (FR-024).
- **Bote con varios humanos empatados**: si el mejor humano no es único (p. ej. dos eliminados en semifinales por NPC),
  el bote se reparte a partes iguales y el resto del redondeo va al que cayó contra el campeón (FR-033).
- **Saldo que cambia tras unirse**: la apuesta se retiene al unirse, así que gastar fragmentos después no deja al
  jugador sin poder pagarla (FR-031).
- **Ruleta sin 4 cartas**: si una condición no tiene 4 cartas disponibles, se aplica FR-068; ninguna tirada se queda sin
  4 cartas que elegir.
- **Ruleta con dos jugadores a los que les sirve la misma carta**: las ofertas de una ronda no comparten cartas
  (FR-066), así que dos jugadores nunca eligen la misma.
- **Cosmético retirado o sin imagen**: quien lo tiene lo conserva; si su imagen falta, se ve el de por defecto (FR-089).
- **Rival NPC o invitado**: sus cartas y su campo usan los cosméticos por defecto (FR-085).
- **Apuestas apagadas con torneos en curso**: los torneos con apuesta ya creados terminan con sus reglas (FR-036).
- **Independiente con un humano que abandona el draft**: su equipo lo termina un NPC y sigue apareciendo como rival en
  las copias de los demás; él no juega copia ni cobra (FR-024, FR-043).
- **Independiente y Duelos o Ruleta**: cada copia usa el once de su dueño y los que la IA fija para los rivales
  humanos; los cruces se resuelven en esa copia, sin esperar a nadie (FR-043).
- **Un solo humano**: las dos modalidades son iguales y no se pregunta (FR-040).
- **Plazos muy cortos**: con 5 min, el aviso de fin de plazo llega a falta de 1 min 15 s; quien no esté conectado verá su
  partido jugado en automático (FR-041).
- **Identidad alternativa a medias**: mientras falten retratos o fondos alternativos, esas cartas muestran su nombre
  alternativo con la silueta y el fondo genérico de su demarcación (nunca el fondo real, que muestra al futbolista);
  el sumario lo cuenta y la spec no se cierra así (FR-103, SC-018).

## Requirements *(mandatory)*

### Functional Requirements

#### Buscar jugadores y buscar torneos (INI-18)

- **FR-001**: Al crear un torneo, una persona registrada DEBE poder marcarlo como **público** («Buscar jugadores»).
  Un torneo público aparece en «Buscar torneos» y DEBE seguir admitiendo la unión por código.
- **FR-002**: «Buscar torneos» DEBE listar los torneos públicos que están en la sala con plazas humanas libres,
  mostrando: anfitrión, modo, plazas (humanos, NPC añadidos y libres), dificultad, nivel de rareza, colecciones del
  pool, formación y Estado de forma (Duelos y Ruleta), tipo de ruleta (Ruleta), modalidad de torneo (FR-040), plazo por jornada (solo en la
  compartida), apuesta (FR-030) y recompensa estimada del
  campeón con las plazas actuales (FR-020). La lista DEBE poder filtrarse por modo.
- **FR-003**: La lista DEBE actualizarse sola: un torneo que se llena, empieza o se cancela DEBE desaparecer en 5 s
  como máximo, y uno nuevo aparecer en el mismo tiempo. Un torneo del que el usuario fue expulsado NO DEBE aparecerle.
- **FR-004**: En la sala, el anfitrión DEBE poder **expulsar** a cualquier humano. El expulsado sale de la sala, recibe
  un aviso, recupera su apuesta y NO DEBE poder volver a unirse a ese torneo (ni por la lista ni por el código). La
  expulsión NO existe una vez empezado el draft.
- **FR-005**: Un torneo público NO DEBE empezar solo al vencer la búsqueda de 001/FR-003: empieza cuando el anfitrión
  pulsa «Empezar» o cuando se llena. Se cancela si el anfitrión lleva 10 minutos desconectado o si la sala supera
  60 minutos sin empezar. Los torneos privados mantienen su búsqueda actual.
- **FR-006**: Si el anfitrión sale de una sala pública, el torneo DEBE cancelarse (FR-034 para las apuestas).
- **FR-007**: Al empezar, las plazas libres DEBEN rellenarse con NPC según la dificultad (003/FR-038a), como en los
  torneos privados.
- **FR-008**: **Regla del anfitrión**: todos los participantes juegan con lo que tiene el anfitrión: el pool del draft
  es su colección activa (006) y el nivel de rareza y las demás opciones de pago son las de su partida (013). Nada de
  eso se transfiere a las cuentas de los demás ni se les cobra.
- **FR-009**: Solo pueden unirse usuarios registrados; un invitado ve la lista pero, al pulsar «Unirse», se le invita a
  registrarse.
- **FR-010**: Unirse a la última plaza a la vez DEBE resolverse en el servidor: entra uno y los demás reciben «No
  quedan plazas libres», sin plazas de más.
- **FR-011**: La lista, unirse y expulsar DEBEN tener los mismos controles de abuso que el resto de acciones
  (límite de peticiones y cuentas bloqueadas, spec 017).

#### Recompensa de fragmentos (INI-18, INI-14 R11, INI-11 R13)

- **FR-020**: La recompensa de un torneo DEBE calcularse con el **sistema 2 ajustado** de [recompensas.md](recompensas.md):
  - Valor de cada rival: amateur 0 · intermedio 1 · avanzado 2 · PRO 4 · humano 4.
  - **Campeón**: 10 + la suma del valor de sus rivales, con un **tope de 50**.
  - **Resto de humanos**, solo si el torneo tuvo al menos otro humano rival válido: subcampeón el 50 % de lo del
    campeón; 3.º y 4.º (o semifinalistas) el 25 %; los demás que lo terminen sin abandonar, 2. Redondeo hacia abajo.
  Los valores son parámetros versionados de la economía, no constantes repartidas por el código.
- **FR-021**: La recompensa DEBE depender del **nivel real de cada rival** (los NPC que hubo de verdad, incluidos los
  añadidos a mano, y los humanos válidos), no de la etiqueta de dificultad.
- **FR-022**: Un torneo ganado en solitario DEBE dar como mínimo lo de hoy (10 fragmentos), y a igual tamaño ninguna
  dificultad DEBE dar menos que la anterior (en una liga de 4: Fácil ~11, Normal ~13, Difícil ~14, Extrema ~19).
- **FR-023**: Al terminar el torneo, cada humano que cobre DEBE ver el **desglose**: cuánto viene de su puesto, de
  cada tipo de rival y si se ha aplicado un tope.
- **FR-024**: Un rival cuenta como **humano** solo si su cuenta está registrada con el correo confirmado, terminó el
  draft y no abandonó (no lo controla un NPC). El que abandona no cobra.
- **FR-025**: Para limitar el abuso con cuentas múltiples: contra una misma cuenta, solo los 3 primeros torneos de
  cada 24 h cuentan como rival humano (los siguientes, como NPC avanzado); y una cuenta no cobra más de 300 fragmentos
  por torneos en las últimas 24 h. Las apuestas no cuentan para ese tope.
- **FR-026**: El pago DEBE ser idempotente por torneo y cuenta (como 006/R14) y quedar en el historial de fragmentos.
- **FR-027**: La regla de 006/FR-024 (comprar un sobre y desfragmentarlo nunca devuelve su precio) DEBE seguir
  cumpliéndose; los valores de desfragmentar (25 / 75 / 125 / 175) no cambian en esta spec.

#### Apuestas de fragmentos entre jugadores (INI-18)

- **FR-030**: Al crear un torneo en modalidad **compartida** (FR-040), el anfitrión DEBE poder fijar una **apuesta**
  de 0 a 20 fragmentos (el máximo es un parámetro). La apuesta es la misma para todos los humanos y se muestra en la
  sala y en la lista. En la modalidad **independiente** NO hay apuestas: hay un campeón por copia y el bote no tendría
  un único ganador.
- **FR-031**: La apuesta DEBE **retenerse** al unirse (al anfitrión, al crear). Sin saldo suficiente no se puede unir.
  Quien sale de la sala o es expulsado la recupera.
- **FR-032**: Si al empezar el draft solo hay un humano, se le devuelve la apuesta y el torneo se juega sin bote.
- **FR-033**: Al terminar el torneo, el **bote** (la suma de lo retenido, sin comisión) DEBE ir al campeón si es un
  humano que sigue en el torneo; si no, al humano mejor clasificado que siga en el torneo. Con varios empatados, a
  partes iguales; el resto del redondeo, al que cayó ante el campeón o, en liga, al primero por los desempates de la
  clasificación.
- **FR-034**: Si el torneo se cancela o lo cierra un administrador, cada humano DEBE recuperar lo que apostó. Quien
  abandona durante el torneo o pasa a estar dirigido por la IA por inactividad (FR-041) pierde su apuesta, que sigue
  en el bote.
- **FR-035**: Las apuestas DEBEN conservar los fragmentos: en cada torneo, la suma de los saldos de sus participantes
  es la misma antes de retener y después de repartir (más la recompensa de FR-020). Cada movimiento queda en el
  historial, es idempotente y sobrevive a un reinicio del servidor.
- **FR-036**: Las apuestas DEBEN poder **apagarse** con un ajuste del servidor, **apagado por defecto**, sin reiniciar (como el ajuste de
  identidad de las cartas de la 011). Apagadas, no se pueden crear torneos con apuesta y los ya creados terminan con sus reglas.
  Antes de abrir la beta al público DEBE haber una revisión legal (ver [viabilidad](viabilidad-apuestas-streaming.md));
  si algún día los fragmentos se venden con dinero, las apuestas DEBEN apagarse.
  **Candado (decisión de Richard, 2026-12-09 y 2026-12-11):** las apuestas NO forman parte de la versión de
  producción. La lógica se conserva como legado, apagada, solo para uso local. Mientras apostar exija el pase premium
  (ronda 4), que se paga en euros, NO DEBEN encenderse: antes habría que quitar ese requisito o enmendar la
  constitución.
- **FR-037**: Al aceptar una apuesta por primera vez, la persona DEBE ver qué arriesga y cómo se reparte el bote.

#### Asincronía (INI-18)

- **FR-040**: Un torneo con varios humanos DEBE jugarse en una de dos **modalidades**, fijada al crear la partida y
  mostrada en la sala y en la lista: **compartida** (un solo torneo para todos, 002/FR-030) o **independiente** (una
  copia del torneo por humano). Con un solo humano no se elige: las dos son iguales. El draft es el mismo y simultáneo
  en las dos (Principio II). Por defecto, un torneo privado es **independiente**; en uno público la elige el anfitrión, y
  fijar una apuesta obliga a la **compartida**. La modalidad NO se puede cambiar después de crear la partida.
- **FR-041**: En la **compartida**, el anfitrión DEBE elegir el plazo por jornada entre **5 min, 15 min, 1 h, 4 h, 12 h
  y 24 h**, con **1 h** por defecto; ya no se admite cualquier valor de 1 a 336 h. El aviso de que el plazo se acaba
  (hoy, 2 h antes) DEBE llegar con la cuarta parte del plazo por delante, como mucho 2 h antes. Quien deje vencer
  plazos sin jugar sigue la regla de **inactividad**: cada partido que no abre se juega en automático al vencer el
  plazo (como hoy) y, tras **dos plazos seguidos** sin abrir nada, su equipo pasa a dirigirlo la IA hasta el final del
  torneo, como si hubiera abandonado (FR-024, FR-034).
- **FR-042**: En la **independiente**, al terminar el draft cada humano DEBE empezar su propia copia del torneo, con su
  propia semilla derivada de la de la partida, sin plazos ni esperas: avanza a su ritmo, como hoy un torneo en solitario.
- **FR-043**: En la copia de cada humano, los equipos de los demás humanos DEBEN ser los que ellos draftearon (sus
  cartas, nombre, escudo, equipación y cosméticos), dirigidos por la IA de nivel **PRO** en alineación (desde el
  primer partido, sin esperar a que su dueño confirme la suya), táctica y cambios. Lesiones, sanciones y resultados son
  propios de cada copia.
- **FR-044**: Cada copia tiene su clasificación, su campeón, su pantalla final y su recompensa (FR-020): cada humano
  cobra lo que gane en su copia, y un rival drafteado por otra persona vale 4, como un PRO, con las mismas medidas
  contra el abuso (FR-024, FR-025); si lo drafteó un humano válido, cuenta además como humano rival para el reparto
  al resto de humanos (FR-020) y para el límite de FR-025. La partida termina cuando terminan o se abandonan todas las copias. El servidor DEBE
  calcular y validar todo, como en la compartida (Principio VI).
- **FR-045**: Al terminar la partida independiente, cada humano DEBE ver una tabla con cómo le fue a cada uno en su
  copia (p. ej. «Ana: campeona · Luis: semifinales»), sin poder ver los partidos de las copias ajenas. Hasta que todas
  terminan, la tabla muestra «en juego» para las que siguen abiertas.
- **FR-046**: El coste de simular una copia por humano DEBE medirse en el plan frente a la carga de INI-07. La spec
  se cierra aunque, en un solo equipo, no cumplan la p95 de `jornada_npc_ms` ni la de `entrega_sobre_ms`: las dos se
  comprueban en la spec 020 y con máquinas separadas (009/T036). Todos los demás umbrales de `tools/load/README.md`
  sí deben cumplirse ([carga-independiente.md](carga-independiente.md)).
- **FR-047**: Esta spec NO añade partidos en directo entre dos humanos conectados: en la compartida se mantiene la
  resolución automática de 002/FR-030.

#### Apuestas de espectadores en streaming (estudio)

- **FR-050**: Esta spec NO implementa apuestas de espectadores. Entrega el estudio
  [viabilidad-apuestas-streaming.md](viabilidad-apuestas-streaming.md) con el encaje legal, el de Twitch y Kick, las
  opciones y una recomendación, para decidir una spec propia tras la beta.

#### Modo Ruleta (INI-13)

- **FR-060**: El anfitrión DEBE poder crear una partida en **Modo Ruleta**: 4 participantes, de 1 a 4 humanos y el resto
  NPC (rellenados por dificultad). Puede ser privada o pública (FR-001). *Ronda 5:* también con **2 participantes**
  (solo la final; 4 juegan semifinales y final) y con el **ritmo** «A la vez» (cada uno ve solo su tirada) o «Por
  turnos» (cada participante gira y elige por orden, y los demás ven su tirada y su elección).
- **FR-060a**: *Ronda 4:* el Modo Ruleta DEBE comprarse en la tienda («Modos de juego»: 1500 fragmentos o 1,99 €,
  parámetro `modosDePago`). Solo lo necesita quien crea la partida; quien se une juega sin comprarlo y con las mismas
  reglas que los demás (constitución, principio VII: modos de juego). Sin comprarlo, «Nueva partida» muestra el modo
  bloqueado con «Desbloquear» y el servidor rechaza crearla (`MODO_NO_ADQUIRIDO`).
- **FR-061**: Antes de empezar, el anfitrión DEBE elegir la **formación común** y el **Estado de forma**, como en Duelos
  (005/FR-061 y FR-064a), y el **tipo de ruleta** (FR-063). La formación define los 11 huecos que cada participante
  llena. Las tres opciones quedan fijadas al empezar y se muestran en la sala y en la lista.
- **FR-062**: Cada partida DEBE generar su propia **ruleta** a partir de la semilla de la partida: un conjunto de
  condiciones sacadas de los tipos de la tabla siguiente, distinto en cada partida, con al menos las casillas que
  necesiten las 11 rondas: 11 por participante con la ruleta común (44 con 4 participantes) y 11 con la
  individual, más un margen para los giros repetidos de FR-068.

  | Tipo de condición | Ejemplo |
  |---|---|
  | Selección | «Jugador inglés» |
  | Stat con umbral | «Regate 85 o más» |
  | Virtud | «Con Capitanía» |
  | Defecto | «Con Polémico» |
  | Demarcación o posición | «Puede jugar de lateral» |
  | Nivel | «Crack o superior» |
  | Colección | «De Remontada Histórica» |

  Solo entran en la ruleta las condiciones que cumplen, en el pool del anfitrión, al menos 16 cartas (4 por
  participante).
- **FR-063**: El draft tiene **11 rondas**. En cada ronda todos los participantes giran y eligen **a la vez**
  (Principio II), cada uno con su propia tirada. El anfitrión elige al configurar uno de dos **tipos de ruleta**:
  - **Común**: todos giran sobre la misma ruleta y cada condición que sale se quita para todos. Si en una misma
    ronda dos tiradas caerían en la misma condición, la segunda se repite.
  - **Individual**: cada participante gira sobre su propia copia de la misma ruleta y la condición que sale se quita
    solo de la suya; todos tienen las mismas condiciones posibles y cambia el orden en que salen.

  Una condición que ha salido NO DEBE volver a salir donde se ha quitado.
- **FR-064**: Tras girar, cada participante DEBE ver **4 cartas** que cumplen su condición y tienen alguna posición
  natural en un hueco libre de su once. La carta elegida ocupa ese hueco (si encaja en varios, el participante elige).
- **FR-065**: Cuando los huecos libres igualan las rondas que quedan, todas las cartas ofrecidas DEBEN encajar en un
  hueco libre; así, al terminar, cada participante tiene 11 cartas, una por hueco, y exactamente un portero.
- **FR-066**: En una misma ronda, las cartas ofrecidas a distintos participantes NO DEBEN repetirse, y una carta ya
  elegida no vuelve a ofrecerse en la partida.
- **FR-067**: El servidor DEBE decidir la ruleta, las tiradas y las ofertas, y validar cada elección; el resultado DEBE
  ser reproducible con la misma semilla. El cliente solo anima el giro.
- **FR-068**: Si una condición no tiene 4 cartas que cumplan FR-064 a FR-066, la oferta se completa, en este orden, con
  cartas que cumplen la condición aunque no encajen en un hueco (salvo en el caso de FR-065) y, si aún faltan, se gira
  de nuevo sin gastar la ronda (la condición se quita). Si ya no quedan condiciones válidas, la oferta son 4 cartas que
  encajan en un hueco libre, sin condición. «Encajar» es tener posición natural en un hueco libre; una carta que no
  encaja se coloca fuera de posición, salvo el portero, que solo va al hueco de portero, hueco que solo ocupa un
  portero.
- **FR-069**: Cada ronda tiene el límite de tiempo del turno del draft; al vencer, se elige automáticamente la carta de
  mayor media que encaja en un hueco. Desconexión, reconexión y abandono funcionan como en el draft de sobres (NPC que
  ocupa la plaza).
- **FR-070**: Los NPC DEBEN usar el mismo método y elegir según su nivel, con los mismos criterios que en el draft de
  sobres (mejor media que encaja, con los errores de su nivel).
- **FR-071**: La plantilla de la Ruleta tiene **11 cartas**. Tras el draft, cada participante puede recolocar su once una
  sola vez, como en Duelos (005/FR-063 y FR-063a), con las penalizaciones de posición de siempre.
- **FR-072**: Tras el draft se juega el torneo del modo Duelo de jugadores con 4 participantes (semifinales y final),
  reutilizando su resolución, animación y pantallas (005/FR-064 a FR-069).
- **FR-073**: La pantalla de la ruleta DEBE mostrar la ruleta y su giro, la condición que ha salido, las 4 cartas, el
  once en construcción con sus huecos libres, el tiempo restante y las condiciones ya usadas, sin desplazarse en las
  pantallas de referencia (Principio XI).
- **FR-074**: El nivel de rareza del draft (013) no se aplica a la Ruleta; la lista y la sala lo muestran como «No
  aplica».

#### Cosméticos: dorsos, marcos y césped (INI-19, INI-14)

- **FR-080**: El catálogo de cosméticos DEBE admitir tres tipos nuevos: **dorso**, **marco** y **césped**, con las
  mismas reglas de la 011 (precio en fragmentos y en euros simulados, activo o retirado, orden). Los packs se venden
  en euros y, desde la ronda 8, también en fragmentos (1000; T151).
- **FR-081**: Cada tipo DEBE tener uno **gratuito por defecto** que reproduce el aspecto actual (dorso actual, marco
  por rareza sin adorno y césped actual), y al menos **3 placeholders de pago** hasta que lleguen las imágenes
  definitivas.
- **FR-082**: La tienda DEBE vender los tres tipos en apartados propios, con previsualización a tamaño grande (dorso
  sobre una carta boca abajo, marco sobre una carta real y césped con una alineación de ejemplo).
- **FR-083**: En el perfil, cada cuenta DEBE poder elegir un dorso, un marco y un césped de los que tiene. Los
  invitados solo tienen los de por defecto.
- **FR-084**: Dónde se ven:
  - **Dorso**: en toda carta boca abajo: apertura de sobres, revelado de cartas del draft y de la Ruleta, y duelos.
    En el draft y la apertura, el del que mira; en los duelos, el del dueño de la carta.
  - **Marco**: en las cartas del equipo de su dueño (plantilla, alineación, partido, duelos, resumen) y en las
    vistas propias de colección y tienda.
  - **Césped**: en Formación, el propio; en la simulación 2D, el del equipo local.
- **FR-085**: Los rivales ven los cosméticos del dueño (como el escudo). Los NPC y los invitados usan los de por defecto.
- **FR-086**: Con cualquier marco, la **rareza** de la carta DEBE seguir distinguiéndose (007): el marco cosmético no
  puede tapar ni sustituir el indicador de rareza.
- **FR-087**: Con cualquier césped, chapas, nombres y líneas del campo DEBEN cumplir el contraste de la guía de estilos
  (4,5:1 para el texto y 3:1 para los elementos gráficos, INI-03). Un césped que no lo cumple no se puede activar.
- **FR-088**: Las imágenes definitivas DEBEN poder importarse desde un directorio con un solo comando, como
  las imágenes de escudos y sobres de la 011, sustituyendo los placeholders sin pisar los datos editados a mano en el
  catálogo. Antes de cerrar la spec no DEBE quedar ningún placeholder a la venta.
- **FR-089**: Si un cosmético se retira, quien lo tiene lo conserva; si su imagen no carga, se muestra el de por defecto.
- **FR-090**: Los cosméticos NO DEBEN cambiar nada del juego (Principio VII, 011/FR-016).

#### Catálogo (INI-11)

- **FR-100**: INI-11 DEBE cerrarse con esta spec. Lo que el ROADMAP daba por pendiente ya está cubierto: las historias
  de las cartas existen para las 396 cartas y se muestran en las fichas (008/FR-012, 016), y la nota de economía R13
  la resuelve FR-027. Al cerrar la spec, el ROADMAP DEBE reflejarlo.
- **FR-101**: Las 396 cartas del catálogo (Core y expansiones) DEBEN tener **identidad alternativa** completa (011/FR-017):
  un nombre ficticio, un retrato propio y un **fondo propio** (la ilustración de fondo de la carta, que en la identidad
  real muestra al futbolista). Con el ajuste de identidad en «alternativa», ninguna carta DEBE caer en el nombre
  genérico de reserva, en la silueta por defecto ni en el fondo genérico de su demarcación (011/FR-018, 013/FR-006).
- **FR-102**: El nombre alternativo NO DEBE identificar al futbolista real ni a otra persona real conocida, y NO DEBE
  repetirse entre cartas. El retrato y el fondo alternativos NO DEBEN parecerse a los reales (sin rasgos reconocibles
  ni el mismo dibujo retocado). La carta conserva todo lo demás: stats, nacionalidad, posiciones, rasgos y nivel.
- **FR-103**: La validación del catálogo DEBE comprobar FR-101 y FR-102 en lo que se pueda automatizar (cobertura de
  nombre, retrato y fondo, nombres repetidos, nombre alternativo igual a algún nombre real) y el sumario DEBE decir
  cuántas cartas tienen identidad alternativa completa (hoy, 0 de 396).
- **FR-104**: Los retratos y fondos alternativos DEBEN poder importarse desde sus directorios con un solo comando,
  como los fondos de Core (`fondos-core`); hasta entonces, la carta usa la silueta y el fondo genérico de su
  demarcación.
- **FR-105**: Con el ajuste de identidad en «real» (el valor por defecto), ningún nombre, retrato ni fondo
  alternativo DEBE verse en ninguna pantalla ni respuesta del servidor. El ajuste solo se pone en «alternativa» para
  probar, o por decisión de la persona responsable.

### Key Entities

- **Torneo público**: un torneo en la sala marcado para la lista; guarda la hora de publicación, si sigue visible y a
  quién se ha expulsado.
- **Expulsión**: torneo, cuenta expulsada, quién y cuándo; impide volver a unirse.
- **Recompensa de torneo**: por torneo y cuenta: fragmentos, puesto, desglose por tipo de rival y topes aplicados;
  única por torneo y cuenta.
- **Apuesta**: importe del torneo; por cuenta, lo retenido y su estado (retenida, devuelta, perdida, cobrada).
- **Bote**: suma retenida de un torneo y su reparto final.
- **Modalidad de torneo**: compartida o independiente; se fija al crear la partida.
- **Copia del torneo**: en la independiente, el torneo de un humano: su semilla, su calendario, sus resultados y su
  campeón; los equipos de los demás humanos aparecen dirigidos por la IA.
- **Ruleta**: conjunto de condiciones de una partida, generado de la semilla, y su tipo (común o individual);
  con la individual, qué condiciones quedan en la copia de cada participante.
- **Condición**: tipo (selección, stat, virtud, defecto, demarcación, nivel o colección) y valor; casilla de la ruleta.
- **Tirada**: ronda, participante, condición que salió y 4 cartas ofrecidas; la elección y el hueco que ocupa.
- **Cosmético**: amplía los tipos de la 011 con dorso, marco y césped; el césped guarda su contraste comprobado.
- **Preferencias cosméticas**: dorso, marco y césped elegidos por cuenta, junto al escudo y el sobre.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Una persona registrada encuentra un torneo público y llega a su sala en menos de 30 s desde la portada.
- **SC-002**: La lista refleja un torneo nuevo, lleno, empezado o cancelado en 5 s o menos en el 95 % de los casos.
- **SC-003**: En 100 intentos, un expulsado no vuelve a entrar al mismo torneo ninguna vez, ni por la lista ni por el
  código; y con 50 uniones simultáneas a la última plaza, nunca hay más participantes que plazas.
- **SC-004**: En el 100 % de los torneos de prueba, todos los participantes reciben cartas de la colección activa del
  anfitrión y juegan con su nivel de rareza, y ninguno recibe cartas en su colección ni paga nada por ello.
- **SC-005**: Las recompensas coinciden con la tabla de ejemplos del sistema elegido en el 100 % de los casos de prueba;
  ganar en Extrema da más que en Fácil, y con rivales humanos el campeón cobra más que en un torneo igual con NPC
  Normal. Ningún humano cobra más de 50 por un torneo.
- **SC-006**: Un cosmético de 250 fragmentos pasa de 25 torneos ganados a 20 o menos jugando en solitario en Normal, a
  14 o menos ganando en Extrema o con personas en un torneo de 4, y a 5 en los torneos que llegan al tope de 50.
- **SC-007**: Ningún torneo crea ni destruye fragmentos con las apuestas: en el 100 % de los torneos de prueba (incluidos
  cancelados, cerrados por un administrador, con abandonos y con reinicio del servidor) la suma de saldos antes y
  después solo difiere en la recompensa de FR-020, y ninguna recompensa ni bote se paga dos veces.
- **SC-008**: En 1000 drafts de Ruleta simulados con 4 participantes y formaciones distintas, el 100 % termina con 11
  cartas por participante, una por hueco y exactamente un portero, y ninguna tirada se queda sin 4 cartas para elegir.
- **SC-009**: En 100 partidas de Ruleta, no hay dos con la misma ruleta, y una partida repetida con la misma semilla
  ofrece las mismas tiradas y cartas.
- **SC-010**: Una partida de Ruleta con 4 humanos se completa de principio a fin (draft, once y torneo) en una prueba
  de extremo a extremo.
- **SC-011**: Una persona compra y elige un dorso, un marco y un césped en menos de 1 minuto cada uno, y los ve en todas
  las pantallas de FR-084.
- **SC-012**: Con cada marco a la venta, una persona identifica correctamente la rareza del 100 % de un conjunto de 20
  cartas de los cuatro niveles.
- **SC-013**: Cada césped a la venta cumple los contrastes de FR-087, comprobados automáticamente.
- **SC-014**: Al cerrar la spec quedan 0 placeholders a la venta, y la importación de las imágenes definitivas se hace
  con un solo comando, sin editar el catálogo a mano.
- **SC-015**: Las preguntas P1 a P9 de [asincronia.md](asincronia.md) están respondidas y registradas antes del plan (hecho el 2026-12-04), y
  el estudio de streaming termina con una recomendación que la persona responsable acepta o descarta.
- **SC-016**: En la modalidad independiente, un humano termina su torneo completo sin que ningún otro humano haga
  nada después del draft, y en el 100 % de las pruebas sus rivales humanos tienen exactamente las cartas que draftearon.
- **SC-017**: En la modalidad compartida, ninguna jornada dura más que el plazo elegido (24 h como máximo) y, con el
  plazo por defecto de 1 h, una liga de 4 (6 jornadas, ida y vuelta) termina en 6 h o menos aunque nadie abra sus
  partidos; ningún torneo
  independiente admite una apuesta.
- **SC-018**: Con el ajuste de identidad en «alternativa», el 100 % de las 396 cartas muestra su nombre, su retrato y su
  fondo alternativos en colección, draft, alineación y partido; 0 nombres alternativos repetidos o iguales a uno real; y un
  mismo partido con la misma semilla da el mismo resultado con las dos identidades.

## Assumptions

- **Plazos, búsqueda y cancelación**: los 10 minutos de desconexión del anfitrión y los 60 minutos de sala pública
  (FR-005) son valores iniciales y parámetros; se ajustan con la beta.
- **Bote si gana un NPC**: el texto pide que el ganador se lleve el bote; si el campeón es un NPC, lo más cercano al
  espíritu de la apuesta es que se lo lleve el mejor humano (FR-033), en lugar de devolverlo o perderlo.
- **Apuesta igual para todos y retenida al unirse**: con importes distintos el reparto sería injusto, y retener al
  unirse evita que alguien se quede sin saldo al empezar (FR-030, FR-031).
- **Recompensas**: sistema y valores decididos por la persona responsable el 2026-12-04 (FR-020); siguen siendo
  parámetros que puede ajustar con datos de la beta. Las medidas contra el abuso (FR-025) se aplican igual.
- **Ruleta**: 4 participantes siempre (se rellenan con NPC), para reutilizar el cuadro de Duelos de 4; la plantilla de
  11 cumple la regla de «tamaño fijo» del Principio II porque Duelos no necesita suplentes. La «táctica seleccionada»
  del texto es la formación común del anfitrión, como en Duelos.
- **Ruleta y Principio II**: el texto dice «por turno cada jugador lanza la ruleta»; para cumplir la selección
  simultánea, los giros de una ronda son a la vez (FR-063). Si se quisieran turnos uno a uno, haría falta una enmienda
  de la constitución.
- **Exclusividad de cartas**: como en el draft de sobres, una carta solo puede estar en un equipo de la partida (FR-066).
- **Cosméticos visibles para el rival**: como el escudo (011); en la 2D manda el local para que los dos vean el mismo
  campo (FR-084).
- **Retratos y fondos alternativos**: los entrega la persona responsable en dos directorios, con el id de la carta al
  principio de cada nombre de fichero, como los fondos de Core; se importan en una ronda posterior a la del código;
  los nombres ficticios los propone el agente y los revisa ella antes del cierre.
- **Placeholders**: se generan sin derechos de terceros (dibujos propios sencillos) y se sustituyen antes del cierre
  con el directorio de imágenes que entregará la persona responsable.
- **Fuera de alcance**: apuestas de espectadores (solo el estudio), pagos reales (INI-12), cambios en el motor de
  partidos (INI-20) y cambios en el valor de desfragmentar.
- **Dependencias**: INI-07 (más humanos a la vez con el emparejamiento; la carga se mide aparte) e INI-17 (abuso con
  cuentas múltiples): la auditoría de seguridad DEBE repetirse sobre lo que añade esta spec (lista, unirse, expulsar,
  apuestas y recompensas) antes de cerrarla.
