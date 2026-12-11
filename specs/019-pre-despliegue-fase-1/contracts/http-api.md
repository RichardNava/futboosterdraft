# Contrato HTTP: cambios de la spec 019

Esquemas en `packages/protocol/src/http/` (zod). Todas las rutas nuevas pasan por el `Limitador` (R21) y responden con
el formato de error común (`{ codigo, mensaje }`).

## `POST /api/partidas` (cambia)

Campos nuevos en `CrearPartida`:

| Campo | Tipo | Regla |
|---|---|---|
| `modo` | añade `'ruleta'` | `numParticipantes` = 4 |
| `publica` | boolean, opcional (false) | Solo registrados (`403 SOLO_REGISTRADOS`) |
| `modalidad` | `'compartida' \| 'independiente'`, opcional | Por defecto: `independiente` si privada; obligatoria si pública con más de 1 plaza humana |
| `apuesta` | int 0..20, opcional (0) | > 0 exige `modalidad: 'compartida'` (`400 APUESTA_SOLO_COMPARTIDA`); `409 APUESTAS_APAGADAS`; `422 SALDO_INSUFICIENTE` |
| `plazoJornadaMin` | `5 \| 15 \| 60 \| 240 \| 720 \| 1440`, opcional (60) | Sustituye a `plazoJornadaHoras` |
| `plazoJornadaHoras` | — | Obsoleto: se ignora |
| `ruleta` | `{ tipo: 'comun' \| 'individual', formacion, estadoForma }` | Obligatorio con `modo: 'ruleta'` |

`ResumenPartida` y la vista de sala añaden `publica`, `modalidad`, `apuesta`, `plazoJornadaMin`, `tipoRuleta` y, con
apuesta, `bote`.

## `GET /api/partidas/publicas` (nueva)

Sesión de cualquier tipo (los invitados ven la lista, FR-009). Query: `modo?`.

```json
{
  "torneos": [{
    "id": "uuid", "codigo": "ABC123", "anfitrion": "apodo",
    "modo": "liga", "modalidad": "compartida",
    "plazas": { "total": 8, "humanos": 2, "npc": 1, "libres": 5 },
    "dificultad": "normal", "nivelRareza": "moderado | no_aplica",
    "colecciones": ["core", "remontada-historica"],
    "duelos": { "formacion": "4-3-3", "estadoForma": true },
    "tipoRuleta": null, "plazoJornadaMin": 60, "apuesta": 10,
    "recompensaCampeonEstimada": 22,
    "publicadaEn": "ISO"
  }]
}
```

Excluye partidas llenas, empezadas, canceladas y aquellas de las que el usuario fue expulsado. La web la consulta cada
3 s mientras la pantalla está visible (R1).

## `POST /api/partidas/:id/unirse` (cambia)

Cuerpo opcional `{ "apuestaAceptada": 10 }`. Errores nuevos:

| Código | Cuándo |
|---|---|
| `403 EXPULSADO` | El usuario fue expulsado de esa partida |
| `409 APUESTA_NO_ACEPTADA` | La partida tiene apuesta y `apuestaAceptada` no coincide |
| `422 SALDO_INSUFICIENTE` | No alcanza para la apuesta |
| `409 PARTIDA_COMPLETA` | Igual que hoy (también en la carrera por la última plaza) |

## `POST /api/partidas/:id/salir` (nueva)

Humano no anfitrión, en `buscando`. Devuelve la apuesta. Si lo llama el anfitrión de una sala pública, la partida se
cancela (FR-006). Idempotente: salir de una sala en la que ya no se está responde `204`.

## `POST /api/partidas/:id/expulsar` (nueva)

`{ "participanteId": "uuid" }`. Solo anfitrión (`403 SOLO_ANFITRION`), solo en `buscando`
(`409 PARTIDA_INICIADA`), no a sí mismo ni a un NPC (`400 NO_EXPULSABLE`). Devuelve la apuesta y crea el aviso.

## `GET /api/partidas/:id/copias` (nueva)

Solo participantes de la partida madre (modalidad independiente). FR-045:

```json
{ "copias": [{ "nombre": "Ana", "partidaId": "uuid", "estado": "en_juego | terminada | abandonada", "resultado": "campeon | subcampeon | semifinal | puesto:5 | null" }] }
```

`partidaId` solo se devuelve para la copia propia (no se pueden ver los partidos de las ajenas).

## `GET /api/partidas/:id/recompensa` (nueva)

El desglose de FR-023 para el usuario que pregunta, o `404` si no cobró:

```json
{ "fragmentos": 22, "puesto": "campeon", "base": 10, "porRival": { "humano": { "cuantos": 3, "valor": 12 } }, "topes": { "torneo": false, "diario": false }, "bote": 30 }
```

## `GET /api/mis-partidas` (cambia)

Una partida madre en `en_copias` no aparece; aparece la hija del usuario, con `modalidad: 'independiente'` y
`partidaOrigenId`.

## Perfil y tienda

- `PUT /api/perfil/aspecto` acepta `dorso`, `marco` y `cesped` (cosméticos poseídos; `403 NO_POSEIDO`).
- `GET /api/cosmeticos` y `GET /api/tienda` devuelven los tres tipos nuevos con `datos` y `placeholder`.

## Consola

- `pnpm --filter @fbd/server ajuste apuestas <activadas|apagadas>`
- `pnpm --filter @fbd/fixtures imagenes -- --dorsos <dir> --marcos <dir> --cespedes <dir>` (además de `--escudos` y
  `--sobres`)
- `pnpm --filter @fbd/fixtures identidad-alternativa -- [--retratos <dir>] [--fondos <dir>]`
