-- Link de um toque que o bot manda no chat (/whatsapp/<token>): abre o cadastro com o celular preenchido e confirma
-- este WhatsApp na conta, sem o código separado. Quem recebeu o link no chat do bot provou que é dono do número.
-- Guarda só o sha256 do token. Vale 30 minutos e uma vez só.
CREATE TABLE IF NOT EXISTS whatsapp_links (
  "tokenHash" TEXT PRIMARY KEY,
  -- 55DDDNÚMERO, com o 9, igual ao celular da conta.
  phone TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "usedAt" TIMESTAMPTZ,
  "usedBy" TEXT REFERENCES "user" (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS whatsapp_links_expires_idx ON whatsapp_links ("expiresAt");
