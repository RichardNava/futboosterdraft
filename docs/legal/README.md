# Textos legales

Borradores de los textos legales del juego (spec 017, lista de seguridad y cumplimiento). **No son textos aprobados**: los
ha redactado un agente a partir de lo que el sistema hace hoy, y necesitan revisión legal antes de publicarse.

| Fichero | Página de la web | Pendiente |
|---|---|---|
| [privacidad.md](privacidad.md) | `/privacidad` | Proveedores, plazos de conservación |
| [terminos.md](terminos.md) | `/terminos` | Derechos de imagen, responsabilidad, ley aplicable |
| [reembolsos.md](reembolsos.md) | `/reembolsos` | Pasarela de pago (INI-12), plazos y criterios |
| [aviso-legal.md](aviso-legal.md) | `/aviso-legal` | Solo la revisión legal |

## Cómo se publican

1. Rellena cada `[PENDIENTE: …]` y pasa los textos por una revisión legal.
2. Cambia la fecha del borrador por la de la versión aprobada.
3. En `apps/server/src/auth/auth.ts`, cambia `VERSION_TERMINOS` por esa fecha. Las cuentas nuevas guardarán esa versión al
   aceptarlos. Pedir de nuevo la aceptación a las cuentas anteriores está pendiente (ver
   [cumplimiento.md](../../specs/017-auditoria-seguridad-roles/cumplimiento.md)).
4. En `apps/web/src/pantallas/TextoLegal.tsx`, pon `TEXTOS_LEGALES_PUBLICADOS` a `true`.

Mientras sea `false`, en producción las cuatro páginas dicen que el texto está en revisión. En desarrollo muestran el
borrador con un aviso.
