-- Figurinha privada fica fora do feed e da busca: só recebe quem tem o código dela. As que já existem seguem públicas.
ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "isPrivate" BOOLEAN NOT NULL DEFAULT FALSE;
