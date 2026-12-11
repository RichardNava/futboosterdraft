# Carga de la modalidad independiente (T059; FR-046, R13)

Medida del 2026-12-07 con `tools/load/beta-100.js` en modalidad independiente: 100 partidas, 90 de 8 humanos (720
copias del torneo, una por humano) y 10 de un invitado contra 7 NPC; 730 VU; ligas de 8 a doble vuelta.

```bash
LIMITES_DESACTIVADOS=1 pnpm --filter @fbd/server exec tsx src/main.ts
MODALIDAD=independiente k6 run -e LIMITE_PARTIDA_S=3600 -e METRICAS_URL=http://localhost:3000/metrics tools/load/beta-100.js
```

**Entorno:** un solo equipo (Windows, Docker para la base de datos) con servidor, base de datos y k6. Los 730
WebSocket de k6 compiten por la CPU con el servidor, así que los tiempos de respuesta salen peor que con máquinas
separadas (`tools/load/README.md`). El servidor tiene 11 hilos de simulación y se arrancó con la base de datos sin
partidas activas de pruebas anteriores.

**Límite por partida:** 3600 s en vez de los 1200 por defecto. Con 720 copias no caben en 20 minutos: en el intento
anterior, con 1200 s, las copias iban por la jornada 9–11 de 14 al vencer. El escenario dura como mucho el límite
más 20 minutos.

## Resultado

Las 100 partidas terminan, ninguna se bloquea y no hay errores de WebSocket. Fallan tres umbrales: dos por los
tiempos de respuesta en un solo equipo y uno propio de esta modalidad (la petición «Siguiente jornada»).

| Métrica | Umbral | Resultado | |
|---|---|---|---|
| `partidas_terminadas` | ≥ 100 | 100 | ✓ |
| `partidas_bloqueadas` | 0 | 0 | ✓ |
| `errores_ws` | 0 | 0 | ✓ |
| `jornada_npc_ms` | p95 < 10 s | 4,08 s | ✓ |
| `descanso_ms` | p95 < 3 s | 21 ms | ✓ |
| `final_ms` | p95 < 3 s | 1,29 s | ✓ |
| `entrega_sobre_ms` | p95 < 1 s | 2,41 s | ✗ |
| `apertura_ms` | p95 < 3 s | 4,8 s | ✗ |
| `http_req_failed` | < 1 % | 42,91 % (9.129 de 21.271) | ✗ |

Cada partida tardó 43 min 47 s de mediana (entre 29,5 y 47,8 min), y la prueba entera 48 min 8 s. El servidor simuló
40.880 partidos: 720 copias y 10 partidas de 56 partidos cada una.

## Desglose en el servidor (mediana / p95, ms)

| Fase | `entrega_sobre` | `apertura` | `eleccion` |
|---|---:|---:|---:|
| cola | 790 / 2015 | 1112 / 2655 | 368 / 1180 |
| cálculo | 0,1 / 2,1 | 486 / 650 | 0 / 0 |
| bd | 420 / 1267 | 445 / 1300 | 365 / 952 |
| resto | 1,0 / 3,1 | 5,1 / 15 | 0,4 / 0,8 |
| **total** | **1214 / 3419** | **2048 / 4579** | **769 / 1917** |
| consultas | 10 / 98 | 15 / 15 | 3 / 3 |

En los tres casos el tiempo se va en la espera (cola) y en la base de datos, no en calcular. Por ejemplo, la entrega
del sobre apenas calcula (0,1 ms de mediana). Las colas y la base de datos están ocupadas por las 720 copias, que
simulan y guardan sus partidos durante todo el draft y el torneo.

## Hilos de simulación

Tiempo de cálculo dentro de los hilos (`calculo_duracion_ms`, sin contar la espera):

| Función | Llamadas | Total | Media | Parte |
|---|---:|---:|---:|---:|
| `decidirAlineacion` | 71.540 | 19.742 s | 276 ms | 64 % |
| `jugarHastaElFinal` | 30.660 | 8.334 s | 272 ms | 27 % |
| `avanzar` | 20.440 | 2.942 s | 144 ms | 9 % |
| **total** | | **31.018 s** | | |

