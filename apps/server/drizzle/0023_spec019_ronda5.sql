-- Spec 019, ronda 5: el Modo Ruleta admite 2 participantes (solo final) además de 4 (semifinales y final).
ALTER TABLE "partidas" DROP CONSTRAINT "partidas_num_participantes_ck";--> statement-breakpoint
ALTER TABLE "partidas" ADD CONSTRAINT "partidas_num_participantes_ck" CHECK (("modo" = 'liga' and "num_participantes" between 4 and 8)
        or ("modo" = 'playoff' and "num_participantes" in (4, 8, 16))
        or ("modo" = 'mixto' and "num_participantes" = 8)
        or ("modo" = 'duelos' and "num_participantes" in (4, 8, 16))
        or ("modo" = 'ruleta' and "num_participantes" in (2, 4)));
