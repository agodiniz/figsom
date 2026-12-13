# Plano de implementação: grátis com limite de envio + Plano Ilimitado

Base: briefing de 13/dez e leitura do código em `main` (b0c0d16). Nada foi alterado no código nem no banco.

## 1. Números do banco

Levantados só para leitura e agregados. Ficam fora deste repositório, que é público.

## 2. Onde está cada coisa hoje

| Assunto | Arquivos |
| --- | --- |
| Cota grátis | `bot/src/credits.ts` (`Billing`, `dailyLimit`), `lib/free-quota.ts`, `lib/credits.ts` (`freeToday`), `lib/quota-config.ts`. Variáveis `FREE_PER_DAY`, `FREE_GUEST_PER_DAY`, `ACCOUNT_EXTRA_PER_DAY`, `INVITE_EXTRA*` |
| Contadores | `bot_hits` (`bot/src/shared-limits.ts`) e lançamentos `free` em `credit_ledger` |
| Saldo e débito | `credit_ledger`, `Wallet.spend` no bot, `lib/credits.ts` |
| Pacotes de crédito | `lib/credit-packages.ts`: **`p30`, `p70`, `p200` e `p450`** |
| Pix | `app/api/creditos/pix/route.ts`, `lib/pix.ts` (Asaas ou AbacatePay), `app/api/webhooks/*`, `markPaid` |
| Selo | Bot: `needsWatermark` (depende do saldo). Site: `lib/mp4-seal.ts`, atrás de `NEXT_PUBLIC_MP4_COM_SELO` |
| Criação por link | Site: `app/api/link-video/route.ts` e `components/editor/link-request.tsx`. Bot: `parseLinkRequest` e `link-download.ts` |
| Envio e pacote no bot | `bot/src/main.ts` (`deliver`, `deliverPack`, `onMessage`) |
| Ofertas no site | `components/credits/*`, `components/home/credits-section.tsx`, `components/pwa/low-balance.tsx` e `pending-pix.tsx` |
| Anúncios | `components/ads/adsense-loader.tsx`, `lib/ads.ts` |

## 3. Diferenças entre o briefing e o código

1. Não há ORM. A migração é SQL puro em `sql/`, aplicada por `npm run migrate`, que roda todos os arquivos. Os novos precisam ser idempotentes.
2. `p200` e `p450` também estão à venda. Pela decisão "não se vendem mais créditos", saem junto.
3. Decidido: o bot continua gastando **crédito antes** da grátis, como hoje. Quem tem saldo usa até zerar, sem limite diário, e depois vira conta grátis. Isso substitui a seção 4.2 do briefing (crédito só depois do limite).
4. O selo depende de ter saldo. Passa a depender de ter conta.
5. Os padrões do código são 1 sem conta e 5 com conta. O briefing diz que hoje são 1 e 3, então a produção deve usar `FREE_PER_DAY=1`. Conferir na Vercel e no host do bot.
6. O bot não recebe vídeo da galeria. O aviso de limite de link no bot precisa levar a `/criar` no site.
7. A conversão do site roda no celular, sem fila no servidor. A fila do bot existe (`JobQueue`), então a prioridade vale só nele.
8. O bot só reconhece conta com WhatsApp confirmado. Quem comprar o plano sem confirmar continuaria bloqueado. A compra precisa exigir a confirmação (o link de um toque `/whatsapp/<token>` já faz cadastro e confirmação juntos).
9. A extração de link no meio de texto e boa parte da mensagem de link inválido já existem. Falta a dica no campo, o texto novo e o atalho "envie o vídeo da galeria".

## 4. Desenho

### Banco (`sql/040` em diante)
- `app_config (key, value jsonb)`: limites, preços e opções. Site e bot leem com cache de 60 s. Atende "mudar sem deploy".
- `user`: `plano_ativo_ate`, `plano_opcao`, `apoiador_inicial`.
- `plan_orders`: tabela própria, porque `credit_orders` exige `credits > 0`. Guarda opção, valor, `pixId`, status, período concedido e se é renovação.

### Regra única de decisão (envio)
1. Plano ativo: passa até 50 no dia. O saldo de créditos não é gasto.
2. Senão, com saldo: gasta 1 crédito e avisa o saldo, sem limite diário.
3. Senão, grátis do dia: 1 sem conta, 5 com conta.
4. Senão: oferta do plano (sem conta, antes o convite de cadastro).

Pacote exige plano ou crédito (1 por figurinha). Se o saldo acabar no meio, para ali e vai a oferta. Figurinha que sai sem som continua sem contar.

### Convites
Quem convida ganha **15 créditos** quando a pessoa convidada cria a conta e **confirma o número de WhatsApp**. O e-mail não conta para o convite. São créditos iguais aos comprados: não vencem, valem fora do limite diário, liberam pacote e seguem a regra acima. Saem as grátis extras por convite (`INVITE_EXTRA`).

A confirmação é a que já existe: o código `CONFIRMAR-…` enviado ao bot, ou o link de um toque `/whatsapp/<token>`. Regras contra fraude:

- Cada número premia uma única vez, com ou sem o 9 (`invitePhoneHash`).
- Número que já foi confirmado em qualquer conta não premia. Isso pede um histórico de números (só o hash), semeado com os já confirmados, porque hoje a confirmação pode passar de uma conta para outra.
- Uma premiação por conta convidada, lançada como `bonus` em `credit_ledger`, na mesma transação que marca o convite.

No código: o convite passa a valer na confirmação do número, não mais na primeira figurinha (`confirmPhone` no bot, `lib/whatsapp-link.ts`, `lib/auth.ts`, `lib/invites.ts`). Ajustar `/convidar`, os termos e os comentários que dizem que convite nunca dá crédito. Hoje o banco não tem nenhum convite, então não há nada a converter.

