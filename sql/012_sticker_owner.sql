-- Dono da figurinha: a conta de quem estava conectado ao criar. Sem conta (ou conta apagada), fica sem dono.
ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "userId" TEXT REFERENCES "user" (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS stickers_user_created_idx ON stickers ("userId", "createdAt" DESC);
