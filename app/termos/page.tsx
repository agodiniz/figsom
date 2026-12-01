import type { Metadata } from "next"
import { LegalDocument } from "@/components/legal/legal-document"

export const metadata: Metadata = {
  title: "Termos de Uso · Figurinhas com áudio",
  description: "Rascunho dos termos de uso do Figurinhas com áudio.",
}

export default function TermosPage() {
  return (
    <LegalDocument title="Termos de Uso">
      <p>
        O Figurinhas com áudio transforma um vídeo curto em uma figurinha com som, quadrada, para você baixar e, se quiser,
        publicar na galeria. Não é preciso criar conta.
      </p>
      <p>
        Você só deve enviar vídeos que tem direito de usar. O arquivo original fica no seu aparelho durante a
        edição e não é enviado ao servidor. Se você publicar, a figurinha final e a capa ficam públicas na
        galeria.
      </p>
      <p>
        A galeria toca o trecho escolhido, de até 8 segundos. O botão Baixar para WhatsApp entrega no máximo 5
        segundos, porque figurinha com som nativa do WhatsApp guarda esse limite de áudio. Se o trecho for mais
        curto, o mesmo arquivo serve para os dois.
      </p>
      <p>
        Criar, baixar e ver a galeria são grátis. Créditos são comprados por Pix, em pacotes, sem assinatura,
        e não expiram. Cada crédito vale uma figurinha com som entregue pelo bot no WhatsApp.
      </p>
      <p>
        O serviço é oferecido como está. A exportação depende do navegador do aparelho e pode falhar em vídeos
        muito pesados ou em formatos que o celular não consegue ler.
      </p>
      <p>Contato do responsável: substitua este parágrafo pelo e-mail ou canal oficial.</p>
    </LegalDocument>
  )
}
