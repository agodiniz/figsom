# Backup do banco

Todo dia às 03:30 (Brasília) o workflow **Backup do banco** (`.github/workflows/backup-banco.yml`) faz um `pg_dump` do
Neon, criptografa com a senha `BACKUP_PASSPHRASE` e guarda como artefato do GitHub Actions por 30 dias. Ficam de fora
só os dados de `feed_sessions`, `rate_limits` e `rateLimit`, que se refazem sozinhos.

## Configurar (uma vez)

Em **Settings > Secrets and variables > Actions** do repositório:

- `BACKUP_DATABASE_URL`: a conexão do Neon com o host **sem** `-pooler`.
- `BACKUP_PASSPHRASE`: uma senha longa (`openssl rand -base64 32`). Guarde também no gerenciador de senhas: sem ela,
  o backup não abre.
- `NEON_API_KEY`: para o alerta de uso (`.github/workflows/uso-neon.yml`).

Depois, rode o workflow uma vez à mão (**Actions > Backup do banco > Run workflow**) para conferir.

## Restaurar

1. Baixe o artefato `banco-AAAA-MM-DD` na execução do workflow e descompacte o zip.
2. Abra: `gpg --decrypt banco-AAAA-MM-DD.dump.gpg > banco.dump` (pede a senha).
3. Restaure num banco vazio (de preferência um branch novo no Neon, para conferir antes):
   `pg_restore --no-owner --no-privileges -d "$DESTINO_DATABASE_URL" banco.dump`

O `pg_restore` precisa ser da versão 18 ou mais nova (a do servidor). Sem ele instalado:
`docker run --rm -i -e DESTINO_DATABASE_URL postgres:18 sh -c 'pg_restore --no-owner --no-privileges -d "$DESTINO_DATABASE_URL"' < banco.dump`
