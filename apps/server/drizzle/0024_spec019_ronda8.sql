-- Spec 019, ronda 8: los packs de cosméticos también se pagan con fragmentos (el seed pone el precio de cada uno).
ALTER TABLE "packs_cosmeticos" ADD COLUMN "precio_fragmentos" integer NOT NULL DEFAULT 1000;--> statement-breakpoint
ALTER TABLE "packs_cosmeticos" ALTER COLUMN "precio_fragmentos" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "packs_cosmeticos" DROP CONSTRAINT "packs_cosmeticos_precio_ck";--> statement-breakpoint
ALTER TABLE "packs_cosmeticos" ADD CONSTRAINT "packs_cosmeticos_precio_ck" CHECK ("precio_centimos" > 0 and "precio_fragmentos" > 0);