- **Los 11 hilos estuvieron ocupados casi toda la prueba:** 31.018 s de 31.768 posibles (11 hilos × 2.888 s), el 98 %.
  Con esta carga el equipo está en su límite; más copias alargan las partidas en proporción.
- **La cola de cálculo de los humanos se mantuvo a 0** en las dos lecturas que se hicieron a mitad de prueba (minuto 7).
  La de los NPC tenía entre 2.245 y 2.751 cálculos esperando, y estaba vacía al terminar. La prioridad de los humanos
  (spec 009) funciona: lo que esperan las personas son la base de datos y la cola de su partida, no los hilos.
- **Las alineaciones PRO siguen siendo el 64 % del cálculo.** En cada copia, los equipos de los otros 7 humanos los
  dirige la IA PRO (FR-043). T135 bajó cada alineación de 1,73 s a 81 ms sin carga; bajo carga salen 276 ms de media.
  Cuando el partido de prueba es rápido, siguen cabiendo dos candidatas y se prueban todas.

## «Siguiente jornada»: el umbral que falla por la modalidad

Casi todas las peticiones fallidas son `POST /api/partidas/:id/siguiente-jornada` que agotan los 60 s de k6. Las
copias tienen un solo humano, así que la jornada se pide a mano. Son unas 9.500 peticiones: 13 por copia con un humano.

- **Por qué tarda:** la respuesta espera a que se simulen los partidos NPC contra NPC de la jornada
  (`resolverPartidosSinHumanos` en `abrirSiguienteJornada`). Esos partidos van con prioridad NPC, detrás de los miles
  de cálculos de las otras copias.
- **Por qué la partida no se bloquea:** el comando que abre la jornada retiene sus mensajes hasta terminar, salvo que
  publique antes. Al terminar el primer partido NPC contra NPC, el servidor publica lo acumulado, y con eso llega por
  WebSocket la jornada abierta. k6 abre su partido con ese mensaje, sin esperar la respuesta HTTP, aunque la petición
  siga esperando a los otros dos partidos NPC.
- **Qué vería una persona:** el botón «Siguiente jornada» esperaría un minuto o más con esta carga. Tampoco recibiría la
  jornada ni podría abrir su partido hasta que se calculara al menos un partido NPC. Lo mismo pasa con la primera
  jornada, que se abre al terminar el draft. Esa espera no la mide `apertura_ms`, que empieza a contar al pedir la
  apertura.

Esto es lo que R13 preveía como riesgo de los picos NPC contra NPC.

**T137 (hecha y medida, ver «Segunda medida»):** la jornada se abre, se anuncia y la petición responde sin esperar a
los partidos NPC contra NPC:
- Esos partidos se calculan fuera de la cola de la partida y solo entran en ella para guardarse y anunciarse
  (`resolverPartidosSinHumanosAparte` en `apps/server/src/actores/preparacion.ts`).
- Mientras se calculan, la cola de la partida queda libre para las aperturas y «Siguiente jornada».
- «Simular resto del torneo» los sigue resolviendo dentro de su comando.
- Prueba en `apps/server/tests/integration/jornada-npc-aparte.test.ts`.

## Segunda medida, con T137 (2026-12-08)

Mismo equipo, mismo comando y mismas 100 partidas, con el servidor reiniciado tras T137.

| Métrica | Umbral | Antes de T137 | Con T137 | |
|---|---|---|---|---|
| `partidas_terminadas` | ≥ 100 | 100 | 100 | ✓ |
| `partidas_bloqueadas` | 0 | 0 | 0 | ✓ |
| `errores_ws` | 0 | 0 | 0 | ✓ |
| `http_req_failed` | < 1 % | 42,91 % | 0 % (0 de 21.271) | ✓ |
| `descanso_ms` | p95 < 3 s | 21 ms | 12 ms | ✓ |
| `jornada_npc_ms` | p95 < 10 s | 4,08 s | 3 min 22 s | ✗ |
| `final_ms` | p95 < 3 s | 1,29 s | 4,28 s | ✗ |
| `entrega_sobre_ms` | p95 < 1 s | 2,41 s | 2,53 s | ✗ |
| `apertura_ms` | p95 < 3 s | 4,8 s | 10,33 s (mediana 1,59 s) | ✗ |

