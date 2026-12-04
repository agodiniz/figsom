-- Convite: cada conta tem um código para o link /convite/<código>. Quem cria conta por esse link fica ligado a quem
-- convidou. O convite só vale (convertedAt) quando a pessoa convidada confirma o WhatsApp no bot e recebe a primeira
-- figurinha: clique e cadastro não contam. A recompensa é figurinha grátis a mais no dia, nunca crédito.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "inviteCode" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS user_invite_code_idx ON "user" ("inviteCode") WHERE "inviteCode" IS NOT NULL;

CREATE TABLE IF NOT EXISTS invites (
  -- Uma conta é convidada por uma pessoa só.
  "inviteeId" TEXT PRIMARY KEY REFERENCES "user" (id) ON DELETE CASCADE,
  "inviterId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "convertedAt" TIMESTAMPTZ,
  -- Hash do WhatsApp que converteu: o mesmo número não converte duas vezes, nem trocando de conta.
  "phoneHash" TEXT,
  CHECK ("inviteeId" <> "inviterId")
);

CREATE INDEX IF NOT EXISTS invites_inviter_idx ON invites ("inviterId", "convertedAt");
CREATE UNIQUE INDEX IF NOT EXISTS invites_phone_idx ON invites ("phoneHash") WHERE "phoneHash" IS NOT NULL;
