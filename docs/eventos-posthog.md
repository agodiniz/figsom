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

No cadastro pelo WhatsApp, o pedido do código (`/api/entrar`) leva no corpo o `ph`, o id do PostHog do navegador, que existe mesmo sem o cookie (fica só na memória da aba). Ele vai em `whatsapp_codigo_enviado`, fica guardado no pedido (`login_requests.anonId`) e vira o `$anon_distinct_id` do `$identify` quando a pessoa confirma pelo link. Assim o toque em Receber, o código, a confirmação e o que vem depois caem na mesma pessoa, mesmo que ela fique no WhatsApp e não volte ao site.

Nos outros caminhos sem o cookie (a pessoa não aceitou a medição), só o `identify` do navegador junta a visita anônima à conta. O `$identify` do servidor ainda marca a pessoa, então o Pix e o cadastro não ficam num id solto.

Propriedades fixas do navegador, em todo evento de lá: `cota_base` (envios grátis por dia com conta), `cota_sem_conta`, `mp4_com_selo`, `logado` e `modelo_versao`. O servidor e o bot também mandam `cota_base`, `cota_sem_conta` e `modelo_versao`.

`modelo_versao` = `monetizacao_v2` em todo evento do site, do servidor e do bot desde a volta dos créditos (17/12/2026). Evento sem ela é de antes.

### Propriedades da pessoa

| Propriedade | Quando muda | Lado |
| --- | --- | --- |
| `metodo_cadastro` (`whatsapp`, `email`), `data_cadastro` (só a primeira vez) | `cadastro_concluido` | Servidor |
| `whatsapp_confirmado` | `cadastro_concluido` (pelo WhatsApp já nasce `true`), `whatsapp_confirmado` | Servidor e bot |
| `saldo_creditos`, `total_pago` (R$), `pacote_ultima_compra`, `primeira_compra_em` (só a primeira vez) | `pix_pago`; o saldo também a cada figurinha paga com crédito (`figurinha_enviada_bot`) | Servidor e bot |
| `interno` = `true` | Aparelho da equipe: abrir qualquer página com `?interno=1` marca o navegador e a conta (e todo evento dele leva `interno`); `?interno=0` desmarca | Navegador |

### Robôs

O PostHog do navegador não inicia quando o user agent é de robô, navegador headless, automação (`navigator.webdriver`) ou agente de IA, o do Claude incluso (`automatedBrowser` em `lib/analytics-shared.ts`). O `$virt_is_bot` do PostHog pegava pouco disso.

## Funil

