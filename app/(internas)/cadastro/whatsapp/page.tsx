import type { Metadata } from "next"
import { Suspense } from "react"
import { notFound, redirect } from "next/navigation"
import { WhatsappPhoneScreen } from "@/components/auth/whatsapp-signup"
import { getCurrentUser } from "@/lib/auth"
import { safeReturnPath } from "@/lib/return-path"
import { redirectForSession, sessionEntryPath } from "@/lib/session-entry"
import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"

export const metadata: Metadata = {
  title: "Qual é o seu WhatsApp? · Figurinhas com áudio",
  robots: { index: false },
}

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

/** S03: o número do WhatsApp, em tela cheia. Vem da folha de conta, do login ou do link vencido. */
export default function CadastroWhatsappPage({ searchParams }: PageProps<"/cadastro/whatsapp">) {
  return (
    <Suspense>
      <ForRequest searchParams={searchParams} />
    </Suspense>
  )
}

async function ForRequest({ searchParams }: { searchParams: SearchParams }) {
  if (!whatsappEntryEnabled()) notFound()
  const params = await searchParams
  const returnTo = sessionEntryPath(safeReturnPath(first(params.volta)) ?? "/")
  if (await getCurrentUser()) redirect(redirectForSession(returnTo))
  const place = first(params.lugar)?.replace(/[^a-z_]/g, "").slice(0, 32) || "cadastro"
  const phone = first(params.numero)?.replace(/\D/g, "").slice(0, 13)
  return <WhatsappPhoneScreen returnTo={returnTo} place={place} initialPhone={phone} />
}
