-- Código curto que o botão "Receber no WhatsApp" põe na mensagem pronta ("FIG-<id> #abc12345"). O site guarda aqui o
-- id anônimo do PostHog do navegador que tocou no botão, e o bot, ao receber o pedido de quem não tem conta, usa esse
-- id nos eventos dele: assim o funil site → bot → limite → compra fica numa pessoa só. Não guarda número nem conta.
-- Vale 1 dia: linhas mais velhas são apagadas pelo site ao gravar uma nova.
CREATE TABLE IF NOT EXISTS bot_refs (
  ref TEXT PRIMARY KEY,
  "distinctId" TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS bot_refs_at_idx ON bot_refs (at);
