import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"
import type { Metadata } from "next"
import Link from "next/link"
import { LegalDocument, LegalList, LegalSection } from "@/components/legal/legal-document"
import { formatBRL } from "@/lib/format"
import { freeSendsLabel } from "@/lib/free-quota"
import { PLAN_LABEL, PLAN_NAME, PLAN_OPTIONS } from "@/lib/plan-options"
import { publicConfig } from "@/lib/public-config"
import { MP4_SEAL } from "@/lib/mp4-seal"
import { MIN_AGE } from "@/lib/signup-rules"

export const metadata: Metadata = {
  title: "Termos de Uso · Figurinhas com áudio",
  description: "As regras para usar o Figurinhas com áudio: feed, figurinhas, conta, Plano Ilimitado e WhatsApp.",
}

export default async function TermosPage() {
  const { envios, links, planos, convite } = await publicConfig()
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

      <LegalSection title="4. Envios grátis, Plano Ilimitado e créditos">
        <p>
          Criar figurinhas e usar o feed é grátis e não pede conta. Os limites valem por dia e viram à meia-noite, no
          horário de Brasília. Pelo nosso número no WhatsApp, quem não tem conta recebe {freeSendsLabel(envios.semConta)}{" "}
          por dia; quem tem conta com aquele WhatsApp confirmado, {envios.comConta}. Criar a partir de um link segue uma
          contagem separada: {links.semConta} por dia sem conta e {links.comConta} com conta. Com o {PLAN_NAME}, os envios
          e as criações por link não têm essas cotas. Criar enviando um vídeo do seu aparelho não tem limite.
          Sem conta, a figurinha leva o selo do site{MP4_SEAL ? ", e o vídeo baixado também" : ""}. Só conta o envio
          que chega com som e a criação por link que funciona.
        </p>
        <p>
          O {PLAN_NAME} é comprado por Pix, por um período:{" "}
          {PLAN_OPTIONS.map(
            (option) => `${PLAN_LABEL[option].toLowerCase()}, ${formatBRL(planos[option].valor / 100)} por ${planos[option].dias} dias`,
          ).join("; ")}
          . Não há renovação nem cobrança automática: ao terminar o período, a conta volta aos limites grátis. Quem renova
          antes do fim soma o novo período ao atual. Além de tirar as cotas diárias, o plano libera os pacotes pelo bot, dá
          prioridade na fila e tira os anúncios do site. O plano é para uso pessoal e está sujeito a
          uso justo: para barrar automação e revenda, um volume muito acima do normal num mesmo dia pode ser pausado até o
          dia seguinte. Exige conta
          com o WhatsApp confirmado, e não pode ser transferido para outra conta.
        </p>
        <p>
          Créditos não são mais vendidos. Quem comprou continua com eles, sem prazo para vencer: cada envio pelo bot usa
          1 crédito enquanto houver saldo (quem tem o plano não gasta créditos), e depois a conta volta aos limites
          grátis. {convite.creditos > 0
            ? `Quem convida um amigo ganha ${convite.creditos} créditos quando ele cria a conta e confirma um número de WhatsApp que ainda não tinha sido usado, até ${convite.teto} amigos. Convites com números falsos ou repetidos podem ser anulados. `
            : ""}
          Créditos não são trocados por dinheiro nem transferidos. O extrato da conta mostra quando entraram e onde
          foram usados.
        </p>
        <p>
          Como prevê o art. 49 do Código de Defesa do Consumidor, você pode desistir da compra do plano (ou de um pacote
          de créditos comprado antes) em até 7 dias depois do pagamento. O pedido é feito pelo atendimento do Figurinhas
          com áudio, e o valor volta pelo mesmo Pix; no caso de créditos, o valor dos que ainda não foram usados. Se um
          Pix for pago e o plano não aparecer, ele entra na conta assim que o processador confirma o pagamento.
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
