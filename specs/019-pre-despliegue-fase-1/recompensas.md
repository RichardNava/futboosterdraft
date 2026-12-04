# Recompensa de fragmentos: propuestas

**Spec**: [019](spec.md) (US3, FR-020 a FR-027) · **Fecha**: 2026-12-04 · **Estado**: **decidido** el 2026-12-04:
sistema 2 con los valores ajustados de la sección «Decisión». Las secciones de los sistemas 1, 2 y 3 quedan como
registro de las opciones que se valoraron.

## Decisión (2026-12-04)

Sistema 2 ajustado por la persona responsable:

- Valor de cada rival: **amateur 0 · intermedio 1 · avanzado 2 · PRO 4 · humano 4**.
- **Campeón**: `10 + suma del valor de sus rivales`, con un **tope de 50**: un cosmético de 250 cuesta 5 torneos en el tope.
- **Resto de humanos**: igual que el sistema 2 (subcampeón 50 %, 3.º y 4.º 25 %, los demás 2; redondeo hacia abajo).

| Torneo | Rivales | Campeón | Otros humanos |
|---|---|---:|---|
| Liga de 4, solo, Fácil | ~0,5 × 3 | 11 | — |
| Liga de 4, solo, Normal | ~1 × 3 | 13 | — |
| Liga de 4, solo, Difícil | 1,5 × 3 | 14 | — |
| Liga de 4, solo, Extrema | ~3 × 3 | 19 | — |
| Liga de 8, solo, Extrema | ~3 × 7 | 31 | — |
| Liga de 8, solo, todos PRO | 4 × 7 | 38 | — |
| Playoff de 4, 4 personas | 4 × 3 | 22 | 11 · 5 · 5 |
| Liga de 8, 8 personas | 4 × 7 | 38 | 19 · 9 · 9 · 2 × 4 |
| Duelos de 16, 16 personas | 4 × 15 | 50 (tope) | 25 · 12 · 12 · 2 × 12 |

El tope de 50 solo se alcanza con 10 rivales PRO o humanos, es decir, en torneos de 16 participantes. En uno de 8 con
todo PRO o todo humanos, el campeón cobra 38 y un cosmético le cuesta 7 torneos.

| Objetivo | Hoy (10) | Solo, Normal (13) | Solo, Extrema liga de 8 (31) | 4 personas, campeón (22) | Tope (50) |
|---|---:|---:|---:|---:|---:|
| Cosmético (250) | 25 | 20 | 9 | 12 | 5 |
| Sobre (1000) | 100 | 77 | 33 | 46 | 20 |
| Expansión (2400) | 240 | 185 | 78 | 110 | 48 |
| Pase premium (2990) | 299 | 230 | 97 | 136 | 60 |

## Punto de partida

- Hoy solo cobra el **campeón**, si es un humano registrado: **10 fragmentos**, sea cual sea el torneo
  (`recompensaTorneo`, 006/FR-019). Da igual jugar solo en Fácil que ganar a 7 personas.
- Precios de referencia: cosmético suelto 250, sobre 1000, expansión 2400, pase premium 2990 (011, 013, 016).
- Desfragmentar: 25 / 75 / 125 / 175 por nivel; un sobre de la tienda devuelve de media 510 de los 1000 que cuesta
  (016, R13). Esa regla (comprar y desfragmentar nunca devuelve el precio, 006/FR-024) no cambia en ninguna opción.
- Hoy un cosmético de 250 cuesta **25 torneos ganados** (011, R11).

**Dificultad real, no la elegida.** La dificultad de la partida solo decide el nivel de los NPC de relleno
(003/FR-038a), y el anfitrión puede añadir NPC PRO a mano. Por eso las tres propuestas miran **el nivel de cada
rival que hubo de verdad**, no la etiqueta. Un humano rival solo cuenta como humano si cumple FR-024 (registrado,
terminó el draft, no abandonó).

## Sistema 1: multiplicadores sobre el campeón

`campeón = 10 × D × H`, con `D` según el nivel medio de los NPC rivales (amateur 1 · intermedio 1,5 · avanzado 2 ·
PRO 3; sin NPC, 2) y `H = 1 + 0,5 × humanos rivales`. Solo cobra el campeón.

