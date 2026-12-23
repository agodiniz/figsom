# Figurinhas com áudio

Seu vídeo vira figurinha com som. Criar e baixar não pede conta. O vídeo original fica no celular. A interface está em português.

## Marca

- Nome: **Figurinhas com áudio** (o repositório, o pacote e as chaves internas continuam `figsom`).
- Logo: balão de conversa próprio, com a ponta à direita e o equalizador animado ([components/brand/logo.tsx](components/brand/logo.tsx), constantes em [lib/brand.ts](lib/brand.ts)). Não use o glifo do WhatsApp: ele é marca registrada da Meta.
- Cores (inspiradas no site do WhatsApp): verde `#25D366`, verde-escuro `#103928`, creme `#FCF5EB`, verde-claro `#E6FFDA`, verde de texto/links `#008069`, texto `#111B21`. Tokens em [app/globals.css](app/globals.css).
- Fonte: Figtree (`next/font/google`). A WhatsApp Sans é exclusiva da Meta.
- Botões em pílula (`rounded-full`), cards com cantos grandes.
- O rodapé avisa que o projeto não é afiliado ao WhatsApp nem à Meta. Mantenha esse aviso.

O feed ([components/feed](components/feed)) segue o Explorar do Instagram: busca no topo (nome ou link, em `?q=`) e um
mosaico de capas em 3 colunas, com destaques 2×2 que tocam mudos, carregando sozinho ao rolar. Link de uma figurinha
nossa colado na busca abre a figurinha; outro link procura pelo vídeo de origem (`sourceUrl`). Tocar numa capa abre o
modo **Assistir**: uma figurinha por tela, rolando na vertical. Ligado uma vez, o som vale para todas (e nas próximas
visitas) até a pessoa tirar: o modo usa três `<video>` reaproveitados ([video-pool.ts](components/feed/video-pool.ts)),
liberados no toque que ligou o som, porque o Safari do iPhone só deixa tocar com som um elemento que já tocou num toque.
Segurar a capa abre uma prévia. Cada figurinha tem o endereço `/feed/<id>`, que é o link compartilhado.

Com conta, dá para **reagir** às figurinhas, como no LinkedIn ([lib/reactions.ts](lib/reactions.ts)): o botão do topo
das ações (e o toque duplo no modo Assistir) reage com "amei"; segurar o botão, ou parar o mouse em cima, abre as seis
reações (Amei, Divertido, Top, Uau, Triste e Raiva), e no celular dá para arrastar o dedo até uma e soltar. Cada conta tem
uma reação por figurinha, na tabela `sticker_reactions`, gravada por `PUT`/`DELETE /api/stickers/<id>/reagir`. O feed
mostra o total e a pilha das 3 reações mais usadas. Os ícones são animados, no padrão dos outros
([components/icons/reactions.tsx](components/icons/reactions.tsx)), brancos sobre a cor de cada reação.

**Comentários** ficam no botão logo abaixo de reagir ([components/feed/comments.tsx](components/feed/comments.tsx)), numa
folha (no celular) ou diálogo (em tela larga). Qualquer um lê; só conta comenta, responde, reage e apaga o próprio
comentário. Há um nível de resposta, como no Instagram: responder uma resposta responde o mesmo comentário, com
"@Nome" no começo. Os comentários vêm do mais novo para o mais antigo, 20 por página, cada um com as respostas. O
nome aparece curto ("Tiago D."), porque o da conta é completo. Cada comentário aceita as mesmas seis reações das
figurinhas. Tabelas `sticker_comments`, `comment_reactions` e `comment_reports` (`sql/026_sticker_comments.sql`); rotas
em `/api/stickers/<id>/comentarios` (`GET` lista, `POST` comenta, `DELETE .../<comentário>` apaga, `PUT`/`DELETE
.../<comentário>/reagir` e `POST .../<comentário>/denunciar`). Até 300 caracteres, 8 comentários por minuto e 200
por dia por conta. Palavrões, termos de ódio e links barram o comentário antes de gravar
([lib/comments.ts](lib/comments.ts), `BLOCKED_WORDS`): a comparação ignora acento, maiúsculas, números no lugar de
letras ("p0rr4"), letras repetidas e letras separadas por espaço.

Para não repetir figurinha, o feed lembra as que a pessoa viu (1,5 s no modo assistir ou 1 s com a capa na tela): o cookie
`figsom_vistas` guarda o começo do id das últimas 150 ([lib/seen-stickers.ts](lib/seen-stickers.ts)). Com conta, as vistas
também vão para a tabela `sticker_views` (em lotes, por `/api/stickers/vistas`), então valem em qualquer aparelho, e o
feed aprende o gosto: as 3 categorias que a conta mais envia (peso 3), põe em pacote (2), reage (2; triste e raiva não
contam) e assiste até o fim (1) nos últimos 90 dias ("outros" não conta). A ordem tem quatro faixas, cada uma sorteada: novas (até 7 dias) não vistas, não
vistas das categorias preferidas, as outras não vistas e, por último, as já vistas. As categorias preferidas ficam no
cursor, para nenhuma figurinha trocar de faixa no meio da rolagem. Na busca não há faixas.

