# Backup do banco

O backup fica no próprio Neon (projeto figsom-db, branch main > **Backup & Restore**):

- **Snapshots:** um por dia às 00:00 UTC (21:00 em Brasília), apagados depois de 14 dias. Dá para criar um na hora
  no botão **Create**, por exemplo antes de uma migração grande.
- **Histórico:** qualquer momento das últimas 6 horas pode ser restaurado (Restore from history).

## Restaurar

1. Em Backup & Restore, escolha o snapshot (ou o horário, no histórico) e use **Preview data** para conferir antes.
2. **Restore** volta a branch main para aquele ponto. O que foi gravado depois se perde: se houver dúvida, restaure
   primeiro numa branch nova (Restore > em outra branch) e copie só o que faltar.

## Uso do banco

O workflow **Uso do Neon** (`.github/workflows/uso-neon.yml`) confere todo dia o consumo do mês e falha (manda e-mail)
quando a projeção passa do orçamento de US$ 16. Ele precisa do segredo `NEON_API_KEY` no repositório (Settings >
Secrets and variables > Actions), criado em Neon > Organization settings > API keys.
