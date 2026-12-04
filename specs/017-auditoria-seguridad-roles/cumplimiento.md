# Lista de seguridad y cumplimiento

**Spec**: [017-auditoria-seguridad-roles](spec.md) (FR-054 a FR-058) | **Fecha**: 2026-12-03 | **Revisado contra**: `main`
después de la tercera pasada

Richard pidió revisar el proyecto contra esta lista antes de cerrar la spec, implementar lo que faltara y dejar
documentado lo que no se hace, con el motivo y el requisito para hacerlo.

**Resultado**: de los 46 puntos, 23 ya se cumplían, 6 se han implementado ahora, 9 están hechos en la parte que depende
del código, 6 no aplican y 2 quedan pendientes. Todo lo que falta tiene su motivo y su requisito en
[Pendiente](#pendiente-motivo-y-requisito). Las pruebas que lo demuestran están en `apps/server/tests/seguridad/` (`pnpm seguridad`)
y en `apps/web/tests/e2e/cumplimiento.spec.ts`.

| Estado | Significado |
|---|---|
| Cumple | Ya estaba hecho; se indica la prueba o el control |
| Implementado | Hecho en esta revisión |
| Parcial | Hecho lo que depende del código; el resto, pendiente |
| No aplica | El juego no tiene lo que el punto regula; se indica cuándo pasaría a aplicar |
| Pendiente | No se hace ahora; se indica el motivo y el requisito |

## Seguridad

| # | Punto | Estado | Cómo se cumple o qué falta |
|---|---|---|---|
| 1 | Ocultar API keys | Cumple | La web no recibe ninguna clave: no hay variables `VITE_*` con secretos ni servicios de terceros. Los secretos del servidor van en variables de entorno, que se validan al arrancar sin mostrarse (SEG-021) |
| 2 | Eliminar secretos de Git | Cumple | `gitleaks` sobre los 166 commits: sin secretos. Las únicas coincidencias eran hashes del índice de graphify y el secreto inventado de los tests, que quedan en `.gitleaks.toml`. `.env` está en `.gitignore` y solo se versiona `.env.example` |
| 3 | Key pública para DB | No aplica | El navegador nunca habla con la base de datos: todo pasa por la API. Pasaría a aplicar con un servicio tipo Supabase. Se añade a `docs/despliegue.md` usar un usuario de PostgreSQL sin privilegios de superusuario |
| 4 | Row-Level Security | No aplica | La autorización está en la API y se prueba ruta a ruta: las 26 rutas con recurso ajeno, la matriz de FR-041 e `inventario.json`. RLS protege bases de datos expuestas al cliente, y esta no lo está. El registro de administración, además, tiene un *trigger* que impide editarlo |
| 5 | Encriptar datos sensibles | Parcial | Contraseñas con hash (scrypt). **SEG-046, corregido**: los tokens de recuperación se guardaban en claro y ahora se guardan con hash. Los tokens de sesión están en claro, pero solo valen firmados con `AUTH_SECRET`, que no está en la base de datos: una copia no permite entrar (`SEG-000`). **Pendiente**: cifrar el disco y las copias, que es del despliegue |
| 6 | Forzar la autenticación | Cumple | Toda ruta no pública exige sesión: 401 sin ella, comprobado en el inventario y en `autorizacion.test.ts` |
| 7 | Restringir el acceso a registros | Cumple | Nadie lee ni modifica partidas, equipos, colecciones ni compras ajenas (área 4 del informe). El registro de administración solo lo ven los administradores (FR-041) |
| 8 | Bloquear manipulación de campos | Cumple | Esquemas Zod en cada entrada. Ni el rol, ni la suspensión, ni el precio, ni la versión de los términos se pueden enviar desde el cliente (`permisos.test.ts`, `economia.test.ts`, `cumplimiento.test.ts`) |
| 9 | Proteger session cookies | Cumple | `HttpOnly`, `Secure`, `SameSite=Lax` y prefijo `__Secure-` en producción. La sesión se revoca al cerrar sesión, al restablecer la contraseña, al suspender la cuenta y al borrarla (SEG-006) |
| 10 | Hashear contraseñas | Cumple | scrypt (Better Auth); el texto exportado de la cuenta no contiene el hash (`cumplimiento.test.ts`) |
| 11 | Rate limiting | Cumple | Por IP, usuario, correo y conexión (`contracts/seguridad.md`). Tope de partidas (SEG-016) y de decisiones por partido (SEG-044) |
| 12 | Protección contra bots | Parcial | Límites de registro (5 por hora e IP), de invitados (20 por hora e IP) y de partidas. **Pendiente**: un CAPTCHA (ver abajo) |
| 13 | Parametrizar queries | Cumple | Todo con Drizzle; no hay `sql.raw` ni consultas concatenadas. Las alertas de inyección de ZAP son falsos positivos comprobados |
| 14 | Validar inputs | Cumple | Zod en HTTP y WebSocket; la forma de las decisiones del partido, desde SEG-045 |
| 15 | Sanitizar contenido | Cumple | React escapa todo el texto, no hay `dangerouslySetInnerHTML` y los nombres rechazan HTML y caracteres de control (SEG-026). Los textos legales se pintan como texto, sin HTML |
| 16 | Restringir archivos | No aplica | No se suben archivos. Solo se sirve la carpeta de la web compilada |
| 17 | Devolver datos necesarios | Cumple | Ninguna ruta de juego devuelve el correo de otra cuenta. Ni el token va en el cuerpo (SEG-025), ni hay alineación rival antes del partido (FR-024), ni detalles en `/healthz` (SEG-024). La exportación excluye contraseña, tokens y administradores |
| 18 | Security headers | Cumple | CSP, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP, CORP y HSTS en producción (SEG-011). Sin COEP, por decisión de Richard |
| 19 | Forzar HTTPS | Cumple | En producción, `PUBLIC_URL` debe ser `https://` o no arranca, y se envía HSTS. La redirección 301 la hace el proxy: se documenta en `docs/despliegue.md` |
| 20 | Escanear dependencias | Cumple | `pnpm audit --prod --audit-level=high` en el CI (T107); sin avisos altos ni críticos |

## Cumplimiento

| # | Punto | Estado | Cómo se cumple o qué falta |
|---|---|---|---|
| 1 | SSL, redirección 301, URLs internas y Search Console | Parcial | Las URLs internas son relativas o usan `PUBLIC_URL` (`https://` obligatorio). El certificado, el 301 y Search Console son del despliegue: **pendiente** en INI-10, con instrucciones en `docs/despliegue.md` |
| 2 | Política de privacidad | Parcial | Borrador en `docs/legal/privacidad.md` y página `/privacidad`. **Pendiente** de los datos del responsable, los proveedores, los plazos y la revisión legal |
| 3 | Términos y condiciones | Parcial | Borrador en `docs/legal/terminos.md` y página `/terminos`. **Pendiente** de datos y revisión legal |
| 4 | Banner de cookies | No aplica | Solo hay una cookie de sesión y preferencias de la interfaz en el navegador, ambas imprescindibles: no necesitan consentimiento. Se explica en la política de privacidad. Pasaría a aplicar con analítica, publicidad o contenido de terceros |
| 5 | Enlace de baja en los correos | Implementado | Los avisos de partidas se desactivan en el perfil (`PUT /api/cuenta/avisos-correo`), y cada correo lo indica con el enlace. Los de seguridad no se desactivan (FR-056) |
| 6 | Retención de datos | Pendiente | Ver abajo |
| 7 | Texto alternativo en las imágenes | Cumple | Todas las `<img>` llevan `alt`: descriptivo, o vacío si es decorativa. Los recorridos de accesibilidad están en `tests/e2e/diseno/` |
| 8 | Navegación con teclado | Cumple | `tests/e2e/diseno/teclado.spec.ts` y el resto de recorridos de la spec 004 |
| 9 | Licencias de imágenes, fuentes y código | Parcial | Código: 133 dependencias de producción, todas permisivas (MIT, ISC, BSD, Apache-2.0 y BlueOak), sin GPL. Fuentes: Barlow, con su licencia OFL. **Pendiente**: los derechos de imagen y de nombre de los jugadores reales (ya previsto como plan B, `identidad_cartas`) y las condiciones de uso de la herramienta de IA con que se generaron las ilustraciones |
| 10 | Disclaimer de material generado por IA | Implementado | En el pie de la portada, en los términos y en el aviso legal: retratos de las cartas, fondos e ilustraciones (confirmado por Richard) |
| 11 | Descargar y borrar los datos | Implementado | Descargar: «Descargar mis datos» en el perfil (`GET /api/cuenta/datos`, FR-055). Borrar ya existía (`DELETE /api/cuenta`) |
| 12 | Casilla sin marcar para aceptar los términos | Implementado | En el registro, obligatoria y sin marcar; el servidor rechaza el registro sin ella (FR-058) |
| 13 | Política de reembolso | Parcial | Borrador en `docs/legal/reembolsos.md` y página `/reembolsos`. **Pendiente** de la pasarela de pago (INI-12) y de revisión legal |
| 14 | Cancelar tan fácil como suscribirse | No aplica | No hay suscripciones: el pase premium es un pago único de 30 días. Borrar la cuenta es un botón en el perfil. Pasaría a aplicar si INI-12 añade suscripciones |
| 15 | No pedir datos innecesarios | Cumple | El registro pide correo, contraseña y apodo; el invitado, nada. No se guarda la IP (SEG-027) |
| 16 | Permiso de los padres para menores | Implementado | Edad mínima de 14 años, declarada en la casilla del registro (FR-057, decisión de Richard). Por debajo no se permite registrarse, así que no hace falta el permiso de los padres |
| 17 | Registrar quién aceptó los términos y cuándo | Parcial | Cada cuenta nueva guarda la versión y la fecha (`terminos_version`, `terminos_aceptados_en`). **Pendiente**: pedirla de nuevo a las cuentas anteriores y al cambiar la versión (ver abajo) |
| 18 | Cumplir las licencias open source | Implementado | La compilación de la web genera `/licencias.txt` con el aviso de copyright y la licencia de cada dependencia, y la imagen del servidor conserva las licencias de `node_modules` |
| 19 | Permiso aparte para marketing | Cumple | No se envía marketing. Si algún día se envía, hará falta una casilla aparte y sin marcar |
| 20 | No presumir SOC2 | Cumple | El proyecto no menciona SOC2, ISO 27001 ni certificaciones |
| 21 | No entrenar IA con datos de usuarios | Cumple | Los NPC usan reglas, no modelos entrenados, y ningún dato sale a un servicio de IA. La política de privacidad lo dice |
| 22 | Avisar de la renovación automática | Cumple | Nada se renueva solo. Los términos lo dicen. Revisarlo en INI-12 |
| 23 | Auditar SDK, analítica y rastreo | Cumple | No hay SDK de terceros, analítica ni rastreo. La CSP (`script-src 'self'`, `connect-src 'self'`) impide cargarlos sin cambiar el servidor |
| 24 | Bloquear rastreadores hasta que acepten | No aplica | No hay rastreadores (punto 23) |
| 25 | Publicar qué proveedores procesan datos | Pendiente | Ver abajo |
| 26 | Datos de contacto de la empresa | Parcial | Titular (persona física), NIF, dirección y correo de contacto en el aviso legal, la privacidad y los términos (datos de Richard, 2026-12-03). **Pendiente**: se publican con los textos, tras la revisión legal |

## Pendiente: motivo y requisito

| Punto | Motivo | Requisito para hacerlo | Dónde |
|---|---|---|---|
| Revisión legal y publicación de los textos (cumplimiento 2, 3, 13 y 26) | Son borradores de un agente, no textos aprobados. Quedan sin rellenar los proveedores, los plazos, los criterios de reembolso, la responsabilidad y la ley aplicable | Revisión por un abogado. Después, `TEXTOS_LEGALES_PUBLICADOS = true` y `VERSION_TERMINOS` con la fecha de la versión (`docs/legal/README.md`) | INI-10 |
| Proveedores que tratan datos (cumplimiento 25) | Aún no se ha elegido alojamiento, correo ni pasarela de pago | Elegirlos en INI-10 e INI-12 y añadirlos a la política de privacidad, con su país y su contrato de encargo | INI-10, INI-12 |
| Retención de datos (cumplimiento 6) | Fijar plazos es una decisión de negocio y legal. Hoy los datos se guardan hasta borrar la cuenta, y las cuentas de invitado no caducan nunca | Plazos para invitados inactivos, avisos, compras (obligación fiscal) y registro de administración. Después, una tarea periódica que los borre, con su prueba | Richard, INI-10 |
| Volver a aceptar los términos (cumplimiento 17) | No tiene sentido mientras los textos sean borradores | Al publicarlos: pedir la aceptación a las cuentas sin versión o con una anterior antes de seguir jugando, y guardarla | INI-10 |
| CAPTCHA (seguridad 12) | Todos los servicios son de terceros: cambian la CSP, añaden un encargado del tratamiento y, algunos, cookies que necesitan consentimiento | Elegir el proveedor (por ejemplo, uno europeo sin cookies) y aplicarlo al registro y a la recuperación si los límites no bastan en la beta | Richard, INI-10 |
| Certificado, 301 y Search Console (cumplimiento 1) | Dependen del dominio y del alojamiento | Desplegar con un proxy HTTPS que redirija con 301 y dar de alta la propiedad `https://` | INI-10 |
| Derechos de imagen e IA (cumplimiento 9) | Es una cuestión legal sobre jugadores reales y la herramienta de IA usada | Revisión legal; si no se pueden usar los nombres reales, activar `identidad_cartas alternativa` | Richard, INI-10 |
| Cifrar el disco y las copias (seguridad 5) | Depende del alojamiento, que aún no se ha elegido | Disco cifrado en la base de datos y copias cifradas, guardadas sin `AUTH_SECRET` (`docs/despliegue.md`) | INI-10 |

## Repaso sobre la spec 019 (2026-12-04)

Superficie nueva: lista pública, unirse, salir, expulsar, apuestas, recompensas, Modo Ruleta y copias de la modalidad
independiente. Los ataques están en `apps/server/tests/seguridad/spec019.test.ts` y en
[verificacion.md](verificacion.md) (213 de 213 bloqueados).

| Superficie | Control | Ataque |
|---|---|---|
| `GET /api/partidas/publicas` | Sesión (también invitados), límite propio por usuario (10 de ráfaga, 1/s) → 429; sin consultas a la base de datos salvo las expulsiones del usuario | Consultar la lista en bucle |
| `POST /unirse` | Actor serializado (última plaza), cupo de partidas, expulsiones, apuesta aceptada por su importe y retenida en la transacción del alta; límite propio | Volver tras ser expulsado, por encima del cupo, sin aceptar la apuesta |
| `POST /salir`, `POST /expulsar` | Solo anfitrión para expulsar, solo en la sala, nunca a sí mismo ni a un NPC; devolución de la apuesta en la misma transacción; límites propios | Expulsar sin ser anfitrión |
| Apuestas | Apagadas por defecto (`ajuste apuestas`); retención con el saldo bloqueado y cargo condicional (nunca saldo negativo); índices únicos por participante (retenida, devuelta) y por cuenta y partida (bote) | Apostar sin saldo, cobrar el bote dos veces |
| Recompensas | Una fila por partida y cuenta en `recompensas_torneo` con el saldo bloqueado; tope diario y rival repetido calculados dentro de la transacción | Cobrar dos veces la recompensa |
| Ruleta | El servidor calcula ruleta, tiradas y ofertas; valida carta ofrecida, hueco y ronda; índice único de carta por partida | Elegir una carta no ofrecida o un hueco que no le corresponde |
| Copias | `GET /copias` solo para participantes de la madre y con el id solo de la copia propia; las rutas de cada copia exigen participar en ella | Ver la copia ajena o la tabla sin participar |

Pendiente que depende de una decisión: FR-024 pide **correo confirmado** para contar como rival humano, pero el juego
aún no confirma correos; hasta que lo haga, cuenta cualquier cuenta registrada (marcado con `shortcut:` en
`apps/server/src/actores/recompensas.ts`). Las demás medidas contra cuentas múltiples (rival repetido degradado a NPC
avanzado y tope diario de 300) sí se aplican.
