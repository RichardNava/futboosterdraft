# Contrato de interfaz: spec 019

Guía de estilos: [docs/diseno/DESIGN.md](../../../docs/diseno/DESIGN.md). Principio XI: lo principal sin desplazarse
en portátil y escritorio.

## Inicio

- Botón **«Buscar torneos»** junto a «Crear partida» (SC-001: < 30 s hasta la sala).

## Crear partida (`CrearPartida.tsx`)

- Interruptor **«Buscar jugadores»** (solo registrados).
- **Modalidad** (compartida / independiente), solo con más de una plaza humana, con una línea que explica cada una.
  Elegir apuesta fija «compartida» y deshabilita la otra.
- **Plazo por jornada**: selector de 6 valores (5 min … 24 h), solo en compartida.
- **Apuesta**: deslizador 0..20 con el saldo al lado; oculto si las apuestas están apagadas o en independiente.
- **Modo Ruleta**: formación común, Estado de forma (reutiliza `ConfigDuelos`) y tipo de ruleta (común / individual).
  Nivel de rareza: «No aplica».

## Buscar torneos (pantalla nueva `BuscarTorneos.tsx`)

- Lista en tarjetas (columnas en pantallas anchas) con todos los datos de FR-002; filtro por modo arriba.
- Botón «Unirse» por tarjeta; invitado → diálogo de registro. Con apuesta → diálogo de FR-037 la primera vez
  (qué arriesga y cómo se reparte el bote), después solo el importe.
- Vacío: `EstadoVacio` con «Crear partida».

## Sala (`Sala.tsx`)

- Etiquetas de modalidad, plazo, apuesta y bote; cuenta atrás de caducidad en públicas.
- Anfitrión: botón «Expulsar» por humano (con confirmación) y «Empezar».
- Resto: botón «Salir de la sala».

## Ruleta (pantalla nueva `Ruleta.tsx`)

- Izquierda: la ruleta con su giro y la condición que sale; debajo, las condiciones usadas.
- Centro: las 4 cartas ofrecidas (`CartaMesa`), con el dorso del que mira al revelarse.
- Derecha: el once en construcción sobre el campo (`CampoEquipo`) con huecos libres resaltados; tiempo restante.
- Si una carta encaja en varios huecos, al elegirla se resaltan y se toca el hueco.
- `prefers-reduced-motion`: el giro se sustituye por un fundido de la condición.

## Final de torneo

- `PantallaCampeon` y `PantallaDerrota` muestran el **desglose** (FR-023) y, con apuesta, lo cobrado del bote.
- Independiente: tabla «Cómo le fue a cada uno» (FR-045) con «en juego» en las copias abiertas.

## Tienda y perfil

- `TiendaCosmeticos`: apartados **Dorsos**, **Marcos** y **Césped**, con previsualización grande (dorso sobre carta
  boca abajo, marco sobre una carta real de cada nivel, césped con una alineación de ejemplo).
- Perfil: selectores `SelectorDorso`, `SelectorMarco`, `SelectorCesped` con el mismo patrón que `SelectorEscudo`.

## Dónde se aplica cada cosmético (FR-084)

| Cosmético | Componentes |
|---|---|
| Dorso | `AperturaSobre`, `CartaMesa` (revelado del draft y de la Ruleta), `secuenciaDuelos` |
| Marco | `CartaJugador`, `VistaCarta`, `FichaCartaColeccion` (propias), alineación, partido, duelos, resumen |
| Césped | `CampoEquipo` (el propio), `Partido2D` (el del local) |

El indicador de rareza queda siempre por encima del marco (FR-086).