O feed toca o corte inteiro, de até **8 segundos**. **Baixar para WhatsApp** entrega no máximo **5 segundos**, vídeo e áudio juntos, a partir do início do trecho. Figurinha com som feita de vídeo no WhatsApp guarda no máximo 5 segundos de áudio (O Globo, 27 nov 2026). Se o trecho já tem 5 segundos ou menos, um arquivo serve para os dois.

## Rodar

```bash
npm install
npm run dev
```

Abra http://127.0.0.1:43123.

```bash
npm test
npm run lint
npm run build
```

## Instalar (PWA)

O manifesto fica em [app/manifest.ts](app/manifest.ts) e os ícones em `public/icons`. Ao entrar no site, o convite
para instalar aparece ([components/install/install-prompt.tsx](components/install/install-prompt.tsx)): no Android e
no computador (Chrome, Edge, Samsung Internet) **Instalar** abre o pedido do navegador; no iPhone, que não tem esse
pedido, mostra o caminho até **Adicionar à Tela de Início**. Fechado, só volta depois de 7 dias, e não aparece no app
já instalado. As telas de abertura do iPhone (`public/splash`) saem de `npm run splash`, com a lista de tamanhos em
[lib/splash.ts](lib/splash.ts).

### Sem internet

O [`public/sw.js`](public/sw.js) só é registrado em produção. Com internet, páginas e API vêm da rede. Sem internet, abrem as cópias: páginas
públicas, capas da home e do feed (uma seleção por dia) e, para quem está conectado, as páginas da conta. No app instalado também
ficam o conversor (31 MB, descompactado), os vídeos do feed guardado e as figurinhas da conta. Com economia de dados ligada, nada é
baixado antes. Sair da conta apaga as cópias dela. Pix, login, link de vídeo, busca e o bot precisam de internet.

Figurinha criada sem internet entra numa fila no aparelho ([lib/publish-sticker.ts](lib/publish-sticker.ts)) e é
publicada quando o app estiver aberto com conexão. O campo `envio` (em `sourceHash`) impede publicar duas vezes.

### Versão nova

`/api/versao` diz a versão no ar. O app aberto compara com a sua e mostra **Atualizar** com as novidades de
[lib/changelog.ts](lib/changelog.ts): acrescente uma entrada no topo a cada mudança que as pessoas percebam.

### Pix

O Pix do plano à espera fica no aparelho ([lib/pending-pix.ts](lib/pending-pix.ts)) e reabre com o mesmo QR Code; fechar
a janela cancela.

## Variáveis

Copie `.env.example` para `.env.local`. Sem elas o app abre: o feed avisa que o banco não está ligado e a publicação explica que ainda não está configurada. O download local continua funcionando. Não coloque segredo no git.