- A favor: el más sencillo de explicar («×3 en Extrema, +50 % por persona»).
- En contra: quien juega con personas y no gana no recibe nada, que es justo lo que se quiere fomentar.

## Sistema 2: valor de los rivales y reparto por puesto (valores de la propuesta inicial)

Cada rival vale: **amateur 1 · intermedio 2 · avanzado 4 · PRO 6 · humano 6**.

- **Campeón**: `10 + suma del valor de sus rivales`, con un tope de 100.
- **Resto de humanos**, solo si el torneo tuvo al menos otro humano rival válido: subcampeón el 50 % de lo del
  campeón; 3.º y 4.º (o semifinalistas) el 25 %; los demás que lo terminen sin abandonar, 2 fragmentos.
- Redondeo hacia abajo.

| Torneo | Rivales | Campeón | Otros humanos |
|---|---|---:|---|
| Liga de 4, solo, Fácil | ~1,5 × 3 | 14 | — |
| Liga de 4, solo, Normal | ~2,3 × 3 | 17 | — |
| Liga de 4, solo, Difícil | 3 × 3 | 19 | — |
| Liga de 4, solo, Extrema | ~5 × 3 | 25 | — |
| Liga de 8, solo, Extrema | ~5 × 7 | 45 | — |
| Playoff de 4, 4 personas | 6 × 3 | 28 | 14 · 7 · 7 |
| Liga de 8, 8 personas | 6 × 7 | 52 | 26 · 13 · 13 · 2 × 4 |
| Duelos de 16, 16 personas | 6 × 15 | 100 (tope) | 50 · 25 · 25 · 2 × 12 |

- A favor: premia lo que se pide (gente y dificultad) sin etiquetas; el que juega con personas cobra aunque no gane.
- En contra: es el más expuesto a **cuentas múltiples** (ver «Abuso»).

## Sistema 3: por partido ganado

Cada victoria vale según el rival (amateur 1 · intermedio 1,5 · avanzado 2,5 · PRO 4 · humano 4), el empate la
mitad, y el campeón suma 10.

- A favor: cobra todo el que gana partidos; se nota en cada jornada.
- En contra: depende del número de partidos de cada modo (una liga de 8 tiene muchos más que un playoff de 4), los
  Duelos no tienen «partidos» y premia ganar a los flojos de la liga.

## Abuso (INI-17)

Con cualquiera de los tres, crear cuentas para perder a propósito da fragmentos. Medidas que se proponen para el
sistema elegido (FR-024, FR-025):

1. Un humano rival solo cuenta si su cuenta está **registrada con el correo confirmado**, terminó el draft y no
   abandonó.
2. **Rival repetido**: contra la misma cuenta, solo los 3 primeros torneos de cada 24 h cuentan como humano; los
   siguientes, como NPC avanzado.
3. **Tope diario** de fragmentos por torneos: 300 por cuenta y día (las apuestas, FR-030, no cuentan para el tope:
   no crean fragmentos, solo los mueven).

## Tiempo para conseguir cosas (sistema 2 con los valores de la propuesta inicial)

| Objetivo | Hoy (10 por torneo ganado) | Solo, Normal (17) | Solo, Extrema liga de 8 (45) | 4 personas, campeón (28) |
|---|---:|---:|---:|---:|
| Cosmético (250) | 25 | 15 | 6 | 9 |
| Sobre (1000) | 100 | 59 | 23 | 36 |
| Expansión (2400) | 240 | 142 | 54 | 86 |
| Pase premium (2990) | 299 | 176 | 67 | 107 |

Se sigue sin poder comprar nada caro rápido, pero jugar con gente o en Extrema se nota de verdad (de 2,5× a 5× frente a hoy).

## Desfragmentar (INI-11, nota R13)

Se propone **no tocarlo**: con la decisión, la entrada por torneos sube de 1,1× a 5×, y el valor de desfragmentar
(510 de 1000 por sobre) ya se revisó en la 016. Se vuelve a medir con datos de la beta.
