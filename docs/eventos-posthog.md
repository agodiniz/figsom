# Eventos do PostHog

Catálogo do funil. Nomes que já existiam continuam iguais. Propriedades novas entram nos eventos antigos sem trocar o nome.

A visita é o `$pageview` automático (o PostHog inicia em `instrumentation-client.ts`, pelo proxy `/ingest`). Não há um evento `visita` separado.

Todo evento do navegador sai com `sendBeacon` e na hora, depois que o PostHog terminou de carregar. Evento de clique que abre outra página ou o WhatsApp não espera a fila. Todo evento do servidor e do bot é esperado (`await`) antes da função devolver a resposta ou seguir, para a Vercel não congelar com o envio pendente.

Nenhum evento leva e-mail, telefone, senha, código Pix ou token de `/whatsapp/<token>`. O `distinct_id` de quem tem conta é o id da conta, o mesmo no navegador, no servidor e no bot.

## Identidade

| Onde | Quando |
| --- | --- |
| Navegador | `posthog.identify(id da conta)` quando a sessão existe e o PostHog já carregou. `posthog.reset()` quando a sessão confirma que a pessoa saiu. De novo depois que ela aceita a medição (`figsom:consent`), porque a persistência troca. |
| Servidor | `$identify` com `distinct_id` = id da conta, e `$anon_distinct_id` = o id do cookie `ph_…_posthog` quando a pessoa aceitou a medição. Dispara no cadastro, no login, na confirmação de e-mail, em cada Pix e na confirmação do WhatsApp pelo link. |
| Bot | `$identify` na primeira vez, nesta execução, em que um evento tem conta: `distinct_id` = id da conta, `$anon_distinct_id` = `wa_` + hash. O hash não volta para o número. |

Sem o cookie (a pessoa não aceitou a medição), só o `identify` do navegador junta a visita anônima à conta. O `$identify` do servidor ainda marca a pessoa, então o Pix e o cadastro não ficam num id solto.

Propriedades fixas do navegador, em todo evento de lá: `cota_base` (figurinhas grátis por dia) e `mp4_com_selo`. O servidor e o bot também mandam `cota_base`.

## Funil

| Evento | Quando | Propriedades | Lado |
| --- | --- | --- | --- |
| `$pageview` | Cada página, inclusive troca pelo histórico | URL, UTM, `$pathname` | Navegador |
| `criar_aberto` | `/criar` abriu e a sessão já foi lida | `logado` | Navegador |
| `link_enviado` | A pessoa mandou um link de vídeo que a plataforma aceita e a busca começou | `plataforma` (`tiktok`, `instagram`, `youtube`), `logado` | Navegador |
| `link_falhou` | O link não entrou: inválido, plataforma pausada, sem rede, resposta ruim ou conexão caiu | `plataforma`, `erro` (`invalido`, `pausado`, `offline`, `resposta`, `conexao`), `logado` | Navegador |
| `figurinha_criada` | O MP4 da figurinha ficou pronto neste aparelho | `origem` (`tiktok`, `instagram`, `youtube`, `link`, `arquivo`), `duracao`, `logado` | Navegador |
| `figurinha_falhou` | Não deu para chegar nesse MP4 | `erro` (`arquivo`, `curto`, `leitura`, `exportacao`), `origem`, `logado` | Navegador |
| `mp4_baixado` | Toque em baixar, criar no WhatsApp ou enviar como vídeo | `botao` (`baixar`, `criar_figurinha`, `enviar_video`), `com_selo` | Navegador |
| `bot_pedido_aberto` | Toque em "Receber no WhatsApp" / "Receber com som" (abre o WhatsApp) | `lugar` (`criar`, `galeria`), `com_selo` | Navegador |
| `figurinha_enviada_bot` | O bot entregou a figurinha | `com_selo`, `com_som`, `pagamento` (`credito`, `gratis`, `nada`, `nada_sem_som`), `origem`, `tem_conta` | Bot |
| `aviso_sem_selo_enviado` | O bot mandou o texto de tirar o selo (uma vez por pessoa, para sempre) | `pedido` (origem do pedido), `tem_conta` | Bot |
| `limite_gratis_mostrado` | A grátis do dia acabou | `momento` (`ultima` na figurinha que zerou a cota, `bloqueado` quando o pedido seguinte foi recusado), `tinha_conta`, `pedido`, `com_link` (a mensagem levou o link da compra: só no primeiro `bloqueado` em 24 horas), `tem_conta` | Bot |
| `creditos_visitado` | `/creditos` abriu | `origem` (abaixo), `logado`, `pacote` (id, ou null) | Navegador |
| `link_creditos_do_bot_aberto` | Essa visita veio do bot (`de=bot` ou `utm_medium=bot`) | `origem`, `logado` | Navegador |
| `pacote_escolhido` | Toque num pacote. Não dispara quando o pacote abre sozinho pela URL (`?pacote=`) nem ao gerar outro Pix do mesmo pedido | `pacote`, `valor` (reais), `logado` | Navegador |
| `pix_gerado` | O QR do Pix foi criado | `pacote`, `valor`, `cota_base` | Servidor |
| `pix_pago` | O webhook marcou o pedido como pago | `pacote`, `valor`, `cota_base` | Servidor |
| `pix_expirou` | O Pix venceu ou a pessoa fechou | `pacote`, `valor`, `motivo` (`venceu`, `fechou`), `cota_base` | Servidor |