| Evento | Quando | Propriedades | Lado |
| --- | --- | --- | --- |
| `$pageview` | Cada página, inclusive troca pelo histórico | URL, UTM, `$pathname` | Navegador |
| `criar_aberto` | `/criar` abriu e a sessão já foi lida | `logado` | Navegador |
| `link_enviado` | A pessoa mandou um link de vídeo que a plataforma aceita e a busca começou | `plataforma` (`tiktok`, `instagram`, `youtube`), `logado` | Navegador |
| `link_falhou` | O link não entrou: nenhum link no texto, link de outro site, plataforma pausada, sem rede, resposta ruim ou conexão caiu | `plataforma`, `erro` (`sem_link`: o texto colado ou digitado não tem link nenhum, quase sempre Colar antes de copiar o link no app; `invalido`: link de outro site; `pausado`, `offline`, `resposta`, `conexao`), `logado`, `dominio` só em `invalido` (a rede do link: `kwai`, `facebook`, `x`, `threads`, `pinterest`, `whatsapp`, `tiktok`, `instagram`, `youtube` ou `outro`; nunca o link) e `formato` (`link_curto`, `texto_com_link`, `so_link`, `sem_link`; nunca o texto); em `resposta`, `status` (HTTP) e `motivo`: cada fonte do servidor que falhou, `fonte:código` separados por `\|` (`yt-dlp:bloqueado\|instagram-url-direct:bloqueado`, `download:http_403`; códigos `tempo`, `bloqueado`, `indisponivel`, `sem_video`, `sem_ytdlp`, `fotos`, `recusado_usuario`, `erro`, `html`, `rede`, `http_<status>`; `sem_fonte` ou `sem_motivo` quando não veio) | Navegador |
| `figurinha_criada` | O MP4 da figurinha ficou pronto neste aparelho | `origem` (`tiktok`, `instagram`, `youtube`, `link`, `arquivo`), `duracao`, `velocidade`, `logado`, `visibilidade` (`publica`, `privada`), `rota` (`webcodecs`, `capture`, `ffmpeg`), `tempo_exportacao_ms`, `com_marca` | Navegador |
| `figurinha_falhou` | Não deu para chegar nesse MP4 | `erro` (`arquivo`, `curto`, `leitura`, `exportacao`), `origem`, `logado`; em `exportacao`, `etapa` e `causa` como em `exportar_falhou`; em `leitura`, `causa` quando o navegador não deixou ler o arquivo | Navegador |
| `mp4_baixado` | Toque em baixar, criar no WhatsApp ou enviar como vídeo | `botao` (`baixar`, `criar_figurinha`, `enviar_video`, `oferta_creditos`), `com_marca` (e o antigo `com_selo`) | Navegador |
| `bot_pedido_aberto` | Toque em "Receber no WhatsApp" / "Receber com som" (abre o WhatsApp) | `lugar` (`criar`, `galeria`), `com_selo` | Navegador |
| `figurinha_enviada_bot` | O bot entregou a figurinha | `com_marca`, `com_selo`, `com_som`, `pagamento` (`plano`, `credito`, `gratis`, `nada`, `nada_sem_som`), `origem`, `tem_conta`; paga com crédito, `saldo_restante` (créditos gastos por dia vêm do banco, `credit_ledger`) | Bot |
| `aviso_sem_selo_enviado` | O bot mandou a oferta de tirar a marca d'água com créditos, junto da figurinha com marca (uma vez por pessoa desde 17/12) | `pedido` (origem do pedido), `tem_conta` | Bot |
| `limite_envio_atingido` | O envio não coube no dia (ou a figurinha entregue zerou a cota) | `tem_conta`, `envios_hoje` | Bot |
| `limite_gratis_mostrado` | Os grátis do dia acabaram e a pessoa tentou de novo. No bot, quando ele bloqueia; no site, quando a conta confirmada sem grátis nem saldo toca em Receber | bot: `momento` (`ultima`, `bloqueado`), `tinha_conta`, `pedido`, `com_link`, `oferta` (`conta`, `creditos`), `tem_conta`; site: `canal` = `site`, `lugar`, `momento`, `tem_conta`, `oferta`, `envios_por_dia` | Bot e navegador |
| `limite_link_atingido` | A criação por link não coube no dia | `tem_conta`, `links_hoje`, `canal` (`site`, `bot`) | Navegador e bot |
| `oferta_creditos_mostrada` | A oferta de créditos apareceu: no site (folha ao tocar em Receber, ou faixa do topo do editor) ou numa mensagem do bot | site: `ponto`, `lugar`, `motivo` (`sem_cota_conta`, `segundo_pedido`), `tem_conta`, `whatsapp_confirmado`, `pedidos_hoje`; bot: `lugar` = `bot`, `motivo` (`limite_envio`, `limite_link`, `pacote`, `marca_dagua`), `com_link`, `tem_conta` | Navegador e bot |
| `oferta_creditos_clicada` / `oferta_creditos_ignorada` | Toque num pacote da oferta, ou "Abrir o WhatsApp mesmo assim" | os mesmos, mais `pacote` | Navegador |
| `cadastro_pedido_ao_enviar` | Quem não tem conta tocou em Receber e viu o pedido de cadastro (sem conta não envia desde 17/12). A folha em si dispara `cadastro_folha_aberta` com `lugar` = `envio` | `lugar` (a tela: `feed`, `criar`, `galeria`…), `metodo` (`whatsapp`, `email`) | Navegador |
| `modal_marca_exibido` | O modal da marca d'água apareceu no primeiro envio de quem tem conta e não tem crédito (uma vez por conta neste aparelho) | `lugar` | Navegador |
| `modal_marca_creditos_clicado` / `modal_marca_enviou_com_marca` | A escolha no modal: tirar a marca com créditos (abre o Pix do menor pacote) ou enviar com marca | `lugar` | Navegador |
| `creditos_visitado` / `pacote_escolhido` | Visita à compra de créditos e o pacote tocado | `origem`, `logado`, `pacote`; no `pacote_escolhido`, também `valor` e `origem_oferta` | Navegador |
| `oferta_mostrada` | Até 17/12/2026: a oferta do Plano Ilimitado. Não sai mais: o bot passou a mandar `oferta_creditos_mostrada` com `lugar` = `bot` | `ponto`, `tem_conta` | Antigo |
| `preco_mostrado` | A linha de preço dos créditos apareceu embaixo do botão do WhatsApp da galeria (depois de publicar ela saiu em 17/12) (até dez/2026 saía como `oferta_mostrada` com `motivo` = `preco_fixo`) | `ponto`, `lugar`, `motivo`, `tem_conta` | Navegador |
| `oferta_clicada` | Até 17/12/2026: toque na oferta do plano. Não sai mais | `ponto`, `opcao`, `tem_conta` | Antigo |
| `convite_conta_mostrado` / `convite_conta_clicado` | O convite para criar a conta | `ponto` | Navegador e bot |
| `creditos_esgotados` | O saldo de créditos antigos chegou a zero (o bot avisa uma vez) | `creditos_comprados` | Bot |
| `pacote_enviado` | O bot entregou um pacote | `acesso` (`plano`, `credito`), `qtd_figurinhas` | Bot |
| `link_creditos_do_bot_aberto` | A visita a `/creditos` veio do bot (`de=bot`) | `origem`, `logado` | Navegador |
| `pix_gerado` | O QR do Pix foi criado | créditos: `pacote` (`p30`, `p70`, `p200`), `valor`, `origem_oferta` (`criar_sem_cota`, `modal_marca`, `aviso_sem_selo`, `limite_envio`, `oferta_preco`, `site`…); plano antigo: `plano`, `opcao`, `valor`, `renovacao`, `cota_base` | Servidor |
| `pix_pago` | O pagamento foi confirmado (pelo webhook, com a aba aberta ou não) | o mesmo, mais as propriedades da pessoa (`saldo_creditos`, `total_pago`, `pacote_ultima_compra`, `primeira_compra_em`); `plano` `p30`/`p70` só em Pix de créditos antigo (`pacote`) | Servidor |
| `pix_expirou` | O Pix venceu ou a pessoa fechou | o mesmo, mais `motivo` (`venceu`, `fechou`) | Servidor |
| `plano_ativado` | O plano passou a valer | `origem` (`compra`), `opcao` | Servidor |
| `plano_vencido` | O bot avisou que o plano venceu | `opcao` | Bot |
| `convite_convertido` | A pessoa convidada confirmou um WhatsApp novo | `quem_convidou`, `creditos_ganhos` (o que quem convidou ganhou) | Servidor e bot |

