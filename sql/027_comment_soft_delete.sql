-- Comentário apagado pelo autor depois de denunciado: sai do ar ("hiddenAt") e fica guardado com "deletedAt" até a
-- revisão, para as denúncias e o texto não sumirem junto (deleteComment em lib/comments-db.ts, README, Moderação).
ALTER TABLE sticker_comments ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMPTZ;

-- O site não tem foto de perfil, e o Better Auth aceitava qualquer texto em "image" (lib/auth.ts agora grava null).
-- Apaga as que alguém tenha mandado direto pela API.
UPDATE "user" SET image = NULL WHERE image IS NOT NULL;
