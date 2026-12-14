# Plano: cadastro pelo WhatsApp

Base: quadro "02a · Estados: cadastro e WhatsApp" do `design.pen` (mais o mapa de fluxo, as validações e as decisões em aberto) e o código em `main` (e6e3f29). Implementado no ramo `feat/cadastro-whatsapp`, atrás de `NEXT_PUBLIC_CADASTRO_WHATSAPP` (ver seção 7).

## 1. O que muda

| | Hoje | Design |
| --- | --- | --- |
| Quando pede conta | Em `/cadastro`, quando a pessoa procura | Ao tocar em "Receber no WhatsApp" na figurinha pronta (folha por cima) |
| O que pede | Nome, e-mail, celular, idade e senha | Celular e a caixa "Tenho 18 anos ou mais" |
| Como entra | E-mail e senha, depois confirma o número (`CONFIRMAR-…`) | Manda `ENTRAR-…` ao bot e toca no link de volta. A conta nasce confirmada |
| Outras opções | Nenhuma | Google e Apple |

## 2. O que já existe e dá para reaproveitar

| Peça | Arquivo |
| --- | --- |
| Link de um toque do bot, 30 min, uso único, só o hash no banco | `lib/whatsapp-link.ts`, `app/whatsapp/[token]/route.ts`, `sql/029` |
| Código de 30 min mandado ao bot e consulta enquanto espera | `lib/phone-confirmation.ts`, `lib/phone-status.ts`, `bot/src/request.ts`, `bot/src/credits.ts` |
| Passo a passo com mensagem pronta e "Não funcionou?" | `components/account/whatsapp-confirm-panel.tsx` |
| Bot fora do ar | `hooks/use-bot-down.ts`, `lib/bot-health.ts` |
| Máscara e validação do celular | `lib/signup-rules.ts` |
| Tela "Figurinha pronta" e botão de receber | `components/editor/video-editor.tsx`, `publish-status.tsx` |

## 3. Onde o design não bate com o código

1. **S07 (modal de créditos, 4 pacotes) está desatualizado.** A `main` agora vende só o Plano Ilimitado. O "Conta ativada!" passa a mostrar quantos envios a conta tem por dia, com o link do plano.
2. **Google e Apple não existem.** Precisam de credenciais nos dois provedores (a Apple pede conta de desenvolvedor paga). Essa conta chega sem celular e sem idade, que hoje são obrigatórios, e o design não mostra onde pedir os dois. O Google também recusa login dentro de navegadores embutidos (Instagram, TikTok).
3. **A folha não tem "Já tenho conta".** Quem tem conta com e-mail e senha precisa continuar entrando.
4. **Conta sem e-mail e sem nome.** A tabela `user` exige os dois. Vai um e-mail reservado (`@whatsapp.invalid`), que não pode aparecer nem receber envio (menu da conta, texto do bot, `lib/profile-invite.ts`), e um nome padrão que a pessoa troca no perfil.
5. **Figurinha feita sem conta não tem dono.** O E4 diz que ela passa para a conta, e hoje não há como: a publicação precisa devolver um segredo que permita assumir a figurinha depois.
6. **Envio grátis sem conta.** Hoje quem não tem conta recebe 1 por dia. O design pede conta já no primeiro "Receber".

## 4. Desenho

### Fluxo
1. Visitante toca em "Receber no WhatsApp": abre a folha (S02), por cima do editor. Sem trocar de página, para não perder a figurinha.
2. Celular + 18 anos (S03). O site cria um **pedido de entrada** e mostra "Falta só ativar seu número" (S04), com `ENTRAR-<código>` no botão do WhatsApp.
3. O bot confere o código, cria o link de um toque e responde.
4. O link abre uma página com o botão **Entrar**. O toque cria a conta (ou entra na que já tem esse número confirmado), abre a sessão e leva à figurinha.

### Segurança (obrigatório)
- **A sessão só nasce no aparelho que tocou no link.** A aba que ficou esperando não ganha sessão só porque o bot confirmou. Senão alguém gera um código, convence outra pessoa a enviá-lo e entra na conta dela. Se o link abrir no mesmo navegador, a aba percebe a sessão e segue para o S08. Se abrir em outro, a pessoa continua lá, em `/feed/<figurinha>`.
- **O link não é consumido no GET.** A prévia de link do WhatsApp poderia gastá-lo. Entrar é um POST.
- Só entra em conta existente pelo número **confirmado** (`phoneVerified`). Número só digitado nunca dá acesso.
- A resposta do bot avisa: "Se não foi você que pediu, ignore."
- Código de 10 caracteres, como o `CONFIRMAR-` (o desenho mostra 6).
- Rota nova entra no BotID (`lib/bot-routes.ts`) e em limite por IP e por número.

