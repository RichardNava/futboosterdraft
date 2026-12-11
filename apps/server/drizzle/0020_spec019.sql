-- Spec 019 (data-model §1–§8): salas públicas, modalidades, apuestas, plazos en minutos, Modo Ruleta, copias de la
-- modalidad independiente, expulsiones, recompensas por torneo y cosméticos de dorso, marco y césped. Aditiva: las
-- partidas en curso quedan compartidas, sin apuesta y con su plazo en minutos.
ALTER TABLE "partidas" ADD COLUMN "publica" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "partidas" ADD COLUMN "publicada_en" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "partidas" ADD COLUMN "modalidad" text DEFAULT 'compartida' NOT NULL;
--> statement-breakpoint
ALTER TABLE "partidas" ADD COLUMN "apuesta" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "partidas" ADD COLUMN "plazo_jornada_min" integer DEFAULT 60 NOT NULL;
--> statement-breakpoint
-- La columna en horas se queda sin uso hasta una migración posterior (R12).
UPDATE "partidas" SET "plazo_jornada_min" = "plazo_jornada_horas" * 60;
--> statement-breakpoint
ALTER TABLE "partidas" ADD COLUMN "tipo_ruleta" text;
--> statement-breakpoint
ALTER TABLE "partidas" ADD COLUMN "partida_origen_id" uuid REFERENCES "partidas"("id");
--> statement-breakpoint
ALTER TABLE "partidas" ADD CONSTRAINT "partidas_modalidad_ck" CHECK ("modalidad" in ('compartida','independiente'));
--> statement-breakpoint
ALTER TABLE "partidas" ADD CONSTRAINT "partidas_apuesta_ck" CHECK ("apuesta" between 0 and 20 and ("apuesta" = 0 or "modalidad" = 'compartida'));
--> statement-breakpoint
ALTER TABLE "partidas" ADD CONSTRAINT "partidas_tipo_ruleta_ck" CHECK (("tipo_ruleta" is null or "tipo_ruleta" in ('comun','individual')) and ("modo" <> 'ruleta' or "tipo_ruleta" is not null));
--> statement-breakpoint
ALTER TABLE "partidas" DROP CONSTRAINT "partidas_modo_ck";
--> statement-breakpoint
ALTER TABLE "partidas" ADD CONSTRAINT "partidas_modo_ck" CHECK ("modo" in ('liga','playoff','mixto','duelos','ruleta'));
--> statement-breakpoint
ALTER TABLE "partidas" DROP CONSTRAINT "partidas_num_participantes_ck";
--> statement-breakpoint
ALTER TABLE "partidas" ADD CONSTRAINT "partidas_num_participantes_ck" CHECK (("modo" = 'liga' and "num_participantes" between 4 and 8)
        or ("modo" = 'playoff' and "num_participantes" in (4, 8, 16))
        or ("modo" = 'mixto' and "num_participantes" = 8)
        or ("modo" = 'duelos' and "num_participantes" in (4, 8, 16))
        or ("modo" = 'ruleta' and "num_participantes" = 4));
