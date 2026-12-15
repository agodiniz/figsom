# Bot do Figurinhas com áudio

Número de WhatsApp que entrega a figurinha **com som**. O site abre
`wa.me/<número>?text=Quero esta figurinha com som 🔊 FIG-<id>`. O bot busca a figurinha no Neon, baixa o MP4
de 5 s do Vercel Blob, converte para WebP animado 512×512 (até 500 KB) e Ogg/Opus mono 48 kHz, e responde
com a figurinha sonora. O usuário toca nela e salva nas favoritas.

Com `PACOTE-<id>` (botão **Receber o pacote no WhatsApp**, em `/pacotes/<id>` no site), manda todas as
figurinhas do pacote, uma depois da outra, com 1,5 s entre elas, e avisa no fim quantas foram.

Também aceita um **link do TikTok, Instagram ou YouTube**, com início opcional antes do link
(`0:42 https://youtu.be/…`). Sem tempo, vale o `?t=` do link do YouTube ou o começo do vídeo. O bot baixa com bibliotecas JS
(`@tobyg74/tiktok-api-dl`, `instagram-url-direct`, `youtubei.js`), que quebram de vez em quando. Se o
`yt-dlp` estiver instalado, ele entra como reserva. No Linux x64, `npm run build` baixa o yt-dlp em `bin/yt-dlp`
(versão fixa, hash conferido); no Instagram é ele que funciona hoje. Vídeo maior que 50 MB: baixa só o trecho de 5 s.
Instagram só funciona com post público.

Se o vídeo não tem som, ou o WhatsApp recusa a versão sonora, o bot manda a figurinha animada sem som e
avisa.

## Antes de ligar

