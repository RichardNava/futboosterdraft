# Consultas a la base de datos por jornada (T139)

Análisis del 2026-12-08, sin cambiar el comportamiento. En la sexta medida de carga independiente
(`carga-independiente.md`), el cuello de botella pasa a la base de datos al quitar los partidos de prueba del PRO: la
fase `bd` de la apertura tiene una p95 de 5,3 s. Aquí se cuenta qué consultas hace el servidor en cada paso de una
jornada y cuáles se pueden evitar.

## Cómo se midió

Con una prueba de integración temporal (ya retirada), que interceptaba `pg.Client.prototype.query` y etiquetaba cada
consulta según la fase. Liga de 8 con un invitado y 7 NPC, jornada 2:

1. **Siguiente jornada:** la petición, más la preparación de los 3 partidos NPC contra NPC, que empieza a la vez fuera
   de la cola de la partida (T137).
2. **NPC:** el cálculo, el guardado y el anuncio de esos 3 partidos.
3. **Apertura:** `POST /api/partidos/:id/abrir` del partido propio, en modalidad rápida, hasta el descanso.
4. **Partido:** del descanso al final, más el cierre de la jornada.

Las consultas de `ordenes_consola` que salieron en la apertura son del sondeo periódico de órdenes de consola (spec
017), no de la apertura; no se cuentan.

## Resultado

| Fase | Consultas | Plantillas | Partidos | Torneo, bajas y amarillas | Vista del torneo | Otras |
|---|---:|---:|---:|---:|---:|---:|
| Siguiente jornada | 34 | 15 | 6 | 5 | 4 | 4 |
| NPC (3 partidos) | 42 | 9 | 12 | 15 | 6 | 0 |
| Apertura | 17 | 6 | 5 | 0 | 0 | 6 |
| Partido | 13 | 1 | 2 | 6 | 2 | 2 |
| **Total por jornada y copia** | **106** | **31** | **25** | **26** | **12** | **12** |

En la carga independiente con 40 partidas hay 288 copias. Solo las 14 jornadas de liga suman unas 430.000 consultas
(106 × 14 × 288) en un torneo de 12 minutos, sin contar el draft ni las eliminatorias.

## Qué se repite sin necesidad

### 1. Plantillas: 31 de 106 (29 %)

`plantillaDe` y la vista del torneo leen la tabla `plantillas` cada vez que necesitan los jugadores de un equipo:

- Para cada partido NPC, 4 lecturas: la plantilla propia y la del rival, una vez para cada equipo.
- 4 lecturas en la apertura, más 2 de dorsales.
- Una más en cada anuncio del torneo.

Tras el draft, la lista de jugadores de cada equipo no cambia. Solo se escribe al cerrar el draft
(`draft.ts`, en su transacción, y `copias.ts` al crear las copias). Los dorsales cambian desde la gestión del equipo
(`repoEquipo.guardarDorsales`), dentro del actor de la partida.

**Propuesta:** guardar en memoria del controlador de la partida las plantillas de todos los participantes, cargadas en
una consulta la primera vez que se piden tras el draft. Los dorsales se actualizan en memoria cuando la gestión del
equipo los guarda. Con un reinicio se vuelven a cargar.

- **Ahorro:** unas 30 consultas por jornada y copia.
- **Riesgo:** bajo. Todo pasa por el actor de la partida, que es el único que escribe.

### 2. Guardado del torneo tras cada partido: 26 de 106 (25 %)

`repoTorneo.guardar` escribe el estado del torneo y, si las bajas han cambiado de objeto, borra y vuelve a insertar
todas las bajas y todos los contadores de amarillas de la partida. Son 5 escrituras. Como cada resultado descuenta
partidos de sanción, las bajas cambian casi siempre y se reescriben enteras tras cada partido. Al cerrar la jornada ya
no se reescriben: `despuesDePartido` pasa el estado anterior y solo se guarda el torneo.

