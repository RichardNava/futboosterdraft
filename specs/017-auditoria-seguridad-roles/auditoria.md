# Informe de auditoría de seguridad

**Spec**: [017-auditoria-seguridad-roles](spec.md) | **Fecha**: 2026-11-22, tercera pasada el 2026-12-02 | **Estado**: auditoría repetida tres veces, la última sobre la 018, y revisada contra la lista de seguridad y cumplimiento del 2026-12-03: 46 hallazgos corregidos, informe aprobado por Richard el 2026-12-01 (T110)

## Resumen

**La beta no puede abrirse todavía**: faltan los pagos reales (INI-12) y publicar los textos legales (INI-10). Los 46
hallazgos están corregidos y `pnpm seguridad` bloquea todos sus ataques. Richard aprobó el informe el 2026-12-01 (T110).
Después, la tercera pasada revisó lo integrado por INI-16 (SEG-044 y SEG-045) y la revisión contra la lista de seguridad y
cumplimiento encontró SEG-046 ([cumplimiento.md](cumplimiento.md)).

| Severidad | Primera pasada | SEG-032 | Segunda pasada | Avisos 2026-12-01 | Tercera pasada | Lista 2026-12-03 | Total | Abiertos |
|---|---|---|---|---|---|---|---|---|
| Crítica | 1 | 0 | 0 | 1 | 1 | 0 | 3 | 0 |
| Alta | 7 | 0 | 0 | 0 | 0 | 0 | 7 | 0 |
| Media | 13 | 1 | 3 | 0 | 0 | 0 | 17 | 0 |
| Baja | 10 | 0 | 5 | 2 | 1 | 1 | 19 | 0 |
| **Total** | **31** | **1** | **8** | **3** | **2** | **1** | **46** | **0** |

Hallazgos de la primera pasada:

| Severidad | Hallazgos | Qué significa aquí |
|---|---|---|
| Crítica | 1 | Cualquiera, sin cuenta, puede llenar la base de datos y tirar el servicio |
| Alta | 7 | Productos de pago gratis, prueba de contraseñas sin freno, controles que se pueden saltar y datos ajenos a la vista |
| Media | 13 | Defensas que faltan o se esquivan, pero que necesitan algo más para causar daño |
| Baja | 10 | Mejoras de endurecimiento, sin un ataque demostrado |

Lo que **ha resistido** los ataques:

- Nadie puede modificar la partida, el equipo, la colección o las compras de otra cuenta.
- El draft rechaza cartas de otro sobre, turnos falsos y elecciones repetidas, y no revela las elecciones ajenas.
- 50 compras simultáneas cobran una sola vez, el saldo nunca es negativo y siempre cuadra con sus movimientos.
- Un invitado no puede apropiarse de una cuenta existente.
- El enlace de recuperación es de un solo uso y caduca en una hora.
- No se ha encontrado inyección SQL, XSS ni inyección en correos.

### Decisiones de la persona responsable (2026-11-21 y 2026-12-02)

