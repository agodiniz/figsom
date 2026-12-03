import type { Metadata } from "next"
import Link from "next/link"
import { LegalDocument, LegalSection } from "@/components/legal/legal-document"
import { RemovalForm } from "@/components/legal/removal-form"

export const metadata: Metadata = {
  title: "Pedir remoção de conteúdo · Figurinhas com áudio",
  description: "Peça a remoção de uma figurinha que usa conteúdo seu, mostra você sem permissão ou é ilegal.",
}

const link = "font-semibold text-[#008069] underline-offset-4 hover:underline"

export default function RemocaoPage() {
  return (
    <LegalDocument
      title="Pedir remoção de conteúdo"
      intro={
        <p>
          Se uma figurinha usa um conteúdo seu sem permissão, mostra você ou seus dados, ou é ilegal, mande o
          pedido aqui. Para avisos rápidos, a bandeirinha no canto de cada figurinha também funciona.
        </p>
      }
    >
      <LegalSection title="Como funciona">
        <p>
          A gente revisa cada pedido e responde pelo e-mail que você informar. Conteúdo de crime ou abuso de criança
          sai do ar assim que confirmado e é comunicado às autoridades; você também pode denunciar direto à{" "}
          <a href="https://new.safernet.org.br/denuncie" className={link} target="_blank" rel="noopener noreferrer">
            SaferNet
          </a>
          . Os outros casos seguem os{" "}
          <Link href="/termos" className={link}>
            Termos de Uso
          </Link>
          .
        </p>
      </LegalSection>
      <RemovalForm />
    </LegalDocument>
  )
}