Cada partida tardó 46 min 20 s de mediana (entre 38,7 y 47 min) y la prueba entera 47 min 24 s.

**«Siguiente jornada» ya no falla, pero la espera se ha movido, no ha desaparecido.**
- `jornada_npc_ms` mide desde que empiezan los partidos de la jornada hasta que se cierra.
- Antes, los partidos NPC contra NPC ya estaban calculados al abrir la jornada: la espera se pagaba en la petición
  «Siguiente jornada», que agotaba los 60 s.
- Ahora la petición responde al momento y el humano juega su partido enseguida (prioridad de humano). La jornada no se
  cierra, y la clasificación no se actualiza, hasta que salen los NPC contra NPC de la cola NPC, con miles de cálculos
  de las otras copias delante: unos 3 minutos.
- La duración de cada torneo no mejora (de 43 min 47 s a 46 min 20 s de mediana), porque los 11 hilos siguen al
  límite. T137 quita el fallo de las peticiones, no el trabajo.

**Desglose en el servidor (mediana / p95, ms):**

| Fase | `entrega_sobre` | `apertura` | `eleccion` |
|---|---:|---:|---:|
| cola | 823 / 2188 | 0 / 0 | 378 / 1231 |
| cálculo | 0,1 / 2,0 | 497 / 711 | 0 / 0 |
| bd | 418 / 1269 | 915 / 8093 | 367 / 936 |
| **total** | **1239 / 3535** | **1452 / 8875** | **784 / 2072** |

- La apertura ya no espera en la cola de su partida (de 1112 ms de mediana a 0), así que la mediana baja de 2,0 a 1,5 s.
- La p95 sube de 4,6 a 8,9 s, toda en la base de datos (de 1,3 a 8,1 s). Ahora, mientras un humano abre su partido,
  su misma partida guarda en paralelo los partidos NPC calculados aparte, y las demás copias también. Es una
  suposición: el desglose no separa la espera de una conexión del pool (`DB_POOL_MAX`) del tiempo de la consulta.
- `final_ms` sube por el mismo motivo (máximo de 37 s).

**Conclusión de la segunda medida:** con 100 partidas en modalidad independiente, este equipo está saturado. Los hilos
de simulación van al 98 % y la base de datos se convierte en el cuello de botella de las aperturas. Siguiente paso,
decidido por Richard: repetir con menos partidas (`-e PARTIDAS=<n>`; el umbral de `partidas_terminadas` se ajusta
solo).

## Tercera medida: 40 partidas (2026-12-08)

Con el arreglo de la cola (T137) y el guion que anota y reintenta «Siguiente jornada». 40 partidas: 36 de 8 humanos
(288 copias) y 4 de un invitado; 292 VU.

```bash
MODALIDAD=independiente k6 run -e PARTIDAS=40 -e LIMITE_PARTIDA_S=3600 -e METRICAS_URL=http://localhost:3000/metrics tools/load/beta-100.js
```

| Métrica | Umbral | Resultado | |
|---|---|---|---|
| `partidas_terminadas` | ≥ 40 | 40 | ✓ |
| `partidas_bloqueadas` | 0 | 0 | ✓ |
| `http_req_failed` | < 1 % | 0,02 % (2 de 8.511) | ✓ |
| `descanso_ms` | p95 < 3 s | 14 ms | ✓ |
| `final_ms` | p95 < 3 s | 2,46 s | ✓ |
| `errores_ws` | 0 | 2 (los dos `siguiente_0`) | ✗ |
| `entrega_sobre_ms` | p95 < 1 s | 1,21 s | ✗ |
| `apertura_ms` | p95 < 3 s | 5,48 s (mediana 1,26 s) | ✗ |
| `jornada_npc_ms` | p95 < 10 s | 1 min 23 s | ✗ |

