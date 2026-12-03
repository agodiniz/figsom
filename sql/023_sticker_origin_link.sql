-- Link do vídeo (TikTok, Instagram) de onde a figurinha foi feita no site, já normalizado (lib/search-link.ts).
-- Sem índice único: o mesmo vídeo pode virar várias figurinhas. A busca do feed procura por ele e pelo sourceUrl.
ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "originLink" TEXT;

CREATE INDEX IF NOT EXISTS stickers_origin_link_idx ON stickers ("originLink") WHERE "originLink" IS NOT NULL;
