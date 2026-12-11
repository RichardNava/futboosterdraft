# Quickstart: validar la spec 019

Guía para comprobar la spec cuando esté implementada. Contratos: [http-api.md](contracts/http-api.md),
[ws.md](contracts/ws.md) y [ui.md](contracts/ui.md); modelo: [data-model.md](data-model.md).

## Preparación

```bash
docker compose up -d db
pnpm install
pnpm db:migrate        # aplica 0020_spec019.sql
pnpm seed
pnpm --filter @fbd/server ajuste apuestas activadas
pnpm dev
```

Hacen falta tres cuentas registradas con el correo confirmado (A anfitrión, B y C) y una sesión de invitado (I). Para
los escenarios de apuestas, A, B y C con al menos 20 fragmentos (entrega de betatester de la 017 o torneos ganados).

## Pruebas automáticas

```bash
pnpm test                      # dominio: recompensas (tabla de recompensas.md), bote, ruleta (1000 drafts), contraste
pnpm test:integration          # sala pública, expulsión, carrera por la plaza, apuestas, copias, plazos
pnpm test:equivalence          # el motor no cambia (SC-018: misma semilla, misma partida con las dos identidades)
pnpm e2e                       # Ruleta de 4 humanos de punta a punta (SC-010), cosméticos, buscar torneos
pnpm seguridad                 # ataques nuevos de R21 y regeneración de verificacion.md
pnpm --filter @fbd/fixtures core-real && pnpm --filter @fbd/fixtures expansiones   # identidad alternativa 396/396
```

Esperado: todo en verde; los sumarios de `core-real` y `expansiones` dicen «396 de 396 con identidad alternativa» y 0
nombres repetidos o iguales a uno real.

## Escenarios manuales

### A. Buscar jugadores y buscar torneos (US1, US2; SC-001 a SC-004)

1. A crea una liga de 8, pública, compartida, con una expansión activa y pase premium.
2. B abre «Buscar torneos» desde la portada: el torneo aparece en ≤ 5 s con todos los datos de FR-002. Se une en
   < 30 s.
3. C se une; A expulsa a C: C recibe el aviso, vuelve a la lista y el torneo ya no le aparece. Unirse por código →
   `EXPULSADO`.
4. A pulsa «Empezar»: 6 plazas NPC; B recibe cartas de la expansión en el draft y su colección y saldo no cambian.
5. I abre la lista y pulsa «Unirse»: se le pide registrarse.
6. Caducidad: una sala pública sin empezar se cancela a los 60 min (con reloj falso en integración).

### B. Recompensas (US3; SC-005, SC-006)

1. A gana una liga de 4 en solitario en Fácil y otra en Extrema: la pantalla final muestra el desglose y Extrema paga
   más (valores de la tabla de [recompensas.md](recompensas.md)).
2. Playoff de 4 con A, B y C + 1 NPC: el campeón cobra según la tabla y los demás su porcentaje.
3. Repetir el cierre (reinicio del servidor a mitad de `terminarTorneo`): el historial muestra un solo pago.

### C. Apuestas (US4; SC-007)

1. A crea un playoff de 4 público con apuesta 10. B se une (ve la explicación la primera vez) y se le retienen 10.
2. B sale y vuelve a unirse: se le devuelven y se le retienen de nuevo; el historial lo muestra.
3. Con C sin saldo suficiente: no puede unirse y se le explica.
4. Termina el torneo: el mejor humano cobra el bote. La suma de saldos de A, B y C antes y después solo difiere en
   las recompensas.
5. `ajuste apuestas apagadas`: en «Crear partida» desaparece la apuesta; el torneo anterior termina con sus reglas.

### D. Modalidades (US7; SC-016, SC-017)

1. Privada de 4 humanos, independiente: tras el draft, A juega su torneo entero sin que B ni C hagan nada; sus
   rivales B y C tienen las cartas que draftearon, su nombre y su escudo. Al terminar todas las copias, la tabla de
   FR-045 muestra cómo le fue a cada uno.
2. Compartida con plazo de 5 min: nadie abre sus partidos; cada jornada se cierra a los 5 min y, tras dos plazos sin
   jugar, el equipo de B aparece «dirigido por la IA». Una liga de 4 con 1 h termina en ≤ 6 h.
3. Carga (FR-046): `MODALIDAD=independiente k6 run tools/load/beta-100.js` y anotar el resultado en
   `carga-independiente.md` (R13).

### E. Modo Ruleta (US5; SC-008 a SC-010)

1. A crea una Ruleta pública, ruleta común, 4-3-3; B y C se unen y un NPC completa.
2. En cada ronda, cada uno ve su condición y 4 cartas distintas a las de los demás, todas colocables en su once.
3. B no elige a tiempo: se le asigna la carta de mayor media que encaja.
4. Al terminar: 11 cartas por equipo, un portero cada uno; recolocación única y semifinales/final de Duelos.
5. Repetir con ruleta individual y comprobar que la condición solo se quita de la ruleta de quien la sacó.

### F. Cosméticos (US6; SC-011 a SC-014)

1. A compra un dorso, un marco y un césped (< 1 min cada uno) y los elige en el perfil.
2. Abre un sobre (dorso), mira su plantilla y un duelo (marco, con la rareza visible), Formación y un partido 2D como
   local (césped). B ve los cosméticos de A en el partido.
3. Con cada marco a la venta, identificar la rareza de 20 cartas de los cuatro niveles.
4. `pnpm --filter @fbd/fixtures imagenes -- --dorsos <dir> --marcos <dir> --cespedes <dir>`: los placeholders se
   sustituyen y la validación de cierre informa 0 placeholders a la venta.

### G. Identidad alternativa (FR-100 a FR-104; SC-018)

1. `pnpm --filter @fbd/fixtures identidad-alternativa -- --retratos <dir> --fondos <dir>`.
2. `pnpm --filter @fbd/server ajuste identidad_cartas alternativa` (solo para la prueba) y crear una partida nueva:
   colección, draft, alineación y partido muestran nombres, retratos y fondos alternativos, sin siluetas, sin fondos
   genéricos de demarcación ni «Defensa 40».
3. Revisión manual de los nombres, retratos y fondos (que no identifiquen a nadie real), por la persona responsable.
4. Volver a `real` y comprobar que ya no se ve nada de la identidad alternativa (FR-105).

## Cierre

- ROADMAP: INI-11 cerrada; INI-13, INI-18 e INI-19 actualizadas.
- Decisión sobre el estudio de streaming registrada (SC-015).
- `pnpm seguridad` en verde y auditoría repetida sobre lo nuevo.
