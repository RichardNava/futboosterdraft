-- Spec 017, lista de seguridad y cumplimiento: aceptación de los términos al registrarse (FR-058), baja de los correos de
-- avisos (FR-056) y tokens de recuperación con hash (SEG-046). Las cuentas existentes no tienen aceptación registrada.
ALTER TABLE "usuarios" ADD COLUMN "terminos_version" text;
--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "terminos_aceptados_en" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "avisos_correo" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
-- Los enlaces pendientes se guardaban en claro: se retiran (caducan en una hora y basta con pedir otro).
DELETE FROM "verificaciones" WHERE "identificador" LIKE 'reset-password:%';
