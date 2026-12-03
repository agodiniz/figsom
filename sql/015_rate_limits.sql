-- Limites de pedidos compartilhados entre as instâncias da Vercel (a memória de cada função não basta).
-- Janela fixa por chave; linhas velhas são apagadas de vez em quando pela própria aplicação.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  "windowStart" TIMESTAMPTZ NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (key, "windowStart")
);

CREATE INDEX IF NOT EXISTS rate_limits_window_idx ON rate_limits ("windowStart");

-- Tabela do Better Auth para rateLimit.storage = "database" (login, cadastro, reset de senha).
CREATE TABLE IF NOT EXISTS "rateLimit" (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  count INTEGER NOT NULL,
  "lastRequest" BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS rate_limit_last_request_idx ON "rateLimit" ("lastRequest");
