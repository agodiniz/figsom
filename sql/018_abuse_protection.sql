-- Proteção contra abuso (README, "Moderação").

-- Registro de quem publicou (Marco Civil, art. 15): IP junto com "createdAt", guardado por 6 meses e depois
-- apagado pelo próprio site (lib/publish-log.ts).
ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "publisherIp" TEXT;
CREATE INDEX IF NOT EXISTS stickers_publisher_ip_created_idx ON stickers ("createdAt") WHERE "publisherIp" IS NOT NULL;

-- Denúncia de conta confiável (com e-mail confirmado e mais de 7 dias): só ela tira do ar sozinha quando o
-- motivo é grave. Sem conta, motivo grave precisa de 2 pessoas (lib/reports.ts).
ALTER TABLE sticker_reports ADD COLUMN IF NOT EXISTS trusted BOOLEAN NOT NULL DEFAULT FALSE;

-- Pedidos de remoção pela página /remocao (direitos autorais, ordem judicial, conteúdo sobre a pessoa).
CREATE TABLE IF NOT EXISTS removal_requests (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  links TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('direitos', 'pessoal', 'ilegal', 'judicial', 'outro')),
  details TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "resolvedAt" TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS removal_requests_open_idx ON removal_requests ("createdAt" DESC) WHERE "resolvedAt" IS NULL;
