-- healthy: o bot marca false quando as respostas dele param de chegar a quem pediu (número bloqueado ou restrito que
-- continua conectado). O site só manda as pessoas para números no ar e saudáveis.
ALTER TABLE bot_numbers ADD COLUMN IF NOT EXISTS healthy BOOLEAN NOT NULL DEFAULT TRUE;

-- Pedidos ao bot do WhatsApp, compartilhados entre os números (principal e reserva): limites por pessoa e cota grátis
-- do dia. A pessoa entra só como hash do número (ou do chat, quando o WhatsApp não mostra o número). O próprio bot
-- apaga as linhas com mais de 2 dias.
CREATE TABLE IF NOT EXISTS bot_hits (
  bucket TEXT NOT NULL,
  "keyHash" TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS bot_hits_key_idx ON bot_hits (bucket, "keyHash", at DESC);
CREATE INDEX IF NOT EXISTS bot_hits_at_idx ON bot_hits (at);