Cada partida tardó 19 min 45 s de mediana (entre 16,7 y 20 min): con 292 humanos el torneo vuelve a durar los 20
minutos de la referencia. La prueba entera, 20 min 13 s.

**Las copias paradas de la segunda prueba de 40 eran peticiones cortadas.** Los dos errores son `POST
…/siguiente-jornada` que acaban en `EOF`: la conexión se cierra sin respuesta. k6 reutiliza la conexión HTTP de su
petición anterior, y entre una y otra pasa la espera de la jornada (`jornada_npc_ms`, 70–84 s). Fastify cierra las
conexiones sin uso a los 72 s (`keepAliveTimeout` por defecto). Si la petición sale justo cuando el servidor cierra la
conexión, se pierde y no llega al servidor. Antes k6 no reintentaba y la copia se quedaba parada. Ahora reintenta y
las dos siguieron.

En producción delante habrá un proxy con sus propios plazos, pero un navegador puede sufrir el mismo corte. Si pasa,
la persona vería un error al pulsar «Siguiente jornada» y tendría que volver a pulsarlo. No se ha cambiado nada en el
servidor ni en la web por esto.

**La espera de la jornada sigue siendo lo que más se nota.** El humano juega su partido enseguida, pero los partidos
NPC contra NPC de su copia van en la cola NPC, detrás de los de las demás copias. La jornada tarda en cerrarse 1 min
21 s de mediana. Con 100 partidas eran 3 min.

**Desglose en el servidor (mediana / p95, ms):**

| Fase | `entrega_sobre` | `apertura` | `eleccion` |
|---|---:|---:|---:|
| cola | 348 / 854 | 0 / 0 | 149 / 482 |
| cálculo | 0,1 / 2,2 | 516 / 781 | 0 / 0 |
| bd | 212 / 664 | 650 / 4105 | 158 / 406 |
| **total** | **571 / 1891** | **1196 / 4925** | **320 / 837** |

La p95 de la apertura sigue en la base de datos (4,1 s). La entrega del sobre queda cerca del umbral (1,21 s), y con
las máquinas separadas debería bajar (spec 009, T036).

## Cuarta medida: 40 partidas con aperturas escalonadas (2026-12-08)

Igual que la tercera, pero cada humano tarda entre 0 y 60 s al azar en abrir su partido (`-e APERTURA_MAX_S=60`), como
en un torneo real. Sigue jugándolo en un segundo.

| Métrica | Umbral | Todos a la vez | Escalonadas | |
|---|---|---|---|---|
| `partidas_terminadas` | ≥ 40 | 40 | 40 | ✓ |
| `partidas_bloqueadas` | 0 | 0 | 0 | ✓ |
| `http_req_failed` | < 1 % | 0,02 % | 0,01 % (1 de 8.510) | ✓ |
| `descanso_ms` | p95 < 3 s | 14 ms | 15 ms | ✓ |
| `final_ms` | p95 < 3 s | 2,46 s | 1,30 s | ✓ |
| `entrega_sobre_ms` | p95 < 1 s | 1,21 s | 0,80 s | ✓ |
| `apertura_ms` | p95 < 3 s | 5,48 s | 2,15 s | ✓ |
| `errores_ws` | 0 | 2 | 1 (`siguiente_0`, reintentado) | ✗ |
| `jornada_npc_ms` | p95 < 10 s | 1 min 23 s | 1 min 22 s (mediana 50 s) | ✗ |

Cada partida tardó 19 min 59 s de mediana.

- **Con las aperturas repartidas, los tiempos de respuesta cumplen** en este equipo con 292 humanos.
- **Lo único que queda es la espera de la jornada.** Los partidos NPC contra NPC siguen tardando unos 80 s desde que se
  abre la jornada. La métrica empieza a contar cuando el humano abre su partido, así que el retraso al azar (30 s de
  media) se descuenta: la mediana baja de 81 a 50 s, pero quien abre enseguida sigue esperando más de un minuto.
  Una persona espera más o menos 80 s menos lo que tarde en abrir y jugar su partido.
