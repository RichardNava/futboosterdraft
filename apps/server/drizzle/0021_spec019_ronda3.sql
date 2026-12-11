-- Spec 019, ronda 3: packs de dorsos (y de cualquier tipo), carrusel de todos los cosméticos y sobres renombrados como
-- los dorsos (nombre de estilo en inglés y packs temáticos). Los sobres conservan dueños, favoritos, carruseles,
-- compras y el sobre de regalo de su expansión: se copia la fila con el id nuevo, se apunta todo a él y se borra la vieja.
ALTER TABLE "packs_cosmeticos" DROP CONSTRAINT "packs_cosmeticos_tipo_ck";
--> statement-breakpoint
ALTER TABLE "packs_cosmeticos" ADD CONSTRAINT "packs_cosmeticos_tipo_ck" CHECK ("tipo" in ('escudo','sobre','celebracion','dorso','marco','cesped'));
--> statement-breakpoint
-- Carrusel por tipo de cosmético: { "<tipo>": { "activo", "marcados", "baraja", "ultimo" } }; el del sobre sigue en sus columnas.
ALTER TABLE "perfiles_usuario" ADD COLUMN "carruseles" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
CREATE TEMP TABLE "sobres_renombrados" ("viejo" text PRIMARY KEY, "nuevo" text NOT NULL);
--> statement-breakpoint
INSERT INTO "sobres_renombrados" ("viejo", "nuevo") VALUES
  ('sobre-2', 'sobre-blue-foil'),
  ('sobre-3', 'sobre-purple-nebula'),
  ('sobre-5', 'sobre-holographic'),
  ('sobre-27', 'sobre-galaxy'),
  ('sobre-25', 'sobre-stardust'),
  ('sobre-synthwave', 'sobre-synthwave'),
  ('sobre-ciberpunk', 'sobre-cyberpunk'),
  ('sobre-11', 'sobre-pixel-art'),
  ('sobre-futbol-chibi', 'sobre-chibi'),
  ('sobre-6', 'sobre-steampunk'),
  ('sobre-cubismo', 'sobre-cubism'),
  ('sobre-8', 'sobre-bauhaus'),
  ('sobre-24', 'sobre-surrealism'),
  ('sobre-16', 'sobre-watercolor'),
  ('sobre-21', 'sobre-sketch'),
  ('sobre-9', 'sobre-pop-art'),
  ('sobre-15', 'sobre-american-comic'),
  ('sobre-18', 'sobre-anime'),
  ('sobre-20', 'sobre-child-book'),
  ('sobre-10', 'sobre-candy'),
  ('sobre-motivos-marinos', 'sobre-sea-life'),
  ('sobre-12', 'sobre-flowers'),
  ('sobre-13', 'sobre-birds'),
  ('sobre-14', 'sobre-dinosaurs'),
  ('sobre-26', 'sobre-enchanted-forest'),
  ('sobre-17', 'sobre-goalkeeper'),
  ('sobre-22', 'sobre-locker-room'),
  ('sobre-23', 'sobre-trophy'),
  ('sobre-19', 'sobre-blueprint'),
  ('sobre-tinta-y-trama', 'sobre-ink-n-weft'),
  ('sobre-29', 'sobre-ice'),
  ('sobre-30', 'sobre-earth'),
  ('sobre-31', 'sobre-fire'),
  ('sobre-32', 'sobre-water'),
  ('sobre-33', 'sobre-wind'),
  ('sobre-1', 'sobre-black-gold'),
  ('sobre-4', 'sobre-red-blaze'),
  ('sobre-7', 'sobre-impressionist'),
  ('sobre-28', 'sobre-golden-light');
--> statement-breakpoint
INSERT INTO "cosmeticos" ("id", "tipo", "nombre", "gratuito", "precio_centimos", "precio_fragmentos", "activo", "vendible", "orden", "datos")
  SELECT r."nuevo", c."tipo", c."nombre", c."gratuito", c."precio_centimos", c."precio_fragmentos", c."activo", c."vendible", c."orden", c."datos"
  FROM "cosmeticos" c JOIN "sobres_renombrados" r ON r."viejo" = c."id"
  ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
UPDATE "cosmeticos_usuario" t SET "cosmetico_id" = r."nuevo" FROM "sobres_renombrados" r WHERE t."cosmetico_id" = r."viejo";
--> statement-breakpoint
UPDATE "perfiles_usuario" t SET "sobre_favorito" = r."nuevo" FROM "sobres_renombrados" r WHERE t."sobre_favorito" = r."viejo";
--> statement-breakpoint
UPDATE "perfiles_usuario" t SET "sobre_ultimo" = r."nuevo" FROM "sobres_renombrados" r WHERE t."sobre_ultimo" = r."viejo";
--> statement-breakpoint
UPDATE "perfiles_usuario" SET
  "sobres_marcados" = coalesce((SELECT array_agg(coalesce(r."nuevo", u.x) ORDER BY u.i) FROM unnest("sobres_marcados") WITH ORDINALITY u(x, i) LEFT JOIN "sobres_renombrados" r ON r."viejo" = u.x), '{}'),
  "sobre_baraja" = coalesce((SELECT array_agg(coalesce(r."nuevo", u.x) ORDER BY u.i) FROM unnest("sobre_baraja") WITH ORDINALITY u(x, i) LEFT JOIN "sobres_renombrados" r ON r."viejo" = u.x), '{}')
  WHERE cardinality("sobres_marcados") > 0 OR cardinality("sobre_baraja") > 0;
--> statement-breakpoint
UPDATE "packs_cosmeticos" SET
  "cosmeticos" = (SELECT array_agg(coalesce(r."nuevo", u.x) ORDER BY u.i) FROM unnest("cosmeticos") WITH ORDINALITY u(x, i) LEFT JOIN "sobres_renombrados" r ON r."viejo" = u.x)
  WHERE "tipo" = 'sobre';
--> statement-breakpoint
UPDATE "colecciones" t SET "sobre_regalo" = r."nuevo" FROM "sobres_renombrados" r WHERE t."sobre_regalo" = r."viejo";
--> statement-breakpoint
UPDATE "compras" t SET "producto_id" = r."nuevo" FROM "sobres_renombrados" r WHERE t."producto_tipo" = 'cosmetico' AND t."producto_id" = r."viejo";
--> statement-breakpoint
DELETE FROM "cosmeticos" c USING "sobres_renombrados" r WHERE c."id" = r."viejo" AND r."viejo" <> r."nuevo";
--> statement-breakpoint
DROP TABLE "sobres_renombrados";
