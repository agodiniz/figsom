import type { Metadata } from "next"
import Link from "next/link"
import { LegalDocument, LegalList, LegalSection } from "@/components/legal/legal-document"
import { FREE_PER_DAY, freeStickersLabel, GUEST_FREE_PER_DAY } from "@/lib/free-quota"
import { MP4_SEAL } from "@/lib/mp4-seal"
import { MIN_AGE } from "@/lib/signup-rules"

export const metadata: Metadata = {
  title: "Termos de Uso · Figurinhas com áudio",
  description: "As regras para usar o Figurinhas com áudio: feed, figurinhas, conta, créditos e WhatsApp.",
}

export default function TermosPage() {
  return (
    <LegalDocument
      title="Termos de Uso"
      intro={
        <p>
          Estes Termos explicam as regras para usar o Figurinhas com áudio, o site e o número de WhatsApp que
          transformam vídeos curtos em figurinhas com som. Ao usar o serviço, você concorda com eles.
        </p>
      }
    >
      <LegalSection title="1. O serviço">
        <p>
          Você envia um vídeo do celular ou cola um link do TikTok ou do Instagram, escolhe o trecho e
          recebe a figurinha quadrada com som pelo nosso número no WhatsApp. Também dá para mandar o link direto
          para o nosso número. As figurinhas publicadas aparecem no feed, que mostra figurinhas misturadas para
          você ouvir, receber no WhatsApp ou salvar em pacotes.
        </p>
        <p>
          O feed toca o trecho escolhido, de até 8 segundos. No WhatsApp, a figurinha chega com no máximo 5
          segundos, que é o limite da figurinha com som do WhatsApp.
        </p>
      </LegalSection>

      <LegalSection title="2. Quem pode usar">
        <p>
          A conta é só para maiores de idade: para criar uma é preciso ter {MIN_AGE} anos ou mais. Você responde
          pelas informações que informar no cadastro e por manter a sua senha em segredo.
        </p>
      </LegalSection>

      <LegalSection title="3. O que você publica">
        <p>
          Ao exportar no site, você escolhe se a figurinha é pública ou privada. A pública vai com a capa para o
          feed, que todo mundo vê. A privada fica fora do feed e da busca, mas chega a quem tiver o código ou o
          endereço dela, ou o código de um pacote com ela. Se você estiver conectado, a figurinha fica em
          Minhas figurinhas, onde só você pode trocar entre pública e privada. O seu nome não aparece nela. Você só deve usar vídeos que tem direito de usar e garante que a publicação não
          viola direitos de outras pessoas.
        </p>
        <p>Não é permitido publicar ou pedir figurinhas com:</p>
        <LegalList>
          <li>nudez, conteúdo sexual ou qualquer conteúdo envolvendo menores de idade;</li>
          <li>violência gráfica, ódio, assédio ou ameaças;</li>
          <li>dados pessoais de terceiros sem autorização;</li>
          <li>conteúdo protegido por direito autoral sem permissão do titular;</li>
          <li>golpes, propaganda enganosa ou qualquer coisa ilegal.</li>
        </LegalList>
        <p>
          Ao publicar, você nos dá uma licença gratuita, não exclusiva e mundial para guardar, exibir no feed
          (só as públicas) e enviar a figurinha pelo WhatsApp a quem pedir, enquanto ela estiver no ar. Podemos remover qualquer
          figurinha que descumpra estes Termos ou que receba uma reclamação fundamentada, sem aviso prévio.
        </p>
        <p>
          Para denunciar, use a bandeirinha no canto da figurinha ou a página{" "}
          <Link href="/remocao" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
            Pedir remoção de conteúdo
          </Link>
          . Guardamos o IP, a data e a hora de cada publicação por 6 meses, como pede o Marco Civil da Internet, e só
          entregamos esses dados com ordem judicial.
        </p>
      </LegalSection>

      <LegalSection title="4. Figurinhas grátis e créditos">
        <p>
          Criar figurinhas e usar o feed é grátis e não pede conta. Cada número de WhatsApp recebe{" "}
          {freeStickersLabel()} com som por dia, com o selo do site; a cota vira à meia-noite, no horário de
          Brasília.
          {GUEST_FREE_PER_DAY < FREE_PER_DAY
            ? ` Sem uma conta com esse WhatsApp confirmado, só dá para usar ${freeStickersLabel(GUEST_FREE_PER_DAY)} por dia; as outras são liberadas depois da confirmação.`
            : null} Enquanto a conta cujo celular é esse WhatsApp tem saldo, cada figurinha com som usa 1 crédito e
          sai sem selo, e as grátis do dia ficam guardadas: voltam, com selo, quando o saldo acaba. Só é cobrada a
          figurinha que chega com som.
          {MP4_SEAL
            ? " No site, o vídeo que você baixa ou envia pela galeria também sai com o selo enquanto você não tem crédito."
            : null}
        </p>
        <p>
          A conta com o WhatsApp confirmado ganha figurinhas grátis a mais por dia. Quem convida amigos pelo link da página
          Convidar amigos, ou compartilhando figurinhas com a conta aberta, ganha mais grátis no dia em que cada convite vale,
          com um teto por dia. O convite só vale quando a pessoa convidada confirma o WhatsApp dela e faz a primeira
          figurinha, recebendo pelo bot ou publicando no site. As grátis de convite não viram
          crédito, não tiram o selo e não acumulam para outro dia. Convites com números falsos ou repetidos podem ser
          anulados.
        </p>
        <p>
          A conta é necessária para comprar créditos e para montar pacotes, que o bot manda de uma vez no
          WhatsApp. Créditos são comprados por Pix, em pacotes, sem assinatura, e não expiram. Eles não podem ser
          trocados por dinheiro nem transferidos para outra conta. O extrato da conta mostra quando os créditos
          entraram e em quais figurinhas foram usados, junto com as grátis do dia.
        </p>
        <p>
          Como prevê o art. 49 do Código de Defesa do Consumidor, você pode desistir de uma compra de créditos em
          até 7 dias depois do pagamento e receber de volta o valor dos créditos desse pacote que ainda não foram
          usados. O pedido é feito pelo atendimento do Figurinhas com áudio, e o valor volta pelo mesmo Pix. Passado
          esse prazo, créditos não são trocados por dinheiro. Se um Pix for pago e os créditos ainda não
          aparecerem, eles entram na conta assim que o Asaas confirma o pagamento.
        </p>
      </LegalSection>

      <LegalSection title="5. Disponibilidade">
        <p>
          O serviço é oferecido como está. A exportação depende do navegador do aparelho e pode falhar em vídeos
          muito pesados ou em formatos que o celular não consegue ler. O envio pelo WhatsApp usa um cliente não
          oficial e pode ficar fora do ar se o WhatsApp bloquear o número. Podemos mudar, pausar ou encerrar
          funções a qualquer momento.
        </p>
      </LegalSection>

      <LegalSection title="6. Marcas">
        <p>
          O Figurinhas com áudio é um projeto independente. Não é afiliado, patrocinado nem endossado pelo
          WhatsApp, pela Meta, pelo TikTok, pelo Instagram ou pelo YouTube. Os nomes dessas plataformas são marcas
          dos seus donos.
        </p>
      </LegalSection>

      <LegalSection title="7. Suspensão da conta">
        <p>
          Podemos bloquear o uso por um número de WhatsApp ou suspender uma conta que descumpra estes Termos, tente
          burlar a cota grátis ou sobrecarregue o serviço.
        </p>
      </LegalSection>

      <LegalSection title="8. Privacidade">
        <p>
          O tratamento dos seus dados segue a{" "}
          <Link href="/privacidade" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
            Política de Privacidade
          </Link>{" "}
          e as{" "}
          <Link href="/cookies" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
            Preferências de cookies
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="9. Mudanças nestes Termos">
        <p>
          Quando estes Termos mudarem, a data no topo da página muda junto. Mudanças importantes, como preço ou
          regras dos créditos, são avisadas no site antes de valer. Continuar usando o serviço depois disso
          significa aceitar a nova versão.
        </p>
      </LegalSection>

      <LegalSection title="10. Lei aplicável">
        <p>
          Estes Termos seguem a lei brasileira. Fica eleito o foro do domicílio do consumidor.
        </p>
      </LegalSection>
    </LegalDocument>
  )
}