- El corte de conexión de «Siguiente jornada» vuelve a salir una vez; el reintento lo resuelve.

**Siguiente paso (decisión de Richard):** T138 quita los partidos de prueba del PRO, siempre y no solo en las copias,
porque eran el 64 % del cálculo. Después se repite esta medida. Si la espera sigue alta, la spec 020 hará una versión
reducida del motor para los partidos NPC contra NPC, quizá junto con subir de prioridad los NPC de quien ya ha jugado.

## Quinta medida: PRO sin partidos de prueba (T138, 2026-12-08)

Igual que la cuarta (40 partidas, `APERTURA_MAX_S=60`), con el PRO eligiendo siempre por heurística.

| Métrica | Umbral | Cuarta (con pruebas) | Quinta (T138) | |
|---|---|---|---|---|
| `partidas_terminadas` | ≥ 40 | 40 | 40 | ✓ |
| `partidas_bloqueadas` | 0 | 0 | 0 | ✓ |
| `errores_ws` | 0 | 1 | 0 | ✓ |
| `http_req_failed` | < 1 % | 0,01 % | 0 % | ✓ |
| `descanso_ms` | p95 < 3 s | 15 ms | 14 ms | ✓ |
| `jornada_npc_ms` | p95 < 10 s | 1 min 22 s (mediana 50 s) | 47,6 s (mediana 5,4 s) | ✗ |
| `final_ms` | p95 < 3 s | 1,30 s | 3,63 s | ✗ |
| `entrega_sobre_ms` | p95 < 1 s | 0,80 s | 1,62 s | ✗ |
| `apertura_ms` | p95 < 3 s | 2,15 s (mediana 1,13 s) | 16,27 s (mediana 5,62 s) | ✗ |
| Duración de cada torneo (mediana) | | 19 min 59 s | 13 min 36 s | |
| Peticiones HTTP por segundo | | 6,9 | 9,2 | |

- **Sin los partidos de prueba sobra cálculo.** La espera de la jornada baja de 50 a 5,4 s de mediana y cada torneo dura
  un tercio menos. El cálculo de una apertura baja de 506 a 210 ms de mediana.
- **El cuello de botella pasa a la base de datos.** La fase `bd` de la apertura sube de 570 ms a 4,5 s de mediana
  (15 consultas, unos 300 ms cada una). La cola de la partida, de 0 a 10 s en la p95, porque la apertura espera detrás
  de los comandos que guardan los partidos NPC, que también van lentos.
- **Por qué empeoran las respuestas si el servidor calcula menos:** la prueba es de ciclo cerrado. Cada humano de k6
  pasa a lo siguiente en cuanto puede, así que un servidor que calcula más deprisa recibe más trabajo por segundo:
  el mismo torneo cabe en 13,6 minutos en vez de 20. Ese trabajo extra cae en la base de datos, que corre en Docker en
  el mismo equipo que el servidor y k6.
- El desglose no separa la espera de una conexión libre del pool (`DB_POOL_MAX`, 25 por defecto) del tiempo que tarda
  Postgres en responder.

## Sexta medida: 50 conexiones a la base de datos (2026-12-08)

Igual que la quinta, con `DB_POOL_MAX=50` en lugar de las 25 por defecto. Sin cambios de código.

| Métrica | Umbral | Quinta (25 conexiones) | Sexta (50 conexiones) | |
|---|---|---|---|---|
| `partidas_terminadas` | ≥ 40 | 40 | 40 | ✓ |
| `partidas_bloqueadas` | 0 | 0 | 0 | ✓ |
| `errores_ws` | 0 | 0 | 0 | ✓ |
| `http_req_failed` | < 1 % | 0 % | 0 % | ✓ |
| `descanso_ms` | p95 < 3 s | 14 ms | 8 ms | ✓ |
| `entrega_sobre_ms` | p95 < 1 s | 1,62 s | 0,996 s | ✓ |
| `final_ms` | p95 < 3 s | 3,63 s | 3,50 s | ✗ |
| `apertura_ms` | p95 < 3 s | 16,27 s (mediana 5,62 s) | 8,56 s (mediana 1,84 s) | ✗ |
| `jornada_npc_ms` | p95 < 10 s | 47,6 s (mediana 5,4 s) | 36,5 s (mediana 7,0 s) | ✗ |
| Duración de cada torneo (mediana) | | 13 min 36 s | 11 min 39 s | |
| Peticiones HTTP por segundo | | 9,2 | 10,7 | |

