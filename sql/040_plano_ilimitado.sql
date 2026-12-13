-- Plano Ilimitado, limites diários em configuração e convite que dá créditos (docs/plano-plano-ilimitado.md).
-- Só acrescenta: o código antigo continua funcionando com o banco já migrado. Roda quantas vezes for preciso.

-- Limites e preços, lidos pelo site e pelo bot (lib/app-config.ts, bot/src/app-config.ts) com cache de 60 s.
-- Para mudar sem deploy: UPDATE app_config SET value = '3' WHERE key = 'envios_dia_com_conta';
CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL
);

INSERT INTO app_config (key, value) VALUES
  ('envios_dia_sem_conta', '1'),
  ('envios_dia_com_conta', '5'),
  ('envios_dia_plano', '50'),
  ('links_dia_sem_conta', '1'),
  ('links_dia_com_conta', '5'),
  ('links_dia_plano', '50'),
  -- Teto por IP de quem usa o site sem conta: folgado, porque muita gente divide o IP da operadora.
  ('links_dia_ip_sem_conta', '10'),
  ('pacotes_gratis', 'false'),
  ('convite_creditos', '15'),
  ('convite_teto', '10'),
  ('planos', '{"mensal":{"valor":990,"dias":30},"trimestral":{"valor":1990,"dias":90},"anual":{"valor":4990,"dias":365}}')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE "user" ADD COLUMN IF NOT EXISTS plano_ativo_ate TIMESTAMPTZ;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS plano_opcao TEXT;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS apoiador_inicial BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS user_plano_ativo_ate_idx ON "user" (plano_ativo_ate) WHERE plano_ativo_ate IS NOT NULL;

-- Compras do plano (histórico). credit_orders continua só para os pacotes de crédito antigos.
CREATE TABLE IF NOT EXISTS plan_orders (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  opcao TEXT NOT NULL CHECK (opcao IN ('mensal', 'trimestral', 'anual')),
  dias INTEGER NOT NULL CHECK (dias > 0),
  "amountCents" INTEGER NOT NULL CHECK ("amountCents" >= 100),
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'PAID', 'EXPIRED', 'REFUNDED', 'FAILED')),
  "pixId" TEXT UNIQUE,
  "devMode" BOOLEAN NOT NULL DEFAULT FALSE,
  renovacao BOOLEAN NOT NULL DEFAULT FALSE,
  ponto TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "paidAt" TIMESTAMPTZ,
  "refundedAt" TIMESTAMPTZ,
  -- Até quando o plano foi por causa deste pedido: o estorno tira só o que ainda não passou.
  "periodoFim" TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS plan_orders_user_created_idx ON plan_orders ("userId", "createdAt" DESC);

-- Todo número que já foi confirmado em alguma conta, só o hash. Um convite só premia número que nunca passou por aqui.
CREATE TABLE IF NOT EXISTS phone_history (
  "phoneHash" TEXT PRIMARY KEY,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Mesmo hash de invitePhoneHash (lib/invites.ts): com ou sem o 9, o mesmo número dá o mesmo valor.
CREATE OR REPLACE FUNCTION figsom_phone_hash(p_phone TEXT) RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT encode(sha256(convert_to('figsom-convite:' ||
    CASE WHEN p_phone ~ '^55[0-9]{10}$' THEN substr(p_phone, 1, 4) || '9' || substr(p_phone, 5) ELSE p_phone END,
    'UTF8')), 'hex')
$$;

INSERT INTO phone_history ("phoneHash")
SELECT figsom_phone_hash(phone) FROM "user" WHERE "phoneVerified" AND phone IS NOT NULL
ON CONFLICT DO NOTHING;

/*
 * A conta acabou de confirmar o WhatsApp (pelo código, no bot, ou pelo link de um toque, no site): anota o número e,
 * se a conta foi convidada e o número é novo, dá os créditos a quem convidou, até o teto de contas. Tudo na mesma
 * transação. Devolve quem convidou, só quando premiou agora.
 */
CREATE OR REPLACE FUNCTION figsom_phone_confirmed(p_user TEXT, p_credits INTEGER, p_cap INTEGER)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_hash TEXT;
  v_inviter TEXT;
  v_new INTEGER;
BEGIN
  SELECT figsom_phone_hash(phone) INTO v_hash FROM "user" WHERE id = p_user AND "phoneVerified" AND phone IS NOT NULL;
  IF v_hash IS NULL THEN RETURN NULL; END IF;

  INSERT INTO phone_history ("phoneHash") VALUES (v_hash) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_new = ROW_COUNT;
  IF v_new = 0 THEN RETURN NULL; END IF;

  SELECT "inviterId" INTO v_inviter FROM invites WHERE "inviteeId" = p_user AND "convertedAt" IS NULL FOR UPDATE;
  IF v_inviter IS NULL THEN RETURN NULL; END IF;

  -- Trava quem convidou: duas confirmações ao mesmo tempo não passam do teto.
  PERFORM 1 FROM "user" WHERE id = v_inviter FOR UPDATE;
  IF (SELECT count(*) FROM invites WHERE "inviterId" = v_inviter AND "convertedAt" IS NOT NULL) >= p_cap THEN
    RETURN NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM invites WHERE "phoneHash" = v_hash) THEN RETURN NULL; END IF;

  UPDATE invites SET "convertedAt" = NOW(), "phoneHash" = v_hash WHERE "inviteeId" = p_user;
  IF p_credits > 0 THEN
    INSERT INTO credit_ledger ("userId", delta, reason, note) VALUES (v_inviter, p_credits, 'bonus', 'Convite');
  END IF;
  RETURN v_inviter;