`origem` em `/creditos`:

- Do bot, na query e no UTM (`utm_source=whatsapp`, `utm_medium=bot`, `utm_campaign` igual à origem): `aviso_sem_selo`, `limite_gratis`, `pacote_incompleto`. Link antigo, sem origem, cai em `bot`. O `de=bot` continua, para o evento antigo.
- Do site: `menu`, `home`, `carteira`, `saldo_baixo`, `rodape`, `pix_pendente`. Sem origem conhecida: `site`.

O `$pageview` dessa URL leva o UTM, então o clique do aviso sem selo aparece mesmo se o evento nosso se perder.

## Conta

| Evento | Quando | Propriedades | Lado |
| --- | --- | --- | --- |
| `cadastro_iniciado` | O formulário de cadastro abriu | `volta` (caminho interno, sem o token de um toque) | Navegador |
| `cadastro_idade_barrada` | A idade informada é menor de 18 | `faixa_idade` (`menor`) | Navegador |
| `cadastro_concluido` | A conta foi criada | `faixa_idade` (`18`, `19-24`, `25-34`, `35+`, `desconhecida`), `cota_base` | Servidor |
| `login_iniciado` | O formulário de entrar abriu | `volta` | Navegador |
| `login_concluido` | Entrou com e-mail e senha | `cota_base` | Servidor |
| `email_confirmado` | O link do e-mail foi aceito | `cota_base` | Servidor |
| `whatsapp_confirmado` | O WhatsApp da conta foi confirmado | `via` e `conta` (`nova` ou `existente`) no site; no bot, `tem_conta` | Servidor e bot |

`cadastro_concluido` e `login_concluido` saem só do servidor. O navegador perdia o evento quando a página trocava logo depois do sucesso.

## Convite e grátis extra

| Evento | Quando | Propriedades | Lado |
| --- | --- | --- | --- |
| `convite_copiado` | Copiou o link de convite | — | Navegador |
| `convite_enviado_whatsapp` | Mandou o convite pelo WhatsApp | `origem` no lembrete da figurinha | Navegador |
| `convite_compartilhado` | Compartilhou o convite | — | Navegador |
| `convite_aberto` | Alguém abriu o link ou a figurinha de convite | `quem_convidou`, `origem` (`link`, `figurinha`) | Servidor |
| `convite_convertido` | A primeira figurinha de uma conta convidada fez o convite valer | `quem_convidou`, `origem` (`site` no site; o bot manda `tem_conta`) | Servidor e bot |
| `extra_gratis_usado` | A figurinha usou grátis além da cota base | `motivo` | Bot |
| `pacote_compartilhado` | Compartilhou um pacote | — | Navegador |
