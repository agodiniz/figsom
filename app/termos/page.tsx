import type { Metadata } from "next"
import { LegalDocument } from "@/components/legal/legal-document"
import { freeStickersLabel } from "@/lib/free-quota"

export const metadata: Metadata = {
  title: "Termos de Uso · Figurinhas com áudio",
  description: "Rascunho dos termos de uso do Figurinhas com áudio.",
}

export default function TermosPage() {
  return (
    <LegalDocument title="Termos de Uso">
      <p>
        O Figurinhas com áudio transforma um vídeo curto em uma figurinha quadrada com som. Você envia um vídeo do
        celular ou cola um link do TikTok, Instagram ou YouTube, escolhe o trecho e recebe a figurinha pelo nosso
        número no WhatsApp. Também dá para mandar o link direto para o nosso número.
      </p>
      <p>
        Ao exportar no site, a figurinha final e a capa são publicadas na galeria, que é pública. Você só deve usar
        vídeos que tem direito de usar. O arquivo original fica no seu aparelho durante a edição e não é guardado.
      </p>
      <p>
        A galeria toca o trecho escolhido, de até 8 segundos. No WhatsApp, a figurinha chega com no máximo 5
        segundos, porque a figurinha com som do WhatsApp tem esse limite.
      </p>
      <p>
        Criar figurinhas e usar a galeria é grátis, sem conta. Cada número de WhatsApp recebe{" "}
        {freeStickersLabel()} com som por dia; a cota vira à meia-noite, no horário de Brasília. Depois disso, cada
        figurinha com som usa 1 crédito da conta cujo celular é esse WhatsApp. Só é cobrada a figurinha que chega
        com som.
      </p>
      <p>
        A conta é necessária para comprar créditos e para montar pacotes, que o bot manda de uma vez no WhatsApp.
        Créditos são comprados por Pix, em pacotes, sem assinatura, e não expiram. O extrato da conta mostra
        quando os créditos entraram e em quais figurinhas foram usados, junto com as grátis do dia.
      </p>
      <p>
        O serviço é oferecido como está. A exportação depende do navegador do aparelho e pode falhar em vídeos muito
        pesados ou em formatos que o celular não consegue ler. O envio pelo WhatsApp usa um cliente não oficial e
        pode ficar fora do ar se o WhatsApp bloquear o número.
      </p>
      <p>Contato do responsável: substitua este parágrafo pelo e-mail ou canal oficial.</p>
    </LegalDocument>
  )
}
