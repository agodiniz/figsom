-- Algoritmo do feed (lib/ranking.ts): o que cada figurinha rende quando aparece, a nota calculada disso e a ordem
-- já montada de cada visita ao feed.

-- Sinais do navegador por figurinha e dia, de qualquer pessoa (com ou sem conta): apareceu na tela, tocou com som,
-- ouviu o áudio até o fim, passou direto (pulo). Por dia para a nota pesar mais o recente.
CREATE TABLE IF NOT EXISTS sticker_signals_daily (
  "stickerId" TEXT NOT NULL REFERENCES stickers (id) ON DELETE CASCADE,
  day DATE NOT NULL DEFAULT CURRENT_DATE,
  impressions INTEGER NOT NULL DEFAULT 0,
  plays INTEGER NOT NULL DEFAULT 0,
  completes INTEGER NOT NULL DEFAULT 0,
  skips INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("stickerId", day)
);

CREATE INDEX IF NOT EXISTS sticker_signals_daily_day_idx ON sticker_signals_daily (day);

-- Nota de cada figurinha, recalculada de tempos em tempos (refreshScores):
-- exposure: aparições recentes (com decaimento); points: envios, pacotes, reações, comentários, áudio até o fim e
-- plays menos os pulos, também com decaimento; quality: a nota suavizada; trend: o que ela rendeu nos últimos dias.
CREATE TABLE IF NOT EXISTS sticker_scores (
  "stickerId" TEXT PRIMARY KEY REFERENCES stickers (id) ON DELETE CASCADE,
  exposure REAL NOT NULL DEFAULT 0,
  points REAL NOT NULL DEFAULT 0,
  quality REAL NOT NULL DEFAULT 0,
  trend REAL NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Uma linha só: quando a nota foi recalculada e a média de pontos por aparição (o ponto de partida das sem dados).
CREATE TABLE IF NOT EXISTS ranking_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  "refreshedAt" TIMESTAMPTZ NOT NULL DEFAULT 'epoch',
  prior REAL NOT NULL DEFAULT 0.05
);

INSERT INTO ranking_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- A ordem montada numa visita ao feed: as páginas seguintes cortam daqui, sem uma figurinha mudar de lugar no meio
-- da rolagem. Some depois de um dia.
CREATE TABLE IF NOT EXISTS feed_sessions (
  id TEXT PRIMARY KEY,
  ids TEXT[] NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS feed_sessions_created_idx ON feed_sessions ("createdAt");
