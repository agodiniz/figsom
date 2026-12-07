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
`sessao` para o servidor.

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

## Créditos

Cada número recebe `FREE_PER_DAY` figurinhas com som grátis por dia (padrão 3, vira à meia-noite de Brasília),
com selo. **Quem tem saldo gasta crédito primeiro**: cada figurinha com som usa 1 crédito da conta do site cujo
celular é o número que pediu, sai sem selo e não mexe na cota grátis. Quando o saldo acaba, as grátis que ainda
sobram no dia voltam, com selo. A conta com o WhatsApp confirmado ganha `ACCOUNT_EXTRA_PER_DAY` grátis a mais por
dia, e quem convida ganha `INVITE_EXTRA` no dia em que cada convite vale, até `INVITE_EXTRA_MAX_PER_DAY` (veja o
README do site). Na primeira figurinha entregue a uma conta convidada, o bot faz o convite valer
(`Wallet.convertInvite`). O bot lê o
número do chat (ou de `key.remoteJidAlt` nos chats `@lid`) e aceita o celular com e sem o 9. Créditos são
comprados em `/creditos` no site (`sql/007_credits.sql`); o saldo é a soma de `credit_ledger`.
Quando o número é de uma conta, cada grátis usada entra em `credit_ledger` com `reason = 'free'` e delta 0
(`sql/009_free_stickers.sql`): aparece no extrato do site e conta na cota do dia mesmo depois de o bot reiniciar.
Use o mesmo `FREE_PER_DAY` no bot e no site. Todo evento do PostHog leva `cota_base` com esse valor, para comparar
períodos com cotas diferentes (o teste de 1 grátis por dia, no README do site).

**Sem conta, só `FREE_GUEST_PER_DAY` grátis por dia** (padrão 1, o mesmo no site; `cota_sem_conta` nos eventos). As
outras saem depois de criar a conta e confirmar este WhatsApp, e quem confirma no mesmo dia fica com o que falta
(`Billing.unlockable`). Para quem não tem conta, o convite para criar a conta fica no lugar da oferta "Quer sem o
selo?": vai junto da última grátis, com o link de um toque (`origem=conta_gratis`, que termina na Carteira), ou no
pedido seguinte. Esse link conta na mesma vez de 24 horas do aviso de limite: a pessoa não recebe dois links no dia.

- Só cobra o que chegou com som. Se o WhatsApp recusar o som ou o vídeo não tiver áudio, a figurinha sai de graça.
- Confere a cota e o saldo antes de converter. Sem os dois, responde com o link para comprar. Quem ainda não tem
  conta com este WhatsApp confirmado recebe o **link de um toque** (`Wallet.createLink`): cadastro com o número
  preenchido e o WhatsApp confirmado sem código (veja o README do site). Número que não é celular do Brasil, ou
  banco fora, recebe o link comum do cadastro.
- Pacote: cobra figurinha por figurinha e para quando a cota e o saldo acabam, avisando quantas foram.
- Se o banco falhar ao descontar, a figurinha já entregue sai de graça e o erro vai para o log.
- A cota fica no banco, como os outros limites por pessoa, e vale para os dois números (veja Número reserva).
- O celular do cadastro não é verificado. Se duas contas têm o mesmo número, vale a de maior saldo.

## Selo e código de rastreio

- **Selo**: toda figurinha grátis sai com o selo "Figurinhas com áudio" no canto (`assets/selo.png`, aplicado
  pelo ffmpeg na conversão). Só a paga com crédito sai sem. Depois de cada figurinha com selo, a resposta do bot
  oferece tirar o selo com créditos, com o link de `/creditos?de=bot` (ou do cadastro, para quem não tem conta);
  num pacote, a oferta vai uma vez, no fim. `WATERMARK=off` desliga; `WATERMARK_FILE` troca a imagem (PNG 512×512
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
(`com_selo`, `com_som`, `pagamento`: credito, gratis ou nada_sem_som, `origem`), `aviso_sem_selo_enviado`,
`limite_gratis_mostrado` (`tinha_conta`), `whatsapp_confirmado`, `extra_gratis_usado` (`motivo`: conta ou convite)
e `convite_convertido` (`quem_convidou`). Quem tem conta vai com o id da conta, o mesmo do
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
  grátis guardam o hash do número em `bot_hits`, apagado depois de 2 dias. O aviso do selo de uma vez guarda o mesmo
  hash em `bot_notices`, sem prazo. Os logs mostram só resultado e tempo.
- As 40 últimas figurinhas convertidas ficam em memória, para não converter de novo.

## Créditos

O envio com som e o tratamento de WebP foram adaptados de
[whatsapp-figurinhas-com-som](https://github.com/coelhobugado/whatsapp-figurinhas-com-som) (MIT). Veja
`NOTICE.md`.
