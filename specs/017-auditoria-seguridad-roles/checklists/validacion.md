# Validación de la spec 017

## Línea base antes de corregir (T001, 2026-11-21)

| Comprobación | Resultado |
|---|---|
| `pnpm lint` | Correcto |
| `pnpm typecheck` | Correcto |
| `pnpm test` | Correcto: 1.431 pruebas en 144 ficheros |
| `pnpm test:integration` | Correcto: 268 pruebas en 48 ficheros |
| `pnpm test:equivalence` | Correcto: 275 pruebas en 5 ficheros |
| `pnpm e2e` | **1 fallo y 124 correctas** |

### Fallo de partida en los e2e

`apps/web/tests/e2e/draft-varios.spec.ts:16` («Esperando a: B» y el turno se resuelve al elegir B) es **intermitente**.
Falló en la ejecución completa y en 1 de 3 repeticiones aisladas, con el mismo error: no aparece el aviso «Esperando a:».

La ejecución completa arrancó su servidor antes de los cambios de esta spec en `apps/server/src`, así que el fallo no
procede de ellos. Hay que resolverlo antes de T108, porque SC-011 exige los recorridos en verde.

## Segunda ronda: correcciones (T030, T074, 2026-11-21)

| Comprobación | Resultado |
|---|---|
| `pnpm lint` y `pnpm typecheck` | Correcto |
| `pnpm test` | Correcto: 1.439 pruebas |
| `pnpm test:integration` | Correcto: 277 pruebas, con SEG-032 |
| `pnpm test:equivalence` | Correcto: 275 pruebas |
| `pnpm seguridad` | Correcto: 128 de 128 ataques bloqueados, con SEG-032 |
| `pnpm audit --audit-level=high` | Sin altos ni críticos |
| Imagen de producción | Se construye y no contiene herramientas de pruebas |
| CSP contra la imagen, con HTTPS local | Correcto: sin violaciones, con un control que confirma que se detectan |
| `pnpm e2e` | **124 correctas, 1 fallo y 1 omitida** (la de CSP, que necesita `E2E_BASE_URL`) |

## Tercera ronda: roles, panel y auditoría repetida (T108 y T109, 2026-11-22)

| Comprobación | Resultado |
|---|---|
| `pnpm lint` y `pnpm typecheck` | Correcto |
| `pnpm test` | Correcto: 1.486 pruebas en 147 ficheros |
| `pnpm test:integration` | Correcto: 277 pruebas en 50 ficheros, con vitest 4.1.12 |
| `pnpm test:equivalence` | Correcto: 275 pruebas en 5 ficheros (SC-012) |
| `pnpm seguridad` | Correcto: 190 de 190 ataques bloqueados (SC-003, SC-004) |
| `pnpm audit --audit-level=high` | Sin altos ni críticos: 10 moderados y 5 bajos (SC-011) |
| `pnpm audit --prod --audit-level=high` | Sin altos ni críticos: 4 moderados y 4 bajos |
| Instalación limpia | `pnpm install --frozen-lockfile` deja vitest 4.1.12 en `apps/server` |
| ZAP contra la imagen final | `FAIL: 0`, sin errores 500. Alertas en `auditoria.md` (FR-006) |
| `pnpm e2e` completo | Correcto: 127 correctas y 1 omitida (la de CSP), con una base de datos desechable |
| CSP con el navegador contra la imagen final | Correcto: 2 de 2, con las pantallas principales y las cuatro pestañas del panel |

### Escenarios del quickstart (T109)

Los escenarios C a F se ejecutaron contra la imagen final, detrás de HTTPS y con una base de datos desechable. Las acciones de D
y E se hicieron por la API y la consola reales, y su recorrido por el navegador lo cubre `admin.spec.ts` en la suite e2e.

| Escenario | Resultado |
|---|---|
| A. Informe e inventario | Correcto: 16 áreas, 40 hallazgos cerrados, inventario igual a las rutas reales (SC-001, SC-002) |
| B. Ataques | Correcto: 190 de 190 (SC-003, SC-005, SC-006) |
| C. Producción | Correcto: salud mínima, `/metrics` y `/api/dev` con 404, secreto corto rechazado sin mostrarlo, euros cerrados |
| D. Roles y panel | Correcto (SC-004, SC-009). SC-008, cronometrado en T110 (ver abajo) |
| E. Suspensión y cierre | Correcto: conexión cortada en 1,9 s (SC-007) |
| F. robots.txt | Correcto contra la imagen; reglas validadas por `robots.test.ts` (SC-010) |
| G. Escaneo externo | Correcto |
| H. Calidad | Correcto (SC-011, SC-012) |

### Cronometraje y aprobación (T110, 2026-12-01)

Richard hizo las dos tareas a mano en el panel, desde la portada y con la sesión iniciada, con `main` (`e9d4794`), la web de
desarrollo y una base de datos desechable. Las dos acciones constan en el registro del panel.

| Tarea | Tiempo | Límite (SC-008) |
|---|---|---|
| Cambiar el ajuste «Acceso a los niveles de rareza» | 13,28 s | 60 s |
| Conceder premium de cortesía | 11,01 s | 60 s |

SC-008 se cumple y **Richard aprueba el informe** (2026-12-01). La aprobación cubre la 017 antes de integrar la 018: repetir la
revisión sobre lo integrado por INI-16 sigue pendiente.

### Pruebas intermitentes

- `apps/web/tests/e2e/draft-varios.spec.ts:16`: **era un fallo real de la web, corregido**. Al confirmar, el botón desaparecía
  y su ayuda seguía tapando «Esperando a…», también para los lectores de pantalla. Pasa 23 de 23 repeticiones.
