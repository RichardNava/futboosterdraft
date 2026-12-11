# Fútboosterdraft

Juego de fútbol manager online basado en un draft de sobres de cartas de jugadores.

- Principios del proyecto: [.specify/memory/constitution.md](.specify/memory/constitution.md)
- Iniciativas, prioridades y estado de cada spec: [ROADMAP.md](ROADMAP.md)
- Especificación en curso: ninguna. La última cerrada, [specs/019-pre-despliegue-fase-1/](specs/019-pre-despliegue-fase-1/) (emparejamiento, recompensas, Modo Ruleta y cosméticos de carta y campo; INI-11, 13, 14, 18 y 19), el 2026-12-11; quedan para la spec 020 y la medida en tres máquinas (009/T036) dos umbrales de carga de la modalidad independiente (ROADMAP, INI-07). La anterior, [specs/017-auditoria-seguridad-roles/](specs/017-auditoria-seguridad-roles/) (auditoría de seguridad y roles), el 2026-12-03, con la tercera pasada sobre la 018 y la [lista de seguridad y cumplimiento](specs/017-auditoria-seguridad-roles/cumplimiento.md)
- Datos del catálogo: `data/core-real.json` (Core) y `data/expansiones-reales.json` (cartas de las expansiones), `data/colecciones.json` (pertenencia, número y sobre de regalo de cada expansión) y `data/cosmeticos.json` (escudos, sobres y packs); `pnpm seed` los carga todos y retira las colecciones de prueba si quedan
- Las 300 cartas de Core son jugadores reales y su única fuente es `data/core-real.json`; `pnpm --filter @fbd/fixtures core-real` lo valida (solo retratos propios, en `/cartas/retratos-propios/`) y regenera `specs/008-datos-reales-core/sumario.md`
- Expansiones (spec 016): `pnpm --filter @fbd/fixtures expansiones -- [--origen <dir>] [--solo A|B|C|D]` genera retratos, fondos, iconos, carteles y el icono del fragmento desde el material de origen (ya retirado del repo: las listas y rarezas están en `specs/016-expansiones-reales/fuentes/`), valida las expansiones y escribe `specs/016-expansiones-reales/sumario.md`; en el código, una expansión es una colección de pago (`coleccion`)
- Imágenes de cosméticos: `pnpm --filter @fbd/fixtures imagenes -- --escudos <dir> --sobres <dir>` (WebP en `apps/web/public/cosmeticos/`; completa `data/cosmeticos.json` sin pisar lo editado); dorsos, marcos y césped (spec 019): `-- --dorsos <dir> --marcos <dir> --cespedes <dir>` (dorsos en subcarpetas `pack <n> - <nombre>`, que son los packs y los nombres de la tienda, y `core.png` en la raíz como dorso básico) (marcos como `<estilo>_<crack|superclase|legendaria|goat>.png`, un cosmético por estilo; el césped debe pasar el contraste, solo el del texto si en `data/cosmeticos.json` lleva `"lineas": true`), `-- --placeholders` para los provisionales y `-- --comprobar-cierre` falla si queda alguno a la venta
- Identidad alternativa (spec 019): `pnpm --filter @fbd/fixtures identidad-alternativa -- [--retratos <dir>] [--fondos <dir>] [--parcial]` (id al principio de cada fichero; WebP en `apps/web/public/cartas/{retratos,fondos}-alternativos/`); los nombres alternativos están en `identidad_alternativa` de `data/core-real.json` y `data/expansiones-reales.json`. Con jugadores genéricos (los actuales): `pnpm --filter @fbd/fixtures identidad-generica -- [--retratos <dir>] [--fondos <dir>]` (hojas `retratos<desde>_<hasta>.png` de 6 × 3 sobre croma verde y `jugador_<n>[b…].png`; rutas absolutas), que reparte los 54 genéricos según `data/identidad-generica.json` (portero, equipación de la selección y aspecto)
- Apuestas entre jugadores (spec 019): `pnpm --filter @fbd/server ajuste apuestas <activadas|apagadas>`, **apagadas** por decisión de Richard tras consultarlo con un abogado (2026-12-09): no se enseñan en ningún sitio, ni en el panel de administración, y la lógica se conserva; encendidas, solo apuesta quien tiene el pase premium (ronda 4). El Modo Ruleta se compra aparte en la tienda («Modos de juego»)
- Identidad de las cartas (plan B de derechos de imagen): `pnpm --filter @fbd/server ajuste identidad_cartas <real|alternativa>`, sin reiniciar y solo para las partidas nuevas
- Ilustraciones de fondo de Core: `pnpm --filter @fbd/fixtures fondos-core -- --origen <dir>` (WebP en `apps/web/public/cartas/fondos/jugadores/<id>.webp`; escribe `imagen_bg` en `data/core-real.json`)
- Acceso a los niveles de rareza del draft: `pnpm --filter @fbd/server ajuste acceso_niveles_rareza <libre|restringido>`; premium de cortesía: `pnpm --filter @fbd/server premium <email> <si|no>`
- Administración (spec 017): panel en `/admin`; por consola, `pnpm --filter @fbd/server admin designar <email>` (solo sin administradores activos) y `pnpm --filter @fbd/server admin cerrar-partida <id> "<motivo>"` (con el servidor en marcha)
- Seguridad: `pnpm seguridad` repite todos los ataques y regenera `specs/017-auditoria-seguridad-roles/verificacion.md`; secretos en el historial con `gitleaks` y `.gitleaks.toml` (comando en ese fichero)
- Textos legales: borradores en [docs/legal/](docs/legal/README.md), servidos en `/privacidad`, `/terminos`, `/reembolsos` y `/aviso-legal`; ocultos en producción hasta poner `TEXTOS_LEGALES_PUBLICADOS` a `true` tras la revisión legal
- Guía de estilos visuales (referencia de la spec 004): [docs/diseno/DESIGN.md](docs/diseno/DESIGN.md)
- Sonidos (acción → efecto, editable): [docs/juego/sonidos.md](docs/juego/sonidos.md)
- Virtudes y defectos: [docs/juego/virtudes-y-defectos.md](docs/juego/virtudes-y-defectos.md) (generado; `pnpm --filter @fbd/domain rasgos:doc`)
- Enfrentamientos del motor (qué stat contra cuál en cada acción y con qué probabilidad): [docs/juego/enfrentamientos.md](docs/juego/enfrentamientos.md) (a mano; revisar si cambia el motor)
- Medidas del motor (spec 018): `pnpm --filter @fbd/balance linea-base -- --n 1000 --salida <fichero.md>` compara cada táctica con un rival neutro (goles, victorias, energía por rol al 45', 75' y 90' y coste por partido); `pnpm --filter @fbd/balance calibrar-fatiga -- --n 1000` mide las referencias de acciones intensas por rol. La huella `packages/engine/tests/fixtures/huella-018.json` no se regenera: si una optimización la cambia, se descarta

## Convenciones

- **Gestor de paquetes: pnpm, sin excepciones.** Usa `pnpm install`, `pnpm add`, `pnpm -r`, `pnpm --filter <paquete>` y `pnpm dlx` en lugar de `npx`. No uses npm, yarn ni bun, y no generes `package-lock.json` ni `yarn.lock`. Las dependencias internas del monorepo se declaran con `workspace:*`.
- **Sin tildes en el código**: identificadores, valores enumerados y datos van en español sin tildes (p. ej. `Capitania`, `posicion`, `Superclase`). Las tildes solo aparecen en los textos que se muestran en la interfaz (p. ej. la etiqueta "Capitanía").
- Documentación y especificaciones en español.
- **Los agentes no ejecutan `git commit` ni `git push`** (constitución, "Flujo de trabajo de desarrollo"). Cuando convenga confirmar o publicar cambios, sugiérelo al final de la respuesta con el comando exacto listo para copiar; la persona decide si lo ejecuta. Sí puedes usar `git status`, `git diff`, `git log` y demás operaciones de solo lectura.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