Origem da visita a `/creditos` (`/plano` redireciona para lá desde 17/12): do bot, na query e no UTM (`utm_source=whatsapp_bot` desde 17/12/2026, antes `whatsapp`; `utm_medium=bot`, `utm_campaign` igual à origem); do site, o `ponto`. O cadastro leva UTM e referrer pelas propriedades iniciais que o `posthog-js` grava sozinho (`$initial_referrer`, `$initial_utm_*`), sem código nosso.

## Editor (v4)

| Evento | Quando | Propriedades | Lado |
| --- | --- | --- | --- |
| `editor_aberto` | O vídeo foi lido e o passo 1 abriu | `origem`, `duracao` (do vídeo), `falha_leitura` (nome do erro, só quando o arquivo do aparelho não pôde ser copiado para a memória) | Navegador |
| `trecho_alterado` | A pessoa parou de mexer na tira por 1,5 s | `inicio`, `duracao` (do original) | Navegador |
| `velocidade_escolhida` | ✓ no painel Velocidade com outra velocidade | `velocidade` | Navegador |
| `zoom_alterado` | A pessoa parou de mexer no zoom por 1,5 s | `zoom` | Navegador |
| `capa_trocada` | ✓ no painel Capa, ou imagem enviada | `tipo` (`quadro`, `imagem`) | Navegador |
| `dados_erro` | Exportar com nome curto ou sem categoria | `campo` (`nome`, `categoria`) | Navegador |
| `exportar_iniciado` | Exportar com tudo válido | `duracao` (da figurinha), `velocidade` | Navegador |
| `exportar_falhou` | O aparelho não gerou o arquivo | `velocidade`, `erro` (texto mostrado, até 80 letras), `etapa` (`ler_arquivo`, `gravar_previa`, `converter_gravacao`, `carregar_ffmpeg`, `converter_arquivo`, `finalizar`), `causa` (só o nome do erro, como `NotReadableError`; nunca a mensagem) | Navegador |
| `publicacao_concluida` | O servidor aceitou a figurinha | `privacidade` | Navegador |
| `publicacao_falhou` | Capa, servidor ou rede falharam | `privacidade`, `motivo` (`capa`, `capa_pesada`, `sem_conexao` ou o status HTTP) | Navegador |
| `editor_descartado` | Descartar no diálogo "Descartar esta figurinha?" | `passo` (1 ou 2) | Navegador |
| `editor_desempenho` | Fim de uma sessão do editor (exportou, descartou, vídeo novo ou saiu) | `motivo`, `segundos`, `quadros_longos`, `quadros_longos_por_minuto`, `bloqueio_ms`, `pior_quadro_ms`, `medicao` (`long-animation-frame`, `longtask`, `sem_suporte`), `memoria_gb`, `nucleos`, `origem`, `largura`, `altura` | Navegador |

