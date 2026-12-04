"use client"

import Link from "next/link"
import { toast } from "sonner"
import { track } from "@/lib/analytics"
import { useInviteOffer } from "@/lib/invite-link"

/**
 * "Chame um amigo" na home: discreto, no fim. O extra é de figurinhas grátis no dia, nunca crédito nem figurinha sem
 * selo. O código vem de components/invite/invite-links.tsx; enquanto não chega, o link leva a /convidar.
 */
export function HomeInviteCard({ perInvite }: { perInvite: number }) {
  const offer = useInviteOffer()

  async function copy() {
    if (!offer) return
    const link = `${location.origin}/convite/${offer.code}`
    try {
      await navigator.clipboard.writeText(link)
      track("convite_copiado")
      toast.success("Convite copiado. Cole na conversa com o amigo.")
    } catch {
      toast.message(link)
    }
  }

  const action =
    "inline-flex h-11 items-center justify-self-center px-2 text-[15px] font-bold text-[#103928] underline underline-offset-4 outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/50"

  return (
    <section
      aria-labelledby="chame-um-amigo"
      data-testid="home-invite"
      className="grid gap-2 rounded-[1.75rem] border-2 border-dashed border-[#111B21]/25 p-5"
    >
      <h2 id="chame-um-amigo" className="text-lg font-bold">
        Chame um amigo
      </h2>
      <p className="text-[15px] leading-relaxed text-[#111B21]/75">
        Quando ele confirmar o WhatsApp e receber a primeira, você ganha +{perInvite} figurinhas grátis no dia.
      </p>
      {offer ? (
        <button type="button" onClick={() => void copy()} className={action}>
          Copiar convite
        </button>
      ) : (
        <Link href="/convidar" className={action}>
          Ver meu convite
        </Link>
      )}
    </section>
  )
}
