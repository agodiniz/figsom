-- Denúncias. Figurinha com denúncia grave (1) ou com 3 denúncias de pessoas diferentes sai do ar
-- ("hiddenAt") até alguém revisar. Ver README, "Moderação".
ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "hiddenAt" TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS sticker_reports (
  "stickerId" TEXT NOT NULL REFERENCES stickers (id) ON DELETE CASCADE,
  -- Conta de quem denunciou ou, sem conta, hash do IP. Uma denúncia por pessoa por figurinha.
  reporter TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('ilegal', 'sexual', 'odio', 'direitos', 'spam', 'outro')),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("stickerId", reporter)
);

CREATE INDEX IF NOT EXISTS sticker_reports_created_idx ON sticker_reports ("createdAt" DESC);
-- Revisão: figurinhas ocultas, mais recentes primeiro.
CREATE INDEX IF NOT EXISTS stickers_hidden_idx ON stickers ("hiddenAt" DESC) WHERE "hiddenAt" IS NOT NULL;