`editor_desempenho` com `$device`/`$os` do PostHog mostra quais celulares engasgam: muitos `quadros_longos_por_minuto` ou `pior_quadro_ms` acima de 200 é travamento que a pessoa sente.

## Conta

| Evento | Quando | Propriedades | Lado |
| --- | --- | --- | --- |
| `cadastro_iniciado` | O formulário de cadastro abriu | `volta` (caminho interno, sem o token de um toque) | Navegador |
| `cadastro_idade_barrada` | A idade informada é menor de 18 (formulário de e-mail), ou tentou continuar sem marcar "Tenho 18 anos ou mais" na tela do WhatsApp (o aviso pede para marcar a caixa) | e-mail: `faixa_idade` (`menor`); WhatsApp: `lugar`, `metodo` = `whatsapp` | Navegador |
| `cadastro_folha_aberta` / `cadastro_folha_fechada` | O pedido de cadastro abriu, ou fechou sem a pessoa entrar. Desde 17/12 a folha só escolhe o jeito de entrar; "Continuar com WhatsApp" leva à tela do número e não conta como fechada | `lugar` (`envio` no toque em Receber; até 17/12, `login` no botão de entrar, que agora vai direto à tela do número); na folha por e-mail, também `tela` | Navegador |
| `cadastro_metodo` | Escolheu como criar a conta. `whatsapp` sai ao tocar em "Continuar no WhatsApp" com número e idade válidos (tela do número); `whatsapp_web` em "Abrir no navegador" | `metodo` (`whatsapp`, `email`, `whatsapp_web`, `link`), `lugar` | Navegador |
| `cadastro_tela_numero_vista` | A tela "Qual é o seu WhatsApp?" (`/cadastro/whatsapp`) abriu. Desde 17/12 | `lugar` (`envio`, `login`, `link_vencido`, `numero_com_conta`, `cadastro`) | Navegador |
| `cadastro_numero_invalido` | O número não vira um celular válido (aceita +55, 0 de interurbano e o celular antigo sem o 9) | `lugar`, `momento` (`campo`: ao sair do campo; `continuar`: no toque em continuar), `motivo` (`sem_ddd`, `curto`, `fixo`, `invalido`) | Navegador |
| `whatsapp_sessao_transferida` | A aba que esperava a ativação recebeu a sessão da conta nova, criada pelo link aberto em outro navegador | — | Servidor |
| `whatsapp_sessao_recebida` | A tela de ativar entrou sozinha depois de o link abrir em outro navegador | `lugar` | Navegador |
| `whatsapp_sessao_nao_recebida` | O link foi usado em outro navegador e a sessão não veio (conta antiga ou tempo passado): a tela pede um código novo | `lugar` | Navegador |
| `whatsapp_aberto` | O site abriu a conversa com o bot com o código. `automatico` é o toque em "Continuar no WhatsApp", que já abre o WhatsApp e leva à tela de ativar | `lugar`, `como` (`automatico`, `botao`, `reenvio`, `novo_codigo`), `aparelho` (`celular`: pelo app, `whatsapp://`; `computador`: wa.me em aba nova) | Navegador |
| `whatsapp_nao_abriu` | A tela de ativar ficou na frente 3 s depois de abrir o WhatsApp: ele provavelmente não abriu (E1, mostra o código e "Abrir no navegador") | `lugar` | Navegador |
| `cadastro_esperando_confirmacao` | A pessoa voltou do WhatsApp sem a conta ter entrado ainda ("Esperando a confirmação") | `lugar` | Navegador |
| `whatsapp_codigo_copiado` | Copiou o código `ENTRAR-…` na tela de ativar | `lugar`, `tela` (`nao_abriu`, `esperando`) | Navegador |
| `cadastro_numero_trocado` | Tocou em "não é seu número? Trocar" na tela de ativar | `lugar`, `estado` (o estado do código: `aguardando`, `enviado`, `numero_diferente`…) | Navegador |
| `bot_fora_do_ar_mostrado` | O aviso de número do WhatsApp fora do ar apareceu no cadastro (E2) | `lugar`, `tela` (`numero`, `ativar`) | Navegador |
| `whatsapp_codigo_enviado` | O site gerou o código para mandar ao bot | `lugar` | Servidor |
| `whatsapp_codigo_erro` | O código venceu, já foi usado ou foi mandado de outro número | `motivo` (`expirado`, `usado`, `outro_numero`), `canal` (`site`, `bot`), `lugar` no site | Navegador e bot |
| `whatsapp_codigo_reenviado` | Pediu um código novo depois do vencido ("Gerar novo código" na tela de ativar) | `lugar` | Navegador |
| `cadastro_concluido` | A conta foi criada | `faixa_idade` (`18`, `19-24`, `25-34`, `35+`, `desconhecida`), `metodo` (`whatsapp`, `email`), `lugar` (`envio` quando o pedido veio do toque em Receber; no e-mail, o lugar guardado no cookie `figsom-lugar-cadastro`), `cota_base` | Servidor |
| `login_iniciado` | O formulário de entrar abriu | `volta` | Navegador |
| `login_concluido` | Entrou com e-mail e senha | `cota_base` | Servidor |
| `email_confirmado` | O link do e-mail foi aceito | `cota_base` | Servidor |
| `whatsapp_confirmado` | O WhatsApp da conta foi confirmado | `via` e `conta` (`nova` ou `existente`), `lugar` no site; no bot, `via` = `codigo` e `tem_conta` | Servidor e bot |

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

