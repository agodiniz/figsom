-- Origem de figurinhas importadas, para o importador diário não publicar a mesma duas vezes.
ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "sourceHash" TEXT;
ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "sourceUrl" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS stickers_source_hash_key
  ON stickers ("sourceHash") WHERE "sourceHash" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS stickers_source_url_key
  ON stickers ("sourceUrl") WHERE "sourceUrl" IS NOT NULL;
