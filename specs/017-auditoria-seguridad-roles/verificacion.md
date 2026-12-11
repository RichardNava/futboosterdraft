# Verificación de seguridad

Generado por `pnpm seguridad`. Cada fila es un ataque que se repite contra el sistema.

**215 de 215 ataques bloqueados.**

| Ataque | Hallazgo | Resultado |
|---|---|---|
| seguir con el rol anterior tras un cambio | SEG-000 | Bloqueado |
| cambiarse el propio rol | SEG-000 | Bloqueado |
| dos administradores se quitan el rol a la vez | SEG-000 | Bloqueado |
| dar un rol a un invitado | SEG-000 | Bloqueado |
| nombrar administrador a una cuenta suspendida | SEG-000 | Bloqueado |
| seguir dentro tras ser suspendido | SEG-000 | Bloqueado |
| una contraseña incorrecta no revela que la cuenta está suspendida | SEG-000 | Bloqueado |
| suspenderse a uno mismo, a un administrador o a un invitado | SEG-000 | Bloqueado |
| repetir una entrega de fragmentos, también a la vez | SEG-000 | Bloqueado |
| reutilizar un idEntrega para otra cantidad u otra cuenta | SEG-000 | Bloqueado |
| entregar una cantidad no válida (10001) | SEG-000 | Bloqueado |
| entregar una cantidad no válida (0) | SEG-000 | Bloqueado |
| entregar una cantidad no válida (-5) | SEG-000 | Bloqueado |
| entregar una cantidad no válida (1.5) | SEG-000 | Bloqueado |
| entregar fragmentos a una cuenta sin el rol betatester | SEG-000 | Bloqueado |
| cerrar una partida en la que juega el propio administrador | SEG-000 | Bloqueado |
| cerrar dos veces una partida | SEG-000 | Bloqueado |
| cobrar premios de una partida cerrada | SEG-000 | Bloqueado |
| alterar o borrar el registro de administración | SEG-000 | Bloqueado |
| el registro conserva la acción sin el motivo de una cuenta eliminada | SEG-000 | Bloqueado |
| designar por consola un administrador cuando ya hay uno | SEG-000 | Bloqueado |
| ejecutar una orden de consola caducada | SEG-000 | Bloqueado |
| ver datos de juego en la lista de partidas del panel | SEG-000 | Bloqueado |
| cambiar un ajuste a un valor o una clave desconocidos | SEG-000 | Bloqueado |
| leer el resumen de una partida ajena en torneo | SEG-007 | Bloqueado |
| la sala de una partida abierta sigue visible para poder unirse | SEG-007 | Bloqueado |
| leer la sala de la partida de un invitado, que no admite a nadie más | SEG-007 | Bloqueado |
| usar cada ruta de partida y partido sin sesión | SEG-000 | Bloqueado |
| usar cada ruta de partida y partido con una cuenta ajena | SEG-000 | Bloqueado |
| marcar como leído el aviso de otra cuenta | SEG-000 | Bloqueado |
| abrir el canal en tiempo real de una partida ajena | SEG-000 | Bloqueado |
| usar la API interna de autenticación | SEG-004 | Bloqueado |
| leer el token de sesión en la respuesta de login y registro | SEG-025 | Bloqueado |
| guardar la dirección IP en la sesión | SEG-027 | Bloqueado |
| el registro no acepta un correo ya usado y no revela nada más | SEG-028 | Bloqueado |
| distinguir por la respuesta o el tiempo si un correo tiene cuenta al recuperar | SEG-029 | Bloqueado |
| distinguir por la respuesta si un correo tiene cuenta al entrar | SEG-029 | Bloqueado |
| eliminar una cuenta con pase premium | SEG-017 | Bloqueado |
| un invitado reclama el correo de una cuenta existente | SEG-000 | Bloqueado |
| leer de la base de datos el token de recuperación para cambiar la contraseña ajena | SEG-046 | Bloqueado |
| reutilizar un enlace de recuperación o usarlo caducado | SEG-000 | Bloqueado |
| descargar los datos de otra cuenta, sin sesión o como invitado | SEG-000 | Bloqueado |
| entrar en una cuenta con un token de sesión leído de una copia de la base de datos | SEG-000 | Bloqueado |
| registrarse sin aceptar los términos ni declarar la edad | SEG-000 | Bloqueado |
| seguir recibiendo avisos por correo después de darse de baja | SEG-000 | Bloqueado |
| desplegar nodemailer con una versión vulnerable | SEG-008 | Bloqueado |
| desplegar @fastify/static con una versión vulnerable | SEG-008 | Bloqueado |
| desplegar zod con una versión vulnerable | SEG-008 | Bloqueado |
| desplegar ws con una versión vulnerable | SEG-041 | Bloqueado |
| desplegar react-router con una versión vulnerable | SEG-042 | Bloqueado |
| usar cross-spawn con una versión vulnerable en desarrollo | SEG-043 | Bloqueado |
| incluir herramientas de pruebas en las dependencias de producción | SEG-009 | Bloqueado |
| usar undici con una versión vulnerable en desarrollo | SEG-031 | Bloqueado |
| usar @fastify/busboy con una versión vulnerable en desarrollo | SEG-031 | Bloqueado |
| usar vitest con una versión vulnerable en desarrollo | SEG-031 | Bloqueado |
| comprar en euros un cosmético, un pack y el pase sin pagar | SEG-002 | Bloqueado |
| la tienda indica que el pago en euros no está disponible | SEG-002 | Bloqueado |
| las compras con fragmentos siguen funcionando | SEG-002 | Bloqueado |
| lanzar 50 compras iguales a la vez | SEG-000 | Bloqueado |
| lanzar 50 compras distintas sin saldo para todas | SEG-000 | Bloqueado |
| reutilizar el idCompra de otra cuenta | SEG-000 | Bloqueado |
| manipular el precio o la moneda | SEG-000 | Bloqueado |
| la configuración correcta arranca | SEG-021 | Bloqueado |
| arrancar sin AUTH_SECRET | SEG-021 | Bloqueado |
| arrancar con AUTH_SECRET corto | SEG-021 | Bloqueado |
| arrancar con el AUTH_SECRET de ejemplo | SEG-021 | Bloqueado |
| arrancar sin PUBLIC_URL | SEG-021 | Bloqueado |
| arrancar con PUBLIC_URL sin HTTPS | SEG-021 | Bloqueado |
| arrancar sin DATABASE_URL | SEG-021 | Bloqueado |
| arrancar con la credencial de ejemplo | SEG-021 | Bloqueado |
| arrancar sin PROXIES_CONFIANZA | SEG-021 | Bloqueado |
| arrancar con PROXIES_CONFIANZA negativo | SEG-021 | Bloqueado |
| arrancar con PROXIES_CONFIANZA no entero | SEG-021 | Bloqueado |
| arrancar con METRICAS_TOKEN corto | SEG-021 | Bloqueado |
| arrancar con LIMITES_DESACTIVADOS | SEG-021 | Bloqueado |
| poner "<img src=x onerror=1>" como nombre de equipo en la partida y en el perfil | SEG-026 | Bloqueado |
| poner "<script>x</script>" como nombre de equipo en la partida y en el perfil | SEG-026 | Bloqueado |
| poner "ab\u0000cd" como nombre de equipo en la partida y en el perfil | SEG-026 | Bloqueado |
| poner "ab\u0007cd" como nombre de equipo en la partida y en el perfil | SEG-026 | Bloqueado |
| poner "ab‮cd" como nombre de equipo en la partida y en el perfil | SEG-026 | Bloqueado |
| poner "ab⁦cd" como nombre de equipo en la partida y en el perfil | SEG-026 | Bloqueado |
| registrarse con el apodo "<img src=x onerror=1>" | SEG-026 | Bloqueado |
| registrarse con el apodo "<script>x</script>" | SEG-026 | Bloqueado |
| registrarse con el apodo "ab\u0000cd" | SEG-026 | Bloqueado |
| registrarse con el apodo "ab\u0007cd" | SEG-026 | Bloqueado |
| registrarse con el apodo "ab‮cd" | SEG-026 | Bloqueado |
| registrarse con el apodo "ab⁦cd" | SEG-026 | Bloqueado |
| los nombres con acentos y emojis siguen siendo válidos | SEG-026 | Bloqueado |
| inyectar '%20OR%201=1-- en un identificador | SEG-000 | Bloqueado |
| inyectar 1;DROP%20TABLE%20usuarios en un identificador | SEG-000 | Bloqueado |
| inyectar %00 en un identificador | SEG-000 | Bloqueado |
| inyectar ..%2F..%2Fetc en un identificador | SEG-000 | Bloqueado |
| inyectar cabeceras de correo al registrarse o recuperar | SEG-000 | Bloqueado |
| falsificar Host para que el enlace de recuperación apunte a otra web | SEG-000 | Bloqueado |
| llenar la base de datos con claves desde rutas inexistentes y sin sesión | SEG-001 | Bloqueado |
| enviar una clave de más de 128 caracteres con sesión | SEG-001 | Bloqueado |
| las filas de más de 7 días se purgan | SEG-001 | Bloqueado |
| repetir sin sesión la clave de un login ajeno | SEG-005 | Bloqueado |
| repetir desde otra cuenta o sin sesión la clave de una acción ajena | SEG-005 | Bloqueado |
| la misma cuenta y clave sí recibe su respuesta guardada | SEG-005 | Bloqueado |
| gastar por adelantado la clave con una petición sin sesión | SEG-020 | Bloqueado |
| un error 4xx no consume la clave | SEG-020 | Bloqueado |
| un mensaje mal formado o de otro participante gasta el requestId | SEG-020 | Bloqueado |
| elegir una carta del sobre de otro participante | SEG-000 | Bloqueado |
| elegir una carta inexistente | SEG-000 | Bloqueado |
| elegir con una ronda o un turno falsos | SEG-000 | Bloqueado |
| elegir dos veces en el mismo turno | SEG-000 | Bloqueado |
| ver en los mensajes qué ha elegido otro participante | SEG-000 | Bloqueado |
| probar 100 contraseñas cambiando la cookie y X-Forwarded-For | SEG-003 | Bloqueado |
| repartir 105 fallos contra una cuenta entre muchas direcciones | SEG-003 | Bloqueado |
| el bloqueo por fallos responde igual exista o no la cuenta | SEG-003 | Bloqueado |
| bloquear una cuenta ajena no impide recuperarla | SEG-003 | Bloqueado |
| agotar los fallos de login de una cuenta desde un solo cliente | SEG-032 | Bloqueado |
| impedir entrar a otra persona con 25 fallos desde otras direcciones | SEG-032 | Bloqueado |
| gastar desde un cliente los enlaces de recuperación de otra persona | SEG-032 | Bloqueado |
| probar 5 contraseñas seguidas sin que la persona se entere | SEG-032 | Bloqueado |
| inundar de avisos el correo de otra persona | SEG-032 | Bloqueado |
| descubrir por el aviso si un correo tiene cuenta | SEG-032 | Bloqueado |
| un acierto reinicia los fallos seguidos y no se avisa | SEG-032 | Bloqueado |
| hacer crecer el limitador rotando direcciones | SEG-022 | Bloqueado |
| saturar la API con cookies inventadas o sin cookie | SEG-013 | Bloqueado |
| superar el cupo de una sesión real | SEG-013 | Bloqueado |
| agotar la recuperación de otro cliente detrás del proxy | SEG-014 | Bloqueado |
| falsificar la primera dirección de X-Forwarded-For | SEG-014 | Bloqueado |
| rotar direcciones IPv6 dentro de un mismo /64 | SEG-014 | Bloqueado |
| pedir muchos enlaces para un mismo correo desde varias direcciones | SEG-014 | Bloqueado |
| crear cuentas en bucle desde el mismo cliente | SEG-015 | Bloqueado |
| crear invitados en bucle desde el mismo cliente | SEG-015 | Bloqueado |
| un invitado agota la memoria con pings sin leer las respuestas | SEG-041 | Bloqueado |
| un invitado crea más de 3 partidas | SEG-016 | Bloqueado |
| una cuenta lanza 15 creaciones simultáneas | SEG-016 | Bloqueado |
| colgar el servidor con más creaciones simultáneas que conexiones a la base de datos | SEG-016 | Bloqueado |
| unirse a otra partida con el tope alcanzado, y la plaza se libera al abandonar | SEG-016 | Bloqueado |
| la matriz tiene las 25 celdas «no» de FR-041 | SEG-000 | Bloqueado |
| 'invitado' intenta 'coleccion_tienda_perfil' | SEG-000 | Bloqueado |
| 'invitado' intenta 'entrar_panel' | SEG-000 | Bloqueado |
| 'jugador' intenta 'entrar_panel' | SEG-000 | Bloqueado |
| 'betatester' intenta 'entrar_panel' | SEG-000 | Bloqueado |
| 'invitado' intenta 'cerrar_partida' | SEG-000 | Bloqueado |
| 'jugador' intenta 'cerrar_partida' | SEG-000 | Bloqueado |
| 'betatester' intenta 'cerrar_partida' | SEG-000 | Bloqueado |
| 'invitado' intenta 'suspender_cuentas' | SEG-000 | Bloqueado |
| 'jugador' intenta 'suspender_cuentas' | SEG-000 | Bloqueado |
| 'betatester' intenta 'suspender_cuentas' | SEG-000 | Bloqueado |
| 'invitado' intenta 'cambiar_ajustes' | SEG-000 | Bloqueado |
| 'jugador' intenta 'cambiar_ajustes' | SEG-000 | Bloqueado |
| 'betatester' intenta 'cambiar_ajustes' | SEG-000 | Bloqueado |
| 'invitado' intenta 'premium_cortesia' | SEG-000 | Bloqueado |
| 'jugador' intenta 'premium_cortesia' | SEG-000 | Bloqueado |
| 'betatester' intenta 'premium_cortesia' | SEG-000 | Bloqueado |
| 'invitado' intenta 'entregar_fragmentos' | SEG-000 | Bloqueado |
| 'jugador' intenta 'entregar_fragmentos' | SEG-000 | Bloqueado |
| 'betatester' intenta 'entregar_fragmentos' | SEG-000 | Bloqueado |
| 'invitado' intenta 'asignar_roles' | SEG-000 | Bloqueado |
| 'jugador' intenta 'asignar_roles' | SEG-000 | Bloqueado |
| 'betatester' intenta 'asignar_roles' | SEG-000 | Bloqueado |
| 'invitado' intenta 'consultar_registro' | SEG-000 | Bloqueado |
| 'jugador' intenta 'consultar_registro' | SEG-000 | Bloqueado |
| 'betatester' intenta 'consultar_registro' | SEG-000 | Bloqueado |
| llamar a la API de administración sin sesión | SEG-000 | Bloqueado |
| asignarse un rol al registrarse | SEG-000 | Bloqueado |
| la última cuenta administradora se elimina y deja el juego sin administradores | SEG-033 | Bloqueado |
| dos administradores eliminan su cuenta a la vez | SEG-033 | Bloqueado |
| cerrar una partida sin que el cierre quede en el registro | SEG-034 | Bloqueado |
| una orden de consola retirada se ejecuta igualmente | SEG-035 | Bloqueado |
| ocultar qué acción de administración se intentó | SEG-036 | Bloqueado |
| repetir una entrega devuelve un saldo distinto del original | SEG-037 | Bloqueado |
| el texto escrito por una cuenta sigue en el registro después de eliminarla | SEG-038 | Bloqueado |
| los datos de las cuentas del panel quedan en la caché del navegador | SEG-039 | Bloqueado |
| pedir una carta con un id fuera de rango para tirar la consulta | SEG-040 | Bloqueado |
| inyectar SQL en el motivo y en los filtros del panel | SEG-000 | Bloqueado |
| acumular cambios de táctica en un partido 2D en pausa hasta bloquear el servidor | SEG-044 | Bloqueado |
| enviar decisiones mal formadas para provocar errores internos | SEG-045 | Bloqueado |
| cambiar o borrar la marca del cierre del motor 9.0.0 desde el panel o la consola | SEG-000 | Bloqueado |
| dos arranques a la vez devuelven el cobro del nivel de rareza dos veces | SEG-000 | Bloqueado |
| abrir o seguir un partido de una partida cerrada por el cierre del motor para jugarlo o cobrar premios | SEG-000 | Bloqueado |
| los buscadores pueden leer la portada y sus recursos | SEG-023 | Bloqueado |
| un buscador rastrea /api/ | SEG-023 | Bloqueado |
| un buscador rastrea /api/partidas | SEG-023 | Bloqueado |
| un buscador rastrea /ws | SEG-023 | Bloqueado |
| un buscador rastrea /metrics | SEG-023 | Bloqueado |
| un buscador rastrea /healthz | SEG-023 | Bloqueado |
| un buscador rastrea /admin | SEG-023 | Bloqueado |
| un buscador rastrea /partidas/x/draft | SEG-023 | Bloqueado |
| un buscador rastrea /?restablecer=x | SEG-023 | Bloqueado |
| un buscador rastrea /ruta-futura | SEG-023 | Bloqueado |
| seguir conectado tras cerrar sesión | SEG-006 | Bloqueado |
| seguir conectado tras restablecer la contraseña | SEG-006 | Bloqueado |
| seguir conectado con la sesión caducada | SEG-006 | Bloqueado |
| seguir conectado tras eliminar la cuenta | SEG-006 | Bloqueado |
| seguir conectado con la sesión retirada desde otro proceso | SEG-006 | Bloqueado |
| la revisión no cierra una sesión vigente | SEG-006 | Bloqueado |
| volver a unirse a una sala tras ser expulsado | SEG-000 | Bloqueado |
| expulsar a otro sin ser el anfitrión | SEG-000 | Bloqueado |
| unirse a una sala por encima del cupo de partidas de la cuenta | SEG-000 | Bloqueado |
| apostar sin saldo suficiente | SEG-000 | Bloqueado |
| unirse a una sala con apuesta sin aceptarla o con otro importe | SEG-000 | Bloqueado |
| cobrar dos veces la recompensa o el bote de un torneo | SEG-000 | Bloqueado |
| crear una Ruleta sin el modo o apostar sin pase (ronda 4); el dorso con fragmentos cobra su precio (ronda 7) | SEG-000 | Bloqueado |
| cambiar la sala sin ser el anfitrión (ronda 4) | SEG-000 | Bloqueado |
| elegir en la Ruleta una carta no ofrecida o un hueco que no le corresponde | SEG-000 | Bloqueado |
| ver la copia ajena del torneo independiente o la tabla de copias sin participar | SEG-000 | Bloqueado |
| consultar la lista pública en bucle por encima del límite | SEG-000 | Bloqueado |
| pedir / sin las protecciones del navegador | SEG-011 | Bloqueado |
| pedir /api/catalogo/formaciones sin las protecciones del navegador | SEG-011 | Bloqueado |
| pedir /api/no-existe sin las protecciones del navegador | SEG-011 | Bloqueado |
| pedir /healthz sin las protecciones del navegador | SEG-011 | Bloqueado |
| cambiar datos desde otro sitio con la sesión de la víctima | SEG-019 | Bloqueado |
| leer las métricas sin token o con uno incorrecto | SEG-010 | Bloqueado |
| deducir el estado de la base de datos por /healthz | SEG-024 | Bloqueado |
| pedir rutas inexistentes y reflejar datos de la petición | SEG-023 | Bloqueado |
| usar las rutas de desarrollo en producción | SEG-023 | Bloqueado |
| dejar tokens, contraseñas, cookies o query strings en los registros | SEG-012 | Bloqueado |
| guardar la dirección IP en el registro de peticiones | SEG-027 | Bloqueado |
| dejar el correo del destinatario en el registro de un error SMTP | SEG-018 | Bloqueado |