| Variável | Para quê |
| --- | --- |
| `DATABASE_URL` | Neon Postgres. Feed, publicação, login e pacotes |
| `BETTER_AUTH_SECRET` | Obrigatória em produção. Assina as sessões do login (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | URL pública do site. Na Vercel, cai na URL de produção se ficar vazia |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Opcional. Outras origens aceitas no login, separadas por vírgula |
| `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET` / `R2_PUBLIC_URL` | Cloudflare R2, onde a publicação grava vídeo e capa. `R2_PUBLIC_URL` é a URL `pub-….r2.dev` do bucket. Sem elas, a publicação fica desligada |
| `ASAAS_API_KEY` | Chave do Asaas (`$aact_prod_`; `$aact_hmlg_` usa o sandbox). Plano por Pix. No `.env`, escreva `\$aact_...` |
| `ASAAS_WEBHOOK_TOKEN` | Token de autenticação do webhook do Asaas, o mesmo do painel |
| `ASAAS_PIX_KEY` | Opcional. Chave Pix que recebe. Sem ela, usa a primeira chave ativa da conta |
| `ABACATEPAY_API_KEY` | Alternativa ao Asaas, usada só sem `ASAAS_API_KEY`. Chave da AbacatePay (`abc_dev_` no Modo Teste). Plano por Pix |
| `ABACATEPAY_WEBHOOK_SECRET` | Secret do webhook v2, o mesmo do painel da AbacatePay |
| `NEXT_PUBLIC_FIGSOM_BOT_NUMBER` | Opcional. Número do bot (`bot/`), só dígitos com DDI. Mostra **Receber com som no WhatsApp** |
| `SMTP_USER` / `SMTP_PASSWORD` | Opcional. Gmail e senha de app do Google. Liga a confirmação de e-mail e **Esqueci a senha** (até ~500 e-mails/dia) |
| `RESEND_API_KEY` / `EMAIL_FROM` | Alternativa ao Gmail: chave do [Resend](https://resend.com) e remetente de um domínio verificado nele |

```bash
npm run migrate
```

A tabela `stickers` guarda `videoUrl` (até 8s, toca no feed) e `whatsappUrl` (versão de 5s, ou a mesma URL quando um arquivo basta).

As figurinhas enviadas pelo app antes da mudança para o R2 ainda apontam para o Vercel Blob, que está suspenso, e ficam fora do feed e da página da figurinha até migrarem (`tools/coletor-figurinhas/migrar-r2.mjs`). O Blob não recebe mais nada.

## Deploy

1. Na Vercel, importe https://github.com/agodiniz/figsom e preencha as variáveis.
2. Crie o banco no Neon e rode `npm run migrate`.
3. Crie um bucket no Cloudflare R2 com a Public Development URL ligada, CORS de GET e HEAD para o site, e um token "Object Read & Write" só nele.
4. Preencha `ASAAS_API_KEY` e `ASAAS_WEBHOOK_TOKEN` e cadastre o webhook (veja Plano Ilimitado e Pix).

## Arquivo do WhatsApp

A exportação é no navegador e sempre reencoda para MP4 512×512, H.264 **baseline** nível 3.1, sem B-frames (`-bf 0`), `yuv420p`, AAC-LC 44,1 kHz estéreo 96 kbps e `+faststart`. Se o baseline falhar, tenta main e depois uma faixa AAC silenciosa. Não publica arquivo fora desse perfil.

**Criar figurinha com som no WhatsApp** guarda esse MP4 de até 5 segundos no aparelho: no iPhone a folha de compartilhamento deixa salvar o vídeo em Fotos; no Android o arquivo baixa. Em seguida o site mostra o caminho dentro do WhatsApp (conversa, Criar figurinha, botão de som, áudio original). Não existe formato público para uma figurinha com som: o MP4 compartilhado chega como vídeo, e o WebP não carrega áudio. **Enviar como vídeo** usa o mesmo arquivo na folha de compartilhamento, sem texto junto. Se o aparelho não compartilha arquivos, o site baixa `figurinha-com-audio.mp4` e abre o WhatsApp com uma frase curta e, se a figurinha foi publicada, o link do feed.

O ffmpeg.wasm usado é o núcleo de **uma thread**, sem `SharedArrayBuffer`. O site não envia COOP/COEP. No iPhone, em HEVC/MOV ou acima de 720p, o aparelho decodifica o vídeo, grava o quadrado e só então o ffmpeg converte esse trecho curto. `@ffmpeg/core` é GPL-2.0-or-later; o restante do FigSom está sob a licença MIT.

## Figurinha com som pelo WhatsApp

Um arquivo baixado não vira figurinha com som: o WhatsApp não aceita importar áudio em figurinha. A pasta
[`bot/`](bot/README.md) é um número de WhatsApp que responde com a figurinha sonora pronta. Com
`NEXT_PUBLIC_FIGSOM_BOT_NUMBER` preenchida, o feed e o editor mostram **Receber com som no WhatsApp**, que
abre `wa.me/<número>` com o código `FIG-<id>` escrito. O bot também aceita um link de TikTok, Instagram ou
YouTube mandado direto no WhatsApp.

Cada cópia do bot grava o próprio número e a hora em `bot_numbers` (`sql/020_bot_numbers.sql`) a cada minuto enquanto
está conectada. O site (`/api/bot`) abre a conversa com o número no ar de menor `BOT_PRIORITY`: o principal, ou o
reserva quando o principal fica três minutos sem sinal (veja [Número reserva](bot/README.md#número-reserva)).
`NEXT_PUBLIC_FIGSOM_BOT_NUMBER` liga o recurso e é o número usado até a primeira consulta ou com o banco fora. Sem
nenhum número no ar, o site avisa que o WhatsApp está fora do ar e troca **Receber no WhatsApp** por baixar. Volta
sozinho com o bot. Rode `npm run migrate` e atualize o bot antes de religá-lo. Um número cujas respostas param de
chegar (bloqueado ou restrito, mas conectado) grava `healthy = false` e sai da escolha até voltar a entregar.

## Conta e pacotes de figurinhas

O login é o mesmo do Comandas Digitais: [Better Auth](https://www.better-auth.com) com e-mail e senha
([lib/auth.ts](lib/auth.ts), rota `/api/auth/*`). As tabelas `user`, `session`, `account` e
`verification` estão em `sql/003_auth.sql` e usam o mesmo esquema do Comandas.

Com o envio de e-mail configurado ([lib/email.ts](lib/email.ts): Gmail por `SMTP_USER` e `SMTP_PASSWORD`, ou Resend), o cadastro manda um link de confirmação e o
login só abre com e-mail confirmado; `/esqueci-senha` manda o link de nova senha (`/redefinir-senha`), que encerra as
sessões abertas da conta. Sem envio configurado, o login segue sem confirmar e-mail e a troca de senha avisa que
não está disponível. Contas criadas antes disso contam como confirmadas (`sql/017_email_verification.sql`).

O limite de tentativas do login, do cadastro e do reset fica no banco (`rateLimit`, em `sql/015_rate_limits.sql`),
para valer entre as instâncias da Vercel. As rotas do site usam o mesmo esquema em `rate_limits`
([lib/shared-rate-limit.ts](lib/shared-rate-limit.ts)).

### Home de quem entrou

Quem está conectado e abre `/` vai para `/criar`. A landing continua em `/` para quem não entrou. A home social
([components/home/signed-in-home.tsx](components/home/signed-in-home.tsx)) ficou em `/inicio` (Para você, no menu da
conta e no topo no desktop) e mostra o que aconteceu com as figurinhas da pessoa:

- **Sua figurinha**: a que teve movimento de outras pessoas mais recente, ou a mais nova. Sem movimento, "Ninguém
  ouviu ainda" e "Mandar no WhatsApp"; com movimento, quantas pessoas ouviram, quem reagiu ou comentou e "Mandar de
  novo". O WhatsApp não conta quando a figurinha toca: "ouviu" junta quem assistiu até o fim no site, reagiu,
  comentou ou pediu ao bot. Só aparece o nome de quem reagiu ou comentou ([lib/home-activity.ts](lib/home-activity.ts)).
- **Tema do dia**: uma ideia por dia, igual para todos ([lib/daily-theme.ts](lib/daily-theme.ts)), que dá para pular.
- **Amigos**: quem reagiu ou comentou nas suas na semana, sem ordem nem contagem de quem fez mais.
- **Destaques**: duas figurinhas da galera com mais envios e reações na semana.
- **Pacote do grupo**: o pacote mexido por último, com quantas pessoas abriram o link dele.
- **Chame um amigo**: o convite, que dá créditos.

O selo do topo mostra "Ilimitado", os créditos ou, sem nenhum dos dois, os envios grátis do dia ("2 de 5"). A home
não tem ofensiva, missão, ranking, placar nem pontos.

### Pacote do grupo

O link `/pacotes/<id>` abre para qualquer pessoa: quem não é dono vê o pacote com o nome de quem fez e recebe tudo
pelo bot, com as mesmas figurinhas que o bot manda (inclusive as privadas do dono, que escolheu compartilhar o
pacote). O dono vê "Mandar no grupo", que compartilha o link com o código de convite dele, e quantas pessoas abriram.
Cada pessoa conta uma vez por pacote, pela conta ou, sem conta, por um hash do IP (`sql/031_pack_views.sql`).

### WhatsApp confirmado

O celular do cadastro não é conferido, então o bot só usa o plano, os créditos e os envios de uma conta depois que o próprio
WhatsApp confirma: em **Carteira** ou **Créditos**, **Confirmar pelo WhatsApp** gera um código de uso único
(`CONFIRMAR-…`, vale 30 minutos) e abre o bot com ele escrito. O bot confere que a mensagem veio do celular
cadastrado na conta e marca `phoneVerified` (`sql/014_phone_verification.sql`). Cada número confirmado pertence
a uma conta só; confirmar de novo em outra conta tira da anterior. Trocar o celular da conta desfaz a confirmação.
Contas antigas precisam confirmar uma vez: até lá, o bot trata o número como sem conta (só as grátis do dia).

O cadastro pede nome completo (nome e sobrenome), celular com DDD (gravado como `55DDDNÚMERO`), idade
(18 anos ou mais) e uma senha com pelo menos 8 caracteres e 3 dos 5 pontos da régua do Comandas (maiúscula,
minúscula, número, símbolo). Cada campo é conferido ao sair dele, a força da senha aparece com as dicas, e o
campo de e-mail completa o provedor (`@gmail.com`, `@hotmail.com`, `@outlook.com`…). As mesmas regras
([lib/signup-rules.ts](lib/signup-rules.ts)) valem no servidor, num hook do Better Auth. Celular e idade
ficam nas colunas `phone` e `age` da tabela `user` (`sql/006_user_profile.sql`).

Quem entra (`/entrar`, `/cadastro`) monta **pacotes**, o nome que o próprio WhatsApp usa para um grupo de
figurinhas. No feed, o ícone de pacote de cada card guarda a figurinha num pacote (ou cria um novo); no
editor, **Salvar no pacote** aparece depois de publicar. Em `/pacotes` ficam os pacotes do usuário, e em
`/pacotes/<id>` dá para renomear, apagar, tirar figurinhas e tocar em **Receber o pacote no WhatsApp**,
que abre o bot com o código `PACOTE-<id>`. O bot manda as figurinhas do pacote uma depois da outra.

Limites: 50 pacotes por conta e 30 figurinhas por pacote (o mesmo teto do pacote no WhatsApp). Um pacote
junta figurinhas do feed e as privadas de quem criou. Apagar um pacote não apaga as figurinhas. As tabelas `packs` e
`pack_stickers` estão em `sql/004_packs.sql`. Quem tiver o código `PACOTE-<id>` recebe as
figurinhas do pacote, inclusive as privadas.

## Limites

Os limites valem por dia e viram à meia-noite de Brasília. Ficam na tabela `app_config`
(`sql/040_plano_ilimitado.sql`), lida pelo site ([lib/app-config.ts](lib/app-config.ts)) e pelo bot
(`bot/src/app-config.ts`) com cache de 1 minuto: mudar um número não pede deploy.

| Chave | Padrão | O que é |
| --- | --- | --- |
| `envios_dia_sem_conta` / `_com_conta` / `_plano` | 1 / 5 / 50 | Figurinhas pelo bot |
| `links_dia_sem_conta` / `_com_conta` / `_plano` | 1 / 5 / 50 | Criações a partir de link (site e bot). Só conta o que dá certo |
| `links_dia_ip_sem_conta` | 10 | Teto por IP, para quem apaga o cookie do aparelho |
| `pacotes_gratis` | `false` | Pacotes sem plano nem crédito |
| `convite_creditos` / `convite_teto` | 15 / 10 | Créditos por convite e até quantos amigos. 0 créditos desliga o convite |
| `planos` | R$ 9,90/30d, R$ 19,90/90d, R$ 49,90/365d | Preço em centavos e dias de cada opção |

```sql
UPDATE app_config SET value = '6'::jsonb WHERE key = 'envios_dia_com_conta';
```

Criar enviando um vídeo do aparelho não tem limite. Sem conta, a figurinha e o MP4 levam o selo; com conta, não.

## Plano Ilimitado e Pix

O plano (tela [/plano](app/(internas)/plano/page.tsx), `?ponto=` diz de onde a pessoa veio) é pago por Pix, sem
renovação automática. Exige conta com o WhatsApp confirmado. Renovar antes do fim soma ao período atual; o estorno
tira só o que o pedido deu e ainda não passou. Ativar e estornar são funções do banco (`figsom_plan_paid`,
`figsom_plan_refund`), idempotentes, e o valor pago precisa ser o do pedido.

- `POST /api/plano/pix` com `{ "opcao": "mensal" }`: cria o pedido (`plan_orders`) e o Pix.
- `GET /api/plano/pix?pedido=<id>`: status e plano. Se o webhook atrasar, consulta o provedor e ativa.
- `DELETE /api/plano/pix?pedido=<id>`: a pessoa fechou o Pix.

Créditos não são mais vendidos. Os saldos antigos valem até acabar (quem tem plano não gasta), e um Pix antigo de
créditos que confirmar depois ainda credita. O provedor sai de [lib/pix.ts](lib/pix.ts): Asaas quando `ASAAS_API_KEY`
existe, senão AbacatePay. Pedidos são conferidos no provedor que os criou (o `pixId` do Asaas começa com `asaas:`).

### Asaas

Cada pedido gera um QR Code Pix estático de valor fixo, uso único e 30 minutos ([lib/asaas.ts](lib/asaas.ts)).
O QR estático não pede cliente nem CPF: quando alguém paga, o Asaas cria a cobrança sozinho com `pixQrCodeId`
apontando para o QR. Precisa de uma chave Pix ativa na conta.

- `POST /api/webhooks/asaas`: confere o header `asaas-access-token`, credita no `PAYMENT_RECEIVED`/`PAYMENT_CONFIRMED`
  e estorna no `PAYMENT_REFUNDED`. Eventos que não são de QR do site recebem 200, porque o Asaas pausa a fila
  depois de 15 falhas seguidas.

No painel do Asaas (Integrações > Webhooks), cadastre `https://<site>/api/webhooks/asaas` com os eventos acima e o
token de `ASAAS_WEBHOOK_TOKEN`.

### AbacatePay

Usa a API v2 da AbacatePay, checkout transparente ([lib/abacatepay.ts](lib/abacatepay.ts)).

- `POST /api/webhooks/abacatepay`: webhook v2. Confere `X-Webhook-Secret` e a assinatura HMAC `X-Webhook-Signature` do corpo cru, e credita no `transparent.completed` e estorna no `transparent.refunded`.

O saldo é a soma de `credit_ledger` (`sql/007_credits.sql`). Creditar é idempotente: webhook repetido ou
chegando junto com a consulta não credita duas vezes, e o valor pago precisa ser o do pedido. Evento do Modo
Teste (`devMode: true`) só vale com chave `abc_dev_`, e evento de produção só com chave de produção.

No painel da AbacatePay, cadastre um webhook v2 com URL `https://<site>/api/webhooks/abacatepay`, eventos
`transparent.completed` e `transparent.refunded` e o secret de `ABACATEPAY_WEBHOOK_SECRET`. Em
desenvolvimento, `abacatepay listen --forward-to http://localhost:43123/api/webhooks/abacatepay` repassa os
eventos do Modo Teste, e `POST /v2/transparents/simulate-payment?id=<pix_char_…>` marca um Pix como pago.

## Convite

Página **Convidar amigos** (`/convidar`): link `/convite/<código>` (8 letras, `sql/028_invites.sql`), copiar ou mandar
no Zap. O link guarda o código no cookie `figsom_convite` (30 dias) e leva ao cadastro, que liga a conta nova a quem
convidou ([lib/invites.ts](lib/invites.ts)). Com conta, todo link de figurinha compartilhado leva `?c=<código>`
([lib/invite-link.ts](lib/invite-link.ts)) e vale do mesmo jeito.

O convite **vale** quando a pessoa convidada confirma o WhatsApp (pelo código no bot ou pelo link de um toque) com um
número que **nunca** foi confirmado em conta nenhuma: quem convidou ganha `convite_creditos` créditos, até
`convite_teto` amigos. A regra é uma função do banco (`figsom_phone_confirmed`), usada pelo site e pelo bot, e o hash
dos números já confirmados fica em `phone_history`. Vários chips ainda permitem fraude; o teto limita o prejuízo.

Eventos: `convite_aberto`, `convite_copiado`, `convite_enviado_whatsapp`, `convite_compartilhado` e
`convite_convertido` (`quem_convidou`).

## Link de um toque do bot

Quem pede figurinha ao bot sem conta com o WhatsApp confirmado recebe, no lugar do link comum do cadastro, um link
`/whatsapp/<token>` (`sql/029_whatsapp_links.sql`, [lib/whatsapp-link.ts](lib/whatsapp-link.ts)). O token tem 16
bytes, vale 30 minutos e uma vez, e o banco guarda só o hash dele, com o celular do chat; o registro some em até 1
dia.

- **Sem conta conectada**: o link guarda o token no cookie `figsom_whatsapp` e abre o cadastro com o celular
  preenchido. A conta já nasce com o WhatsApp confirmado (hook de criação em [lib/auth.ts](lib/auth.ts)), sem o
  código `CONFIRMAR-`. Quem já tem conta toca em **Entrar** e volta ao link, já conectado.
- **Com conta conectada**: confirma o WhatsApp e segue para `/plano?de=bot` (ou para a Carteira, no convite de criar a conta).

Só confirma se o celular da conta for o do link. Assim, um link aberto por outra pessoa, ou empurrado de outro site
para quem está conectado, não troca o número de ninguém. Como na confirmação pelo código, outra conta que tinha esse
número confirmado perde a confirmação. Evento: `whatsapp_confirmado` com `via: link`.

## Selo no MP4 do site

O editor grava, ao publicar, uma cópia do MP4 do WhatsApp com o selo do bot ([public/selo.png](public/selo.png), a
mesma imagem de `bot/assets/selo.png`), em `stickers/<id>-wa-selo.mp4`, na coluna `sealedUrl`
([lib/mp4-seal.ts](lib/mp4-seal.ts), `sql/030_sealed_stickers.sql`). "Baixar", "Enviar como vídeo", "Criar figurinha no
WhatsApp" e a tela de resultado entregam essa cópia a quem **não tem conta**. Figurinha antiga sem cópia continua
limpa, e a prévia do feed é sempre o vídeo limpo: é um freio, não uma tranca. `NEXT_PUBLIC_MP4_COM_SELO=0` desliga
(novo deploy). Evento: `mp4_baixado` com `com_marca`.

## Busca e categorias

A home mostra 12 figurinhas e leva ao feed, que fica em `/feed`, com busca pelo nome e filtro por categoria guardados na URL (`/feed?q=risada&categoria=memes`), então
dá para compartilhar uma busca. A busca ignora acento e maiúsculas. As categorias são fixas, ficam em
`lib/categories.ts` e na regra `stickers_category_check` de `sql/002_categories.sql`: ao mudar uma, mude a
outra (um teste confere). Quem publica é obrigado a escolher a categoria no editor (as figurinhas antigas ficam sem). `npm run migrate`
aplica todos os arquivos de `sql/` em ordem. Rode antes do deploy, porque o feed lê a coluna `category`.

## Figurinhas públicas e privadas

No editor, **Quem pode ver** escolhe entre pública (padrão) e privada. A privada (`isPrivate`, em
`sql/011_private_stickers.sql`) não entra no feed nem na busca. Ela não tem senha: quem tem o código `FIG-<id>`
(um UUID) ou o endereço do arquivo no R2 consegue abrir.

Quem cria conectado vira dono (`userId`, em `sql/012_sticker_owner.sql`) e acha tudo em `/figurinhas`
(**Minhas figurinhas**), com filtro e o botão que troca entre pública e privada
(`PATCH /api/stickers/<id>` com `{ "visibility": "privada" }`). Figurinha privada com dono some dos pacotes das
outras pessoas, no site e no bot, e volta se virar pública. Criada sem conta, a figurinha não tem dono: não
aparece em `/figurinhas` nem muda de visibilidade. Rode `npm run migrate` antes do deploy do site e do bot.

## Perfil e seguir

O perfil público é opcional e segue o modelo do X (`sql/034_profiles_follows.sql` e `sql/035_profile_details.sql`,
regras em [lib/profiles.ts](lib/profiles.ts)). Em `/perfil` (**Meu perfil**, no menu da conta) a pessoa escolhe um
@apelido e edita nome de exibição, bio (até 160 caracteres, sem link), localização e site, e põe foto e capa. Sem
perfil, a conta continua anônima e ninguém segue.

- **Página** `/perfil/<apelido>` (fora do Google): capa, foto, nome, @apelido, "Segue você", bio, localização, site,
  "Entrou em…", Seguindo e Seguidores (listas em `/perfil/<apelido>/seguindo` e `/seguidores`), Seguir ou
  Compartilhar/Editar perfil, e as abas **Figurinhas** (mais novas) e **Populares** (mais enviadas).
- **Feed:** as figurinhas de quem tem perfil mostram foto, nome e **Seguir** no modo Assistir. A aba **Seguindo**
  (`/feed?aba=seguindo`) mostra as de quem a conta segue, das mais novas para as mais velhas.
- **Foto e capa:** o navegador recorta (arrastar e aproximar) e manda um JPEG novo, sem os metadados da original
  ([lib/profile-image.ts](lib/profile-image.ts)): foto 400×400, capa 1500×500. O servidor confere o arquivo de verdade
  e grava no R2 em `perfis/<conta>/`, com nome novo a cada troca; a antiga é apagada.
- **Denúncia:** o "…" do perfil tem **Denunciar** (`POST /api/perfis/<apelido>/denunciar`). Como nos comentários, só
  denúncia de conta tira a foto e a capa do ar (`profiles."imagesHiddenAt"`): uma de conta confiável com motivo grave,
  2 graves ou 3 de contas diferentes. Enquanto isso o perfil mostra a inicial e a capa padrão, e o dono não troca as
  imagens. Para devolver depois de revisar: `UPDATE profiles SET "imagesHiddenAt" = NULL WHERE handle = '<apelido>'`.
- **Desativar** apaga o perfil, quem seguia, as denúncias e a foto e a capa do R2.

API: `GET/PUT/DELETE /api/perfil`, `PUT/DELETE /api/perfil/imagem`, `PUT/DELETE /api/perfis/<apelido>/seguir`,
`GET /api/perfis/<apelido>/pessoas?lista=seguidores|seguindo`. O feed consulta as colunas novas: rode
`npm run migrate` **antes** do deploy, senão o feed não carrega.

## Moderação

Todo card tem **Denunciar** (bandeirinha no canto), com ou sem conta (`POST /api/stickers/<id>/denunciar`,
[lib/reports.ts](lib/reports.ts)). Uma denúncia por pessoa por figurinha. A figurinha sai do ar (`hiddenAt`, em
`sql/016_sticker_reports.sql`) quando:

- uma conta confiável (e-mail confirmado, criada há mais de 7 dias) denuncia **crime ou abuso de criança**;
- 2 pessoas diferentes dão esse motivo grave (sem conta, cada IP conta como uma pessoa); ou
- 3 pessoas diferentes denunciam, por qualquer motivo.

Assim uma pessoa sozinha, trocando de IP, não derruba o feed. Denúncia grave e figurinha fora do ar mandam aviso
para `MODERATION_EMAIL` (sem ele, para o próprio `SMTP_USER`), no máximo 40 por dia. Fora do ar, ela some do feed, da busca, dos pacotes, do `/api/media` e do bot; o dono ainda vê em
**Minhas figurinhas**, com o aviso. O arquivo continua no R2 para revisão.

Comentários têm **Denunciar** também, com os mesmos motivos (`POST .../comentarios/<id>/denunciar`,
`reportComment` em [lib/reports.ts](lib/reports.ts)): fora do ar, o comentário e as respostas dele somem da folha.
As regras são as da figurinha, mas só denúncia de **conta** tira comentário do ar: a de visitante sem conta fica
registrada (e a grave manda o aviso, com o texto), mas três IPs não calam o comentário de ninguém. O autor que apaga
um comentário denunciado não leva as denúncias junto: ele sai do ar com `deletedAt` e espera a revisão
(`sql/027_comment_soft_delete.sql`). Sem denúncia, apagar apaga de vez.

Para decidir, use `npm run moderar -- <figurinha|comentario> <id> <manter|remover>` ([scripts/moderar.mjs](scripts/moderar.mjs)).
Ele roda o SQL abaixo numa transação e avisa o PostHog (`feed_denuncia_resolvida` e `feed_conteudo_removido`, em
[docs/eventos-posthog.md](docs/eventos-posthog.md)). Os arquivos no R2 continuam a ser apagados à mão.

Revisar no Neon:

```sql
-- Fora do ar, com os motivos
SELECT s.id, s.title, s."hiddenAt", s."videoUrl", array_agg(r.reason) AS motivos
FROM stickers s JOIN sticker_reports r ON r."stickerId" = s.id
WHERE s."hiddenAt" IS NOT NULL GROUP BY s.id ORDER BY s."hiddenAt" DESC;

-- Denúncia improcedente: volta ao ar e zera as denúncias
UPDATE stickers SET "hiddenAt" = NULL WHERE id = '<id>';
DELETE FROM sticker_reports WHERE "stickerId" = '<id>';

-- Comentários fora do ar, com os motivos
SELECT c.id, c."stickerId", c.body, c."hiddenAt", c."deletedAt", array_agg(r.reason) AS motivos
FROM sticker_comments c JOIN comment_reports r ON r."commentId" = c.id
WHERE c."hiddenAt" IS NOT NULL GROUP BY c.id ORDER BY c."hiddenAt" DESC;

-- Comentário: volta ao ar (e zera as denúncias) ou sai de vez. Apagado pelo autor ("deletedAt") não volta: só sai.
UPDATE sticker_comments SET "hiddenAt" = NULL WHERE id = '<id>' AND "deletedAt" IS NULL;
DELETE FROM comment_reports WHERE "commentId" = '<id>';
DELETE FROM sticker_comments WHERE id = '<id>';

-- Procedente: apague também os arquivos no bucket do R2 (stickers/<id>.mp4, -wa.mp4 e .jpg). A capa ainda sai
-- do cache da Vercel em /m por até uma hora (MEDIA_CDN_SECONDS em next.config.ts).
DELETE FROM stickers WHERE id = '<id>';
```

Pedidos de remoção da página [/remocao](app/(internas)/remocao/page.tsx) ficam em `removal_requests`
(`sql/018_abuse_protection.sql`) e também mandam aviso por e-mail:

```sql
SELECT * FROM removal_requests WHERE "resolvedAt" IS NULL ORDER BY "createdAt";
UPDATE removal_requests SET "resolvedAt" = NOW() WHERE id = '<id>';
```

Cada publicação guarda o IP de quem enviou em `stickers."publisherIp"` (Marco Civil, art. 15). O site apaga o IP
depois de 6 meses ([lib/publish-log.ts](lib/publish-log.ts)). Só entregue com ordem judicial.

### Proteção contra robôs e abuso

- **Vercel BotID** ([lib/bot-check.ts](lib/bot-check.ts), rotas em [lib/bot-routes.ts](lib/bot-routes.ts)): desafio
  invisível em cadastro, login, "Esqueci a senha", publicar, denunciar, link de vídeo, pedido de remoção e na
  listagem do feed. Sem chave. Se a checagem falhar, o pedido passa e os limites por IP seguem valendo. A análise
  mais forte (Deep Analysis) liga no painel da Vercel, em Firewall.
- **Limites no banco** (valem para todas as instâncias): feed, `/api/media`, publicar (sem conta: 4 a cada 10 min
  e 15 por dia; com conta: 8 e 40), denunciar, link de vídeo e remoção.
- **App nativo** ([lib/app-api.ts](lib/app-api.ts), rotas em `/api/app`): não passa pelo desafio do BotID, que só o
  navegador resolve. Só lê o que já é público (ou da própria conta) e usa os mesmos limites por IP do feed, contados
  junto com os do site.
- **Login do app** ([lib/auth-app.ts](lib/auth-app.ts), página `/entrar/app`): a pessoa entra no navegador do aparelho,
  com o BotID, e o app troca um código de uso único (5 minutos, com desafio PKCE) pela sessão. Só essas sessões comentam
  e denunciam sem o BotID, com os mesmos limites por conta.
- **E-mails**: até 3 por hora e 8 por dia para o mesmo endereço, e `EMAIL_DAILY_LIMIT` no total (padrão 450,
  abaixo dos ~500 do Gmail).
- **Selo e rastreio no bot**: figurinha de quem não tem conta sai com o selo do site; toda figurinha enviada
  leva um código de rastreio no arquivo, ligado ao envio em `sticker_sends` por 6 meses. Para descobrir de onde
  saiu uma figurinha que está circulando: `npm run rastrear -- figurinha.webp` na pasta `bot`
  ([bot/README.md](bot/README.md)).

Conteúdo de abuso sexual infantil deve ser denunciado à SaferNet (https://new.safernet.org.br/denuncie) e as
evidências preservadas antes de apagar.

## Vídeo por link

Em `/criar`, **Colar link** lê a área de transferência e busca o vídeo de TikTok ou Instagram. O YouTube
está pausado no site (`SITE_PAUSED_PLATFORMS` em `lib/whatsapp-bot.ts`): ele pede login ao IP da Vercel
("Sign in to confirm you're not a bot") e recusa o youtubei.js e o yt-dlp. O bot continua aceitando links do YouTube. A
rota `/api/link-video` acha o arquivo com `@tobyg74/tiktok-api-dl`, `instagram-url-direct` e `youtubei.js`
e repassa em stream, sem gravar nada (até 100 MB, 10 links a cada 10 minutos por IP). O editor recebe o
vídeo como um upload, com o mesmo corte e enquadramento. Instagram só com post
público. Esses scrapers quebram quando as plataformas mudam, e aí é preciso atualizar a versão. O bot usa cliente não oficial e o número pode ser
bloqueado. Leia o README do bot antes de ligar.

## Importar figurinhas com som

O coletor em [`tools/coletor-figurinhas`](tools/coletor-figurinhas/README.md) lê a lista
[lovecell.com.br/com-som](https://lovecell.com.br/com-som), abre cada página `/figurinhas/<id>`,
guarda o WebP e o áudio, monta o MP4 do editor (512×512, até 8 s, e a versão de 5 s)
e publica no feed. O dono do projeto tem autorização da LoveCell para usar esse conteúdo.
`saida/` não entra no git. Antes de publicar de verdade, rode `npm run migrate` para criar
`sourceHash` e `sourceUrl` (`sql/005_sticker_source.sql`): o coletor pode rodar de novo sem duplicar.

## Páginas e cookies

`/termos` e `/privacidade` estão marcados como texto provisório. O aviso de cookies aparece na primeira visita. Cookies essenciais ficam sempre ligados. O cookie de medição só é gravado depois do aceite, e nenhum script de análise é carregado. Dá para mudar em **Preferências de cookies**, no rodapé.

Publicar aceita 8 envios a cada 10 minutos. Gerar Pix do plano aceita 10 a cada 10 minutos por conta, o feed em `/api/stickers` aceita 120 e o proxy de mídia aceita 300. O limite fica na memória da instância (não atravessa várias funções da Vercel) e usa o hash do IP que a plataforma informa (`x-real-ip`, ou o último salto de `x-forwarded-for`). O endereço em texto aberto não é gravado. O proxy só busca `https://<loja>.public.blob.vercel-storage.com` ou `https://pub-<32 hex>.r2.dev` se a URL estiver numa linha da tabela `stickers`, e para em 8 MB. Os cabeçalhos de segurança incluem CSP, `X-Frame-Options: DENY` e `nosniff`. Não há COOP nem COEP, para o ffmpeg de uma thread abrir no Safari.
