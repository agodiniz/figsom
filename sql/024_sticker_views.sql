-- Figurinhas que cada conta já viu no feed, para mostrar primeiro as que ela não viu em qualquer aparelho.
-- "completed": assistiu até o fim pelo menos uma vez (sinal de gosto, junto com envios e pacotes).
-- A própria rota de gravação (/api/stickers/vistas) apaga o que passa de 180 dias.
CREATE TABLE IF NOT EXISTS sticker_views (
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "stickerId" TEXT NOT NULL REFERENCES stickers (id) ON DELETE CASCADE,
  "seenAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY ("userId", "stickerId")
);

CREATE INDEX IF NOT EXISTS sticker_views_user_seen_idx ON sticker_views ("userId", "seenAt" DESC);
CREATE INDEX IF NOT EXISTS sticker_sends_user_idx ON sticker_sends ("userId", "createdAt" DESC) WHERE "userId" IS NOT NULL;
