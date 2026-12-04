-- Versão com selo do MP4 do WhatsApp (item 7 do plano de monetização). Só é gravada quando NEXT_PUBLIC_MP4_COM_SELO=1:
-- o navegador gera a cópia com o selo do bot ao publicar, e o site entrega essa cópia a quem está sem crédito em
-- "Baixar", "Enviar como vídeo" e "Criar figurinha no WhatsApp". O bot continua lendo "whatsappUrl", o arquivo limpo,
-- e põe o selo ele mesmo. Figurinha sem esta coluna continua limpa para todo mundo.
ALTER TABLE stickers ADD COLUMN IF NOT EXISTS "sealedUrl" TEXT;