### Link (contador separado)
Reserva a vaga antes de buscar e devolve se falhar, para pedidos em paralelo não furarem o limite. Com conta, conta por usuário e vale para site e bot. No bot sem conta, por número. No site sem conta, por aparelho (cookie assinado) com um teto folgado por IP: 1 por IP bloquearia gente que divide o IP da operadora.

### Pix do plano
`POST /api/plano/pix` cria o pedido. Os webhooks e a consulta de status procuram o `pixId` nas duas tabelas. A ativação soma a partir de `GREATEST(agora, plano_ativo_ate)`: 30, 90 ou 365 dias. Estorno tira o período. `p30` e `p70` continuam creditando Pix antigos.

## 5. Etapas

| # | Entrega | Conteúdo | Testes |
| --- | --- | --- | --- |
| 0 | Base | Branch nova, instalar dependências, rodar os testes atuais | — |
| 1 | Banco e configuração | SQL, leitura de `app_config` no site e no bot | padrões e cache |
| 2 | Plano e Pix | `plan_orders`, rotas, webhooks, tela única de oferta `/plano?ponto=`, Pix em um passo, cadastro e confirmação antes | vencimento, soma, estorno, Pix antigo |
| 3 | Bot e convites | Ordem de decisão, convite com 15 créditos, contadores de envio e link, selo por conta, pacote só com plano ou crédito, prioridade, mensagens, avisos de vencimento | os casos de limite, pacote, crédito e convite |
| 4 | Site | Limite de link, selo sem conta (MP4 e tela de resultado), saída dos pacotes de crédito, ofertas, perfil, AdSense só sem plano, textos, termos, privacidade e README | limite de link no site |
| 5 | Clientes antigos | Selo "Apoiador", saldo no perfil, mensagem de créditos esgotados | débito e passagem para grátis |
| 6 | Medição | Eventos da seção 5 do briefing, `com_marca`, `formato` no `link_falhou` | propriedades sem link, telefone ou e-mail |
| 7 | Pentest | Seção 6: atacar tudo o que foi implementado e corrigir o que aparecer | um teste para cada falha corrigida |
| 8 | PR | Testes, prints das telas e mensagens, relatório do pentest | critérios de aceite |

**Lançamento (só com sua aprovação):** migrar o banco, publicar o site e publicar o bot, um logo depois do outro.

A chave `regra_nova_ativa` não foi feita: as regras novas valem no deploy. Para voltar atrás, faça o rollback na Vercel e
publique o bot anterior; a migração só acrescenta, então o código antigo continua funcionando.

## 6. Pentest

Roda depois da implementação e antes do PR, em ambiente local com banco de teste separado e Pix em sandbox. Nada contra produção, dados reais ou o número do bot sem sua aprovação.

| Alvo | O que tentar |
| --- | --- |
| Pix e webhooks | Webhook forjado ou repetido, valor ou opção adulterados, ativar plano sem pagar, estorno que não tira o período, pedidos simultâneos |
| Acesso entre contas | Ler, cancelar ou pagar pedido de outra pessoa; usar plano ou saldo alheio; tomar um número confirmado |
| Limites | Pedidos em paralelo, apagar o cookie, trocar o IP nos cabeçalhos, usar os dois números do bot, virada do dia, saldo negativo |
| Convites | Convidar a si mesmo, reutilizar número, confirmar em série, adivinhar códigos e links de um toque |
| Configuração | Alterar preços ou limites sem permissão, comportamento com `app_config` ausente ou inválida |
| Criação por link | Endereços internos e redirecionamentos (SSRF) na rota que já busca o vídeo |
| Privacidade | Telefone, e-mail ou link colado em eventos, logs ou respostas de erro |

Também passo a revisão de segurança do diff (`/security-review`) e `npm audit` no site e no bot. Falha crítica ou alta impede o lançamento. O relatório registra o que foi testado, o que foi corrigido e o que ficou de fora. É um teste feito por quem escreveu o código, então não substitui uma auditoria externa.

## 7. Decisões em aberto

| Questão | Recomendação |
| --- | --- |
| Teto de convites premiados | Até 10 contas convidadas (150 créditos), em configuração |
| Link no bot também gera envio. Conta nos dois limites? | Sim, 1 criação e 1 envio |
| Figurinhas de pacote contam nos 50 do uso justo? | Sim |
| "Pacotes exclusivos (memes da semana)" está na tabela, sem conteúdo nem critério de aceite | Deixar para depois e não anunciar na oferta |
| Prévia com marca d'água sem conta | Selo no MP4 e na tela de resultado; feed continua limpo |
| Link do X | Fora desta entrega |

O bônus de 30 dias de plano (seção 4.3 do briefing) saiu: quem tem crédito usa o saldo e depois vira conta grátis.

## 8. Riscos

- **Convite:** a confirmação por número barra e-mails descartáveis, mas quem tem vários chips ou números virtuais ainda junta créditos. O teto limita o estrago.
- **Conversão:** a entrada sobe de R$ 4,99 para R$ 9,90. Comparar a receita por pessoa que bate o limite nos 7 primeiros dias.
- **Número do bot:** o aviso de vencimento é mensagem iniciada pelo bot, com risco de bloqueio. Mandar uma vez por aviso, sem repetir entre os dois números (`bot_notices`).
- **Selo no MP4:** é um freio, não uma trava. Figurinhas antigas não têm a cópia com selo.
- **Exportação no celular**: fica fora deste plano e deve sair antes ou junto.
