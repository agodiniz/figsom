-- Um sinal de vida por número do bot. Cada cópia do bot grava o próprio número e a hora a cada minuto enquanto está
-- conectada. O site manda as pessoas para o número no ar de menor prioridade (0 = principal, 1 = reserva, ...).
-- bot_status (013) continua sendo gravado por qualquer bot, para versões antigas do site.
CREATE TABLE IF NOT EXISTS bot_numbers (
  number TEXT PRIMARY KEY CHECK (number ~ '^[0-9]{10,15}$'),
  priority INTEGER NOT NULL DEFAULT 0,
  "seenAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS bot_numbers_live_idx ON bot_numbers (priority, "seenAt" DESC);