## Perfil e seguir

O perfil público é opcional (sql/034_profiles_follows.sql). Só sai do servidor, depois de gravar no banco.

| Evento | Quando | Propriedades | Lado |
| --- | --- | --- | --- |
| `perfil_ativado` | A conta escolheu um @apelido pela primeira vez | — | Servidor |
| `perfil_apelido_trocado` | A conta trocou o @apelido | — | Servidor |
| `perfil_desativado` | A conta desativou o perfil (quem seguia deixa de seguir) | — | Servidor |
| `perfil_seguido` | Passou a seguir um perfil | `seguido_id` (o mesmo hash de `autor_id`), `superficie` (`assistir`, `pagina_figurinha`, `perfil`, `seguindo`...) | Servidor |
| `perfil_deixou_de_seguir` | Deixou de seguir um perfil | `seguido_id`, `superficie` | Servidor |
| `perfil_aberto` | Uma página de perfil abriu (/perfil/\<apelido>), inclusive a do perfil da casa | `perfil_tipo` (`pessoa`, `casa`: /perfil/figurinhascomaudio.app), `eh_proprio`, `segue`, `qtd_figurinhas`, `qtd_seguidores` | Navegador |

Nenhum evento leva o @apelido (o `$pageview` já tem o endereço).

O **perfil da casa** (figurinhascomaudio.app) é das figurinhas publicadas pelo coletor (sem conta e com o vídeo de origem). Não é uma conta: não tem Seguir, então não gera `perfil_seguido`.

## Feed

Todo evento do feed começa com `feed_`. As regras ficam em [lib/feed-analytics.ts](../lib/feed-analytics.ts). O navegador manda pelo `trackFeed` de [lib/analytics.ts](../lib/analytics.ts). O servidor manda pelo `trackFeedFromRequest` de [lib/analytics-feed-server.ts](../lib/analytics-feed-server.ts), sempre depois de gravar no banco, então a contagem bate com ele.

Propriedades comuns de todo evento de uma figurinha:

