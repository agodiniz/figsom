CREATE TABLE IF NOT EXISTS stickers (
  id TEXT PRIMARY KEY,
  title TEXT,
  "thumbnailUrl" TEXT NOT NULL,
  "videoUrl" TEXT NOT NULL,
  "whatsappUrl" TEXT,
  duration DOUBLE PRECISION NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "whatsappUrl" TEXT;

UPDATE stickers
SET "whatsappUrl" = "videoUrl"
WHERE "whatsappUrl" IS NULL;

ALTER TABLE stickers ALTER COLUMN "whatsappUrl" SET NOT NULL;

CREATE INDEX IF NOT EXISTS stickers_created_at_idx ON stickers ("createdAt" DESC);
