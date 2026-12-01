-- Cadastro pede celular (com DDD, gravado como 55DDDNÚMERO) e idade. Contas antigas ficam sem.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS age INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_age_check') THEN
    ALTER TABLE "user" ADD CONSTRAINT user_age_check CHECK (age IS NULL OR age BETWEEN 13 AND 120);
  END IF;
END $$;
