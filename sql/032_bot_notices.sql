-- Avisos do bot que vão uma vez só por pessoa, para sempre (hoje, "Quer sem o selo?" com o link da compra). Mandar o
-- mesmo link em toda figurinha grátis parece disparo em massa e ajuda o WhatsApp a bloquear o número do bot.
-- A pessoa entra só como hash do número (ou do chat), como em bot_hits. Fica fora da limpeza de 2 dias de bot_hits.
CREATE TABLE IF NOT EXISTS bot_notices (
  bucket TEXT NOT NULL,
  "keyHash" TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (bucket, "keyHash")
);
