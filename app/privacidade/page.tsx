import type { Metadata } from "next"
import { LegalDocument } from "@/components/legal/legal-document"

export const metadata: Metadata = {
  title: "Política de Privacidade · Figurinhas com áudio",
  description: "Rascunho da política de privacidade do Figurinhas com áudio.",
}

export default function PrivacidadePage() {
  return (
    <LegalDocument title="Política de Privacidade">
      <p>
        Criar figurinhas e usar a galeria não pede conta. Não guardamos o vídeo original: ele é lido e cortado no
        seu navegador.
      </p>
      <p>
        Se você usar um link do TikTok, Instagram ou YouTube, o nosso servidor busca o vídeo nessa plataforma e
        repassa ao seu navegador, sem guardar o vídeo nem o link. A plataforma vê o pedido vindo do servidor do
        Figurinhas com áudio, não de você.
      </p>
      <p>
        Ao exportar, guardamos a figurinha final (a versão de até 8 segundos e, quando o trecho passa de 5 segundos,
        a versão cortada para o WhatsApp), a capa, a duração, a categoria, um título opcional e a data. Esses
        arquivos ficam públicos na galeria. A figurinha não fica ligada a quem enviou.
      </p>
      <p>
        A conta é opcional e serve para comprar créditos e montar pacotes. No cadastro, guardamos nome, e-mail,
        celular, idade e a senha (só em forma de hash). Cada sessão registra o endereço IP e o navegador usados para entrar. Seus
        pacotes, pedidos de crédito e o extrato ficam ligados à conta.
      </p>
      <p>
        Quando você fala com o nosso número no WhatsApp, o WhatsApp mostra o seu número ao Figurinhas com áudio. Ele
        é usado para mandar a figurinha pedida, para um limite de pedidos e para a cota grátis do dia, guardados em
        memória. Também procuramos uma conta com esse celular, para usar os créditos dela. Se o número não é de
        nenhuma conta, não gravamos o número. Se é, cada figurinha recebida, grátis ou paga com crédito, entra no
        extrato da conta, com a figurinha da galeria e de onde veio o pedido (o nome do pacote ou a rede do link).
        Não gravamos o conteúdo da conversa nem o link enviado. A conversa em si fica no WhatsApp, sob as regras
        dele, e você pode apagá-la quando quiser.
      </p>
      <p>
        A compra de créditos é processada pela AbacatePay. O Figurinhas com áudio guarda o pedido, o valor e o
        status do pagamento, mas não recebe os dados do seu banco. O pagamento acontece no aplicativo que você usar
        para ler o código Pix.
      </p>
      <p>
        Cookies essenciais mantêm você conectado e registram a sua escolha neste aviso. O cookie de medição,
        figsom_measure, só é gravado se você aceitar. Nesta versão nenhum script de análise é carregado, mesmo com o
        cookie ligado. Dá para mudar a escolha em Preferências de cookies, no rodapé.
      </p>
      <p>
        Pedidos de publicação e de mídia passam por um limite simples de frequência no servidor, sem guardar o
        endereço IP em texto aberto.
      </p>
      <p>Contato do responsável: substitua este parágrafo pelo e-mail ou canal oficial.</p>
    </LegalDocument>
  )
}
