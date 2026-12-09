-- Figurinhas enviadas para amigos dentro do app (só entre quem se segue mutuamente: a API confere). Quem recebe vê em
-- /recebidas, com um ponto no avatar enquanto tem envio não visto. Mandar de novo a mesma figurinha para a mesma
-- pessoa só sobe o envio para o topo (e volta a ser novidade).
CREATE TABLE IF NOT EXISTS sticker_shares (
  "senderId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "recipientId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "stickerId" TEXT NOT NULL REFERENCES stickers (id) ON DELETE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "seenAt" TIMESTAMPTZ,
  PRIMARY KEY ("senderId", "recipientId", "stickerId"),
  CHECK ("senderId" <> "recipientId")
);

-- A caixa de quem recebe, das mais novas, e a contagem das não vistas.
CREATE INDEX IF NOT EXISTS sticker_shares_recipient_idx ON sticker_shares ("recipientId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS sticker_shares_unseen_idx ON sticker_shares ("recipientId") WHERE "seenAt" IS NULL;