1. **SEG-016**: 10 partidas en curso por cuenta registrada y 3 por invitado (FR-032a).
2. **SEG-031**: `testcontainers` sube a la 11.14, sin cambiar la versión mínima de Node (FR-038, SC-011).
3. **ZAP**: se añaden `Cross-Origin-Opener-Policy` y `Cross-Origin-Resource-Policy`, sin `Cross-Origin-Embedder-Policy`
   (FR-029). Ver [Escaneo externo](#escaneo-externo-owasp-zap).

Y el 2026-12-02, en la tercera pasada:

4. **SEG-044**: como máximo 100 decisiones por participante y partido.

## Criterios de severidad (FR-002)

| Severidad | Criterio |
|---|---|
| Crítica | Tomar el control de cuentas ajenas, ejecutar código en el servidor, acceder a los datos de todas las cuentas o dejar el servicio inutilizable con un esfuerzo mínimo y sin cuenta |
| Alta | Leer o modificar datos o partidas de otra cuenta, alterar el resultado competitivo, obtener fragmentos, cartas o productos de pago sin ganarlos o pagarlos, o eludir un control de seguridad |
| Media | Debilita una defensa o filtra información limitada, y necesita condiciones adicionales para causar daño |
| Baja | Mejora de endurecimiento sin vía de ataque demostrada |

## Cómo se ha comprobado

- Todos los ataques se lanzaron contra entornos propios y desechables (FR-005): PostgreSQL efímero con Testcontainers y
  servidores locales, en modo desarrollo o simulando producción con `iniciarServidorAtaque`
  (`apps/server/tests/seguridad/ayudas.ts`).
- La imagen Docker real se construyó e inspeccionó, y ZAP se lanzó contra ella en una red y una base de datos aisladas.
- Los puntos de entrada están en [inventario.json](inventario.json): 84 rutas HTTP y 9 mensajes WebSocket. La prueba
  `pnpm --filter @fbd/server test:integration inventario` falla si falta o sobra alguno.
- Las evidencias usan cuentas inventadas. Este informe no contiene secretos, tokens ni datos personales reales.

### Límites de esta pasada

- El punto exacto en que el servicio se satura (SEG-001, SEG-016) **no se ha medido**: se documenta el crecimiento sin límite.
- De la revocación de sesiones en WebSocket (SEG-006) solo se ha ejecutado el caso de cierre de sesión. Los demás
  (restablecimiento, caducidad, borrado) comparten el mismo mecanismo y los cubrirá T047.
- Para los avisos de dependencias no se ha construido un ataque propio: se tratan como aplicables y se corrigen subiendo
  de versión.
- ZAP usó identificadores de ejemplo, así que en las rutas con `:id` probó sobre todo la capa de validación. La inyección
  en esas rutas se apoya también en la revisión del código.

## Resultado por área (FR-003)

Esta tabla describe la primera pasada. El estado actual está en la ficha de cada hallazgo.

| # | Área | Qué se revisó | Resultado | Hallazgos |
|---|---|---|---|---|
| 1 | Autenticación y sesiones | API interna, cookie, token en respuestas, fuerza bruta, enumeración por respuesta y tiempo | Cookie correcta (`HttpOnly`, `Secure`, `SameSite=Lax`); faltan límites y sobra la API interna | SEG-003, 004, 025, 028, 029 |
| 2 | Invitados y paso a registrados | Reclamar un correo existente, conversión, login con sesión de invitado | **Sin hallazgos**: no da acceso a la cuenta y solo transfiere las partidas de ese invitado | Ninguno |
| 3 | Recuperación de contraseña | Un solo uso, caducidad, revocación de sesiones, token en registros y dirección | El token funciona bien; se filtra a los registros | SEG-012, 014, 030 |
| 4 | Autorización | Las 26 rutas con recurso, con una cuenta ajena y sin sesión; acciones de anfitrión; avisos ajenos | Sin sesión, 401 en todas. Una cuenta ajena solo puede **leer** el resumen de la partida | SEG-007 |
| 5 | Tiempo real | Origen, sesión, participante, tamaño, inundación, `requestId`, sesión revocada | La conexión se valida bien; el socket sobrevive al cierre de sesión | SEG-006, 020 |
| 6 | Integridad del juego | Carta de otro sobre o inexistente, turno y ronda falsos, duplicados, alineación con jugador ajeno, visibilidad | **Sin hallazgos** | Ninguno |
| 7 | Tienda y economía | Pago simulado, 50 compras iguales y distintas, `idCompra` ajeno, precio y moneda manipulados, cuadre de saldos | La concurrencia y los precios son correctos; el pago simulado entrega productos gratis | SEG-002, 017 |
| 8 | Entradas y límites | Cookies inventadas, proxy, bucles sin sesión, almacén de peticiones, `Limitador`, cuerpo grande | Sin límites efectivos fuera de las sesiones reales | SEG-001, 005, 013, 014, 015, 016, 022, 026 |
| 9 | Protecciones del navegador | Cabeceras, CORS, peticiones de otro origen | No hay CORS abierto; faltan todas las cabeceras | SEG-011, 019 |
| 10 | Inyección | Todo `sql` del servidor, ids y filtros manipulados, HTML en nombres, `dangerouslySetInnerHTML` | **Sin hallazgos explotables**: no hay `sql.raw` ni HTML sin escapar | SEG-026 (endurecimiento) |
| 11 | Rutas técnicas y de desarrollo | `/metrics`, `/healthz`, `/api/dev/*`, API inexistente | `/api/dev/*` no existe en producción; `/metrics` es público | SEG-010, 023, 024 |
| 12 | Errores y datos personales en registros | Contraseñas, tokens, cookies, correos, query strings, errores SMTP, errores internos | Sin contraseñas ni cookies; sí tokens de la dirección y correos en errores SMTP | SEG-012, 018, 027 |
| 13 | Secretos y configuración | Validación al arrancar, valores de ejemplo | Solo se comprueba que el secreto exista | SEG-021 |
| 14 | Imagen de despliegue | Usuario, contenido, secretos, herramientas | Corre como `node`, sin escritura en `/app`, sin secretos ni código fuente; incluye herramientas de pruebas | SEG-009 |
| 15 | Dependencias | `pnpm audit` de producción y completo | 3 críticos y 8 altos en producción | SEG-008, 009, 031 |
| 16 | Correo | Inyección de cabeceras y destinatarios, enlaces con otro `Host` | **Sin hallazgos** de inyección: los enlaces usan siempre `PUBLIC_URL`. Los errores SMTP filtran el correo | SEG-018 |

## Segunda pasada (T103, FR-007)

Repite la auditoría sobre lo cambiado desde la primera: roles, panel, consola, registro, suspensión, cierre de partidas y
entregas a betatesters. Encontró **8 hallazgos nuevos** (SEG-033 a SEG-040), 3 medios y 5 bajos, todos corregidos. Cada ataque
se ejecutó primero contra el código anterior, donde falló, y después contra la corrección.

| Área | Qué se revisó | Resultado | Hallazgos |
|---|---|---|---|
| Autorización | Las 25 celdas «no» de FR-041 contra la API, sin sesión, último administrador, carreras entre administradores, rol al registrarse | La matriz se cumple; se podía eliminar la última cuenta administradora | SEG-033 |
| Registro de administración | Trigger, atomicidad de cada acción, intentos denegados, cuentas eliminadas | Inalterable; un cierre podía quedar sin entrada, los denegados no decían la acción y quedaba texto de cuentas borradas | SEG-034, 036, 038 |
| Consola | Designación, caducidad y retirada de órdenes | Una orden retirada podía ejecutarse | SEG-035 |
| Sesiones | Suspensión con sesión y WebSocket abiertos, login, cambio de rol | Corte medido en 1,9 s contra la imagen real (máximo: 5 s) | Ninguno |
| Economía | Entrega repetida, simultánea, reutilizada, fuera de tope, sin rol | Una sola suma; la repetición devolvía otro saldo | SEG-037 |
| Integridad del juego | Lista de partidas del panel, premios tras el cierre, comandos en cola | Sin cartas, elecciones ni tácticas; una partida cerrada no reparte premios | Ninguno |
| Inyección | `motivo`, búsqueda, filtros y cursores del panel | **Sin hallazgos**: todo va como parámetro | Ninguno |
| Protecciones del navegador | Caché de las respuestas del panel | Faltaba `no-store` | SEG-039 |
| Entradas | Ids fuera de rango, detectados por ZAP | Error 500 en una ruta pública | SEG-040 |

### Decisiones de diseño revisadas

Se mantienen y constan ya en [contracts/http-admin.md](contracts/http-admin.md):

- La lista de cuentas no incluye invitados, porque ninguna acción del panel se les aplica.
- Códigos añadidos: `CUENTA_NO_ENCONTRADA`, `AJUSTE_NO_ENCONTRADO` y `VALOR_NO_ADMITIDO`.
- Una acción rechazada por una regla se registra como `denegado`, que es lo que pide FR-047.
- Si dos administradores se quitan el rol a la vez, el segundo recibe `403 SOLO_ADMINISTRADORES`, porque al ejecutarse ya no lo
  es.
- `cerrar-partida` retira la orden si no hay respuesta en 15 s, salvo que el servidor ya la esté ejecutando.

### Límites de esta pasada

- Las pruebas con identificador `SEG-000` demuestran un control que no procede de ningún hallazgo.

## Tercera pasada (T112 a T116, FR-007)

Repite la auditoría sobre lo que integró la 018 (INI-16), de `1efbec8` al merge `48a1e44`: el cierre único de las partidas
al desplegar el motor 9.0.0, el motor con tácticas y fatiga, y los cambios de `torneo.ts`, `partidoRapido.ts` y la
economía. La 018 no añade rutas HTTP ni mensajes WebSocket: el inventario sigue igual y su prueba pasa. Encontró **2
hallazgos nuevos** (SEG-044 y SEG-045), 1 crítico y 1 bajo, los dos corregidos. Los dos ataques fallaron contra el código
anterior y pasan con la corrección. Ninguno lo introduce la 018: los dos estaban en las decisiones del partido desde la spec
003, y han salido al revisar las tácticas, que ahora pesan más.

| Área | Qué se revisó | Resultado | Hallazgos |
|---|---|---|---|
| Cierre del motor 9.0.0 | Repetición, dos arranques a la vez, devolución, marca `cierre_motor_9`, cierre del panel, partidas ya cerradas | Una sola ejecución y una sola devolución. La marca no está entre las claves del panel ni de la consola | Ninguno |
| Integridad del juego | Abrir o seguir partidos de una partida cerrada, comandos en cola, premios | `JORNADA_NO_ABIERTA`, la partida sigue `abandonada` y no hay premios ni fragmentos | Ninguno |
| Tiempo real y entradas | Forma y valores de `partido.decision` y `partido.decisiones`; volumen de decisiones por partido | Sin tope de decisiones; datos mal formados acababan en un error interno | SEG-044, SEG-045 |
| Coste del motor | Las 70 tácticas válidas, en los dos equipos | La más cara cuesta un 8 % a 17 % más que la neutra (69 ms por partido). No hay táctica que dispare el coste | Ninguno |
| Visibilidad (FR-024) | Lo que ve cada cuenta de la alineación y la táctica rival antes del partido | Sin cambios de la 018 en la preparación ni en los mensajes. `visibilidad.test.ts` sigue en verde | Ninguno |
| Web | `IndicadorEnergia`, `GestionEquipo` y `Torneo` | Solo textos y presentación, sin datos nuevos ni HTML sin escapar | Ninguno |

### El cierre del motor 9.0.0 y el registro de administración

El cierre **no es una acción de administración** y no se anota en `registro_admin`:

- Ninguna persona lo pide ni elige sobre qué partidas actúa. Lo ejecuta el código al arrancar, una sola vez, antes de
  aceptar tráfico. No se puede lanzar desde el panel ni desde la consola, y FR-047 se refiere a esas acciones.
- El registro necesita un actor (una cuenta administradora o la consola) y el cierre no tiene ninguno. Inventar un actor
  «sistema» cambiaría el modelo de datos de la 017 para un suceso que no se repite.
- Ya queda rastro de todo, y no se puede alterar desde la aplicación:
  - la marca `cierre_motor_9`, con la fecha y el recuento;
  - un movimiento `devolucion_nivel_rareza` por cada devolución, con la partida como referencia;
  - un aviso para cada participante;
  - la línea del registro del servidor al arrancar.

La marca vive en `ajustes`, que no tiene el *trigger* de `registro_admin`. Desde la aplicación no se puede tocar: no está en
`AJUSTES_CONOCIDOS`, así que el panel responde `404 AJUSTE_NO_ENCONTRADO` y `pnpm ... ajuste` la rechaza (ataque `SEG-000`).
Quien tenga acceso directo a la base de datos sí podría borrarla, y el siguiente arranque cerraría las partidas de ese
momento. `docs/despliegue.md` ya lo advierte, y ese acceso equivale a controlar todo el sistema.

El cierre y el cierre del panel no se cruzan. El del motor solo corre al arrancar, antes que el panel, y solo selecciona
partidas en draft o en torneo. Una partida que el panel ya cerró está `abandonada` y no se vuelve a tocar. El índice
`movimientos_devolucion_rareza_uq` impide una segunda devolución aunque las dos vías coincidieran. El despliegue exige
parar antes la versión anterior (`docs/despliegue.md`), así que no hay otra instancia jugando esas partidas.

### Límites de esta pasada

- SEG-044 se midió en el motor, con el ritmo que permite el límite del WebSocket: no se ha llevado un servidor completo
  hasta dejar de responder.
- El coste por táctica se midió con equipos sintéticos de media 80 y 30 partidos por táctica, y se repitió la más cara con
  100. Es orientativo: la medida oficial del coste sigue siendo el job `rendimiento-motor`.

## Lista de seguridad y cumplimiento (T120 a T127, 2026-12-03)

Richard pidió revisar el proyecto contra una lista de 20 puntos de seguridad y 26 de cumplimiento. El detalle, punto por
punto, está en [cumplimiento.md](cumplimiento.md). Para la seguridad:

- Encontró **SEG-046** (bajo), ya corregido.
- `gitleaks` no encontró secretos en los 166 commits.
- Un token de sesión leído de la base de datos no sirve sin `AUTH_SECRET`: la cookie va firmada (`SEG-000`).
- Lo que no depende del código queda pendiente en INI-10: CAPTCHA, cifrado del disco y las copias, y la redirección 301.

## Hallazgos

### SEG-001. Cualquiera, sin cuenta, puede llenar la base de datos

- **Área**: validación de entradas y límites de uso
- **Severidad**: crítica. Deja el servicio inutilizable con un esfuerzo mínimo y sin cuenta.
- **Evidencia**: enviar 300 `POST /api/no-existe/<n>` sin sesión, cada uno con una `Idempotency-Key` distinta de 4.000
  caracteres. Resultado: 300 filas nuevas en `peticiones_procesadas` y 368 KB más, con contenido muy comprimible. Ninguna
  fila caduca, no hay límite por IP y la clave se guarda entera.
- **Riesgo**: al ritmo medido, 1 GB son unas 850.000 peticiones. Al llenarse el disco, la base de datos deja de aceptar
  escrituras y el juego se detiene para todas las personas.
- **Estado**: corregido
- **Cierre**: ataques `SEG-001` de `tests/seguridad/` (idempotencia).

### SEG-002. Los productos de pago se obtienen gratis en producción

- **Área**: tienda y economía
- **Severidad**: alta. Permite obtener productos de pago sin pagarlos.
- **Evidencia**: con `NODE_ENV=production` y una cuenta sin saldo, `POST /api/tienda/cosmeticos/<id>/comprar`,
  `/api/tienda/packs/<id>/comprar` y `/api/tienda/pase-premium` con `moneda: "eur"` responden 200. El pase queda activo,
  el saldo sigue en 0 y las tres compras se guardan como simuladas.
- **Riesgo**: cualquiera obtiene todos los cosméticos y el pase premium sin pagar.
- **Estado**: corregido
- **Cierre**: ataques `SEG-002` de `tests/seguridad/` (economia).

### SEG-003. Se pueden probar contraseñas sin ningún freno

- **Área**: autenticación y sesiones
- **Severidad**: alta. No hay ningún control que impida adivinar contraseñas.
- **Evidencia**: 100 `POST /api/auth/login` seguidos contra una cuenta con contraseñas erróneas, cambiando la cookie y
  `X-Forwarded-For`: los 100 se evalúan (401) y ninguno se limita. Después, la contraseña correcta entra sin problema.
- **Riesgo**: un atacante puede probar listas de contraseñas filtradas contra cualquier cuenta.
- **Estado**: corregido
- **Cierre**: ataques `SEG-003` de `tests/seguridad/` (limites). El bloqueo dirigido se trata en SEG-032.

### SEG-004. La API interna de autenticación permite saltarse las validaciones

- **Área**: autenticación y sesiones
- **Severidad**: alta. Elude un control de seguridad.
- **Evidencia**: `/api/auth/ba/*` está abierta. `POST /api/auth/ba/sign-up/email` crea una cuenta con un apodo de 1 letra.
  `POST /api/auth/ba/update-user` guarda un apodo de 300 caracteres con HTML. `POST /api/auth/ba/change-password` cambia
  la contraseña y deja **abiertas las demás sesiones**. `GET /api/auth/ba/list-sessions` devuelve el token y la IP de
  cada sesión de la cuenta.
- **Riesgo**: cualquier límite que se añada a las rutas públicas se podría esquivar por aquí, y quien haya robado una
  sesión la conserva aunque la víctima cambie la contraseña.
- **Estado**: corregido
- **Cierre**: ataques `SEG-004` de `tests/seguridad/` (cuentas).

### SEG-005. Las respuestas guardadas se entregan a otra persona, incluso sin sesión

- **Área**: validación de entradas y límites de uso
- **Severidad**: alta. Permite leer datos de otra cuenta. Necesita conocer la clave, un UUID aleatorio del cliente.
- **Evidencia**: la víctima hace login con `Idempotency-Key: K`. Otra petición **sin sesión**, con la misma clave y una
  contraseña errónea, recibe 200 con el correo de la víctima y su token. Ese token sin firmar no abre sesión (401). Con
  una compra ocurre igual: quien repite la clave sin sesión recibe la respuesta de la compra ajena.
- **Riesgo**: quien obtenga una clave (registros, proxy, extensión del navegador) lee la respuesta de otra cuenta.
- **Estado**: corregido
- **Cierre**: ataques `SEG-005` de `tests/seguridad/` (idempotencia).

### SEG-006. Una sesión cerrada sigue activa en el canal en tiempo real

- **Área**: canal en tiempo real
- **Severidad**: alta. Elude el cierre de sesión.
- **Evidencia**: abrir un WebSocket y hacer `POST /api/auth/logout` con la misma cookie. La API ya responde 401, pero 6 s
  después el socket sigue abierto y responde a los mensajes.
- **Riesgo**: quien haya robado una sesión sigue jugando y recibiendo datos de la partida aunque la víctima cierre sesión.
- **Estado**: corregido
- **Cierre**: ataques `SEG-006` de `tests/seguridad/` (sesiones).

### SEG-007. Cualquier cuenta puede leer el resumen de una partida ajena

- **Área**: autorización de cada acción
- **Severidad**: alta. Permite leer datos de una partida de otra cuenta.
- **Evidencia**: una cuenta que no participa hace `GET /api/partidas/<id>` de una partida en torneo y recibe 200 con el
  id de la cuenta anfitriona, los nombres de los participantes, su estado de conexión y la configuración.
- **Riesgo**: quien conozca el id de una partida ve quién juega y cuándo está conectado. La corrección debe mantener
  visible la sala de las partidas abiertas, porque unirse depende de ella.
- **Estado**: corregido
- **Cierre**: ataques `SEG-007` de `tests/seguridad/` (autorizacion).

### SEG-008. Dependencias de producción con vulnerabilidades altas

- **Área**: dependencias
- **Severidad**: alta. Son avisos altos en código que se ejecuta en producción.
- **Evidencia**: `pnpm audit --prod`. Ver la [tabla de dependencias](#dependencias). Destacan el salto de protección de
  rutas de `@fastify/static` y los bloqueos por direcciones de correo de `nodemailer`.
- **Riesgo**: bloqueo del servidor o acceso a rutas protegidas, según el aviso.
- **Estado**: corregido
- **Cierre**: ataques `SEG-008` de `tests/seguridad/` (dependencias).

### SEG-009. La imagen de producción incluye herramientas de pruebas

- **Área**: imagen de despliegue
- **Severidad**: media. Incluye paquetes con avisos críticos, pero el servidor no los carga.
- **Evidencia**: en la imagen construida, `node_modules/.pnpm` contiene `tinypool` 1.1.1 (2 críticos), `vite` 5.4.21
  (alto), varias partes de `@vitest`, `tsx`, `esbuild` y `rollup`. Llegan como dependencia par opcional de `better-auth`.
- **Riesgo**: más superficie si alguien consigue ejecutar algo en el contenedor, y `pnpm audit --prod` nunca queda limpio.
- **Estado**: corregido
- **Cierre**: ataques `SEG-009` de `tests/seguridad/` (dependencias). La imagen final no contiene `vitest`, `vite`, `tinypool`, `tsx`, `esbuild` ni `rollup`. También se retiró `drizzle-kit` como dependencia par, porque arrastraba `tsx`.

### SEG-010. Las métricas internas son públicas

- **Área**: exposición de rutas técnicas y de desarrollo
- **Severidad**: media. Filtra información limitada.
- **Evidencia**: en producción, `GET /metrics` sin credenciales responde 200 con 38 series, incluidas las del proceso.
- **Riesgo**: revela la carga y la actividad del servidor, útil para preparar un ataque.
- **Estado**: corregido
- **Cierre**: ataques `SEG-010` de `tests/seguridad/` (superficie).

### SEG-011. No se envía ninguna protección del navegador

- **Área**: protecciones del navegador
- **Severidad**: media. Debilita la defensa frente a XSS y a la incrustación en otros sitios.
- **Evidencia**: las respuestas de `/` y de la API no llevan `Content-Security-Policy`, `Strict-Transport-Security`,
  `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` ni `X-Frame-Options`. ZAP lo confirma.
- **Riesgo**: la web se puede incrustar en otro sitio para engañar a quien juega, y un fallo de XSS futuro no tendría
  ninguna barrera.
- **Estado**: corregido
- **Cierre**: ataques `SEG-011` de `tests/seguridad/` (superficie).

### SEG-012. El token de recuperación queda en los registros

- **Área**: errores y datos personales en registros
- **Severidad**: media. Permite tomar una cuenta, pero exige acceso a los registros en la hora de validez.
- **Evidencia**: con el registro de producción, `GET /?restablecer=<valor>` y `GET /api/...?secreto=<valor>` dejan ambos
  valores en el registro de peticiones.
- **Riesgo**: quien lea los registros o el servicio donde se guarden puede restablecer la contraseña de otra cuenta.
- **Estado**: corregido
- **Cierre**: ataques `SEG-012` de `tests/seguridad/` (superficie).

### SEG-013. El límite de peticiones se esquiva con cookies inventadas

- **Área**: validación de entradas y límites de uso
- **Severidad**: media. Elude un límite, aunque por sí solo no da acceso a nada.
- **Evidencia**: 200 peticiones simultáneas con una sesión real: 63 aceptadas y 137 con 429. Las mismas 200 con una
  cookie inventada distinta cada vez, o sin cookie: las 200 aceptadas.
- **Riesgo**: se puede saturar el servidor sin ningún freno.
- **Estado**: corregido
- **Cierre**: ataques `SEG-013` de `tests/seguridad/` (limites).

### SEG-014. Detrás del proxy, toda la beta compartiría un solo cupo

- **Área**: validación de entradas y límites de uso
- **Severidad**: media. Una persona puede impedir a otras recuperar su cuenta.
- **Evidencia**: 5 `POST /api/auth/recuperar` con `X-Forwarded-For: <cliente A>`. La siguiente, con `<cliente B>`, recibe
  429: el servidor no distingue a los clientes.
- **Riesgo**: en producción, una sola persona agotaría la recuperación de contraseña de todas las demás.
- **Estado**: corregido
- **Cierre**: ataques `SEG-014` de `tests/seguridad/` (limites).

### SEG-015. Registro e invitados sin límite

- **Área**: validación de entradas y límites de uso
- **Severidad**: media. Permite crear cuentas en masa.
- **Evidencia**: 12 registros y 30 invitados seguidos desde el mismo cliente: todos aceptados.
- **Riesgo**: llenar la base de datos de cuentas falsas y alimentar otros abusos.
- **Estado**: corregido
- **Cierre**: ataques `SEG-015` de `tests/seguridad/` (limites).

### SEG-016. Una cuenta puede crear partidas sin tope

- **Área**: validación de entradas y límites de uso
- **Severidad**: media. Consume memoria y temporizadores del servidor; no se ha medido el punto de saturación.
- **Evidencia**: un solo invitado crea 60 partidas de 8 plazas seguidas: todas 201 y las 60 quedan activas en memoria.
- **Riesgo**: combinado con SEG-015, se podría agotar la memoria del servidor sin cuenta.
- **Estado**: corregido
- **Cierre**: ataques `SEG-016` de `tests/seguridad/` (limites). Al corregirlo se detectó y arregló un cuelgue propio: 40 creaciones simultáneas agotaban las conexiones. Tiene su ataque.

### SEG-017. Una cuenta con pase premium no se puede eliminar

- **Área**: autenticación y sesiones
- **Severidad**: media. No da nada a un atacante, pero impide ejercer el derecho a borrar los datos.
- **Evidencia**: `DELETE /api/cuenta` de una cuenta con pase responde 500. La cuenta sigue existiendo y su sesión ya se ha cerrado.
- **Riesgo**: quien haya comprado el pase no puede borrar sus datos personales.
- **Estado**: corregido
- **Cierre**: ataques `SEG-017` de `tests/seguridad/` (cuentas).

### SEG-018. Los errores de correo guardan la dirección del destinatario

- **Área**: errores y datos personales en registros
- **Severidad**: media. Filtra un dato personal a quien lea los registros.
- **Evidencia**: con un servidor SMTP que rechaza al destinatario, el registro del error contiene su dirección de correo.
- **Riesgo**: datos personales en los registros, en contra de FR-035.
- **Estado**: corregido
- **Cierre**: ataques `SEG-018` de `tests/seguridad/` (superficie).

### SEG-019. El servidor acepta cambios enviados desde otros sitios

- **Área**: protecciones del navegador
- **Severidad**: media. `SameSite=Lax` lo frena en los navegadores, pero no hay una segunda barrera.
- **Evidencia**: `PUT /api/perfil` con sesión y `Origin: https://ajeno.test` responde 200 y aplica el cambio.
- **Riesgo**: si la cookie llegara a enviarse (subdominio comprometido, navegador antiguo), otra web actuaría en nombre
  de quien juega.
- **Estado**: corregido
- **Cierre**: ataques `SEG-019` de `tests/seguridad/` (superficie).

### SEG-020. Un error o un mensaje ajeno consume la clave de reintento

- **Área**: canal en tiempo real
- **Severidad**: media. Puede anular una acción legítima, pero exige conocer la clave.
- **Evidencia**: por HTTP, una petición sin sesión con la clave K guarda el 401, y la petición legítima con K recibe ese
  401. Por WebSocket, un mensaje mal formado gasta su `requestId`, y otro participante que use ese id recibe la
  respuesta ajena sin que su acción se ejecute.
- **Riesgo**: una acción legítima se pierde y la persona ve un error que no es suyo.
- **Estado**: corregido
- **Cierre**: ataques `SEG-020` de `tests/seguridad/` (idempotencia).

### SEG-021. El servidor arranca en producción con configuración insegura

- **Área**: secretos y configuración
- **Severidad**: media. Requiere un error al desplegar.
- **Evidencia**: `apps/server/src/main.ts` solo comprueba que `AUTH_SECRET` exista. La imagen arrancó en producción con
  `PUBLIC_URL` en `http://`, y el valor de ejemplo de `.env.example` sería aceptado.
- **Riesgo**: con el secreto de ejemplo, cualquiera podría falsificar la firma de las sesiones.
- **Estado**: corregido
- **Cierre**: ataques `SEG-021` de `tests/seguridad/` (entorno).

### SEG-022. El limitador puede crecer y ralentizarse con muchas claves

- **Área**: validación de entradas y límites de uso
- **Severidad**: baja. Con los límites actuales no se alcanza; sí con los nuevos, de ventana más larga.
- **Evidencia**: con 12.000 claves sin ningún cubo lleno, el mapa no se reduce y cada petición tarda unos 132 µs en
  recorrerlo.
- **Riesgo**: consumo creciente de memoria y CPU si un atacante rota direcciones.
- **Estado**: corregido
- **Cierre**: ataques `SEG-022` de `tests/seguridad/` (limites).

### SEG-023. Las rutas inexistentes responden de forma incorrecta

- **Área**: exposición de rutas técnicas y de desarrollo
- **Severidad**: baja. Sin vía de ataque.
- **Evidencia**: en producción, `GET /api/no-existe` devuelve la web con 200, y `POST /api/no-existe?token=x` repite la
  dirección completa en el error JSON. `/robots.txt` y `/sitemap.xml` también devuelven la web.
- **Riesgo**: confunde a clientes y escáneres, y refleja datos de la petición.
- **Estado**: corregido
- **Cierre**: ataques `SEG-023` de `tests/seguridad/` (robots, superficie).

### SEG-024. La comprobación de salud revela el estado de la base de datos

- **Área**: exposición de rutas técnicas y de desarrollo
- **Severidad**: baja. Información mínima.
- **Evidencia**: `GET /healthz` incluye el campo `baseDatos`.
- **Riesgo**: indica a un atacante si su ataque a la base de datos está funcionando.
- **Estado**: corregido
- **Cierre**: ataques `SEG-024` de `tests/seguridad/` (superficie).

### SEG-025. Login y registro devuelven el token en el cuerpo

- **Área**: autenticación y sesiones
- **Severidad**: baja. Sin la firma, el token no abre sesión (401).
- **Evidencia**: las respuestas de `POST /api/auth/login` y `/registro` incluyen el campo `token`.
- **Riesgo**: el código de la página puede leer un dato de la sesión, en contra de FR-017.
- **Estado**: corregido
- **Cierre**: ataques `SEG-025` de `tests/seguridad/` (cuentas).

### SEG-026. Nombres y apodos admiten HTML y caracteres de control

- **Área**: inyección de código y de consultas
- **Severidad**: baja. Se muestran como texto: no se ha podido ejecutar nada.
- **Evidencia**: `PUT /api/partidas/<id>/nombre-equipo` acepta `<img src=x onerror=1>` y lo guarda literal. La web no usa
  `dangerouslySetInnerHTML`. Un salto de línea se normaliza a espacio en el nombre del equipo, pero el apodo del
  registro solo comprueba su longitud.
- **Riesgo**: una pantalla o un correo futuros que no escapen el texto abrirían un XSS.
- **Estado**: corregido
- **Cierre**: ataques `SEG-026` de `tests/seguridad/` (entradas).

### SEG-027. Se guardan direcciones IP que el juego no usa

- **Área**: errores y datos personales en registros
- **Severidad**: baja. Dato personal innecesario.
- **Evidencia**: la tabla de sesiones guarda `ipAddress` (visible en `list-sessions`) y el registro de peticiones incluye
  `remoteAddress`.
- **Riesgo**: más datos personales que proteger y declarar.
- **Estado**: corregido
- **Cierre**: ataques `SEG-027` de `tests/seguridad/` (cuentas, superficie).

### SEG-028. El registro revela si un correo ya tiene cuenta

- **Área**: autenticación y sesiones
- **Severidad**: baja. FR-016 lo admite si queda limitado, y hoy no lo está (SEG-015).
- **Evidencia**: registrar un correo existente responde 422 `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`; uno nuevo, 200.
- **Riesgo**: se puede comprobar qué correos juegan.
- **Estado**: corregido
- **Cierre**: ataques `SEG-028` de `tests/seguridad/` (cuentas). Queda a propósito (FR-016): el registro sigue indicando que un correo ya existe, limitado a 5 intentos por hora y cliente.

### SEG-029. La recuperación tarda algo más si la cuenta existe

- **Área**: recuperación de contraseña
- **Severidad**: baja. La diferencia es mínima y la ruta ya está limitada a 5 seguidas por IP.
- **Evidencia**: mediana de 150 llamadas a la operación interna: 3,6 ms con cuenta y 3,1 ms sin ella. El login no muestra
  una diferencia relevante (76,4 frente a 74,4 ms) y sus respuestas son idénticas.
- **Riesgo**: en teoría, deducir si un correo tiene cuenta.
- **Estado**: corregido
- **Cierre**: ataques `SEG-029` de `tests/seguridad/` (cuentas). La recuperación responde sin esperar a la operación. El login no cambia: sus respuestas son idénticas y la primera pasada no midió una diferencia relevante.

### SEG-030. El token de recuperación permanece en la dirección

- **Área**: recuperación de contraseña
- **Severidad**: baja. La web no carga recursos de terceros.
- **Evidencia**: `apps/web/src/pantallas/Inicio.tsx` solo quita `?restablecer=` de la dirección al terminar el proceso.
- **Riesgo**: queda en el historial y a la vista mientras el formulario está abierto.
- **Estado**: corregido
- **Cierre**: recorrido e2e `apps/web/tests/e2e/acceso.spec.ts`.

### SEG-031. Dependencias de desarrollo con vulnerabilidades altas

- **Área**: dependencias
- **Severidad**: baja. Solo se usan en las pruebas y no llegan a la imagen.
- **Evidencia**: `pnpm audit` señala `undici` 5.29.0 (5 altos) y `@fastify/busboy` 2.1.1 (1 alto), que llegan por
  `testcontainers` 10.28.0. El plan no los contemplaba.
- **Riesgo**: bajo, pero impide cumplir SC-011, que exige `pnpm audit` sin altos ni críticos.
- **Estado**: corregido
- **Cierre**: ataques `SEG-031` de `tests/seguridad/` (dependencias).

### SEG-032. Se puede impedir a otra persona entrar y recuperar su cuenta

- **Área**: autenticación y sesiones
- **Severidad**: media. No da acceso a nada, pero exige solo conocer el correo de la víctima.
- **Evidencia**: aparece al aplicar los límites de FR-013. Los ataques de `limites.test.ts` comprueban por separado que 20
  fallos por hora desde varias direcciones bloquean el login de un correo y que, pasadas 3 peticiones por hora, ese correo
  deja de recibir enlaces. La combinación se deduce de ambos y no se ha ejecutado como un único ataque.
- **Riesgo**: repitiendo las dos cosas, alguien puede mantener a una persona sin poder entrar ni recuperar su cuenta. Las
  sesiones ya abiertas no se ven afectadas.
- **Estado**: corregido
- **Cierre**: ataques `SEG-032` de `tests/seguridad/` (limites) y [decisión del 2026-11-21](#decisiones-de-riesgo). Los fallos
  y las recuperaciones cuentan por correo y cliente, con un tope global por correo, y la cuenta recibe un aviso al quinto
  fallo seguido.

### SEG-033. La última cuenta administradora puede eliminarse

- **Área**: autorización de cada acción
- **Severidad**: media. Rompe la regla de FR-043, pero solo puede hacerlo un administrador y se recupera por consola.
- **Evidencia**: con una sola cuenta administradora, `DELETE /api/cuenta` respondía 200 y dejaba 0 administradores. Con dos,
  dos borrados simultáneos también podían dejar 0.
- **Riesgo**: el juego se queda sin nadie que pueda usar el panel hasta que alguien con acceso a la base de datos designe otra
  cuenta.
- **Estado**: corregido
- **Cierre**: ataques `SEG-033` de `tests/seguridad/` (repaso-admin). El borrado toma el mismo bloqueo que los cambios de rol
  y responde `409 ULTIMO_ADMINISTRADOR`.

### SEG-034. Un cierre de partida podía quedar fuera del registro

- **Área**: autorización de cada acción
- **Severidad**: media. Una acción de administración podía no dejar rastro, y exige un fallo de la base de datos en ese momento.
- **Evidencia**: forzando un error al insertar en `registro_admin`, la partida quedaba cerrada, sin entrada en el registro y
  con el cobro de rareza ya devuelto.
- **Riesgo**: se incumple FR-047 y el cierre no se puede reconstruir. Si fallaba el cambio de estado, el anfitrión recuperaba el
  cobro y la partida seguía activa.
- **Estado**: corregido
- **Cierre**: ataque `SEG-034` de `tests/seguridad/` (repaso-admin). Estado, devolución y registro van en una transacción, y
  la memoria de la partida solo cambia después de confirmarla.

### SEG-035. Una orden de consola retirada podía ejecutarse igualmente

- **Área**: autorización de cada acción
- **Severidad**: baja. Depende de un instante concreto y solo afecta a quien ya opera la consola.
- **Evidencia**: si `cerrar-partida` agotaba sus 15 s mientras el servidor ya ejecutaba la orden, la consola informaba de que
  la había retirado y la partida se cerraba de todos modos.
- **Riesgo**: quien administra cree que no ha pasado nada y puede repetir o decidir sobre un dato falso.
- **Estado**: corregido
- **Cierre**: ataque `SEG-035` de `tests/seguridad/` (repaso-admin). El servidor bloquea la orden mientras la ejecuta y la
  consola espera a ese resultado.

### SEG-036. Los accesos denegados no decían qué acción se intentó

- **Área**: errores y datos personales en registros
- **Severidad**: baja. No da acceso a nada, pero empobrece la detección de abusos.
- **Evidencia**: los intentos se agrupaban solo por cuenta, así que el registro no distinguía leer la lista de cuentas de
  intentar asignarse el rol de administrador.
- **Riesgo**: se incumple FR-047, que exige registrar qué acción se intentó.
- **Estado**: corregido
- **Cierre**: ataque `SEG-036` de `tests/seguridad/` (repaso-admin). Se agrupan por cuenta y ruta, sin ids en la ruta, para que
  variar el objetivo no llene la tabla.

### SEG-037. Repetir una entrega de fragmentos devolvía otro saldo

- **Área**: tienda y economía
- **Severidad**: baja. No suma fragmentos: solo informa de un dato distinto.
- **Evidencia**: tras entregar 1.000 y después 500, repetir la primera entrega respondía con saldo 1.500 en lugar de 1.000.
- **Riesgo**: quien reintenta una entrega ve un resultado que no es el de esa operación, en contra del contrato.
- **Estado**: corregido
- **Cierre**: ataque `SEG-037` de `tests/seguridad/` (repaso-admin). La repetición lee el saldo guardado en el registro.

### SEG-038. El texto escrito por una cuenta eliminada seguía en el registro

- **Área**: errores y datos personales en registros
- **Severidad**: media. Conserva texto libre de una persona que ha pedido borrar sus datos, visible solo para administradores.
- **Evidencia**: al eliminar una cuenta solo se vaciaba `motivo` en las entradas donde era el objeto, no en las que había
  escrito ella como administradora.
- **Riesgo**: se incumple el caso límite de FR-047, que cubre cualquier cuenta que aparezca en el registro.
- **Estado**: corregido
- **Cierre**: ataque `SEG-038` de `tests/seguridad/` (repaso-admin). Se conservan la acción, los valores, las fechas y el
  resultado, y se vacía el motivo en ambos casos.

### SEG-039. Los datos del panel podían quedar en la caché del navegador

- **Área**: protecciones del navegador
- **Severidad**: baja. Exige acceso posterior al mismo equipo y navegador.
- **Evidencia**: las respuestas de `/api/admin/*`, con correos y saldos, no llevaban ninguna indicación de caché.
- **Riesgo**: en un equipo compartido, esos datos podrían recuperarse después de cerrar la sesión.
- **Estado**: corregido
- **Cierre**: ataque `SEG-039` de `tests/seguridad/` (repaso-admin). Todas responden con `Cache-Control: no-store`.

### SEG-040. Un id de carta enorme provocaba un error interno

- **Área**: validación de entradas y límites de uso
- **Severidad**: baja. No revela datos ni cambia nada, aunque la ruta del catálogo no exige sesión.
- **Evidencia**: lo detectó ZAP. `GET /api/catalogo/jugadores/3028815426685371253` respondía 500, porque el número no cabe en
  la columna `integer`. Las rutas de la colección con ese id usaban la misma validación.
- **Riesgo**: cualquiera podía llenar el registro de errores y ocultar fallos reales.
- **Estado**: corregido
- **Cierre**: ataque `SEG-040` de `tests/seguridad/` (repaso-admin). Un id fuera de rango responde `400 ID_INVALIDO`.

### SEG-041. Un invitado puede agotar la memoria del servidor con pings

- **Área**: canal en tiempo real y dependencias
- **Severidad**: crítica. Con el criterio de FR-002, puede dejar el servicio inutilizable con un esfuerzo mínimo y sin cuenta:
  basta un invitado con una partida. El aviso de `ws` (GHSA-37g9-w4hg-h9qr, publicado el 2026-12-01) lo clasifica como alto.
- **Evidencia**: con `ws` 8.22.0 y los límites reales, un invitado que envía unos 40 MB de pings sin leer las respuestas
  deja 35 MB retenidos en el servidor. `LIMITE_WS` cuenta mensajes, no pings del protocolo, y `LIMITE_IP` solo cubre `/api/`.
  No se ha llevado el proceso hasta agotar la memoria.
- **Riesgo**: una sola conexión puede tirar el servidor y, con él, todas las partidas en curso.
- **Estado**: corregido
- **Cierre**: ataques `SEG-041` de `tests/seguridad/` (limites y dependencias). `ws` sube a la 8.23.1, que corta la conexión al
  llegar a 60 respuestas pendientes.

### SEG-042. `react-router` con avisos altos que no afectan al modo en que se usa

- **Área**: dependencias
- **Severidad**: baja. Los avisos (GHSA-2rq8-3rm6-2w8f y GHSA-qhgm-jj2j-75wj, altos) afectan a los modos Framework y RSC; la web usa
  `createBrowserRouter` en el navegador, sin renderizado en el servidor.
- **Evidencia**: `pnpm audit --prod` señala `react-router` 7.18.4.
- **Riesgo**: bajo, pero impide cumplir SC-011.
- **Estado**: corregido
- **Cierre**: ataque `SEG-042` de `tests/seguridad/` (dependencias). Sube a la 7.18.7.

### SEG-043. `cross-spawn` con un aviso crítico en desarrollo

- **Área**: dependencias
- **Severidad**: baja. El aviso (GHSA-ghv9-86vm-4v8m, crítico) solo afecta a Windows; el paquete llega por herramientas de
  desarrollo, como ESLint.
- **Evidencia**: `pnpm audit` señala `cross-spawn` 7.0.6. El CI no lo ve, porque audita solo producción.
- **Riesgo**: bajo, pero impide cumplir SC-011.
- **Estado**: corregido
- **Cierre**: ataque `SEG-043` de `tests/seguridad/` (dependencias). Sube a la 7.1.2.

### SEG-044. Un invitado puede bloquear el servidor con cambios de táctica

- **Área**: canal en tiempo real y límites de uso
- **Severidad**: crítica. Con el criterio de FR-002, puede dejar el servicio inutilizable con un esfuerzo mínimo y sin
  cuenta: basta un invitado con un partido 2D contra un NPC.
- **Evidencia**: en la 2D las decisiones se aplican en la siguiente interrupción, y sin informes de reproducción el partido
  no avanza. Las decisiones pendientes no tenían tope, y cada lote copia y reaplica todas. Medido en el motor, cada lote
  cuesta unos 3,6 µs por decisión pendiente: 44 ms con 12.000. Al ritmo que permite el límite (10 mensajes por segundo con
  20 decisiones cada uno), el partido ocupa todo el hilo principal en unos 2 o 3 minutos, y la cola de comandos y la memoria
  siguen creciendo.
- **Riesgo**: una sola conexión deja sin servicio a todas las partidas en curso. Al reanudar, miles de decisiones se
  guardarían en el partido y se repetirían al reconstruirlo.
- **Estado**: corregido
- **Cierre**: ataque `SEG-044` de `tests/seguridad/` (repaso-motor). Como máximo 100 decisiones por participante y partido,
  entre aplicadas y pendientes (valor decidido por Richard el 2026-12-02). Al superarlo, el lote se rechaza entero con
  `DEMASIADAS_DECISIONES`. Un humano usa unas decenas y cada confirmación de la web envía unas 8 como mucho. El tope está en
  el servidor (`loteDecisiones.ts`): el motor no cambia.

### SEG-045. Una decisión mal formada provocaba un error interno

- **Área**: validación de entradas y límites de uso
- **Severidad**: baja. No cambia el partido ni revela datos: el lote se valida sobre una copia del estado.
- **Evidencia**: el esquema de `partido.decision` y `partido.decisiones` no comprobaba la forma de `datos`. Con
  `{ "tipo": "tactica", "datos": {} }`, el motor fallaba al leer la táctica y el servidor respondía `ERROR_INTERNO` y lo
  anotaba como error. Lo mismo ocurría con lanzadores, formación, recolocación y sustitución mal formados.
- **Riesgo**: cualquiera con un partido podía llenar el registro de errores y ocultar fallos reales.
- **Estado**: corregido
- **Cierre**: ataque `SEG-045` de `tests/seguridad/` (repaso-motor). El servidor comprueba la forma de cada tipo, con los
  esquemas de la alineación de `@fbd/protocol`, y responde `DECISION_INVALIDA` con el índice de la decisión.

### SEG-046. Los tokens de recuperación se guardaban en claro

- **Área**: autenticación y sesiones, y secretos
- **Severidad**: baja. Exige leer la base de datos o una copia, y el enlace caduca en una hora.
- **Evidencia**: la tabla `verificaciones` guardaba `reset-password:<token>`. Con ese valor, `POST /api/auth/restablecer`
  cambiaba la contraseña de la cuenta sin pasar por su correo. A diferencia de las sesiones, el token no lleva firma.
- **Riesgo**: quien obtuviera una copia de la base de datos podía quedarse con las cuentas que tuvieran un enlace pendiente.
- **Estado**: corregido
- **Cierre**: ataque `SEG-046` de `tests/seguridad/` (cuentas). Better Auth guarda el token con hash
  (`verification.storeIdentifier: 'hashed'`) y la migración 0019 retira los enlaces que quedaban en claro.

## Dependencias

`pnpm audit --prod`: 3 críticos, 8 altos, 36 moderados y 6 bajos. `pnpm audit` completo: 3 críticos, 14 altos, 49
moderados y 10 bajos.

| Paquete | Versión | Severidad | Versión mínima corregida | ¿Afecta? | Hallazgo |
|---|---|---|---|---|---|
| `tinypool` | 1.1.1 | 2 críticos | 2.1.2 | No se carga, pero está en la imagen | SEG-009 |
| `vitest` | 2.1.9 | 1 crítico | **3.2.6** | Solo pruebas; sus partes están en la imagen | SEG-009 |
| `vite` | 5.4.21 | 1 alto | 6.4.4 | No se carga, pero está en la imagen | SEG-009 |
| `nodemailer` | 6.10.1 | 5 altos | **10.0.6** | Sí, envía los correos | SEG-008 |
| `@fastify/static` | 8.3.0 | 1 alto | **10.1.1** | Sí, sirve la web | SEG-008 |
| `zod` | 3.25.76 | 1 alto | **4.6.6** | Sí, valida todas las entradas | SEG-008 |
| `undici` | 5.29.0 | 5 altos | 6.29.1 | Solo pruebas | SEG-031 |
| `@fastify/busboy` | 2.1.1 | 1 alto | 3.2.1 | Solo pruebas | SEG-031 |

Las tareas T026 a T029 deben usar como mínimo las versiones en negrita.

**Tras la corrección (T030)**: `pnpm audit` completo, 0 críticos, 0 altos, 10 moderados y 5 bajos; `pnpm audit --prod`, 0
críticos, 0 altos, 4 moderados y 4 bajos. `vitest` sube a la 4.x y no a la 3.2, porque la 3.2 sigue exigiendo `tinypool` 1.x,
la versión con los avisos críticos.

**Segunda pasada (2026-11-22)**: `pnpm audit` completo, 0 críticos, 0 altos, 10 moderados y 5 bajos; `pnpm audit --prod`, 0
críticos, 0 altos, 4 moderados y 4 bajos. `apps/server` declara ya `vitest` 4.1.12, que antes heredaba de la raíz.

**Avisos del 2026-12-01**: `main` falló en la auditoría tras fusionar la 018 sin que cambiara ninguna dependencia, porque ese día se
publicaron los avisos de SEG-041 a SEG-043. Tras corregirlos: `pnpm audit` completo, 0 críticos, 0 altos, 12 moderados y 5 bajos;
`pnpm audit --prod`, 0 críticos, 0 altos, 4 moderados y 4 bajos (todos de `fast-uri`).

## Escaneo externo (OWASP ZAP)

`zap-baseline` y `zap-api-scan` (`ghcr.io/zaproxy/zaproxy:stable`) contra la imagen de producción, con 65 rutas y una
sesión de prueba. Sin fallos (`FAIL: 0`), sin alertas de inyección, sin errores 500 en el servidor, y el servicio siguió
respondiendo al terminar.

| Alerta | Riesgo | Resolución |
|---|---|---|
| Falta `Content-Security-Policy` | Medio | SEG-011 |
| Falta protección contra incrustación | Medio | SEG-011 |
| Falta `X-Content-Type-Options` | Bajo | SEG-011 |
| Falta `Permissions-Policy` | Bajo | SEG-011 |
| Faltan `Cross-Origin-Embedder/Opener/Resource-Policy` | Bajo | Se añaden `Opener` y `Resource` (T055). `Embedder` no se añade por decisión de la persona responsable |
| Tipo de contenido inesperado en rutas inexistentes | Bajo | SEG-023 |
| Marca de tiempo en el JS y en `/metrics` | Bajo | Falso positivo en el JS (números del bundle); `/metrics` queda cubierto por SEG-010 |
| Avisos informativos (caché, aplicación moderna, errores 4xx, autenticación identificada) | Informativo | Sin acción: describen el funcionamiento normal |

### Repetición sobre la imagen final (T105, 2026-11-22)

`zap-baseline` y `zap-api-scan` contra la imagen final, detrás de HTTPS, en una red y una base de datos desechables, con una
sesión de administrador y 72 operaciones: todas las de `/api/` menos `/api/dev/*`, que no existe en producción, y el cierre de
sesión y el borrado de cuenta, que habrían dejado al escáner sin sesión. Resultado final: `FAIL: 0`, ningún error 500 y el
servicio siguió respondiendo.

| Alerta | Riesgo | Resolución |
|---|---|---|
| Inyección SQL en `motivo` (10 rutas en la última pasada; 14 y 7 en las anteriores) | Alto, confianza media | **Falso positivo comprobado**. ZAP añade ese campo a todas las rutas, y las 10 de la última pasada no lo leen. En el panel, señalado en una pasada anterior, va como parámetro y la pareja booleana de ZAP da respuestas idénticas (ataque `SEG-000` de repaso-admin). Las rutas señaladas cambian entre pasadas |
| Error 500 en `/api/catalogo/jugadores/<id enorme>` | Bajo | Real: SEG-040, corregido |
| Error 500 en `/api/coleccion` y `/api/tienda` | Bajo | Del entorno de escaneo: el servidor arrancó antes de cargar el catálogo. No se repite al arrancar con él cargado |
| Falta `Cross-Origin-Embedder-Policy` | Bajo | No se añade, por decisión de la persona responsable (2026-11-21) |
| Marca de tiempo en el JS | Bajo | Falso positivo: números del bundle |
| Tipo de contenido inesperado | Bajo | Falso positivo: las direcciones sin extensión fuera de `/api/` son pantallas de la web |
| Avisos informativos (caché, aplicación moderna, errores 4xx, sesión identificada) | Informativo | Sin acción: describen el funcionamiento normal |

ZAP usó identificadores de ejemplo y los límites reales de uso, así que en las rutas con `:id` probó sobre todo la validación.

### Tercera pasada (T118, 2026-12-02)

Igual que T105, contra la imagen final con las correcciones de SEG-044 y SEG-045: HTTPS, red y base de datos desechables,
sesión de administrador y las mismas 72 operaciones, generadas desde `inventario.json`. Resultado: `FAIL: 0` en las dos
pasadas, ningún error 500 en el registro del servidor y el servicio siguió respondiendo.

| Alerta | Riesgo | Resolución |
|---|---|---|
| Inyección SQL en `motivo` (4 rutas: `alineacion/previsualizar`, `partidos/:id/abrir`, `tienda/pase-premium` y `equipaciones`) | Alto, confianza media | **Falso positivo**, el mismo de T105: ninguna de esas rutas lee `motivo` |
| Falta `Cross-Origin-Embedder-Policy` | Bajo | No se añade, por decisión de la persona responsable (2026-11-21) |
| Marca de tiempo en el JS | Bajo | Falso positivo: números del bundle |
| Tipo de contenido inesperado (`/`, `/api` y rutas inventadas) | Bajo | Falso positivo: fuera de `/api/` son pantallas de la web |
| Avisos informativos (caché, aplicación moderna) | Informativo | Sin acción: describen el funcionamiento normal |

## Decisiones de riesgo

### SEG-032 (T073)

- **Quién y cuándo**: la persona responsable, el 2026-11-21.
- **Decisión**: contar los intentos por correo y cliente, con un tope global más alto, y avisar por correo a la cuenta
  después del quinto intento fallido seguido.
- **Valores aplicados**: login, 20 fallos por hora y correo y cliente, y 100 por hora y correo; recuperación, 3 por hora y
  correo y cliente, y 10 por hora y correo; un aviso por cuenta y día como máximo.
- **Riesgo residual**: quien reparta el ataque entre 5 o más direcciones aún puede agotar el tope global de login, y con 4 o
  más el de recuperación. La persona afectada recibe el aviso y conserva sus sesiones abiertas.
- **Condición de revisión**: si en la beta aparecen bloqueos repartidos o quejas por avisos, se revisan estos valores.

Ningún riesgo aceptado sin corregir. Solo la persona responsable puede aceptar un riesgo medio o bajo (FR-009), indicando quién, cuándo,
motivo, riesgo residual y condición para revisarlo.