--> statement-breakpoint
ALTER TABLE "partidas" DROP CONSTRAINT "partidas_estado_ck";
--> statement-breakpoint
ALTER TABLE "partidas" ADD CONSTRAINT "partidas_estado_ck" CHECK ("estado" in ('buscando','en_draft','en_torneo','en_copias','terminada','cancelada','abandonada'));
--> statement-breakpoint
CREATE INDEX "partidas_publicas_idx" ON "partidas" ("estado") WHERE "publica";
--> statement-breakpoint
CREATE INDEX "partidas_origen_idx" ON "partidas" ("partida_origen_id");
--> statement-breakpoint
ALTER TABLE "participantes" ADD COLUMN "apuesta_estado" text;
--> statement-breakpoint
ALTER TABLE "participantes" ADD CONSTRAINT "participantes_apuesta_estado_ck" CHECK ("apuesta_estado" is null or "apuesta_estado" in ('retenida','devuelta','perdida','cobrada'));
--> statement-breakpoint
ALTER TABLE "participantes" ADD COLUMN "plazos_sin_jugar" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "participantes" ADD COLUMN "origen_participante_id" uuid;
--> statement-breakpoint
ALTER TABLE "participantes" ADD COLUMN "dorso" text REFERENCES "cosmeticos"("id");
--> statement-breakpoint
ALTER TABLE "participantes" ADD COLUMN "marco" text REFERENCES "cosmeticos"("id");
--> statement-breakpoint
ALTER TABLE "participantes" ADD COLUMN "cesped" text REFERENCES "cosmeticos"("id");
--> statement-breakpoint
CREATE TABLE "expulsiones" (
  "partida_id" uuid NOT NULL REFERENCES "partidas"("id") ON DELETE cascade,
  "usuario_id" text NOT NULL REFERENCES "usuarios"("id") ON DELETE cascade,
  "por_usuario_id" text NOT NULL REFERENCES "usuarios"("id") ON DELETE cascade,
  "creada_en" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "expulsiones_pk" PRIMARY KEY ("partida_id", "usuario_id")
);
--> statement-breakpoint
CREATE TABLE "recompensas_torneo" (
  "partida_id" uuid NOT NULL REFERENCES "partidas"("id") ON DELETE cascade,
  "usuario_id" text NOT NULL REFERENCES "usuarios"("id") ON DELETE cascade,
  "puesto" text NOT NULL,
  "fragmentos" integer NOT NULL,
  "desglose" jsonb NOT NULL,
  "rivales_humanos" text[] DEFAULT '{}'::text[] NOT NULL,
  "version_economia" integer NOT NULL,
  "creada_en" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "recompensas_torneo_pk" PRIMARY KEY ("partida_id", "usuario_id"),
  CONSTRAINT "recompensas_torneo_puesto_ck" CHECK ("puesto" in ('campeon','subcampeon','semifinal','participa')),
  CONSTRAINT "recompensas_torneo_fragmentos_ck" CHECK ("fragmentos" >= 0)
);
--> statement-breakpoint
CREATE INDEX "recompensas_torneo_usuario_idx" ON "recompensas_torneo" ("usuario_id", "creada_en");
--> statement-breakpoint
CREATE TABLE "ruletas" (
  "partida_id" uuid PRIMARY KEY NOT NULL REFERENCES "partidas"("id") ON DELETE cascade,
  "tipo" text NOT NULL,
  "condiciones" jsonb NOT NULL,
  "version" integer NOT NULL,
  "ronda" integer DEFAULT 1 NOT NULL,
  "vence_en" timestamp with time zone,
  CONSTRAINT "ruletas_tipo_ck" CHECK ("tipo" in ('comun','individual')),
  CONSTRAINT "ruletas_ronda_ck" CHECK ("ronda" between 1 and 12)
);
--> statement-breakpoint
CREATE TABLE "tiradas" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "partida_id" uuid NOT NULL REFERENCES "partidas"("id") ON DELETE cascade,
  "ronda" integer NOT NULL,
  "participante_id" uuid NOT NULL REFERENCES "participantes"("id") ON DELETE cascade,
  "giro" integer DEFAULT 1 NOT NULL,
  "condicion" jsonb,
  "ofertas" integer[] NOT NULL,
  "eleccion" integer,
  "hueco" text,
  "origen" text,
  "creada_en" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "tiradas_ronda_ck" CHECK ("ronda" between 1 and 11),
  CONSTRAINT "tiradas_origen_ck" CHECK ("origen" is null or "origen" in ('manual','auto','npc'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "tiradas_ronda_participante_uq" ON "tiradas" ("partida_id", "ronda", "participante_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "tiradas_eleccion_uq" ON "tiradas" ("partida_id", "eleccion") WHERE "eleccion" is not null;
--> statement-breakpoint
ALTER TABLE "movimientos_fragmentos" DROP CONSTRAINT "movimientos_fragmentos_motivo_ck";
--> statement-breakpoint
ALTER TABLE "movimientos_fragmentos" ADD CONSTRAINT "movimientos_fragmentos_motivo_ck"
  CHECK ("motivo" in ('recompensa_torneo','desfragmentacion','duplicado','compra_fragmentos','compra_sobre','compra_cosmetico','compra_coleccion','nivel_rareza','devolucion_nivel_rareza','compra_pase_premium','entrega_betatester','apuesta_retenida','apuesta_devuelta','bote'));
--> statement-breakpoint
CREATE UNIQUE INDEX "movimientos_apuesta_retenida_uq" ON "movimientos_fragmentos" ("referencia") WHERE "motivo" = 'apuesta_retenida';
--> statement-breakpoint
CREATE UNIQUE INDEX "movimientos_apuesta_devuelta_uq" ON "movimientos_fragmentos" ("referencia") WHERE "motivo" = 'apuesta_devuelta';
--> statement-breakpoint
CREATE UNIQUE INDEX "movimientos_bote_uq" ON "movimientos_fragmentos" ("usuario_id", "motivo", "referencia") WHERE "motivo" = 'bote';
--> statement-breakpoint
ALTER TABLE "cosmeticos" DROP CONSTRAINT "cosmeticos_tipo_ck";
--> statement-breakpoint
ALTER TABLE "cosmeticos" ADD CONSTRAINT "cosmeticos_tipo_ck" CHECK ("tipo" in ('escudo','sobre','celebracion','dorso','marco','cesped'));
--> statement-breakpoint
ALTER TABLE "perfiles_usuario" ADD COLUMN "dorso" text REFERENCES "cosmeticos"("id");
--> statement-breakpoint
ALTER TABLE "perfiles_usuario" ADD COLUMN "marco" text REFERENCES "cosmeticos"("id");
--> statement-breakpoint
ALTER TABLE "perfiles_usuario" ADD COLUMN "cesped" text REFERENCES "cosmeticos"("id");
--> statement-breakpoint
ALTER TABLE "perfiles_usuario" ADD COLUMN "apuestas_explicadas_en" timestamp with time zone;
--> statement-breakpoint
-- Fondo alternativo de la carta (R20); null = el genérico de su demarcación.
ALTER TABLE "jugadores" ADD COLUMN "imagen_bg_alt" text;
--> statement-breakpoint
ALTER TABLE "avisos" DROP CONSTRAINT "avisos_tipo_ck";
--> statement-breakpoint
ALTER TABLE "avisos" ADD CONSTRAINT "avisos_tipo_ck"
  CHECK ("tipo" in ('jornada_abierta','rival_listo','plazo_proximo','partido_auto_resuelto','torneo_terminado','dorsal_asignado','baja_sustituida','partida_cerrada','expulsado'));