END
$$;

/*
 * Reserva uma vaga na cota do dia (vira à meia-noite de Brasília) em bot_hits. Devolve o instante gravado, para
 * devolver a vaga se o pedido falhar, ou NULL quando a cota acabou. A trava faz pedidos em paralelo não furarem.
 */
CREATE OR REPLACE FUNCTION figsom_take_daily(p_bucket TEXT, p_key TEXT, p_max INTEGER)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_at TIMESTAMPTZ;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_bucket || ':' || p_key, 0));
  IF (SELECT count(*) FROM bot_hits
      WHERE bucket = p_bucket AND "keyHash" = p_key
        AND at >= date_trunc('day', NOW() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo') >= p_max THEN
    RETURN NULL;
  END IF;
  v_at := clock_timestamp();
  INSERT INTO bot_hits (bucket, "keyHash", at) VALUES (p_bucket, p_key, v_at);
  RETURN v_at::text;
END
$$;

/*
 * Pix do plano confirmado: soma o período ao fim do atual (ou a partir de agora). Só o primeiro aviso vale; o valor
 * precisa ser o do pedido. Devolve a linha do pedido quando ativou agora.
 */
CREATE OR REPLACE FUNCTION figsom_plan_paid(p_pix TEXT, p_amount INTEGER)
RETURNS SETOF plan_orders LANGUAGE plpgsql AS $$
DECLARE
  v_order plan_orders;
  v_end TIMESTAMPTZ;
BEGIN
  UPDATE plan_orders SET status = 'PAID', "paidAt" = NOW()
  WHERE "pixId" = p_pix AND status IN ('PENDING', 'EXPIRED') AND "amountCents" = p_amount
  RETURNING * INTO v_order;
  IF v_order.id IS NULL THEN RETURN; END IF;

  -- Dois pedidos pagos ao mesmo tempo: o segundo espera a linha e soma sobre o valor já atualizado.
  UPDATE "user" SET
    plano_ativo_ate = GREATEST(NOW(), COALESCE(plano_ativo_ate, NOW())) + make_interval(days => v_order.dias),
    plano_opcao = v_order.opcao
  WHERE id = v_order."userId"
  RETURNING plano_ativo_ate INTO v_end;

  UPDATE plan_orders SET "periodoFim" = v_end WHERE id = v_order.id RETURNING * INTO v_order;
  RETURN NEXT v_order;
END
$$;

/* Estorno do Pix do plano: tira do fim do plano o que este pedido deu e ainda não passou. Vale uma vez. */
CREATE OR REPLACE FUNCTION figsom_plan_refund(p_pix TEXT) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE
  v_order plan_orders;
BEGIN
  UPDATE plan_orders SET status = 'REFUNDED', "refundedAt" = NOW()
  WHERE "pixId" = p_pix AND status = 'PAID'
  RETURNING * INTO v_order;
  IF v_order.id IS NULL THEN RETURN FALSE; END IF;

  UPDATE "user" SET plano_ativo_ate = plano_ativo_ate
    - LEAST(make_interval(days => v_order.dias), GREATEST(v_order."periodoFim" - NOW(), INTERVAL '0'))
  WHERE id = v_order."userId";
  RETURN TRUE;
END
$$;

-- Selo "Apoiador desde o início": quem pagou um pacote de créditos antes do plano.
UPDATE "user" SET apoiador_inicial = TRUE
WHERE NOT apoiador_inicial
  AND id IN (SELECT "userId" FROM credit_orders WHERE status = 'PAID' AND NOT "devMode");