**Desglose de la apertura (mediana / p95, ms):** cola 0 / 4244 (antes 0 / 10.196), cálculo 292 / 400, bd 1201 / 5340
(antes 4456 / 5840).

- **Faltaban conexiones.** Con el doble, la fase `bd` de la apertura baja de 4,5 a 1,2 s de mediana y la entrega del
  sobre vuelve a cumplir. Además, el servidor despacha más trabajo por segundo (10,7 peticiones por segundo frente a
  9,2) y cada torneo dura 2 minutos menos.
- **La p95 de la base de datos apenas baja (5,8 a 5,3 s).** En los picos, cuando muchas copias guardan a la vez, es
  Postgres el que no da más en este equipo, no la espera de una conexión.
- La prueba juega más deprisa que una persona. Cada torneo dura 11,6 minutos y la referencia es de 20, así que el
  servidor recibe más trabajo por segundo que con personas reales.

## Séptima medida: menos consultas (T140, 2026-12-09)

Igual que la sexta (40 partidas, `APERTURA_MAX_S=60`, 50 conexiones, ya por defecto), con T140: de 106 a 59 consultas
por jornada y copia (`consultas-t139.md`).

| Métrica | Umbral | Sexta | Séptima (T140) | |
|---|---|---|---|---|
| `partidas_terminadas` | ≥ 40 | 40 | 40 | ✓ |
| `partidas_bloqueadas` | 0 | 0 | 0 | ✓ |
| `errores_ws` | 0 | 0 | 0 | ✓ |
| `http_req_failed` | < 1 % | 0 % | 0 % | ✓ |
| `descanso_ms` | p95 < 3 s | 8 ms | 11 ms | ✓ |
| `apertura_ms` | p95 < 3 s | 8,56 s (mediana 1,84 s) | 1,38 s (mediana 0,88 s) | ✓ |
| `final_ms` | p95 < 3 s | 3,50 s | 0,74 s | ✓ |
| `entrega_sobre_ms` | p95 < 1 s | 0,996 s | 1,12 s | ✗ |
| `jornada_npc_ms` | p95 < 10 s | 36,5 s (mediana 7,0 s) | 36,2 s (mediana 4,9 s) | ✗ |
| Duración de cada torneo (mediana) | | 11 min 39 s | 10 min 22 s | |
| Peticiones HTTP por segundo | | 10,7 | 11,7 | |

**Desglose de la apertura (mediana / p95, ms):** cola 0 / 0 (antes 0 / 4244), cálculo 267 / 406, bd 497 / 817 (antes
1201 / 5340); 9 consultas de mediana (antes 15).

- **La base de datos deja de ser el cuello de botella.** La apertura y el final del partido cumplen con margen, aunque
  el servidor despacha más trabajo por segundo que nunca. Los datos recibidos por k6 bajan de 1,0 GB a 805 MB, porque hay
  menos anuncios del torneo.
- **`entrega_sobre_ms` va y viene alrededor del umbral** en las últimas cuatro medidas (0,80; 1,62; 0,996; 1,12 s). Es
  del draft, que T140 no toca, y en este equipo depende de lo que k6 le quite al servidor. Es el mismo caso que en la
  spec 010: se mide con las máquinas separadas (T036 de la spec 009).
- **`jornada_npc_ms`:** la mediana es de 4,9 s, pero la p95 sigue en 36 s. Se supuso que venía de la primera jornada,
  que todas las copias abren a la vez; la octava medida lo descarta.

