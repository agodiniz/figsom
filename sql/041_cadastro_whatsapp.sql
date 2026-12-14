-- Cadastro pelo WhatsApp: a pessoa informa o celular no site, manda "ENTRAR-<código>" ao bot e toca no link que o bot
-- responde. O toque cria a conta (ou entra na que já tem esse número confirmado), sem e-mail nem senha.
CREATE TABLE IF NOT EXISTS login_requests (
  -- sha256 do código. O código em si só existe no aparelho de quem pediu.
  "codeHash" TEXT PRIMARY KEY,
  -- 55DDDNÚMERO digitado no site.
  phone TEXT NOT NULL,
  -- Figurinha que a pessoa acabou de criar sem conta: passa a ser dela quando entrar.
  "stickerId" TEXT REFERENCES stickers (id) ON DELETE SET NULL,
  "returnPath" TEXT,
  -- Convite e id do PostHog vão aqui porque o link pode abrir em outro navegador, sem os cookies.
  "inviteCode" TEXT,
  "anonId" TEXT,
  -- O que o bot respondeu, para a tela que está esperando: 'enviado' ou 'numero_diferente'.
  "botState" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "usedAt" TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS login_requests_expires_idx ON login_requests ("expiresAt");

ALTER TABLE whatsapp_links
  ADD COLUMN IF NOT EXISTS "loginRequest" TEXT REFERENCES login_requests ("codeHash") ON DELETE SET NULL;

-- Conta criada pelo WhatsApp marca "tenho 18 anos ou mais" em vez de digitar a idade.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "adultoConfirmadoEm" TIMESTAMPTZ;

-- Segredo de quem publicou sem conta, para assumir a figurinha depois (sha256). Apagado quando ela ganha dono.
ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "claimHash" TEXT;
