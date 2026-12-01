-- Pacotes de cada usuário. Um pacote junta figurinhas da galeria para mandar todas de uma vez pelo bot.
CREATE TABLE IF NOT EXISTS packs (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS packs_user_created_idx ON packs ("userId", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS pack_stickers (
  "packId" TEXT NOT NULL REFERENCES packs (id) ON DELETE CASCADE,
  "stickerId" TEXT NOT NULL REFERENCES stickers (id) ON DELETE CASCADE,
  "addedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("packId", "stickerId")
);

CREATE INDEX IF NOT EXISTS pack_stickers_pack_added_idx ON pack_stickers ("packId", "addedAt");