## Octava medida: la espera, por jornada (2026-12-09)

Igual que la séptima. k6 anota `jornada_npc_ms` aparte para la primera jornada y para el resto, y al terminar se leen
los contadores de los hilos de cálculo en `/metrics`.

| Métrica | Umbral | Séptima | Octava | |
|---|---|---|---|---|
| `partidas_terminadas` | ≥ 40 | 40 | 40 | ✓ |
| `partidas_bloqueadas` | 0 | 0 | 0 | ✓ |
| `errores_ws` | 0 | 0 | 0 | ✓ |
| `http_req_failed` | < 1 % | 0 % | 0 % | ✓ |
| `descanso_ms` | p95 < 3 s | 11 ms | 11 ms | ✓ |
| `apertura_ms` | p95 < 3 s | 1,38 s | 1,50 s | ✓ |
| `final_ms` | p95 < 3 s | 0,74 s | 0,78 s | ✓ |
| `entrega_sobre_ms` | p95 < 1 s | 1,12 s | 0,989 s | ✓ (por poco) |
| `jornada_npc_ms` | p95 < 10 s | 36,2 s (mediana 4,9 s) | 34,5 s (mediana 2,7 s) | ✗ |
| — primera jornada | | | máx. 988 ms (mediana 883 ms) | |
| — resto | | | p95 35,5 s (mediana 4,35 s, máx. 42,2 s) | |
| Duración de cada torneo (mediana) | | 10 min 22 s | 10 min 31 s | |

**La suposición era falsa: la primera jornada es la más rápida.** Al terminar el draft los hilos están libres. Los
partidos NPC de la primera jornada se calculan mientras cada humano tarda en abrir el suyo (hasta 60 s al azar), y
cuando lo abre ya están hechos.

**La espera viene de que los hilos van al límite durante todo el torneo.** Tiempo de hilo de la prueba, según `/metrics`:

| Cálculo | Llamadas | Media | Total | Parte |
|---|---|---|---|---|
| `jugarHastaElFinal` (partido NPC entero) | 12 264 | 307 ms | 3769 s | 55 % |
| `decidirAlineacion` (dos por partido NPC y la del rival NPC del humano) | 28 616 | 61 ms | 1758 s | 26 % |
| `avanzar` (los dos tramos del partido del humano) | 8 176 | 165 ms | 1351 s | 20 % |
| **Total** | | | **6877 s** | |

La prueba duró 11 min 53 s con 11 hilos, unos 7840 s de hilo. Los cálculos ocuparon el 88 % de media, y eso incluye el
draft, que apenas calcula, así que durante el torneo los hilos van a tope. Además comparten los 12 núcleos lógicos con
el hilo principal del servidor, PostgreSQL y k6, de modo que cada cálculo dura más que en un equipo dedicado.

La cola de cálculo atiende antes a los humanos (`repartir` en `apps/server/src/simulacion/grupo.ts`). Cuando no hay
hueco, toda la espera recae en los partidos NPC: el humano abre y juega su partido enseguida, y la jornada no se
cierra hasta que se calculan los otros tres. Por eso la distribución es doble: mediana de 4,35 s si coincide con un
hueco y más de 30 s si coincide con un atasco.

Cada partido NPC cuesta unos 430 ms de hilo: 307 ms del partido y 2 × 61 ms de las alineaciones. Las alineaciones son
la cuarta parte del cálculo de la prueba, aunque desde T138 ya solo usan la heurística.

## Novena medida: la cola NPC por urgencia (T141, 2026-12-09)

Igual que la octava, con T141: los partidos NPC de las partidas cuyo humano ya ha abierto el suyo pasan delante de
los demás partidos NPC.

