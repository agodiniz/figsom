-- A conta passa a ser só para maiores de idade: a idade mínima do cadastro sobe de 13 para 18 anos.
ALTER TABLE "user" DROP CONSTRAINT IF EXISTS user_age_check;
ALTER TABLE "user" ADD CONSTRAINT user_age_check CHECK (age IS NULL OR age BETWEEN 18 AND 120);