- **Cliente não oficial.** O bot usa o [Baileys](https://github.com/WhiskeySockets/Baileys), não a API
  oficial. Isso vai contra os termos do WhatsApp e **o número pode ser bloqueado**. Use um chip só para isso,
  nunca um número pessoal, e tenha um reserva.
- **Formato não oficial.** A figurinha com som foi descoberta por engenharia reversa
  (`src/sound-sticker.ts`). Uma atualização do WhatsApp pode fazer as figurinhas chegarem mudas.
- **Testado em 28/11/2026** com WhatsApp Web 2.3000.1056478985: a figurinha chegou com som num número
  diferente do bot. Teste de novo depois de atualizar o Baileys ou se as figurinhas começarem a chegar mudas.
- **Teste sempre de outro número.** O bot ignora mensagens enviadas pelo próprio número dele.

## Rodar

Precisa de Node 22.12+ e de um FFmpeg com `libwebp_anim` e `libopus` (`brew install ffmpeg` no macOS,
`apt install ffmpeg` no Debian/Ubuntu).

```bash
cd bot
cp .env.example .env   # preencha DATABASE_URL e SITE_URL
npm install
npm start
```

O bot busca a versão atual do WhatsApp Web ao conectar. Sem isso, o celular recusa o QR com "verifique sua
conexão".

Na primeira vez aparece um QR no terminal. No celular do número do bot: WhatsApp › Aparelhos conectados ›
Conectar um aparelho. A sessão fica em `AUTH_DIR` (padrão `./sessao`). Quem tiver essa pasta controla o
número: não coloque no git nem em lugar público.

Depois, no site (Vercel), preencha `NEXT_PUBLIC_FIGSOM_BOT_NUMBER` com o número do bot (DDI + DDD + número,
só dígitos) e faça um novo deploy. O botão **Receber com som no WhatsApp** aparece no feed e no editor
depois de publicar.

```bash
npm run check        # tipos + testes
DEBUG=true npm start # mostra como cada mensagem chega, sem número nem texto
```

## Hospedagem

O bot mantém uma conexão aberta o tempo todo, então **não roda na Vercel**. Use um servidor sempre ligado
(uma VM, por exemplo) com Node 22+ e ffmpeg instalados, rodando `npm start`, e guarde a pasta da sessão
(`AUTH_DIR`) num disco que não se apague. Rode **uma cópia só**: duas cópias com a mesma sessão derrubam uma à outra.

Para o primeiro QR, rode `npm start` com o terminal visível ou conecte uma vez localmente e copie a pasta
`sessao` para o servidor. Para não repetir isso a cada deploy, guarde a sessão no R2 (seção abaixo).

## Sessão no R2 (deploy sem QR)

Com `SESSION_STORE=r2`, a pasta `AUTH_DIR` fica guardada no R2 e o bot a restaura ao subir. Um deploy novo não pede
QR. Sem a variável, tudo funciona como antes (só a pasta local). O código está em `src/session-store.ts`.

- **Onde fica.** No bucket das figurinhas (as mesmas `R2_*` do site), em `<SESSION_PATH>/<SESSION_NAME>/`. Esse bucket
  tem URL pública, então a sessão vai **cifrada** (AES-256-GCM, chave `SESSION_KEY`) e em uma pasta de nome aleatório.
  Mesmo assim, quem tiver o token `R2_*` apaga ou troca a sessão: o token do site vale para o bucket inteiro.
- **Objetos.** `estado.enc` (a pasta toda, um arquivo só), `estado.prev` (cópia anterior, trocada a cada 5 min no
  máximo), `lock.json` (a trava) e `invalidada/` (sessões que o celular desconectou).
- **Trava.** Só uma cópia fica no comando. No deploy, a nova espera até `SESSION_LOCK_WAIT_S` (120 s) a velha receber
  o `SIGTERM`, salvar e soltar. A trava vale 60 s e é renovada a cada 20 s: cópia que morre sem soltar libera sozinha
  em até 1 minuto. Quem perde a trava sai na hora, sem gravar. Dois números (principal e reserva) usam pastas e
  travas separadas (`SESSION_NAME`, padrão `p0` e `p1`).
- **Salvar.** A cada 3 s o bot confere se a pasta mudou e sobe o que mudou, e salva de novo ao sair. Se o processo cair
  sem aviso, perde no máximo os últimos segundos de chaves.
- **Subir.** A pasta do R2 vence a local. Sem sessão no R2 e com uma local válida, a local sobe sozinha. Se o R2 tem
  sessão e nenhuma cópia abre (chave errada), o bot **não sobe** em vez de seguir com a pasta vazia.
- **Desconectado pelo celular** (`loggedOut`): a sessão vai para `invalidada/`, a pasta local é esvaziada e o próximo
  início pede um QR novo. Sem isso, cada deploy restauraria uma sessão morta.

Configurar: gere `SESSION_KEY` (`openssl rand -base64 32`) e `SESSION_PATH` (`_bot-$(openssl rand -hex 12)`), coloque as
duas e `SESSION_STORE=r2` nas variáveis do serviço. Na primeira vez há dois caminhos:

```bash
npm run sessao:enviar            # você já pareou aqui (./sessao): sobe a pasta para o R2
npm run sessao:enviar -- --forcar   # troca uma sessão que já existe no R2
npm run sessao:baixar            # baixa a do R2 para AUTH_DIR (cópia de segurança, teste local)
```

ou deixe o servidor subir e leia o QR uma única vez no log: dali em diante ele guarda sozinho. Para o reserva, rode os
scripts com o `.env.reserva` (`node --env-file=.env.reserva --import tsx scripts/sessao.ts enviar`). Não rode o bot na
sua máquina com o mesmo `SESSION_PATH` enquanto o do servidor está no ar: ele esperaria a trava e, ao pegá-la, derrubaria
o servidor no próximo deploy.

## Número reserva

Dá para ter mais de um número. Cada um roda numa **cópia própria do bot**, com `AUTH_DIR` próprio (cada pasta é a
sessão de um chip; nunca compartilhe a mesma pasta entre cópias) e o mesmo `DATABASE_URL`. A cada minuto, cada
cópia grava em `bot_numbers` (`sql/020_bot_numbers.sql`) o próprio número, lido da sessão, e `BOT_PRIORITY`.

- `BOT_PRIORITY=0` no principal, `BOT_PRIORITY=1` no reserva.
- O site abre `wa.me/` com o número no ar de menor prioridade. Se o principal fica 3 minutos sem dar sinal (caiu,
  foi desconectado ou o WhatsApp recusou com 403), os botões passam a abrir o reserva, sem novo deploy. Quando o
  principal volta, os botões voltam para ele.
- Deixe o reserva **ligado e pareado** o tempo todo: assim ele não precisa de QR na hora do aperto e o chip vai
  ganhando histórico. Ele só recebe pedidos quando o principal está fora do ar (ou de quem salvou o contato dele).
- Limites por pessoa e cota grátis do dia valem para os dois números juntos: ficam em `bot_hits`
  (`sql/021_bot_shared_limits.sql`), com o número só como hash (`src/shared-limits.ts`). Se o banco falhar, cada
  cópia usa o limite da própria memória até ele voltar. O teto `MAX_SENDS_PER_HOUR` continua sendo de cada número.
- **Número bloqueado que continua conectado** (`src/send-health.ts`): o bot confere se as respostas chegam a quem
  pediu (dois tiques). Três conversas seguidas sem entrega em 3 minutos (ou com erro de envio), ou o WhatsApp
  avisando que a conta está restrita, e o número grava `healthy = false`: o site passa para o reserva na hora. O log
  mostra o motivo. Depois de 30 minutos o número volta em teste: a primeira entrega confirmada o mantém, uma falha o
  tira de novo. Entrega atrasada que chegar antes disso também traz o número de volta.

Para subir o reserva: no servidor, crie outra cópia do serviço a partir da pasta `bot/`, com um disco persistente
próprio para `AUTH_DIR`, `BOT_PRIORITY=1` e as mesmas outras variáveis. No primeiro `npm start`, leia o QR com o
celular do chip reserva. Localmente: copie `.env` para `.env.reserva`, troque `AUTH_DIR=./sessao-reserva` e
`BOT_PRIORITY=1`, e rode `npm run start:reserva` (depois copie a pasta `sessao-reserva` para o servidor, se for o caso).

## Limites, plano e créditos

Os limites ficam na tabela `app_config` do site (`src/app-config.ts`, cache de 1 minuto): envios por dia sem conta,
com conta e com o Plano Ilimitado, criações por link (contadas à parte, divididas com o site) e pacotes. Veja
"Limites" no README do site. `FREE_PER_DAY`, `FREE_GUEST_PER_DAY`, `ACCOUNT_EXTRA_PER_DAY` e `INVITE_EXTRA*` não são
mais lidas.

Ordem de cada envio (`src/credits.ts`): **plano** (não gasta crédito), **crédito** (1 por figurinha, até acabar),
**envio grátis do dia**. A conta é a do site cujo celular confirmado é o número do chat (ou de `key.remoteJidAlt` nos
chats `@lid`), com e sem o 9. Envios grátis e do plano de uma conta entram em `credit_ledger` com `reason = 'free'` e
delta 0. Quando o saldo zera, o bot avisa uma vez e oferece o plano.

- Só cobra o que chegou com som, e só conta a criação por link que entregou.
- Pacotes: só com plano ou crédito (1 por figurinha).
- Quem tem plano passa na frente na fila.
- Quem tem plano recebe um aviso 3 dias antes de vencer, um no dia e um depois (`bot_notices`), só pelo número
  principal, entre 9h e 20h de Brasília.
- Quem ainda não tem conta com este WhatsApp confirmado recebe o **link de um toque** (`Wallet.createLink`). Número que
  não é celular do Brasil, ou banco fora, recebe o link comum do cadastro.
- Se o banco falhar ao descontar, a figurinha já entregue sai de graça e o erro vai para o log.

## Selo e código de rastreio

- **Selo**: toda figurinha de quem não tem conta sai com o selo "Figurinhas com áudio" no canto (`assets/selo.png`, aplicado
  pelo ffmpeg na conversão). Com conta, sai sem. Depois da primeira figurinha com selo, o bot oferece criar a conta. `WATERMARK=off` desliga; `WATERMARK_FILE` troca a imagem (PNG 512×512
  transparente). Para mudar o desenho, edite `assets/selo.svg` e rode `node scripts/render-watermark.mjs` na raiz
  do projeto.
- **Rastreio**: cada envio leva um código aleatório no EXIF do WebP (`sticker-pack-id`), e o bot grava em
  `sticker_sends` (`sql/019_sticker_sends.sql`) a figurinha, a conta, a origem e um hash do número que pediu.
  O WhatsApp encaminha a figurinha com o mesmo arquivo, então o código vai junto. Com o `.webp` de uma figurinha
  que está circulando:

  ```sh
  npm run rastrear -- figurinha.webp                 # de onde saiu
  npm run rastrear -- figurinha.webp 5511987654321   # e se foi esse número que pediu
  ```

  O registro some depois de 6 meses. Quem refaz a figurinha em outro app perde o código.

## Eventos (PostHog)

Com `POSTHOG_KEY` (a mesma chave do site) e `POSTHOG_HOST` (região do site), o bot manda: `figurinha_enviada_bot`
(`com_marca`, `com_som`, `pagamento`: plano, credito, gratis ou nada_sem_som, `origem`), `aviso_sem_selo_enviado`,
`limite_gratis_mostrado`, `limite_envio_atingido`, `limite_link_atingido`, `oferta_mostrada`,
`convite_conta_mostrado`, `creditos_esgotados`, `pacote_enviado`, `plano_vencido`, `whatsapp_confirmado` e
`convite_convertido` (`quem_convidou`). Quem tem conta vai com o id da conta, o mesmo do
site. Quem não tem vai com um hash do número (`src/analytics.ts`), sem perfil de pessoa. O envio é em segundo
plano e nunca segura a resposta.

## Regras

- Só conversas individuais. Grupos, status e canais são ignorados.
- Só responde a pedidos: mensagem com código `FIG-<id>`, `PACOTE-<id>` ou link de TikTok, Instagram ou YouTube. Conversa comum fica
  sem resposta, então o bot não incomoda contatos se rodar num número de uso pessoal.
- Só responde a quem escreveu primeiro. Mensagens com mais de 2 minutos (ao reconectar) são ignoradas.
- Até `MAX_PER_SENDER` figurinhas por chat a cada 10 minutos (padrão 6), uma por vez por chat, e no máximo
  `MAX_PENDING` pedidos na fila (padrão 20). Pacotes: até `MAX_PACKS_PER_SENDER` por chat a cada 10 minutos
  (padrão 3), com no máximo 30 figurinhas cada. Um pacote ocupa a fila até terminar.
- Tetos contra banimento por disparo em massa: `MAX_STICKERS_PER_DAY` figurinhas (padrão 60) e
  `MAX_PACKS_PER_DAY` pacotes (padrão 10) por chat a cada 24 horas, e `MAX_SENDS_PER_HOUR` pedidos aceitos pelo
  bot inteiro por hora (padrão 400).
- Links: só vídeos públicos que a pessoa tenha direito de usar. O vídeo baixado passa por uma pasta temporária e é apagado depois da conversão.
- Mensagem sem código nem link recebe uma explicação curta, no máximo uma vez por hora por chat.
- Links de compra não se repetem: "Quer sem o selo?" vai só na primeira figurinha com selo de cada pessoa, para
  sempre (`bot_notices`, `sql/032_bot_notices.sql`); o aviso de que as grátis acabaram leva o link uma vez a cada 24
  horas, e depois só "Amanhã tem mais.". O mesmo link em muitas conversas parece disparo em massa. Se o banco falhar,
  o aviso do selo não vai.
- Não grava conversas nem o número em texto aberto (só o hash do rastreio, acima). Os limites por pessoa e a cota
  diária guardam o hash do número em `bot_hits`, apagado depois de 2 dias. O aviso do selo de uma vez guarda o mesmo
  hash em `bot_notices`, sem prazo. Os logs mostram só resultado e tempo.
- As 40 últimas figurinhas convertidas ficam em memória, para não converter de novo.

## Créditos

O envio com som e o tratamento de WebP foram adaptados de
[whatsapp-figurinhas-com-som](https://github.com/coelhobugado/whatsapp-figurinhas-com-som) (MIT). Veja
`NOTICE.md`.
