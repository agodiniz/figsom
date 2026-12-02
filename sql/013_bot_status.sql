-- Sinal de vida do bot do WhatsApp: ele grava a hora a cada minuto enquanto está conectado. Uma linha só.
CREATE TABLE IF NOT EXISTS bot_status (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  "seenAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
