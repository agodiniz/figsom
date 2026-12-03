-- O login passa a pedir e-mail confirmado (quando o envio de e-mail está configurado). Contas criadas antes
-- disso contam como confirmadas, uma vez só: o migrate roda todos os arquivos a cada vez.
CREATE TABLE IF NOT EXISTS migration_flags (
  name TEXT PRIMARY KEY,
  "appliedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM migration_flags WHERE name = 'legacy_email_verified') THEN
    UPDATE "user" SET "emailVerified" = TRUE WHERE NOT "emailVerified";
    INSERT INTO migration_flags (name) VALUES ('legacy_email_verified');
  END IF;
END $$;
