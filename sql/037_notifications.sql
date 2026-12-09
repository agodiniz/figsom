-- Notificações da conta: figurinha recebida de amigo, novo seguidor, reação e comentário numa figurinha dela, e
-- resposta a um comentário dela. Aparecem em /notificacoes (pelo menu do avatar) e, com o push ligado, no celular.
CREATE TABLE IF NOT EXISTS notifications (
  id BIGSERIAL PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CONSTRAINT notifications_kind_check CHECK (kind IN ('envio', 'seguidor', 'reacao', 'comentario', 'resposta')),
  "actorId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "stickerId" TEXT REFERENCES stickers (id) ON DELETE CASCADE,
  "commentId" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "seenAt" TIMESTAMPTZ,
  CHECK ("userId" <> "actorId")
);

-- Seguir, reagir e enviar a mesma figurinha de novo não empilham: a notificação sobe para o topo (e volta a ser nova).
CREATE UNIQUE INDEX IF NOT EXISTS notifications_once_idx
  ON notifications ("userId", kind, "actorId", (COALESCE("stickerId", '')))
  WHERE kind IN ('envio', 'seguidor', 'reacao');

CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications ("userId", "createdAt" DESC, id DESC);
CREATE INDEX IF NOT EXISTS notifications_unseen_idx ON notifications ("userId") WHERE "seenAt" IS NULL;

-- Celulares e navegadores com o push ligado (Web Push). Um endpoint por aparelho; sai quando o serviço diz que expirou.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions ("userId");
