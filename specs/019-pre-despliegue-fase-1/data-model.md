# Data Model: Últimas implementaciones pre-despliegue (fase 1)

**Spec**: [spec.md](spec.md) · **Research**: [research.md](research.md)

Una sola migración, `apps/server/drizzle/0020_spec019.sql`, aditiva: no borra columnas ni datos. Las partidas en curso
al desplegar siguen con `modalidad = 'compartida'`, sin apuesta y con su plazo en minutos.

## 1. Partidas (`partidas`, columnas nuevas)

| Columna | Tipo | Regla |
|---|---|---|
| `publica` | boolean, def. false | FR-001. Solo registrados |
| `publicada_en` | timestamptz null | Inicio de los 60 min de FR-005 |
| `modalidad` | text, def. `'compartida'` | `compartida` \| `independiente` (FR-040); fija al crear |
| `apuesta` | integer, def. 0 | 0..`apuestaMaxima` (20); > 0 exige `modalidad = 'compartida'` (check) |
| `plazo_jornada_min` | integer | `5, 15, 60, 240, 720, 1440` en partidas nuevas (validación del protocolo); la migración copia `plazo_jornada_horas × 60` |
| `tipo_ruleta` | text null | `comun` \| `individual`; obligatorio si `modo = 'ruleta'` (check) |
| `partida_origen_id` | uuid null, FK `partidas` | Partida hija de la modalidad independiente (R10) |

Checks cambiados: `partidas_modo_ck` añade `ruleta`; `partidas_num_participantes_ck` añade `ruleta = 4`.
Índices: `partidas_publicas_idx (estado) where publica`, `partidas_origen_idx (partida_origen_id)`.

**Estados** (`transicion`, dominio): se añaden `en_copias` y dos eventos.

```text
buscando ──iniciar_draft──▶ en_draft ──terminar_draft──▶ en_torneo ──terminar_torneo──▶ terminada
                               │
                               └──repartir_copias──▶ en_copias ──terminar_copias──▶ terminada
en_copias ──cerrar_admin / cerrar_version──▶ abandonada
```

`repartir_copias` solo en `independiente` con más de un humano activo al terminar el draft.

## 2. Participantes (`participantes`, columnas nuevas)

| Columna | Tipo | Regla |
|---|---|---|
| `apuesta_estado` | text null | `retenida` \| `devuelta` \| `perdida` \| `cobrada`; null sin apuesta |
| `plazos_sin_jugar` | integer, def. 0 | R12; a 2 → `controlado_por_npc = true` |
| `origen_participante_id` | uuid null | En una hija: el participante de la madre cuyo equipo copia (R10) |
| `dorso`, `marco`, `cesped` | text null, FK `cosmeticos` | Copiados del perfil al unirse (R17); null = por defecto |

## 3. Expulsiones (`expulsiones`, nueva)

| Columna | Tipo |
|---|---|
| `partida_id` | uuid FK `partidas` on delete cascade |
| `usuario_id` | text FK `usuarios` |
| `por_usuario_id` | text FK `usuarios` |
| `creada_en` | timestamptz |

PK `(partida_id, usuario_id)`. La consultan `unirse` (por código o lista) y la lista pública (FR-003, FR-004).

## 4. Recompensas (`recompensas_torneo`, nueva)

| Columna | Tipo | Regla |
|---|---|---|
| `partida_id` | uuid FK | — |
| `usuario_id` | text FK | — |
| `puesto` | text | `campeon`, `subcampeon`, `semifinal`, `participa` |
| `fragmentos` | integer | Lo pagado tras topes |
| `desglose` | jsonb | `{ base, porRival: {amateur, intermedio, avanzado, pro, humano}, topeTorneo, topeDiario, porcentaje }` |
| `rivales_humanos` | text[] | Usuarios contados como humanos (FR-025) |
| `version_economia` | integer | Versión de `PARAMETROS_ECONOMIA.recompensa` |
| `creada_en` | timestamptz | — |

PK `(partida_id, usuario_id)`; índice `(usuario_id, creada_en)` para las ventanas de 24 h. Se escribe en la misma
transacción que el movimiento `recompensa_torneo`.

## 5. Movimientos de fragmentos (`movimientos_fragmentos`)

Motivos nuevos en `movimientos_fragmentos_motivo_ck`: `apuesta_retenida`, `apuesta_devuelta`, `bote`.

| Motivo | Signo | Referencia | Índice único parcial |
|---|---|---|---|
| `apuesta_retenida` | − | id del participante | `(referencia)` |
| `apuesta_devuelta` | + | id del participante | `(referencia)` |
| `bote` | + | id de la partida | `(usuario_id, motivo, referencia)` |

