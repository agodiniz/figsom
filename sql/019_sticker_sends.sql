-- Código de rastreio de cada figurinha enviada pelo bot (bot/src/trace.ts). O código vai no EXIF do WebP;
-- aqui fica de qual figurinha e de quem foi o pedido. O número do WhatsApp entra só como hash.
-- O próprio bot apaga as linhas com mais de 6 meses.
CREATE TABLE IF NOT EXISTS sticker_sends (
  "traceId" UUID PRIMARY KEY,
  "stickerId" TEXT REFERENCES stickers(id) ON DELETE SET NULL,
  "userId" TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  "requesterHash" TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('site', 'pacote', 'link')),
  note TEXT,
  watermarked BOOLEAN NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sticker_sends_created_idx ON sticker_sends ("createdAt");
CREATE INDEX IF NOT EXISTS sticker_sends_requester_idx ON sticker_sends ("requesterHash", "createdAt" DESC);
