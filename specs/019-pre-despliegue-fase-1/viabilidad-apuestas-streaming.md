# Viabilidad: apuestas de espectadores en Twitch y Kick

**Spec**: [019](spec.md) · **Fecha**: 2026-12-04 · **Estado**: estudio, sin implementación en esta spec (FR-050)

**Pregunta**: ¿pueden los espectadores de un streamer apostar fragmentos al ganador del torneo que se retransmite,
con un bote solo de los espectadores que se reparte entre quienes aciertan?

**Respuesta corta**: sí es viable, pero no con fragmentos en la primera versión. Lo viable y barato es usar las
**Predicciones de Twitch con puntos del canal**: el juego las abre y las resuelve solo, sin fragmentos y sin riesgo
legal para el proyecto. Apostar fragmentos entre espectadores solo es razonable si los fragmentos siguen sin
comprarse con dinero y sin poder sacarse del juego, con topes y tras una revisión legal. Kick hoy no da una base
fiable.

> Esto no es asesoramiento jurídico. Las conclusiones legales son una lectura de las fuentes públicas citadas al
> final y DEBEN confirmarse con un abogado antes de abrir cualquier apuesta (también la de jugadores de FR-030).

## 1. Encaje legal (España)

La [Ley 13/2011 de regulación del juego](https://www.boe.es/boe/dias/2011/05/28/pdfs/BOE-A-2011-9280.pdf) considera
juego una actividad que reúne **tres elementos**: se arriesga dinero u **objetos económicamente evaluables**, el
resultado es futuro e incierto y depende **en alguna medida del azar** (la destreza no lo excluye), y lo apostado
**se puede transferir entre participantes**. Según la [DGOJ](https://www.ordenacionjuego.es/en/node/2722), quedan
fuera las actividades a título gratuito.

| Elemento | Apuesta de jugadores (FR-030) | Apuesta de espectadores con fragmentos | Predicciones de Twitch |
|---|---|---|---|
| Azar | Sí: el motor tiene aleatoriedad controlada (Principio I) | Sí | Sí |
| Transferencia entre participantes | Sí: el bote pasa al ganador | Sí: el bote se reparte entre los que aciertan | Puntos del canal, de Twitch |
| Valor económico | **Discutible** (ver abajo) | **Discutible y más expuesto** | No: los puntos del canal no tienen valor |

**El punto débil es el valor económico de los fragmentos.** Hoy no se compran con dinero (011/FR-002, constitución
Principio VII) ni se pueden canjear por dinero, lo que apunta a «sin valor económico». Pero:

- Los fragmentos compran cosméticos que **también se venden en euros** (011): un cosmético de 250 fragmentos o X €
  da a los fragmentos un precio implícito.
- Una apuesta entre cuentas **transfiere** fragmentos. Eso permite pasarlos de una cuenta a otra perdiendo a
  propósito, y con ello un **mercado negro** (vender fragmentos por dinero fuera del juego). Si existe ese mercado,
  es más fácil argumentar que son «económicamente evaluables».
- Con espectadores el problema crece: muchas cuentas, poco control y un incentivo directo a crear cuentas para
  apostar.

Las «cajas botín» siguen sin ley específica en España: el anteproyecto de 2022 se retiró en 2024 y la protección de
menores frente a los mecanismos aleatorios de recompensa pasó al proyecto de ley orgánica de protección de menores
en entornos digitales ([PwC](https://www.pwc.es/es/newlaw-pulse/entretenimiento-medios/regulacion-loot-boxes-espana-progresos-retrocesos-futuro-impredecible.html),
[AZARplus](https://www.azarplus.com/asi-es-el-proyecto-de-ley-organica-para-la-proteccion-de-las-personas-menores-de-edad/)).
Su estado a finales de 2026 no está claro en las fuentes; conviene seguirlo, porque una apuesta abierta a menores
sería el primer punto que miraría un regulador.

**Si algún día se venden fragmentos con dinero, cualquier apuesta con fragmentos pasa a ser juego con valor
económico**: exigiría licencia de la DGOJ, que no está al alcance del proyecto, y habría que retirarla (ROADMAP,
INI-18, «Riesgo»). Por eso FR-036 obliga a poder apagar las apuestas con un ajuste.

## 2. Encaje en las plataformas

### Twitch

- **Predicciones nativas**: Twitch tiene una [API de Predicciones](https://dev.twitch.tv/docs/api/predictions) con
  puntos del canal y eventos en [EventSub](https://dev.twitch.tv/docs/eventsub/eventsub-subscription-types/)
  (inicio, progreso, cierre, fin). Una aplicación con permiso del streamer (`channel:manage:predictions`) puede
  crear, cerrar y resolver la predicción. Limitaciones: solo canales **afiliados o partners**, **una predicción a la
  vez** por canal y un número máximo de resultados por predicción (hasta 10; un torneo de 16 no cabe con un
  resultado por equipo).
- **Extensiones**: las [directrices de extensiones](https://dev.twitch.tv/docs/extensions/guidelines-and-policies/)
  prohíben el juego con premios de valor monetario y que los objetos se cambien por dinero. Los Bits no tienen valor
  en dinero y [no pueden usarse](https://legal.twitch.com/en/legal/bits-acceptable-use/) para entrar en sorteos o
  concursos. Una extensión donde se apuesten fragmentos que compran cosméticos de pago caería en zona gris.
- **Normas de la comunidad**: desde octubre de 2022 Twitch prohíbe retransmitir tragaperras, ruleta y dados de
  sitios sin licencia, y promocionar el juego con *skins* ([NPR](https://www.npr.org/2022/09/22/1124384092/twitch-bans-some-gambling-content-after-an-outcry-from-streamers),
  [guía de Twitch](https://www.twitch.tv/p/safety/education-portal/en/articles/gambling-education)). Un juego cuyo
  atractivo para el streamer sea «apostar» podría acabar con la etiqueta de contenido «Juego» o con problemas de
  moderación. Las Predicciones nativas no tienen ese riesgo: son una función de la propia plataforma.

### Kick

La documentación pública de Kick para desarrolladores es escasa y las fuentes no coinciden en si su API oficial
cubre encuestas y predicciones ([KickDevDocs](https://github.com/KickEngineering/KickDevDocs/issues/332),
[SAMMI](https://sammi.solutions/extensions/social/kick)). Las integraciones de terceros mezclan API oficial y métodos
no documentados que pueden romperse. Además, Kick es conocida por su relación con los casinos en línea, lo que
pesaría en la imagen del juego. **No es una base fiable hoy**; se revisa cuando publique una API estable.

## 3. Opciones

| Opción | Qué es | Coste | Riesgo legal | Riesgo de abuso | Recomendación |
|---|---|---|---|---|---|
| **A. Predicciones de Twitch** | El juego abre una predicción en el canal del streamer al empezar el torneo («¿Quién gana?») y la resuelve con el campeón | Bajo: vincular la cuenta de Twitch del streamer (OAuth) y dos llamadas | Ninguno para el proyecto: son puntos del canal | Ninguno sobre la economía del juego | **Sí, primera fase** |
| **B. Bote de fragmentos de espectadores** | Espectadores con cuenta en el juego (vinculada a Twitch) apuestan fragmentos; el bote se reparte entre los que aciertan | Alto: vincular cuentas, panel de apuesta en la web o en una extensión, cierre de apuestas al empezar, reparto | **Medio-alto** (sección 1) | Alto: cuentas múltiples, traspasos de fragmentos, información del propio streamer | Solo tras revisión legal, con topes y si los fragmentos siguen sin venderse |
| **C. Predicción sin bote** | Los espectadores aciertan el ganador y reciben un premio fijo pequeño (o un logro) que paga el juego, sin arriesgar nada | Medio | Bajo: no se arriesga nada, no hay transferencia | Medio: cuentas múltiples para cobrar el premio | Alternativa a B si la revisión legal no lo aprueba |

**Problemas comunes a B y C** (por eso no se implementan en esta spec):

- **Información privilegiada**: el streamer y sus amigos en la partida saben cosas (alineaciones, quién se ha
  desconectado) antes que los espectadores. Las apuestas DEBERÍAN cerrarse al terminar el draft, antes del primer
  partido.
- **Resultados amañados**: si el bote de espectadores es grande, a un jugador le puede compensar perder (su amigo
  apostó contra él). Con la opción B el bote debería tener un tope por espectador y por torneo.
- **Retardo del directo**: la retransmisión va con segundos de retraso; el cierre de apuestas lo marca el servidor,
  nunca lo que se ve en el directo.
- **Menores**: Twitch admite usuarios desde 13 años; una apuesta abierta a espectadores llega a menores. El juego
  pide edad y términos desde la 017, pero un espectador sin cuenta no pasa por ahí.

## 4. Recomendación

1. **Ahora (esta spec)**: nada de apuestas de espectadores. Sí, la apuesta entre jugadores de FR-030 a FR-036,
   apagable con un ajuste, y revisión legal antes de abrir la beta al público.
2. **Siguiente spec (tras la beta)**: opción **A**, Predicciones de Twitch. Le da al streamer lo que busca (que el
   chat participe y siga el torneo) sin tocar la economía de fragmentos. Requiere: vincular la cuenta de Twitch del
   anfitrión, abrir la predicción al terminar el draft con los equipos como resultados (si hay más de 10, los 10
   primeros por media o «¿Gana un humano o un NPC?») y resolverla con el campeón; si el torneo se cancela, la
   predicción se cancela y Twitch devuelve los puntos.
3. **Más adelante**: opción B o C solo si (a) los fragmentos siguen sin venderse con dinero, (b) un abogado lo
   revisa y (c) se mide antes el abuso con las apuestas entre jugadores. Kick, cuando tenga una API estable.

## 5. Decisión (2026-12-06)

Aceptada la recomendación. Richard decide:

- **Apuestas entre jugadores**: se activan, pero solo para quien tenga el pase premium activo (el «pase de
  temporada»). El servidor rechaza con `APUESTA_SOLO_PREMIUM` crear o unirse a una partida con apuesta sin él. El
  ajuste `apuestas` sigue **apagado** por defecto hasta la revisión legal; en desarrollo se enciende con
  `pnpm --filter @fbd/server ajuste apuestas activadas`.
- **Apuestas de espectadores en Twitch**: de momento, opción **A** (Predicciones de Twitch con los puntos del canal),
  en una spec posterior a la beta. Nada de bote de fragmentos de espectadores (B y C) en esta spec.

## Fuentes

- [Ley 13/2011, de 27 de mayo, de regulación del juego (BOE)](https://www.boe.es/boe/dias/2011/05/28/pdfs/BOE-A-2011-9280.pdf)
- [DGOJ: actividades de juego reguladas](https://www.ordenacionjuego.es/en/node/2722)
- [Cremades & Calvo-Sotelo: ¿qué regula la Ley del Juego?](https://www.cremadescalvosotelo.com/insights/que-regula-la-ley-13-2011-de-27-de-mayo-de-regulacion-del-juego-la-ley-del-juego/)
- [PwC: Loot Boxes en España, avances y retrocesos](https://www.pwc.es/es/newlaw-pulse/entretenimiento-medios/regulacion-loot-boxes-espana-progresos-retrocesos-futuro-impredecible.html)
- [AZARplus: Proyecto de Ley Orgánica de protección de menores](https://www.azarplus.com/asi-es-el-proyecto-de-ley-organica-para-la-proteccion-de-las-personas-menores-de-edad/)
- [Twitch API: Predictions](https://dev.twitch.tv/docs/api/predictions)
- [Twitch: EventSub subscription types](https://dev.twitch.tv/docs/eventsub/eventsub-subscription-types/)
- [Twitch blog: Polls and Channel Points Predictions with API and EventSub](https://blog.twitch.tv/en/2021/05/24/polls-and-channel-points-predictions-have-leveled-up-with-twitch-api-and-eventsub-support)
- [Twitch: Extensions Guidelines & Policies](https://dev.twitch.tv/docs/extensions/guidelines-and-policies/)
- [Twitch: Bits Acceptable Use Policy](https://legal.twitch.com/en/legal/bits-acceptable-use/)
- [Twitch: Gambling Education Resource](https://www.twitch.tv/p/safety/education-portal/en/articles/gambling-education)
- [NPR: Twitch bans some gambling content (2022)](https://www.npr.org/2022/09/22/1124384092/twitch-bans-some-gambling-content-after-an-outcry-from-streamers)
- [KickDevDocs, issue #332](https://github.com/KickEngineering/KickDevDocs/issues/332)
- [SAMMI: extensión de Kick](https://sammi.solutions/extensions/social/kick)