Además, esas 5 escrituras no van en una transacción. Si el servidor se cae entre el borrado y la inserción, las bajas
quedan vacías. Es un problema que ya existía.

**Propuesta:**
- Reescribir bajas y amarillas solo si cambian de contenido, no de objeto.
- Hacerlo en una transacción.

**Ahorro:** entre 6 y 10 consultas por jornada, según cuántas bajas cambien. **Riesgo:** bajo. Arregla además la
falta de transacción.

### 3. Vista del torneo tras cada partido NPC: 12 de 106 (11 %)

Cada partido terminado anuncia el torneo (`emitirTorneo`), que lee jornadas, visionados y plantillas para construir la
vista. Los 3 partidos NPC contra NPC se guardan uno tras otro en el mismo comando, y se anuncian 3 veces.

**Propuesta:** en ese comando, anunciar el torneo una sola vez al final.

- **Ahorro:** 6 consultas por jornada, y 2 mensajes menos por WebSocket.
- **Riesgo:** bajo. La persona ve la clasificación al final de la tanda en vez de partido a partido, pero esos partidos
  se resuelven en menos de un segundo.

### 4. Lecturas dobles en la apertura

La apertura lee 2 veces la fila del partido y 2 veces la alineación del humano, en pasos distintos del mismo comando.
Guarda además la última modalidad elegida en el perfil del usuario (`perfiles_usuario`) en cada apertura, aunque no
cambie.

**Propuesta:** pasar la fila y la alineación ya leídas al paso siguiente, y no reescribir la modalidad si es la misma.

**Ahorro:** unas 3 consultas por apertura. **Riesgo:** bajo.

### Lo que no se toca

- **Sesión y usuario en cada petición** (2 consultas): guardarlos en memoria retrasaría el efecto de cerrar una
  sesión o suspender una cuenta (spec 017). No compensa.
- **Escrituras de los partidos** (iniciar, guardar tramos y finalizar): son el resultado del juego y tienen que quedar
  guardadas.

## Resumen

| Propuesta | Consultas por jornada y copia | Riesgo |
|---|---:|---|
| 1. Plantillas en memoria | −30 | Bajo |
| 2. Bajas y amarillas solo si cambian, en transacción | −6 a −10 | Bajo (y arregla un fallo) |
| 3. Un anuncio del torneo por tanda de partidos NPC | −6 | Bajo |
| 4. Lecturas dobles de la apertura | −3 | Bajo |
| **Total** | **de 106 a unas 60 (−40 a −45 %)** | |

Las cuatro reducen la carga en las dos modalidades, no solo en la independiente. Ninguna cambia el resultado de un
partido ni el motor, así que la huella de la spec 018 no cambia.

**Decisión de Richard (2026-12-08):** las cuatro, en la 019, como T140. Al hacerlas hubo tres cambios respecto a la
propuesta:

- **1. Plantillas:** los dorsales no se guardan en memoria, porque se escriben desde varios sitios y en transacciones.
  Solo la lista de jugadores, que es la que se leía en cada partido.
- **2. Bajas y amarillas:** comparar el contenido apenas ahorraba, porque las amarillas cambian casi en cada partido.
  En su lugar, torneo, bajas y amarillas se escriben en una sola sentencia: una consulta en vez de cinco, y atómica.
  Ahorra más de lo previsto, unas 20 consultas por jornada.
- **4. Apertura:** solo se quita la reescritura de la modalidad si no cambia. Las lecturas dobles de la fila y la
  alineación se quedan: la ruta las lee fuera del actor para responder antes y el comando las relee dentro para no
  usar datos viejos.

**Medido después de T140**, con la misma prueba temporal:

| Fase | Antes | Después |
|---|---:|---:|
| Siguiente jornada | 34 | 17 |
| NPC (3 partidos) | 42 | 22 |
| Apertura | 17 | 11 |
| Partido | 13 | 9 |
| **Total por jornada y copia** | **106** | **59 (−44 %)** |

Las 9 lecturas de `plantillas` que quedan son de dorsales: 2 por partido, una por equipo.
