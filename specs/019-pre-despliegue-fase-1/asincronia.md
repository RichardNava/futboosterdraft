# Asincronía: planteamiento y dos modalidades de torneo

**Spec**: [019](spec.md) (US7, FR-040 a FR-047) · **Fecha**: 2026-12-04 (corregido el mismo día con el matiz de la
persona responsable) · **Estado**: **decidido** el 2026-12-04 con `/speckit-clarify`: P1 con valores propios
(5 min a 24 h, 1 h por defecto) y P2 a P9 tal como se proponen. Los requisitos están en la spec (FR-040 a FR-047).

## La intención original

Cuando se decidió que solo el draft fuese síncrono (002/FR-030), la idea era la de juegos como *Super Auto Pets*,
*The Bazaar* o *Backpack Battles*: compites contra **equipos creados por personas reales**, pero sin depender de
ellas. Cada uno juega su torneo a su ritmo, sin plazos ni esperas.

## Lo que se implementó: una sola realidad compartida

La 002 hizo otra cosa: un único torneo compartido por todos, con plazos.

1. **El draft es la única fase síncrona.** Turnos de 45 s, elección automática si no se elige y, si alguien sale, un
   NPC ocupa su plaza.
2. **El torneo es uno solo para todos.**
   - **Un solo humano**: no hay plazos; la jornada siguiente se abre al pulsar «Siguiente jornada».
   - **Varios humanos**: cada jornada tiene un plazo (24 h por defecto; el anfitrión elige de 1 a 336 h). La jornada
     se cierra cuando se resuelven todos sus partidos o al vencer el plazo.
   - **Humano contra NPC**: se juega cuando el humano lo abre, con sus decisiones; al vencer el plazo, en automático.
   - **Humano contra humano**: se calcula una vez (cuando el primero lo abre o al vencer el plazo) con las alineaciones
     guardadas, sin decisiones de nadie; cada uno lo ve cuando quiere.
   - **Duelos**: los cruces se resuelven cuando los dos onces están fijados o al vencer el plazo.

Es asíncrono en el *cuándo* se ve cada partido, pero **no en el ritmo**: el torneo avanza al paso del más lento, con
un tope en el plazo. Una liga de 8 con 24 h puede durar más de dos semanas.

## El problema: universos alternativos y apuestas

La alternativa (cada humano en su propia copia del torneo) crea **universos alternativos**: en el de Ana gana Ana, en
el de Luis gana Luis, y los dos son campeones de «su» torneo. Mientras cada uno solo cobraba su recompensa, daba
igual. Con las **apuestas** (FR-030) no: un bote necesita **un único ganador**, y eso solo existe si hay una sola
realidad.

## Propuesta: dos modalidades

Se mantiene lo que hay, con tiempos más cortos, y se añade la asincronía completa como segunda modalidad.

| | **Compartida** (lo actual, con tiempos acotados) | **Independiente** (asincronía completa) |
|---|---|---|
| Draft | Síncrono, el mismo para todos | Síncrono, el mismo para todos |
| Torneo | Uno solo para todos | Uno por humano: cada uno juega su copia |
| Rivales humanos | Sus partidos se calculan con su alineación guardada | Sus equipos (drafteados por ellos) los dirige la IA en las copias de los demás |
| Ritmo | Plazos por jornada, más cortos que hoy | El de cada uno, sin plazos |
| Campeón | Uno | Uno por copia |
| Apuestas | **Sí** | **No**: deshabilitadas |
| Recompensa | La de FR-020 | La de FR-020 en cada copia (ver P7) |
| Lo que se juega de verdad entre personas | El draft y los partidos | El draft; los partidos, contra su equipo |

En los dos, el draft es igual y simultáneo (Principio II). La modalidad no cambia las reglas del draft, solo cómo se
juega el torneo, así que no pide enmendar la constitución.

### Cómo sería la modalidad independiente

1. Termina el draft y cada humano empieza **su** torneo, con su propia semilla, sin esperar a nadie.
2. En la copia de Ana, los equipos de Luis y de Marta son los que ellos draftearon (sus 24 cartas, nombre, escudo,
   equipación y cosméticos), pero los **dirige la IA**: alineación, táctica y cambios, con el nivel que se decida (P6).
   Ni Luis ni Marta tienen que hacer nada para que Ana avance.
3. Lesiones, sanciones y resultados son de cada copia: en la de Ana puede lesionarse el delantero de Luis y en la de
   Luis, no.
4. Cada humano tiene su clasificación, su campeón y su pantalla final. La partida termina cuando terminan todas las
   copias (o cuando las abandonan).
5. Coste: con 8 humanos se simulan 8 torneos en lugar de uno. Los partidos entre equipos de la IA de cada copia se
   resuelven al momento, como hoy en solitario; el plan debe medirlo (INI-07).

### Cómo sería la modalidad compartida con tiempos acotados

Igual que hoy, pero con plazos más cortos y una regla para quien no aparece, para que un torneo con apuesta no retenga
el bote semanas (P1 y P2).

## Preguntas

- **P1. Plazos de la modalidad compartida.** ¿Qué opciones se ofrecen?
  **Decidido (2026-12-04)**: 5 min, 15 min, 1 h, 4 h, 12 h y 24 h, con 1 h por defecto (spec, FR-041).
- **P2. Humanos inactivos en la compartida.** Si alguien deja vencer el plazo sin abrir su partido, ¿qué pasa?
  *Propuesta*: ese partido se juega en automático (como hoy) y, tras **dos plazos seguidos** sin abrir nada, su equipo
  pasa a dirigirlo la IA; con apuesta, pierde la suya.
- **P3. Modalidad por defecto.** ¿Cuál se propone al crear un torneo con varios humanos?
  *Propuesta*: **Independiente** en los privados (es la intención original y nadie espera a nadie); en los públicos la
  elige el anfitrión, y elegir apuesta fija la **Compartida**. Con un solo humano no se pregunta: las dos son iguales.
- **P4. ¿Se puede cambiar de modalidad?** *Propuesta*: no; se fija al crear la partida y se muestra en la sala y en la
  lista de torneos.
- **P5. Equipo del rival en la independiente.** ¿Con qué alineación empieza el equipo de otro humano en mi copia?
  *Propuesta*: la que le ponga la IA. Usar la primera alineación que confirme su dueño obligaría a esperarle, que es
  lo que esta modalidad quiere evitar.
- **P6. Nivel de la IA que dirige a los rivales humanos en la independiente.**
  *Propuesta*: PRO, para que lo que se mida sea el draft de esa persona y no una gestión floja de su equipo.
- **P7. Recompensa en la independiente.** ¿Un rival drafteado por una persona cuenta como «humano» para FR-020?
  *Propuesta*: cuenta con el valor de un NPC PRO (en el sistema 2 vale lo mismo que un humano) y con las mismas
  medidas contra el abuso (FR-024, FR-025). Cada humano cobra lo que gane en su copia.
- **P8. Ver las otras copias.** ¿Se muestra al final cómo le fue a cada uno en su copia?
  *Propuesta*: sí, una tabla al terminar la partida («Ana: campeona · Luis: semifinales»), sin poder ver los partidos
  de las otras copias.
- **P9. Partido en directo entre dos humanos conectados (compartida).**
  *Propuesta*: no en esta spec; 002/FR-029 ya evaluó el directo y lo descartó por su coste.
