-- Envios por figurinha: o feed mostra quantas vezes cada uma foi mandada e ordena "Em alta" pelos últimos 7 dias.
CREATE INDEX IF NOT EXISTS sticker_sends_sticker_idx ON sticker_sends ("stickerId", "createdAt" DESC);
