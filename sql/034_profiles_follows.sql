-- Perfil público e seguir pessoas. O perfil é opcional: quem não ativa continua anônimo no feed e não pode ser seguido.
-- Ativar = escolher um @apelido (regras em lib/profiles.ts). O perfil mostra o nome curto (displayName), o @apelido e
-- as figurinhas públicas da conta. Desativar apaga o perfil e quem seguia a conta.
CREATE TABLE IF NOT EXISTS profiles (
  "userId" TEXT PRIMARY KEY REFERENCES "user" (id) ON DELETE CASCADE,
  -- Minúsculo, 3 a 20 caracteres: letras, números, "_" e "." (sem "." nas pontas). O mesmo de lib/profiles.ts.
  handle TEXT NOT NULL CONSTRAINT profiles_handle_check CHECK (handle ~ '^[a-z0-9_][a-z0-9_.]{1,18}[a-z0-9_]$'),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS profiles_handle_idx ON profiles (handle);

-- Quem segue quem. Só se segue conta com perfil (a API confere); o perfil apagado leva os seguidores junto.
CREATE TABLE IF NOT EXISTS follows (
  "followerId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "followedId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("followerId", "followedId"),
  CHECK ("followerId" <> "followedId")
);

-- Seguidores de um perfil (contagem).
CREATE INDEX IF NOT EXISTS follows_followed_idx ON follows ("followedId");

-- Aba "Seguindo" e página do perfil: figurinhas públicas de uma conta, da mais nova para a mais velha.
CREATE INDEX IF NOT EXISTS stickers_user_public_idx ON stickers ("userId", "createdAt" DESC, id)
  WHERE NOT "isPrivate" AND "hiddenAt" IS NULL;
