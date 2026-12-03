-- O celular da conta só vale para o bot depois de confirmado pelo próprio WhatsApp: a pessoa gera um código
-- no site e manda ao bot desse número. Sem isso, qualquer um cadastrava o número de outra pessoa e via no
-- próprio extrato o que ela pedia ao bot (ou gastava as grátis dela).
-- Contas antigas começam sem confirmação e precisam confirmar uma vez.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "phoneVerified" BOOLEAN NOT NULL DEFAULT FALSE;

-- Um número confirmado pertence a uma conta só.
CREATE UNIQUE INDEX IF NOT EXISTS user_phone_verified_idx ON "user" (phone) WHERE "phoneVerified";

-- Código pendente de cada conta (um por vez). Guarda só o sha256 do código, que vale 30 minutos.
CREATE TABLE IF NOT EXISTS phone_confirmations (
  "userId" TEXT PRIMARY KEY REFERENCES "user" (id) ON DELETE CASCADE,
  "codeHash" TEXT NOT NULL UNIQUE,
  "expiresAt" TIMESTAMPTZ NOT NULL
);
