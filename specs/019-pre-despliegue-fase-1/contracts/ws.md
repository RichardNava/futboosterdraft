# Contrato WebSocket: cambios de la spec 019

Esquemas en `packages/protocol/src/ws/` (zod). Mismo sobre de mensajes, `requestId` e idempotencia que el draft.

## Sala

`sala.actualizada` añade:

```text
publica: boolean
modalidad: 'compartida' | 'independiente'
apuesta: number
bote: number                      // suma retenida
plazoJornadaMin: number
ruleta: { tipo, formacion, estadoForma } | null
caducaEn: ISO | null              // 60 min de FR-005, solo públicas
participantes[].expulsable: boolean
```

Mensaje nuevo servidor → expulsado: `sala.expulsado { partidaId }` (además del aviso persistente); el cliente vuelve a
«Buscar torneos».

## Ruleta

| Mensaje | Dirección | Contenido |
|---|---|---|
| `ruleta.estado` | S → C | `ronda`, `venceEn`, `condicionesUsadas`, `condicionesRestantes` (las suyas o las comunes), `once` (huecos y cartas), `rivales` (cuántos han elegido) |
| `ruleta.tirada` | S → C | `ronda`, `giro`, `condicion` (o null), `ofertas[4]` (cartas con la identidad de la partida), `huecosPosibles` por carta y `girada` (ronda 6: false mientras quien tira no ha pulsado; la de un NPC llega girada). El cliente solo anima el giro hasta `condicion` (FR-067) |
| `ruleta.girar` | C → S | `requestId`, `ronda` (ronda 6: quien tira gira al pulsar o con una tecla; idempotente; por turnos, solo quien tiene el turno y el plazo del turno empieza de nuevo) |
| `ruleta.giro` | S → C | Por turnos: `ronda` y `participante`; los demás ven el giro de quien tiene el turno (ronda 6) |
| `ruleta.elegir` | C → S | `requestId`, `ronda`, `jugadorId`, `hueco` |
| `ruleta.eleccion_auto` | S → C | `ronda`, `jugadorId`, `hueco` (FR-069) |
| `ruleta.terminada` | S → C | Once final; la partida sigue por la preparación de Duelos |

Errores de `ruleta.girar`: `RONDA_CERRADA`, `NO_HAY_TIRADA` y `NO_ES_TU_TURNO`. Errores de `ruleta.elegir`: `CARTA_NO_OFRECIDA`, `HUECO_INVALIDO`, `RONDA_CERRADA`, `YA_ELEGIDO` (idempotente con el
mismo `requestId`).

## Torneo (compartida)

`torneo.estado` añade, por participante, `plazosSinJugar` (solo visible para él) y `dirigidoPorIA`. El aviso de fin de
plazo se emite a `min(plazo/4, 2 h)` del vencimiento (R12).