| Métrica | Umbral | Octava | Novena (T141) | |
|---|---|---|---|---|
| `partidas_terminadas` | ≥ 40 | 40 | 40 | ✓ |
| `partidas_bloqueadas` | 0 | 0 | 0 | ✓ |
| `errores_ws` | 0 | 0 | 0 | ✓ |
| `http_req_failed` | < 1 % | 0 % | 0 % | ✓ |
| `descanso_ms` | p95 < 3 s | 11 ms | 11 ms | ✓ |
| `apertura_ms` | p95 < 3 s | 1,50 s | 1,41 s | ✓ |
| `final_ms` | p95 < 3 s | 0,78 s | 1,43 s | ✓ |
| `entrega_sobre_ms` | p95 < 1 s | 0,989 s | 1,05 s | ✗ |
| `jornada_npc_ms` | p95 < 10 s | 34,5 s (mediana 2,7 s, media 11,1 s) | 12,9 s (mediana 10,0 s, media 8,9 s) | ✗ |
| — primera jornada | | máx. 0,99 s | máx. 3,45 s | |
| — resto | | p95 35,5 s, máx. 42,2 s | p95 12,9 s, máx. 14,8 s | |
| Duración de cada torneo (mediana) | | 10 min 31 s | 10 min 2 s | |

- **La cola larga desaparece.** La espera de las jornadas siguientes baja de 35,5 a 12,9 s de p95 y de 42 a 15 s de
  máximo. La media baja de 11,1 a 8,9 s.
- **La mediana sube de 2,7 a 10 s.** Es el precio del cambio de orden: antes, unas copias tenían sus partidos NPC
  hechos al abrir y otras esperaban más de 30 s. Ahora casi todas esperan lo mismo, lo que tarda en vaciarse la cola
  urgente con los hilos a tope. La primera jornada empeora un poco (máximo de 3,45 s) por la misma razón: compite con
  las urgentes de las demás copias.
- **El cálculo total no cambia,** y los hilos siguen a tope durante el torneo. Lo que queda por bajar es el coste de
  cada partido NPC (spec 020) y el equipo compartido con PostgreSQL y k6 (máquinas separadas, T036 de la spec 009).
- `entrega_sobre_ms` vuelve a pasar del umbral por poco (1,05 s), como en las medidas anteriores.

## Comparación con la modalidad compartida

No se ha repetido la compartida en este equipo para esta medida. En las últimas medidas con 100 partidas en un solo
equipo (spec 010, `specs/010-latencia-apertura-sobres/diagnostico.md`), `entrega_sobre_ms` también fallaba (p95 de
1,36 a 1,78 s). `apertura_ms` fallaba con mucho más margen (p95 de 17,6 a 36 s). Las dos se aplazaron a la medida con
máquinas separadas (spec 009, T036).

La modalidad independiente no empeora esos dos umbrales en el mismo orden de magnitud. Lo que añade es la carga
sostenida de los hilos (98 %) y la espera de «Siguiente jornada».

## Conclusión

- **Viabilidad:** la modalidad independiente es viable con 100 partidas en este equipo. Todas terminan, sin bloqueos
  ni errores, pero los 11 hilos van al límite y cada torneo dura unos 45 minutos en vez de los 20 de la referencia.
- **Pendiente:**
  - Con 40 partidas (292 humanos), aperturas repartidas y T137 a T141, cumplen todos los umbrales menos la p95 de
    `jornada_npc_ms` (12,9 s, con la mediana en 10 s) y `entrega_sobre_ms`, que va y viene alrededor de 1 s (1,05 s
    en la novena).
  - La espera de la jornada viene del cálculo, no de la base de datos: los hilos van a tope durante todo el torneo
    (octava medida).
  - Repetir la medida con servidor, base de datos y k6 en máquinas separadas para los umbrales de latencia, con T036
    de la spec 009.
  - **Decisión de Richard (2026-12-11):** la 019 se cierra con esos dos umbrales sin cumplir en un solo equipo; pasan
    a la spec 020 y a la medida con máquinas separadas (spec.md, Clarifications, sesión 2026-12-11).
- **Posibles mejoras (decisión de Richard):**
  - Abaratar el cálculo de los partidos NPC contra NPC: el partido (55 % del cálculo) y sus dos alineaciones (26 %).
    Es la spec 020.
  - ~~Ordenar la cola NPC según la urgencia~~: hecho en T141 (novena medida).
