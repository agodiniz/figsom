import type { Metadata } from "next"
import { Suspense } from "react"
import { cookies } from "next/headers"
import { notFound } from "next/navigation"
import { WhatsappLinkEntry } from "@/components/auth/whatsapp-link-entry"
import { Logo } from "@/components/brand/logo"
import { botLinkDestination, sanitizeBotOrigin } from "@/lib/bot-attribution"
import { getCurrentUser } from "@/lib/auth"
import { linkEntry } from "@/lib/login-request"
import { safeReturnPath } from "@/lib/return-path"
import { sessionEntryPath } from "@/lib/session-entry"
import { formatPhone } from "@/lib/signup-rules"
import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"
import { WHATSAPP_LINK_COOKIE } from "@/lib/whatsapp-link"

export const metadata: Metadata = {
  title: "Entrar pelo WhatsApp · Figurinhas com áudio",
  robots: { index: false },
}

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>

/** Destino do link de um toque (GET /whatsapp/<token>, que grava o cookie): o botão "Entrar". */
export default function EntrarWhatsappPage({ searchParams }: PageProps<"/entrar/whatsapp">) {
  return (
    <div className="mx-auto w-full max-w-sm py-6 sm:py-14">
      <div className="mb-6 flex justify-center">
        <Logo className="size-12" />
      </div>
      <Suspense>
        <ForRequest searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function ForRequest({ searchParams }: { searchParams: SearchParams }) {
  if (!whatsappEntryEnabled()) notFound()
  const params = await searchParams
  const token = (await cookies()).get(WHATSAPP_LINK_COOKIE)?.value
  const user = await getCurrentUser()
  const entry = token && params.vencido !== "1" ? await linkEntry(token).catch(() => null) : null
  if (!token || !entry) return <WhatsappLinkEntry kind="expired" signedIn={Boolean(user)} />

  const origin = typeof params.origem === "string" ? sanitizeBotOrigin(params.origem) : null
  // Link pedido no site: volta para onde a pessoa estava. Link avulso do bot: para a tela que a mensagem prometia.
  const destination = entry.fromSite
    ? sessionEntryPath(safeReturnPath(entry.returnPath) ?? "/")
    : botLinkDestination(origin)
  const linkPath = `/whatsapp/${token}${origin ? `?origem=${origin}` : ""}`
  return (
    <WhatsappLinkEntry
      kind={user ? "other" : "ready"}
      phone={formatPhone(entry.phone)}
      needsAdult={!entry.hasAccount && !entry.fromSite}
      hasAccount={entry.hasAccount}
      askCode={!user && entry.hasAccount && !entry.fromSite}
      destination={destination}
      haveAccountHref={entry.hasAccount ? undefined : `/entrar?whatsapp=1&volta=${encodeURIComponent(linkPath)}`}
    />
  )
}