| Propriedade | O que é |
| --- | --- |
| `figurinha_id` | Id da figurinha |
| `autor_id` | Chave do criador: `a_` + hash do id da conta (`authorKey`), que não volta para a conta. Null nas figurinhas sem dono (feitas sem conta ou pelo coletor) |
| `categoria` | Slug da categoria, como no /criar |
| `eh_autor` | Quem vê é o criador. No navegador, só se sabe em "Minhas figurinhas"; no servidor, sempre |
| `autor_tipo` | Quem fez: `casa` (o perfil figurinhascomaudio.app, publicadas pelo coletor), `perfil` (conta com perfil público) ou `anonimo` (conta sem perfil, ou feita sem conta). Separa o conteúdo da casa do da comunidade |
| `segue_autor` | Quem vê segue quem fez. No "Para você", `true` é o conteúdo "de quem você segue" e `false` são as sugestões |
| `superficie` | `mosaico` (grade do /explorar), `assistir` (modo Assistir aberto da grade), `para_voce` (aba "Para você" do /feed), `previa` (toque longo), `pagina_figurinha` (/feed/\<id>, o link compartilhado), `home`, `pacote`, `minhas`, `perfil` (/perfil/\<apelido>), `seguindo` (aba "Seguindo" do feed) (listas que abrem o mesmo modo Assistir), `outra` |
| `posicao` | Posição na lista (1 = a primeira) |
| `logado` | Propriedade fixa do navegador; o servidor manda `true` ou `false` |

Reagir, comentar e denunciar mandam um `contexto` no corpo do pedido (`superficie`, `posicao`, `via` e `ph`, o id anônimo do PostHog do navegador). O servidor confere tudo em `parseFeedContext`. Sem conta, o evento do servidor vai com esse `ph` (ou o do cookie), e fica na mesma pessoa que os eventos do navegador.

Nenhum evento leva o texto de um comentário, de uma denúncia ou de uma busca. Vão só o id, o tamanho e a categoria.

### Consumo

| Evento | Quando | Propriedades além das comuns | Lado |
| --- | --- | --- | --- |
| `feed_aberto` | O /feed, o /explorar ou o /feed/\<id> abriu. Uma vez por visita: buscar não conta outra | `superficie` (`para_voce` no /feed, `mosaico` no /explorar, `pagina_figurinha`), `origem` (`compartilhamento`, `bot`, `home`, `site`, `externo`, `direto`), `com_busca`. Não tem as comuns | Navegador |
| `feed_figurinha_vista` | 1 s na tela: capa ao menos 60% visível no mosaico, ou a tela atual no modo Assistir. Uma vez por figurinha e superfície na sessão do navegador (`sessionStorage`): ver a capa e depois assistir são duas vistas | — | Navegador |
| `feed_figurinha_tempo` | A figurinha saiu da tela no modo Assistir, a aba ficou escondida ou a página fechou (sendBeacon). Menos de 1 s na tela não manda | `segundos_visivel`, `segundos_audio`, `audio_completo` (deu a volta com som), `repeticoes` (voltas do loop), `duracao_audio` | Navegador |
| `feed_audio_tocado` | O primeiro play com som de cada vez que a figurinha fica na tela do modo Assistir, ou o primeiro play de um cartão do /feed (o toque no play, ou `autoplay` quando o cartão chega ao meio da tela com o som do feed já ligado por um toque) | `iniciado_por` (`toque`, `autoplay`: o som da sessão já estava ligado), `duracao_audio`, `no_cartao` (`true`: tocou no cartão do /feed, sem abrir a tela cheia) | Navegador |
| `feed_figurinha_aberta` | O modo Assistir abriu numa figurinha | `origem` (`feed` do mosaico do /explorar, `para_voce` e `seguindo` do /feed, `link`, `compartilhamento`, `home`, `pacote`, `minhas`, `perfil`), `canal` quando veio de compartilhamento, `via` no /feed (`toque`: tocou na figurinha de um cartão, fora do play) | Navegador |
| `feed_aba_trocada` | Trocou entre "Para você" e "Seguindo" no /feed | `aba` (para onde: `para_voce`, `seguindo`), `de_aba`, `no_assistir` (trocou pelas abas do modo Assistir). Não tem as comuns | Navegador |
| `feed_atualizado` | Puxou para baixo no topo do /feed ou do /explorar e soltou para atualizar | `superficie` (`para_voce`, `seguindo`, `mosaico`). Não tem as comuns | Navegador |
| `feed_figurinha_enviada_amigo` | Enviou a figurinha para amigos (quem se segue mutuamente) pela folha do avião de papel; eles recebem em /recebidas | `figurinha_id`, `qtd_destinatarios`, `superficie`. Não tem as comuns | Servidor |
| `feed_rolado` | A cada 10 posições novas, no mosaico e no modo Assistir | `superficie`, `profundidade` (10, 20...). Não tem as comuns | Navegador |

