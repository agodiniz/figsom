-- Reações às figurinhas (como no LinkedIn): cada conta tem no máximo uma por figurinha e pode trocar.
-- A lista é a mesma de lib/reactions.ts. Reações de gosto (não triste/raiva) entram nas categorias preferidas.
CREATE TABLE IF NOT EXISTS sticker_reactions (
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "stickerId" TEXT NOT NULL REFERENCES stickers (id) ON DELETE CASCADE,
  reaction TEXT NOT NULL CONSTRAINT sticker_reactions_reaction_check
    CHECK (reaction IN ('amei', 'kkkk', 'brabo', 'uau', 'triste', 'raiva')),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("userId", "stickerId")
);

-- Total e reações mais usadas de cada figurinha do feed.
CREATE INDEX IF NOT EXISTS sticker_reactions_sticker_idx ON sticker_reactions ("stickerId", reaction);
-- Gosto da conta nos últimos 90 dias.
CREATE INDEX IF NOT EXISTS sticker_reactions_user_idx ON sticker_reactions ("userId", "createdAt" DESC);
