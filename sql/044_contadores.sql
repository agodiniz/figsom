-- Contadores na própria figurinha (dez/2026): o feed contava envios, reações e comentários com uma subconsulta por
-- figurinha em cada página. Agora os gatilhos abaixo mantêm os números em stickers e a página só lê as colunas.
-- Pode rodar de novo: a recontagem do fim só regrava a linha que estiver diferente.

ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "sendCount" integer NOT NULL DEFAULT 0;
ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "reactionCount" integer NOT NULL DEFAULT 0;
ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "commentCount" integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION sticker_count_sends() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE stickers SET "sendCount" = "sendCount" + 1 WHERE id = NEW."stickerId";
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE stickers SET "sendCount" = greatest("sendCount" - 1, 0) WHERE id = OLD."stickerId";
  END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION sticker_count_reactions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE stickers SET "reactionCount" = "reactionCount" + 1 WHERE id = NEW."stickerId";
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE stickers SET "reactionCount" = greatest("reactionCount" - 1, 0) WHERE id = OLD."stickerId";
  END IF;
  RETURN NULL;
END $$;

-- Só conta comentário no ar (hiddenAt nulo): esconder ou apagar tira um, voltar ao ar põe um.
CREATE OR REPLACE FUNCTION sticker_count_comments() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW."hiddenAt" IS NULL THEN
    UPDATE stickers SET "commentCount" = "commentCount" + 1 WHERE id = NEW."stickerId";
  ELSIF TG_OP = 'DELETE' AND OLD."hiddenAt" IS NULL THEN
    UPDATE stickers SET "commentCount" = greatest("commentCount" - 1, 0) WHERE id = OLD."stickerId";
  ELSIF TG_OP = 'UPDATE' AND (OLD."hiddenAt" IS NULL) <> (NEW."hiddenAt" IS NULL) THEN
    UPDATE stickers SET "commentCount" = greatest("commentCount" + CASE WHEN NEW."hiddenAt" IS NULL THEN 1 ELSE -1 END, 0)
    WHERE id = NEW."stickerId";
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS sticker_sends_count ON sticker_sends;
CREATE TRIGGER sticker_sends_count AFTER INSERT OR DELETE ON sticker_sends
  FOR EACH ROW EXECUTE FUNCTION sticker_count_sends();

DROP TRIGGER IF EXISTS sticker_reactions_count ON sticker_reactions;
CREATE TRIGGER sticker_reactions_count AFTER INSERT OR DELETE ON sticker_reactions
  FOR EACH ROW EXECUTE FUNCTION sticker_count_reactions();

DROP TRIGGER IF EXISTS sticker_comments_count ON sticker_comments;
CREATE TRIGGER sticker_comments_count AFTER INSERT OR DELETE OR UPDATE OF "hiddenAt" ON sticker_comments
  FOR EACH ROW EXECUTE FUNCTION sticker_count_comments();

-- Recontagem: acerta as figurinhas antigas e corrige qualquer diferença.
UPDATE stickers s SET "sendCount" = c.sends, "reactionCount" = c.reactions, "commentCount" = c.comments
FROM (
  SELECT st.id,
    (SELECT count(*) FROM sticker_sends x WHERE x."stickerId" = st.id)::int AS sends,
    (SELECT count(*) FROM sticker_reactions x WHERE x."stickerId" = st.id)::int AS reactions,
    (SELECT count(*) FROM sticker_comments x WHERE x."stickerId" = st.id AND x."hiddenAt" IS NULL)::int AS comments
  FROM stickers st
) AS c
WHERE s.id = c.id
  AND (s."sendCount", s."reactionCount", s."commentCount") IS DISTINCT FROM (c.sends, c.reactions, c.comments);
