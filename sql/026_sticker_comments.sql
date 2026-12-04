-- Comentários nas figurinhas, com um nível de resposta (como Instagram e TikTok): resposta de resposta vira resposta
-- do mesmo comentário. Só conta comenta. Ver lib/comments.ts e README, "Comentários".
CREATE TABLE IF NOT EXISTS sticker_comments (
  id TEXT PRIMARY KEY,
  "stickerId" TEXT NOT NULL REFERENCES stickers (id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  -- Comentário respondido. Apagar o comentário apaga as respostas.
  "parentId" TEXT REFERENCES sticker_comments (id) ON DELETE CASCADE,
  -- O mesmo limite de COMMENT_MAX_LENGTH (lib/comments.ts), contado em caracteres.
  body TEXT NOT NULL CONSTRAINT sticker_comments_body_check CHECK (char_length(body) BETWEEN 1 AND 300),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Saiu do ar por denúncia, até alguém revisar (README, Moderação).
  "hiddenAt" TIMESTAMPTZ
);

-- Comentários de uma figurinha, mais novos primeiro, e as respostas de cada um.
CREATE INDEX IF NOT EXISTS sticker_comments_sticker_idx ON sticker_comments ("stickerId", "createdAt" DESC, id DESC)
  WHERE "parentId" IS NULL AND "hiddenAt" IS NULL;
CREATE INDEX IF NOT EXISTS sticker_comments_parent_idx ON sticker_comments ("parentId", "createdAt") WHERE "parentId" IS NOT NULL;
-- Total de comentários no feed.
CREATE INDEX IF NOT EXISTS sticker_comments_count_idx ON sticker_comments ("stickerId") WHERE "hiddenAt" IS NULL;
-- Revisão: comentários ocultos, mais recentes primeiro.
CREATE INDEX IF NOT EXISTS sticker_comments_hidden_idx ON sticker_comments ("hiddenAt" DESC) WHERE "hiddenAt" IS NOT NULL;

-- Reações aos comentários: as mesmas seis das figurinhas (lib/reactions.ts), uma por conta e comentário.
CREATE TABLE IF NOT EXISTS comment_reactions (
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "commentId" TEXT NOT NULL REFERENCES sticker_comments (id) ON DELETE CASCADE,
  reaction TEXT NOT NULL CONSTRAINT comment_reactions_reaction_check
    CHECK (reaction IN ('amei', 'kkkk', 'brabo', 'uau', 'triste', 'raiva')),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("userId", "commentId")
);

CREATE INDEX IF NOT EXISTS comment_reactions_comment_idx ON comment_reactions ("commentId", reaction);

-- Denúncias de comentários: as mesmas regras e motivos das figurinhas (lib/reports.ts, lib/report-reasons.ts).
CREATE TABLE IF NOT EXISTS comment_reports (
  "commentId" TEXT NOT NULL REFERENCES sticker_comments (id) ON DELETE CASCADE,
  -- Conta de quem denunciou ou, sem conta, hash do IP. Uma denúncia por pessoa por comentário.
  reporter TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('ilegal', 'sexual', 'odio', 'direitos', 'spam', 'outro')),
  trusted BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("commentId", reporter)
);

CREATE INDEX IF NOT EXISTS comment_reports_created_idx ON comment_reports ("createdAt" DESC);