Só o modo Assistir toca com som, então tempo e áudio saem só dele. No mosaico os destaques tocam mudos.

### Interação

| Evento | Quando | Propriedades além das comuns | Lado |
| --- | --- | --- | --- |
| `feed_reacao_adicionada` | Reagiu ou trocou de reação. Trocar gera um só evento, com a anterior | `reacao` (`amei`, `kkkk`, `brabo`, `uau`, `triste`, `raiva`), `reacao_anterior` (null quando é a primeira), `via` (`botao`, `segurar`, `duplo_toque`) | Servidor |
| `feed_reacao_removida` | Tirou a reação | `reacao`, `via` | Servidor |
| `feed_comentario_aberto` | Abriu a folha de comentários | `qtd_comentarios` | Navegador |
| `feed_comentario_enviado` | O comentário foi gravado | `comentario_id`, `tamanho` (caracteres), `eh_resposta`, `resposta_a` | Servidor |
| `feed_comentario_reagido` | Reagiu a um comentário | `comentario_id`, `reacao` | Servidor |
| `feed_compartilhamento_aberto` | Abriu a folha do avião de papel ("Enviar": amigos e "Compartilhar link") | — | Navegador |
| `feed_figurinha_compartilhada` | O link saiu pela folha do aparelho ou foi copiado | `canal` (`nativo`, `copiar_link`). A folha do aparelho não diz qual app a pessoa escolheu | Navegador |
| `feed_figurinha_salva` / `feed_figurinha_dessalva` | Entrou ou saiu de um pacote ("Salvar") | — | Navegador |
| `feed_figurinha_baixada` | Baixou o MP4 pela folha de opções (só aparece com o bot fora do ar) | — | Navegador |
| `feed_figurinha_usada` | Pediu no WhatsApp: abriu o bot, ou mandou o arquivo pela folha de opções | `via` (`bot`, `download`), `opcao` na folha (`bot`, `criar_figurinha`, `enviar_video`) | Navegador |
| `feed_busca_feita` | Buscou no /explorar. Uma vez por termo e aba | `aba` (`figurinhas`, `perfis`, `tags`), `termo_tamanho`, `tipo` (`nome`, `link` na aba Figurinhas; `perfil`; `hashtag`), `qtd_resultados` (Figurinhas: da primeira página, até 24; Perfis e Tags: até 30), `tem_mais`, `tem_perfil_casa` (Perfis). Sem as comuns e sem o termo | Navegador |
| `feed_busca_resultado_aberto` | Tocou num resultado das abas Perfis ou Tags | `aba` (`perfis`, `tags`), `posicao`, `perfil_casa` e `segue` (Perfis), `eh_categoria` e `qtd_figurinhas` (Tags). Sem as comuns | Navegador |
| `feed_tag_aberta` | Abriu uma #hashtag (/explorar?tag=) | `eh_categoria` (a tag é uma categoria, como #memes), `categoria` (o slug, só quando é uma; a #palavra escrita num nome não vai), `qtd_figurinhas`, `origem` (`busca`, `figurinha`: a tag no modo Assistir, `cartao`: a tag no cartão do /feed, `link`). Sem as comuns | Navegador |

O "Enviar link" compartilha `/feed/<id>?ref=<id>&canal=<canal>`. Quem abre esse link gera `feed_aberto` e `feed_figurinha_aberta` com `origem = compartilhamento`.

### Moderação e criador

| Evento | Quando | Propriedades além das comuns | Lado |
| --- | --- | --- | --- |
| `feed_denuncia_aberta` | Abriu a denúncia de uma figurinha ou de um comentário | `alvo` (`figurinha`, `comentario`), `comentario_id` | Navegador |
| `feed_figurinha_denunciada` | A denúncia foi gravada | `motivo` (`ilegal`, `sexual`, `odio`, `direitos`, `spam`, `outro`), `alvo`, `comentario_id` | Servidor |
| `feed_conteudo_removido` | A figurinha ou o comentário saiu do ar | `alvo`, `comentario_id`, `removido_por` (`automatico`: a regra das denúncias; `autor`: apagou o próprio comentário; `moderador`: o script), `motivo`, `horas_ate_remocao` (desde a primeira denúncia) | Servidor e script |
| `feed_denuncia_resolvida` | A moderação decidiu (`npm run moderar`) | `alvo`, `comentario_id`, `motivo` (o mais dado), `decisao` (`removido`, `mantido`), `horas_ate_decisao`, `qtd_denuncias` | Script |
| `feed_figurinha_publicada` | Uma figurinha pública entrou no feed: publicada assim ou trocada de privada para pública | `duracao_audio`, `origem` (`tiktok`, `instagram`, `youtube`, `link`, `arquivo`, ou `tornada_publica`) | Servidor |
| `feed_figurinha_privada` | O criador trocou de pública para privada | — | Servidor |

