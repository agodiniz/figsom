# Coletor de figurinhas

Abre uma página no Chromium, rola até o fim e salva as imagens animadas, os áudios, os vídeos e os pacotes que ela carrega.

## Rodar

```bash
cd tools/coletor-figurinhas
npm install
npx playwright install chromium   # só na primeira vez
npm run coletar                    # usa https://lovecell.com.br/com-som
```

O navegador abre visível. Se aparecer verificação, cookies ou login, resolva na janela e aperte Enter no terminal. O script então rola a página e baixa os arquivos.

### Opções

```bash
node coletar.mjs https://outro-site.com/pagina   # outra URL
node coletar.mjs --saida minhas-figurinhas       # outra pasta (padrão: saida/)
node coletar.mjs --pausa 1500                    # mais tempo entre rolagens (padrão: 800 ms)
node coletar.mjs --headless                      # sem janela e sem pausa para o Enter
```

## Saída

```
saida/
  imagens/   .webp, .gif, .png
  audio/     .mp3, .ogg, .opus...
  video/     .mp4, .webm
  pacotes/   .zip, .was
  manifest.json   url de origem, tipo e tamanho de cada arquivo
```

Arquivos repetidos são descartados pelo conteúdo (hash), e arquivos com menos de 2 KB são ignorados.

## Publicar na galeria

```bash
npm run publicar -- --dry-run        # converte e valida, sem enviar nada
npm run publicar                     # envia ao Blob e grava no banco
npm run tudo                         # coletar + publicar de uma vez
```

Lê `DATABASE_URL` e `BLOB_READ_WRITE_TOKEN` do `.env.local` na raiz do Figsom e precisa do `ffmpeg` no PATH.

Para cada vídeo com som do `manifest.json`, o script gera o mesmo formato do editor: MP4 512×512 de até 8 s, uma versão de até 5 s para o WhatsApp quando o vídeo passa disso e uma capa JPEG. Depois envia tudo para `stickers/` no Blob e insere a linha na tabela `stickers`.

- `--categoria musica`: categoria das figurinhas (padrão `memes`).
- `--limite 10`: publica só as 10 primeiras, para testar.
- Pode rodar todo dia. Cada figurinha importada guarda no banco o hash do arquivo original (`sourceHash`) e a URL de origem (`sourceUrl`). Se o arquivo ou a URL já existir, a figurinha é pulada, e dois índices únicos garantem isso mesmo se duas execuções rodarem ao mesmo tempo. As colunas são criadas sozinhas na primeira execução (também estão em `sql/005_sticker_source.sql`).
- Se a publicação falhar, a figurinha é tentada de novo na próxima execução.
- Vídeos sem áudio, imagens soltas e áudios soltos ficam de fora.

## Limites

- Se o som só carrega quando alguém clica em uma figurinha, clique em algumas antes de apertar Enter, ou estenda o script para clicar em cada card.
- O conteúdo baixado é de terceiros. Antes de colocar no Figsom, confirme se você pode usar.
