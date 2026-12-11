-- Spec 019, ronda 4: los modos de juego de pago (de momento, la Ruleta) se compran aparte en la tienda y quedan en la
-- cuenta para siempre. Sin compra (`compra_id` null) solo para entregas de cortesía y pruebas.
CREATE TABLE "modos_usuario" (
  "usuario_id" text NOT NULL REFERENCES "usuarios"("id") ON DELETE CASCADE,
  "modo" text NOT NULL,
  "compra_id" uuid REFERENCES "compras"("id"),
  "adquirido_en" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "modos_usuario_pk" PRIMARY KEY ("usuario_id", "modo"),
  CONSTRAINT "modos_usuario_modo_ck" CHECK ("modo" in ('ruleta'))
);
--> statement-breakpoint
ALTER TABLE "compras" DROP CONSTRAINT "compras_producto_tipo_ck";
--> statement-breakpoint
ALTER TABLE "compras" ADD CONSTRAINT "compras_producto_tipo_ck" CHECK ("producto_tipo" in ('coleccion','sobre','fragmentos','cosmetico','pack_cosmeticos','pase_premium','modo'));
--> statement-breakpoint
ALTER TABLE "movimientos_fragmentos" DROP CONSTRAINT "movimientos_fragmentos_motivo_ck";
--> statement-breakpoint
ALTER TABLE "movimientos_fragmentos" ADD CONSTRAINT "movimientos_fragmentos_motivo_ck"
  CHECK ("motivo" in ('recompensa_torneo','desfragmentacion','duplicado','compra_fragmentos','compra_sobre','compra_cosmetico','compra_coleccion','nivel_rareza','devolucion_nivel_rareza','compra_pase_premium','entrega_betatester','apuesta_retenida','apuesta_devuelta','bote','compra_modo'));
