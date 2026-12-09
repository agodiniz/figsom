-- Perfil no modelo do X: nome de exibição, bio, localização, site, foto e capa. Regras em lib/profiles.ts.
-- Foto e capa são JPEG que o navegador já recorta (lib/profile-image.ts) e o servidor confere antes de gravar no R2.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS "displayName" TEXT
  CONSTRAINT profiles_display_name_check CHECK (char_length("displayName") BETWEEN 1 AND 50);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bio TEXT CONSTRAINT profiles_bio_check CHECK (char_length(bio) <= 160);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS location TEXT CONSTRAINT profiles_location_check CHECK (char_length(location) <= 30);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS website TEXT CONSTRAINT profiles_website_check CHECK (char_length(website) <= 100);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS "bannerUrl" TEXT;
-- Foto e capa fora do ar por denúncia até alguém revisar (volta com "imagesHiddenAt" = NULL). Enquanto isso o perfil
-- mostra a inicial e a capa padrão, e a pessoa não consegue trocar as imagens.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS "imagesHiddenAt" TIMESTAMPTZ;

-- Denúncia de perfil (foto, capa, nome ou bio): uma por pessoa por perfil. Como nos comentários, só denúncia de
-- conta tira as imagens do ar; a sem conta fica registrada e a grave avisa a moderação.
CREATE TABLE IF NOT EXISTS profile_reports (
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  reporter TEXT NOT NULL,
  reason TEXT NOT NULL CONSTRAINT profile_reports_reason_check
    CHECK (reason IN ('ilegal', 'sexual', 'odio', 'direitos', 'spam', 'outro')),
  trusted BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY ("userId", reporter)
);

-- Listas de seguidores e de quem a conta segue, das mais novas para as mais velhas.
CREATE INDEX IF NOT EXISTS follows_followed_created_idx ON follows ("followedId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS follows_follower_created_idx ON follows ("followerId", "createdAt" DESC);
