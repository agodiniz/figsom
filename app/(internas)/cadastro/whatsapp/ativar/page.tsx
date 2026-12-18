import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound } from "next/navigation"
import { WhatsappActivateScreen } from "@/components/auth/whatsapp-signup"
import { safeReturnPath } from "@/lib/return-path"
import { sessionEntryPath } from "@/lib/session-entry"
import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"

export const metadata: Metadata = {
  title: "Ative seu número · Figurinhas com áudio",
  robots: { index: false },
}

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

/**
 * S04: o WhatsApp já abriu com a mensagem; aqui a pessoa espera a confirmação. O pedido vem do sessionStorage
 * (lib/whatsapp-signup.ts). Não redireciona quem tem sessão: é aqui que a sessão nova aparece.
 */
export default function AtivarWhatsappPage({ searchParams }: PageProps<"/cadastro/whatsapp/ativar">) {
  return (
    <Suspense>
      <ForRequest searchParams={searchParams} />
    </Suspense>
  )
}

async function ForRequest({ searchParams }: { searchParams: SearchParams }) {
  if (!whatsappEntryEnabled()) notFound()
  const params = await searchParams
  const raw = Array.isArray(params.volta) ? params.volta[0] : params.volta
  return <WhatsappActivateScreen returnTo={sessionEntryPath(safeReturnPath(raw) ?? "/")} />
}
