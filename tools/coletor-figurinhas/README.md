# Coletor de figurinhas com som

Traz as figurinhas com som da LoveCell para a galeria do FigSom. O dono do projeto tem autorização da LoveCell para usar esse conteúdo. O coletor anda devagar, uma página por vez, e pode continuar de onde parou.

A lista em `https://lovecell.com.br/com-som` não traz o áudio: cada figurinha tem a página `https://lovecell.com.br/figurinhas/<id>`. Lá a animação é um WebP e o som sai de `/api/sticker-audio?id=<id>&h=<hash>`. O `h` é lido da página quando aparece. Na mesma sessão do Firefox a API também responde só com o `id`.

## O que precisa estar instalado

- Node 20 ou mais novo
- Firefox do Playwright (`npx playwright install firefox`)
- `ffmpeg` e `ffprobe`
- `webpmux` e `anim_dump` (pacote `webp`)

O ffmpeg deste ambiente não decodifica o WebP animado da LoveCell (`image data not found`). O `anim_dump` extrai os quadros e o ffmpeg só codifica a sequência.

```bash
cd tools/coletor-figurinhas
npm install
npx playwright install firefox
```

No Ubuntu: `sudo apt install ffmpeg webp`.

## Comandos

Na pasta `tools/coletor-figurinhas`:

```bash
node coletar.mjs
node muxar.mjs
node publicar.mjs --categoria outros
```

Amostra de 5, sem enviar nada:

```bash
node coletar.mjs --limite 5
node muxar.mjs --limite 5
node publicar.mjs --dry-run --limite 5 --categoria outros
```

| Flag | Efeito |
| --- | --- |
| `--limite N` | Na coleta, baixa no máximo N páginas que ainda não estão em `saida/`. No mux e na publicação, processa no máximo N. A primeira coleta rola a lista até o fim. |
| `--relistar` | Rola a lista de novo, em vez de continuar com os ids já salvos. |
| `--pausa ms` | Espera entre páginas. Padrão: 1200. |
| `--categoria` | Slug da galeria. Padrão: `outros`. Os slugs são os de `lib/categories.ts`. |
| `--dry-run` | Só na publicação. Mostra o que entraria e não sobe arquivo nem grava no banco. |
| `--forcar` | Só na publicação. Reenvia também as que já têm `publicadoEm` no manifest. Sem ela, essas são puladas. |
| `--headless` | Firefox sem janela. A Cloudflare costuma bloquear. O padrão é com janela. |
| `--conectar ws://…` | Usa um Firefox que já está no ar, em vez de abrir outro. |
| `--saida pasta` | Onde gravar. Padrão: `saida/` desta pasta. |

`saida/` fica de fora do git. Pode apagar e rodar de novo.

Rodar `coletar.mjs` outra vez não baixa de novo o que já tem WebP e áudio. `publicar.mjs` pula o que já tem `publicadoEm` no manifest, porque no Vercel Blob cada arquivo enviado gastava uma operação avançada (o Hobby dá 2 mil por mês e são 3 por figurinha). Também não insere de novo a mesma `sourceUrl` (`/figurinhas/<id>`).

## Formato

Cada item vira:

- MP4 512×512, H.264 baseline, AAC, no máximo 8 segundos. A animação repete até o fim do áudio.
- Se passar de 5 segundos, um segundo MP4 com os 5 primeiros, para o WhatsApp.
- Capa JPEG.

É o mesmo perfil do editor. A figurinha da LoveCell não é quadrada: o quadro entra inteiro e o resto é preenchido de preto. Se o WebP não tiver animação, o quadro parado fica na tela pelo tempo do áudio.

## Publicar

No repositório, antes da primeira publicação:

```bash
npm run migrate
```

Isso aplica `sql/005_sticker_source.sql` (`sourceHash` e `sourceUrl`, únicos). Sem `DATABASE_URL` e as `R2_*` (ou `BLOB_READ_WRITE_TOKEN`) a publicação para e explica. O `--dry-run` não precisa deles. Os arquivos vão para `stickers/` no Cloudflare R2, ou no Vercel Blob quando as `R2_*` não estão definidas.

### Migrar do Blob para o R2

```bash
node migrar-r2.mjs --dry-run
node migrar-r2.mjs
```

Copia para o R2 os arquivos de cada figurinha cuja URL ainda é do Blob e troca as URLs no banco, com o mesmo caminho. As do coletor sobem da cópia em `saida/`; as outras são baixadas do Blob. Com a loja do Blob suspensa, essas ficam para depois: rode de novo quando ela voltar.

## Cloudflare

O Firefox abre a lista, espera o “Just a moment…” e clica no Turnstile quando ele aparece. Se a página disser que o acesso foi bloqueado, este IP não passou da Cloudflare: é o caso de um navegador de datacenter. Na máquina do dono o Firefox comum abre o site. Dá para apontar o coletor para um Firefox já liberado:

```bash
node coletar.mjs --conectar ws://127.0.0.1:PORTA/…
```

O `h` do áudio pode expirar. O coletor usa o valor que a página mostrar na hora e, se a API recusar, tenta de novo só com o `id`.
