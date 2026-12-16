-- Cartão de Natal (docs/plano-campanha-natal.md). Só acrescenta; roda quantas vezes for preciso.

-- Categoria do acervo de Natal da casa.
ALTER TABLE stickers DROP CONSTRAINT IF EXISTS stickers_category_check;
ALTER TABLE stickers ADD CONSTRAINT stickers_category_check CHECK (
  category IS NULL OR category IN (
    'memes', 'reacoes', 'bom-dia', 'amor', 'futebol', 'musica',
    'filmes-series', 'desenhos', 'animais', 'natal-acervo', 'outros'
  )
);

-- Preços (centavos), dias de Plano Ilimitado de bônus e teto de links por cartão pago (lib/cards.ts).
INSERT INTO app_config (key, value) VALUES
  ('cartao_precos', '{"lembranca":2490,"presente":2990}'),
  ('cartao_dias_bonus', '30'),
  ('links_por_cartao', '50')
ON CONFLICT (key) DO NOTHING;

-- Separado de packs de propósito: cartão não pago não pode aparecer em "Pacotes" nem ter link.
CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY,
  -- O segredo do link /c/<código> e do PACOTE-<código> no bot.
  code TEXT NOT NULL UNIQUE,
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  recipient TEXT NOT NULL DEFAULT '',
  sender TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  envelope TEXT NOT NULL DEFAULT 'vermelho' CHECK (envelope IN ('vermelho', 'verde', 'dourado')),
  tier TEXT CHECK (tier IN ('lembranca', 'presente')),
  "linksUsed" INTEGER NOT NULL DEFAULT 0,
  "paidAt" TIMESTAMPTZ,
  "publishedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS cards_user_created_idx ON cards ("userId", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS card_stickers (
  "cardId" TEXT NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
  "stickerId" TEXT NOT NULL REFERENCES stickers (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY ("cardId", "stickerId")
);

CREATE TABLE IF NOT EXISTS card_orders (
  id TEXT PRIMARY KEY,
  "cardId" TEXT NOT NULL REFERENCES cards (id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  tier TEXT NOT NULL CHECK (tier IN ('lembranca', 'presente')),
  "amountCents" INTEGER NOT NULL CHECK ("amountCents" >= 100),
  "bonusDays" INTEGER NOT NULL CHECK ("bonusDays" >= 0),
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'PAID', 'EXPIRED', 'REFUNDED', 'FAILED')),
  "pixId" TEXT UNIQUE,
  "devMode" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "paidAt" TIMESTAMPTZ,
  "refundedAt" TIMESTAMPTZ,
  "periodoFim" TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS card_orders_card_idx ON card_orders ("cardId");

/*
 * Pix do cartão confirmado: libera o cartão e soma os dias de bônus ao plano. Só o primeiro aviso vale; o valor
 * precisa ser o do pedido. Devolve a linha do pedido quando ativou agora.
 */
CREATE OR REPLACE FUNCTION figsom_card_paid(p_pix TEXT, p_amount INTEGER)
RETURNS SETOF card_orders LANGUAGE plpgsql AS $$
DECLARE
  v_order card_orders;
  v_end TIMESTAMPTZ;
BEGIN
  UPDATE card_orders SET status = 'PAID', "paidAt" = NOW()
  WHERE "pixId" = p_pix AND status IN ('PENDING', 'EXPIRED') AND "amountCents" = p_amount
  RETURNING * INTO v_order;
  IF v_order.id IS NULL THEN RETURN; END IF;

  UPDATE cards SET tier = v_order.tier, "paidAt" = COALESCE("paidAt", NOW()), "updatedAt" = NOW()
  WHERE id = v_order."cardId";

  UPDATE "user" SET
    plano_ativo_ate = GREATEST(NOW(), COALESCE(plano_ativo_ate, NOW())) + make_interval(days => v_order."bonusDays"),
    plano_opcao = COALESCE(plano_opcao, 'mensal')
  WHERE id = v_order."userId"
  RETURNING plano_ativo_ate INTO v_end;

  UPDATE card_orders SET "periodoFim" = v_end WHERE id = v_order.id RETURNING * INTO v_order;
  RETURN NEXT v_order;
END
$$;

/* Estorno: tira o bônus que ainda não passou e, sem outro pedido pago, fecha o cartão. Vale uma vez. */
CREATE OR REPLACE FUNCTION figsom_card_refund(p_pix TEXT) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE
  v_order card_orders;
BEGIN
  UPDATE card_orders SET status = 'REFUNDED', "refundedAt" = NOW()
  WHERE "pixId" = p_pix AND status = 'PAID'
  RETURNING * INTO v_order;
  IF v_order.id IS NULL THEN RETURN FALSE; END IF;

  UPDATE "user" SET plano_ativo_ate = plano_ativo_ate
    - LEAST(make_interval(days => v_order."bonusDays"), GREATEST(v_order."periodoFim" - NOW(), INTERVAL '0'))
  WHERE id = v_order."userId";

  UPDATE cards SET "paidAt" = NULL, "publishedAt" = NULL, tier = NULL
  WHERE id = v_order."cardId"
    AND NOT EXISTS (SELECT 1 FROM card_orders o WHERE o."cardId" = v_order."cardId" AND o.status = 'PAID');
  RETURN TRUE;
END
$$;
