-- Volta aos créditos (17/12): sem conta não há envio pelo bot, e a conta tem 1 envio grátis por dia, com marca d'água.
-- npm run migrate roda todos os arquivos: a marca 'volta_creditos_aplicada' faz a troca valer uma vez só, e uma mudança
-- feita depois à mão em app_config não é desfeita na próxima migração.
UPDATE app_config SET value = '0'
WHERE key = 'envios_dia_sem_conta'
  AND NOT EXISTS (SELECT 1 FROM app_config WHERE key = 'volta_creditos_aplicada');

UPDATE app_config SET value = '1'
WHERE key = 'envios_dia_com_conta'
  AND NOT EXISTS (SELECT 1 FROM app_config WHERE key = 'volta_creditos_aplicada');

INSERT INTO app_config (key, value) VALUES ('volta_creditos_aplicada', 'true')
ON CONFLICT (key) DO NOTHING;
