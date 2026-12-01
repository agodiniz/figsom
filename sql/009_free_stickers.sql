-- Figurinhas grátis do dia entram no extrato como lançamento de delta 0 (reason 'free'): não mexem no saldo,
-- mas o site mostra quantas grátis sobram hoje e lista as que foram usadas. Só entram quando o número do
-- WhatsApp é de uma conta; para quem não tem conta, a cota continua só na memória do bot.
ALTER TABLE credit_ledger DROP CONSTRAINT IF EXISTS credit_ledger_reason_check;
ALTER TABLE credit_ledger ADD CONSTRAINT credit_ledger_reason_check
  CHECK (reason IN ('purchase', 'refund', 'sticker', 'bonus', 'free'));

ALTER TABLE credit_ledger DROP CONSTRAINT IF EXISTS credit_ledger_delta_check;
ALTER TABLE credit_ledger ADD CONSTRAINT credit_ledger_delta_check
  CHECK ((reason = 'free' AND delta = 0) OR (reason <> 'free' AND delta <> 0));