A remoção automática e as decisões da moderação vão com `distinct_id = figsom-moderacao`, sem perfil de pessoa: não são ações de quem fez a última denúncia.

Ainda não existem no site, e por isso não têm evento: "não quero ver", bloquear criador, avisos (notificações) e a lista de quem reagiu.


## Métricas do feed e do Explorar (dashboard "Feed")

Com o feed novo (dez/2026), o `/feed` virou a lista "Para você" / "Seguindo" e o mosaico com busca virou o `/explorar`. Os insights que filtravam `superficie = mosaico` como "o feed" passam a ser só o Explorar.

**Ajustar**

| Insight | Mudança |
| --- | --- |
| Aberturas do feed (`feed_aberto`) | Quebrar por `superficie`: `para_voce` (o /feed), `mosaico` (o /explorar), `pagina_figurinha` |
| Figurinhas vistas, áudio tocado, tempo, reações, comentários, compartilhamentos | Incluir `para_voce` e `seguindo` onde o filtro era só `mosaico`/`assistir`; quebrar por `superficie` |
| Buscas (`feed_busca_feita`) | Quebrar por `aba` (`figurinhas`, `perfis`, `tags`); a taxa de busca sem resultado passa a ser por aba |
| Profundidade (`feed_rolado`) | Quebrar por `superficie`, com `para_voce` e `seguindo` |
| Abertura do modo Assistir (`feed_figurinha_aberta`) | `origem` ganhou `para_voce`, `seguindo` e `perfil` |

**Criar**

| Insight | Como |
| --- | --- |
| Cartão: tocar ali ou abrir em tela cheia | `feed_audio_tocado` com `no_cartao = true` contra `feed_figurinha_aberta` com `origem` em `para_voce`, `seguindo` |
| De quem segue vs. sugestões | `feed_figurinha_vista` e `feed_figurinha_tempo` (média de `segundos_audio`) com `superficie = para_voce`, quebrados por `segue_autor` |
| Casa vs. comunidade | `feed_figurinha_vista`, `feed_audio_tocado`, `feed_reacao_adicionada` e `feed_figurinha_usada` quebrados por `autor_tipo` (`casa`, `perfil`, `anonimo`) |
| Troca de abas | Tendência de `feed_aba_trocada` quebrada por `aba` e `no_assistir` |
| Funil do Explorar | `feed_busca_feita` → `feed_busca_resultado_aberto` → `perfil_seguido` (Perfis) ou `feed_figurinha_aberta` (Figurinhas e Tags), quebrado por `aba` |
| Hashtags | `feed_tag_aberta` quebrado por `origem` e por `categoria` |
| Perfis | `perfil_aberto` quebrado por `perfil_tipo` (`pessoa`, `casa`); funil `perfil_aberto` → `perfil_seguido` (só `pessoa`) |
| Seguindo vazio | Pessoas com `feed_aba_trocada` para `seguindo` sem `feed_figurinha_vista` em `superficie = seguindo` no mesmo dia |

### Funil do cadastro pelo WhatsApp (desde 17/12)

Folha de conta (`cadastro_folha_aberta`, `lugar` = `envio`) → `cadastro_tela_numero_vista` → `cadastro_metodo` (`metodo` = `whatsapp`) → `whatsapp_codigo_enviado` (servidor) → `whatsapp_aberto` → `cadastro_concluido` (`metodo` = `whatsapp`). Onde se perde: `cadastro_numero_invalido`, `cadastro_idade_barrada`, `whatsapp_nao_abriu`, `cadastro_esperando_confirmacao` sem `cadastro_concluido` depois, `whatsapp_codigo_erro`, `bot_fora_do_ar_mostrado`.