Invariante (FR-035, SC-007), por partida: `Σ retenidas = Σ devueltas + Σ bote`, una vez terminada o cancelada.

## 6. Ruleta (nuevas)

**`ruletas`**: `partida_id` (PK, FK), `tipo` (`comun` \| `individual`), `condiciones` (jsonb, lista ordenada de
`Condicion`), `version` (integer).

**`tiradas`**: `id`, `partida_id`, `ronda` (1..11), `participante_id`, `giro` (1.. por los giros repetidos de FR-068),
`condicion` (jsonb, null si es la oferta sin condición), `ofertas` (integer[4]), `eleccion` (integer null),
`hueco` (text null), `origen` (`manual` \| `auto` \| `npc`), `creada_en`.
Únicos: `(partida_id, ronda, participante_id)` para la tirada final y `(partida_id, eleccion)` donde no sea null
(una carta en un solo equipo, FR-066).

**Tipos de dominio** (`packages/domain/src/ruleta/`):

```text
Condicion = { tipo: 'seleccion', codigo }
          | { tipo: 'stat', stat, minimo }
          | { tipo: 'virtud', rasgo } | { tipo: 'defecto', rasgo }
          | { tipo: 'demarcacion', demarcacion }
          | { tipo: 'nivel', minimo }
          | { tipo: 'coleccion', coleccionId }
EstadoRuleta = { tipo, condiciones, restantes: Record<participanteId | 'comun', number[]>, once: Record<participanteId, Record<hueco, jugadorId | null>>, elegidas: Set<jugadorId>, ronda }
```

La plantilla final (11 cartas) va a `plantillas` y el once a la alineación de Duelos (`config_duelos` de la partida).

## 7. Cosméticos

- `cosmeticos.tipo` admite `dorso`, `marco`, `cesped` (check y `TipoCosmetico`).
- `cosmeticos.datos` (jsonb):
  - césped: `{ colores: string[], contraste: { texto: number, graficos: number }, imagen?: string, lineas?: true }`;
    `imagen` es la vertical (640 × 1000) y la horizontal lleva `-h` antes de la extensión; con `lineas` (la imagen trae
    sus líneas) el juego no pinta la cal y el contraste de FR-087 solo exige el del texto;
  - marco: `{ estilo: string, niveles?: Record<Nivel, string>, imagen?: string }`; `niveles` sustituye al marco ilustrado
    de cada nivel (`/cartas/marcos/<nivel>.svg`) y se vende con los cuatro (un solo cosmético, 400 fragmentos);
  - todos: `placeholder?: true` hasta la importación definitiva (R19).
- Gratuitos por defecto: `dorso-original`, `marco-original`, `cesped-original`.
- `perfiles_usuario` añade `dorso`, `marco`, `cesped` (text null, FK) y `apuestas_explicadas_en` (timestamptz null,
  R9).

## 8. Ajustes

`AJUSTES_CONOCIDOS.apuestas = ['apagadas', 'activadas']` (R9). Sin tabla nueva: usa `ajustes`.

## 9. Parámetros del dominio

```text
PARAMETROS_ECONOMIA.recompensa = {
  version: 1,
  valorRival: { amateur: 0, intermedio: 1, avanzado: 2, pro: 4, humano: 4 },
  baseCampeon: 10, topeTorneo: 50,
  porcentaje: { subcampeon: 50, semifinal: 25 }, participa: 2,
  topeDiario: 300, ventanaHoras: 24, maxTorneosMismoRival: 3, rivalDegradadoA: 'avanzado',
}
PARAMETROS_ECONOMIA.apuestaMaxima = 20
PARAMETROS_SALA_PUBLICA = { anfitrionAusenteMin: 10, caducidadMin: 60, sondeoListaS: 3 }
PLAZOS_JORNADA_MIN = [5, 15, 60, 240, 720, 1440]; PLAZO_JORNADA_MIN_DEFECTO = 60
```

`recompensaTorneo` desaparece: su único uso (`terminarTorneo`) pasa a `calcularRecompensas`.

## 10. Datos del catálogo

- `data/core-real.json` y `data/expansiones-reales.json`: `identidad_alternativa` completa en las 396 cartas
  (`nombre`, `apellidos`, `nombre_carta`, `imagen`, `imagen_bg`). `imagen_bg` es nuevo en `IdentidadAlternativa`
  (`packages/domain/src/catalogo/tipos.ts`); solo lo lee `conIdentidad` con el ajuste en «alternativa».
- `data/cosmeticos.json`: entradas de los tres tipos nuevos.