- `apps/web/tests/e2e/diseno/teclado.spec.ts:33`: **era un fallo real de accesibilidad, corregido**. Durante la apertura del
  sobre, el Tab entraba en botones de cartas decorativas ocultas al lector de pantalla. Pasa 8 de 8 repeticiones.
- `apps/web/tests/e2e/identidad.spec.ts:57`: **corregida la prueba**. Solo admitía la primera equipación, y de visitante se
  juega con la segunda si la primera choca.
- `apps/server/tests/integration/gestion-equipo.test.ts` («antes de la prórroga»): **sin cambios**. Busca un empate con semillas
  aleatorias en 20 intentos, así que aún puede fallar por azar. Pasó en las 5 ejecuciones completas de esta ronda.

## Cuarta ronda: tercera pasada sobre lo integrado por la 018 (T117 y T118, 2026-12-02)

En `main` después del merge de la 018 (`29603cd`), con las correcciones de SEG-044 y SEG-045.

| Comprobación | Resultado |
|---|---|
| `pnpm lint` y `pnpm typecheck` | Correcto |
| `pnpm test` | Correcto: 1.472 pruebas en 153 ficheros |
| `pnpm test:integration` | Correcto: 283 pruebas en 51 ficheros, con el inventario (la 018 no añade rutas ni mensajes) |
| `pnpm test:equivalence` | Correcto: 134 pruebas en 3 ficheros (la 018 retiró las equivalencias de motores anteriores) |
| `pnpm seguridad` | Correcto: 199 de 199 ataques bloqueados, con SEG-044, SEG-045 y tres `SEG-000` nuevos |
| `pnpm audit --audit-level=high` | Sin altos ni críticos: 12 moderados y 5 bajos |
| `pnpm audit --prod --audit-level=high` | Sin altos ni críticos: 4 moderados y 4 bajos |
| Imagen de producción | Se construye; el cierre del motor 9.0.0 corre antes de aceptar tráfico |

### Escenarios del quickstart contra la imagen final

Con HTTPS local (Caddy), PostgreSQL desechable y cuentas inventadas. Las acciones se hicieron por la API y la consola reales.

| Escenario | Resultado |
|---|---|
| C. Producción | Correcto: salud mínima, `/metrics` y `/api/dev` con 404, `AUTH_SECRET` corto rechazado sin mostrarlo, euros cerrados |
| D. Roles y panel | Correcto: designación por consola, ajuste, betatester, 1.000 fragmentos una sola vez, 10.001 y quitarse el rol rechazados, registro con 5 entradas, otra cuenta con `403` |
| E. Suspensión y cierre | Correcto: conexión cortada en 1,2 s (código 4401), login con `403 CUENTA_SUSPENDIDA`, la partida sigue en draft, cierre con aviso sin motivo ni premios |
| F. robots.txt | Correcto: `text/plain`, solo la portada y sus recursos permitidos (`Allow: /$`), todo lo demás con `Disallow: /` |
| G. Escaneo externo | Correcto: ZAP sin fallos ni errores 500. Alertas en `auditoria.md` |

### Suite e2e completa (T118)

Con un PostgreSQL desechable, migrado y con el catálogo cargado: **126 correctas, 1 fallo y 2 omitidas** (18,5 min).

- `apps/web/tests/e2e/diseno/menu.spec.ts:60` (logo oficial en el menú): **intermitente, sin relación con esta pasada**, que
  solo cambia el servidor. El diálogo «Menú» no apareció en 15 s tras el clic. Aislada, pasa 3 de 3 repeticiones con la misma
  base de datos. La repetición borró los artefactos del fallo, así que la causa queda sin confirmar.

## Quinta ronda: lista de seguridad y cumplimiento (T127, 2026-12-03)

Con SEG-046, la migración 0019, las rutas de la cuenta, la casilla del registro, los textos legales y `licencias.txt`.

| Comprobación | Resultado |
|---|---|
| `pnpm lint` y `pnpm typecheck` | Correcto |
| `pnpm test` | Correcto: 1.475 pruebas, con las del intérprete de los textos legales |
| `pnpm test:integration` | Correcto: 283 pruebas en 51 ficheros, con el inventario (87 rutas HTTP) y la migración 0019 |
| `pnpm seguridad` | Correcto: 204 de 204 ataques bloqueados, con SEG-046 y cinco `SEG-000` nuevos |
| `gitleaks` sobre el historial | Sin secretos en 166 commits, con `.gitleaks.toml` |
| Imagen de producción | Se construye y sirve `/licencias.txt` (133 paquetes y las fuentes). Los borradores legales no llegan al bundle de producción |
| `pnpm e2e` completo | **127 correctas, 3 fallos y 2 omitidas** (21 min, PostgreSQL desechable) |

De los 3 fallos de la e2e completa:

- `diseno/ronda4.spec.ts:16` (la portada sin desplazarse): **causado por el pie legal**, que ocupaba dos o tres líneas.
  Corregido con un pie de una línea en el margen inferior de los pasos. Medido en 1366×768, 1280×720 y 1024×768, sin
  desplazamiento.
- `diseno/menu.spec.ts:60`: el intermitente ya anotado en la cuarta ronda.
- `gestion-equipo.spec.ts:15`: agotó el tiempo esperando un elemento del partido. **Intermitente**: aislada, pasa 3 de 3.

Después de la corrección, `ronda4`, `cumplimiento`, `menu`, `gestion-equipo` y `acceso` pasan juntas: 21 de 21.