### Banco (`sql/041`)
- `login_requests`: hash do código, celular digitado, figurinha e caminho de volta, convite, id anônimo do PostHog, validade.
- `whatsapp_links`: coluna que aponta para o pedido.
- `user`: `adultoConfirmadoEm` para a caixa de 18 anos. `age` passa a ficar vazio nas contas novas.

O convite e o id do PostHog vão no pedido porque o link pode abrir em outro navegador, sem os cookies.

### Telas e estados

| Estado | O que fazer |
| --- | --- |
| S02, S02-N | Folha com WhatsApp, "Já tenho conta" e "Agora não" |
| S03, -K, -E, -L, -A | Máscara, DDD válido, botão preso acima do teclado, erros do design |
| S04, S05e | Consulta a cada 3 s por até 2 min; copiar código e enviar de novo |
| E1 (WhatsApp não abre) | Se a página continuar visível após 3 s, mostrar o código e o WhatsApp Web. É uma estimativa: o navegador não informa se o app abriu |
| E2 (bot fora do ar) | Aviso âmbar, botão apagado, consulta a cada 30 s |
| E3 (link vencido ou usado) | "Gerar novo código" |
| E4 (número de outra conta) | Só para quem já está conectado em outra conta. No cadastro pelo celular, quem provou o número simplesmente entra |
| S08, S09 | Volta à figurinha com a conta ativa |

Faltam no design e precisam de texto:
- o número que enviou é diferente do digitado (o bot responde e pede para corrigir);
- o WhatsApp esconde o número (chat `@lid`): o bot não consegue ativar e a pessoa precisa de outra saída (e-mail e senha).

## 5. Etapas

| # | Entrega | Conteúdo | Testes |
| --- | --- | --- | --- |
| 1 | Entrada sem senha | SQL, pedido de entrada, criação de conta e sessão (plugin do Better Auth), link por POST | vencido, reutilizado, aba que espera sem sessão, número não confirmado |
| 2 | Bot | `ENTRAR-` em `request.ts`, resposta com o link, número diferente, `@lid` | os casos do bot |
| 3 | Telas | Folha e S03–S05e, E1–E3, volta à figurinha, dono da figurinha (E4), link de um toque atual usando a mesma tela | estados em celular, teclado aberto |
| 4 | Conta sem e-mail | Menu, perfil, textos do bot, termos e privacidade | e-mail reservado nunca aparece |
| 5 | Medição | `cadastro_folha_aberta`, `cadastro_metodo`, `whatsapp_codigo_enviado`, `whatsapp_confirmado` | sem telefone nos eventos |
| 6 | Revisão | `/security-review` do diff e prints das telas | |
| depois | Google e Apple | Credenciais, celular e 18 anos após o login social, junção de contas pelo e-mail, S02-L e S02-E | |

**Lançamento (só com sua aprovação):** migrar o banco, publicar o bot (que passa a entender `ENTRAR-`) e depois o site. O site novo fica atrás de `NEXT_PUBLIC_CADASTRO_WHATSAPP`, para voltar atrás sem rollback.

`/cadastro` com e-mail e senha continua existindo enquanto a chave não for dada como estável. O `CONFIRMAR-` continua para essas contas.

## 6. Decisões em aberto

| Questão | Recomendação |
| --- | --- |
| "Receber" sem conta sempre exige cadastro? | Sim, como no design. O 1 grátis continua para quem escreve direto ao bot. Acompanhar quantos abrem a folha e desistem |
| Google e Apple entram agora? | Depois. O tráfego vem do celular e o WhatsApp já resolve |
| E-mail e senha | Só para quem já tem conta ("Já tenho conta") |
| Número que já tem conta | Entrar direto nela |
| "Conta ativada!" com o plano | Uma vez, só no primeiro acesso |

## 7. Estado da implementação

Feito: etapas 1 a 5 (`sql/041`, `lib/login-request.ts`, `lib/auth-whatsapp.ts`, `/api/entrar`, bot, folha, página `/entrar/whatsapp`, conta sem e-mail, termos, privacidade e eventos).

Mudança em relação ao desenho: um link avulso do bot (oferta ou aviso de limite) só **cria** conta. Entrar numa conta que já existe pede o código gerado no site, para uma mensagem encaminhada não dar acesso à conta de quem encaminhou.

Falta antes de lançar:
- Teste de ponta a ponta com um Postgres descartável (criar conta, entrar, link vencido ou repetido, figurinha passando para a conta).
- `npm run migrate`, publicar o bot e só então o site com a chave em 1.
- Conferir com um WhatsApp de verdade, no celular.

Se a chave voltar a 0, quem criou conta só pelo WhatsApp fica sem como entrar até ela ser religada.

Depois: Google e Apple.
