# Plano de implementação: campanha de Natal

16/dez/2026. Base: PDF "Campanha de Natal" (14/dez) e a página "Campanha de Natal" do `design.pen`.
Decidido hoje: **o cartão é pago no Pix, como no PDF**. O design vale para o visual e o fluxo.

## Onde o código está

| Já existe | Falta |
|---|---|
| Plano Ilimitado, Pix, `plano_ativo_ate`, webhooks | Pacote de Natal grátis com conta (o bot só entende `PACOTE-<uuid>` e cobra plano ou crédito) |
| Figurinha privada (`isPrivate`), fora de feed, busca, perfil e sitemap | Categoria `natal-acervo` (o banco tem lista fechada de categorias) |
| Página de categoria para o Google e sitemap | Cartão: nada (tabelas, `/natal`, montagem, Pix, `/c/<id>`, resgate) |
| Cadastro pelo WhatsApp, atrás de `NEXT_PUBLIC_CADASTRO_WHATSAPP` | Eventos do Natal e frase "Do Natal ao Carnaval" |

**Prioridade: o cartão com figurinhas personalizadas**, criadas pela pessoa a partir de um link do Reels ou do TikTok, ou de um vídeo da galeria.

O pacote de Natal ainda não foi montado (é com você). O lote 1 da reativação depende dele, mas o cartão não.

## Cartão, corte mínimo (17 a 19/dez)

### 1. Dados (17/dez)
- Tabelas próprias `cards`, `card_stickers` e `card_orders`. Não reaproveitar `packs`: o cartão não pago apareceria em "Pacotes" e teria link público.
- Código do cartão com 10 caracteres aleatórios. O design mostra 4 (`7k2m`), fácil de adivinhar para um conteúdo privado.
- Rascunho sem conta, assumido no login.

### 2. Montar (17/dez): `/natal/montar`
1. Figurinhas, mínimo 3 e máximo 30 (teto do bot). A aba que abre é **Criar** (colar link do Reels ou TikTok, ou subir vídeo da galeria), **liberada só para quem comprou o cartão**. Acervo e Minhas ficam abertas a todos.
2. Sem compra, a aba Criar mostra o cadeado e o botão para liberar: entrar pelo WhatsApp (a folha do design), **tela nova** de escolha do plano (Presente marcado) e **tela nova** de Pix. Pago, volta direto para Criar, com o rascunho intacto.
3. Mensagem: para quem, de quem, dedicatória de até 300 caracteres e 3 sugestões.
4. Envelope: vermelho, verde, dourado.
5. Prévia completa. Sem compra, leva a faixa "Prévia", não tem link e termina na escolha do plano e no Pix.
6. Pronto: link, texto pronto, enviar e copiar.

Lembrança tem até 6 figurinhas e envelope vermelho.

#### Liberação das figurinhas personalizadas
- O que libera é a compra do cartão, e só ela. **Plano Ilimitado e créditos da conta não liberam, e criar no cartão não gasta nenhum dos dois** nem conta no limite diário.
- Vale para aquele cartão. O servidor confere a compra ao buscar o link e ao publicar a figurinha; esconder o botão não basta.
- Teto por cartão pago contra abuso: 50 links buscados com sucesso, em `app_config` (`links_por_cartao`). Vídeo da galeria sem teto.
- Reaproveitar o editor de `/criar`, com um modo "cartão" que volta para a montagem com a figurinha já selecionada. Nela, a figurinha nasce privada e não pede nome nem categoria.
- Se o link falhar (post privado, fonte fora do ar), a tela oferece subir o vídeo da galeria. YouTube fica de fora.
- O `/criar` comum continua como está. Uma figurinha feita lá, dentro dos limites normais, aparece em Minhas e pode entrar no cartão.

### 3. Pagamento (18/dez)
- `app/api/cartao/pix` e os dois webhooks (Asaas e AbacatePay).
- Função no banco que, numa só transação, marca pago, libera as figurinhas personalizadas e soma os 30 dias de plano de bônus. O link sai quando a pessoa conclui o cartão. Estorno desfaz tudo.
- Preços em `app_config`. Descrição do Pix com no máximo 37 caracteres.
- Bot manda o link quando o cartão é concluído.

### 4. Quem recebe (18/dez)
- `/c/<id>`: envelope fechado, cartão aberto (a primeira toca sozinha), presente e convite para criar o próprio. `noindex`; só abre se pago e concluído.
- Bot: `PACOTE-<código do cartão>` entrega sem conta, sem limite e, por suposição minha, sem marca d'água. Depois convida a criar conta.

### 5. Página `/natal` (19/dez)
Seguir o design (desktop e mobile), com os 3 cartões de exemplo. Teste completo em um Android simples, com um Pix real.

### Textos do design que precisam mudar (o cartão agora é pago)

