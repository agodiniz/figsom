import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"
import type { Metadata } from "next"
import Link from "next/link"
import { LegalDocument, LegalList, LegalSection } from "@/components/legal/legal-document"
import { formatBRL } from "@/lib/format"
import { freeSendsLabel } from "@/lib/free-quota"
import { CREDIT_PACKAGES } from "@/lib/credit-packages"
import { publicConfig } from "@/lib/public-config"
import { MP4_SEAL } from "@/lib/mp4-seal"
import { MIN_AGE } from "@/lib/signup-rules"

export const metadata: Metadata = {
  title: "Termos de Uso · Figurinhas com áudio",
  description: "As regras para usar o Figurinhas com áudio: feed, figurinhas, conta, créditos e WhatsApp.",
}

export default async function TermosPage() {
  const { envios, links, convite } = await publicConfig()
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
          {whatsappEntryEnabled()
            ? " Quem entra pelo WhatsApp também responde pelo acesso ao próprio número e ao aparelho: não repasse o link de entrada."
            : null}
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

      <LegalSection title="4. Envios grátis e créditos">
        <p>
          Criar figurinhas e usar o feed é grátis e não pede conta. Os envios grátis pelo nosso número no WhatsApp
          valem por dia e viram à meia-noite, no horário de Brasília:{" "}
          {envios.semConta > 0
            ? `sem conta, ${freeSendsLabel(envios.semConta)} por dia; com conta e o WhatsApp confirmado, ${freeSendsLabel(envios.comConta)}`
            : `só com conta e o WhatsApp confirmado, ${freeSendsLabel(envios.comConta)} por dia`}
          . Criar a partir de um link
          segue uma contagem separada: {links.semConta} por dia sem conta e {links.comConta} com conta. Criar enviando um
          vídeo do seu aparelho não tem limite. O envio grátis leva a marca d&apos;água do site
          {MP4_SEAL ? ", e o vídeo baixado por quem está sem crédito também" : ""}. Só conta o envio que chega com som e a
          criação por link que funciona.
        </p>
        <p>
          Créditos são comprados por Pix, em pacotes:{" "}
          {CREDIT_PACKAGES.map((pack) => `${pack.credits} créditos por ${formatBRL(pack.amountCents / 100)}`).join("; ")}
          . Não há assinatura nem cobrança automática, e os créditos não vencem. Enquanto houver saldo, cada figurinha
          enviada pelo bot usa 1 crédito e sai sem marca d&apos;água; quando o saldo acaba, a conta volta aos envios
          grátis. Os créditos exigem conta com o WhatsApp confirmado.{" "}
          {convite.creditos > 0
            ? `Quem convida um amigo ganha ${convite.creditos} créditos quando ele cria a conta e confirma um número de WhatsApp que ainda não tinha sido usado, até ${convite.teto} amigos. Convites com números falsos ou repetidos podem ser anulados. `
            : ""}
          Créditos não são trocados por dinheiro nem transferidos. O extrato da conta mostra quando entraram e onde
          foram usados. Quem assinou o Plano Ilimitado antes de ele sair de venda, em 17 de dezembro de 2026, mantém o
          plano até o fim do período pago.
        </p>
        <p>
          Como prevê o art. 49 do Código de Defesa do Consumidor, você pode desistir da compra de créditos em até 7 dias
          depois do pagamento. O pedido é feito pelo atendimento do Figurinhas com áudio, e o valor dos créditos ainda não
          usados volta pelo mesmo Pix. Se um Pix for pago e os créditos não aparecerem, eles entram na conta assim que o
          processador confirma o pagamento.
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
          burlar os limites diários ou sobrecarregue o serviço.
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
          regras do plano, são avisadas no site antes de valer. Continuar usando o serviço depois disso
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
