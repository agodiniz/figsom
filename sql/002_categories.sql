ALTER TABLE stickers ADD COLUMN IF NOT EXISTS category TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stickers_category_check') THEN
    ALTER TABLE stickers ADD CONSTRAINT stickers_category_check CHECK (
      category IS NULL OR category IN (
        'memes', 'reacoes', 'bom-dia', 'amor', 'futebol', 'musica',
        'filmes-series', 'desenhos', 'animais', 'outros'
      )
    );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS stickers_category_created_at_idx ON stickers (category, "createdAt" DESC);
