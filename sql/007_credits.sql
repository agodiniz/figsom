-- Créditos comprados por Pix (AbacatePay). Cada figurinha com som entregue pelo bot gasta 1 crédito.
-- O saldo é a soma de credit_ledger. Pedido e lançamento nunca são apagados à mão: um estorno entra como linha negativa.
CREATE TABLE IF NOT EXISTS credit_orders (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "packageId" TEXT NOT NULL,
  credits INTEGER NOT NULL CHECK (credits > 0),
  "amountCents" INTEGER NOT NULL CHECK ("amountCents" >= 100),
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'PAID', 'EXPIRED', 'REFUNDED', 'FAILED')),
  -- id da cobrança na AbacatePay (pix_char_...). Fica vazio até a API responder.
  "pixId" TEXT UNIQUE,
  "devMode" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "paidAt" TIMESTAMPTZ,
  "refundedAt" TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS credit_orders_user_created_idx ON credit_orders ("userId", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id BIGSERIAL PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  delta INTEGER NOT NULL CHECK (delta <> 0),
  reason TEXT NOT NULL CHECK (reason IN ('purchase', 'refund', 'sticker', 'bonus')),
  "orderId" TEXT REFERENCES credit_orders (id) ON DELETE SET NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS credit_ledger_user_idx ON credit_ledger ("userId");

-- Um pedido credita uma vez e estorna uma vez, mesmo que o webhook chegue repetido.
CREATE UNIQUE INDEX IF NOT EXISTS credit_ledger_order_reason_idx
  ON credit_ledger ("orderId", reason) WHERE "orderId" IS NOT NULL;
