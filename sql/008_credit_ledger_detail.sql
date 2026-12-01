-- Extrato de créditos: cada gasto do bot guarda qual figurinha foi entregue e de onde veio o pedido
-- (nome do pacote ou rede do link). Lançamentos antigos ficam sem esse detalhe.
ALTER TABLE credit_ledger ADD COLUMN IF NOT EXISTS "stickerId" TEXT REFERENCES stickers (id) ON DELETE SET NULL;
ALTER TABLE credit_ledger ADD COLUMN IF NOT EXISTS note TEXT;

-- O extrato lista do mais novo para o mais antigo.
CREATE INDEX IF NOT EXISTS credit_ledger_user_created_idx ON credit_ledger ("userId", "createdAt" DESC, id DESC);