| No design | Passa a ser |
|---|---|
| "Cartão de Natal · grátis" | "Cartão de Natal" |
| "Criar meu cartão grátis" (3 lugares) | "Montar meu cartão" |
| "Grátis, com um selinho…" | "A partir de R$ 24,90 no Pix, com figurinhas dos vídeos de vocês e 30 dias de Plano Ilimitado." |
| FAQ "É grátis?" e "Posso editar?" | FAQ do PDF; edição só no Inesquecível |
| "Leva uns 3 minutos e é grátis" | "Leva uns 3 minutos" |
| "Suba vídeos de momentos de vocês…" | "Cole o link de um Reels ou TikTok de vocês, ou suba um vídeo da galeria." |
| Abas "Acervo, Minhas, Subir vídeo" | "Criar (link ou galeria), Acervo, Minhas" |
| "Gerar link" | "Escolher plano" para quem não pagou; "Gerar link" para quem já pagou |
| "Você pode editar até 6 de janeiro" | Sai enquanto a edição não existir |

## Pacote de Natal (quando as figurinhas estiverem escolhidas)

1. `sql/042_natal.sql`: incluir `natal-acervo` na restrição de categorias e a chave `pacote_natal` em `app_config` (id do pacote e validade, 6/jan).
2. `lib/categories.ts` e `lib/seo.ts`: categoria "Natal" com o título "Figurinhas de Natal com som". Isso já cria a página e a entrada no sitemap.
3. `lib/app-config.ts` e `bot/src/app-config.ts`: ler `pacote_natal` (os dois precisam ficar iguais).
4. `bot/src/request.ts` e `main.ts`: aceitar `PACOTE-NATAL`. Com conta, entrega sem cobrar crédito nem contar no limite. Sem conta, responde o texto de cadastro do PDF. Depois de 6/jan, volta à regra normal.
5. Após a entrega: oferta "Do Natal ao Carnaval por R$ 19,90". No limite de envio, a mesma frase de 18 a 24/dez.
6. Eventos: `pacote_enviado` (`pacote_id=natal`, `acesso=natal_gratis`), `oferta_mostrada` (`ponto=natal`), `cadastro_concluido` (`origem=pacote_natal`).

Você precisa: escolher de 20 a 30 figurinhas públicas, marcar como Natal e montar o pacote. Depois, publicar o bot, testar com o seu número e pedir a indexação no Search Console.

## Só se sobrar tempo (20 a 22/dez)
1. Imagem de prévia do link com o nome de quem recebe.
2. Lembrete do bot 1 hora depois da prévia sem pagamento, e de quem pagou e não concluiu o cartão.
3. Imagem para stories e trilha (Presente).
4. Foto na capa, contagem regressiva, edição e segundo cartão (Inesquecível). Sem eles, vender só Lembrança e Presente.

**Prazo de corte:** se o mínimo não estiver no ar em 20/dez, o cartão sai. `/natal` vira a página do pacote e o e-mail e2 vira o do plano.

## Eventos do cartão
`cartao_iniciado`, `cartao_previa_vista`, `cartao_pago` (plano, valor), `cartao_aberto` (e_dono), `cartao_presente_clicado`, e `figurinha_criada` com `cartao_id`. Todo link com `utm_campaign=natal26`.

## Conferir antes de divulgar
- Bot atualizado publicado e um Pix real do plano mensal.
- Exportação no celular: há uma correção de 13/dez (`dab9778`), mas o PDF de 14/dez ainda a dá como aberta. Conferir no PostHog.
- `NEXT_PUBLIC_CADASTRO_WHATSAPP` ligado em produção.
- Mensagem aos 13 compradores sem a frase dos 30 dias (o bônus não existe).

## Fora do código
Reativação, e-mails, X, vídeos e LinkedIn seguem o cronograma do PDF. A planilha de contatos e a pasta de vídeos não estão neste repositório.

## Estado em 16/dez (branch `feat/cartao-natal`, sem commit)

Feito: migração `sql/042_cartao_natal.sql`, Pix do cartão e webhooks, criação por link e galeria liberada pela compra, `/natal`, `/natal/montar`, `/c/<código>` e entrega pelo bot.

Falta antes de publicar:
- Aplicar a migração no banco (`npm run migrate`) antes do deploy; publicar site e bot.
- Testar num banco: SQL do cartão (`tests/card.test.ts` pula sem Postgres local), compra com Pix real, criação por link e galeria, resgate pelo bot.

Fora desta versão: Inesquecível, bot mandando o link a quem comprou, imagem do link com o nome, lembretes, imagem para stories, trilha, cartões de exemplo que abrem, botão do pacote de Natal.

### Mudança de 16/dez: criar é livre
A ordem passou a ser mensagem, envelope, figurinhas e conferência. Qualquer pessoa cria as figurinhas, sem conta e sem compra (privadas; o aparelho guarda o segredo para assumi-las no login). Conta e Pix só são pedidos para publicar o cartão. Antes de pagar, o link tem teto de 10 por dia por conta ou aparelho e 30 por IP. Isso substitui "Liberação das figurinhas personalizadas".
