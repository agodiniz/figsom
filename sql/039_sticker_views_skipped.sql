-- A conta passou direto pela figurinha no modo Assistir (menos de 3 s, sem ouvir): o feed dela mostra menos parecidas
-- com essa (lib/ranking.ts). Ouvir até o fim depois desfaz.
ALTER TABLE sticker_views ADD COLUMN IF NOT EXISTS skipped BOOLEAN NOT NULL DEFAULT FALSE;
