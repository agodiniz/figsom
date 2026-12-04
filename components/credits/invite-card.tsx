"use client"

import { useState } from "react"
import { toast } from "sonner"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CheckIcon } from "@/components/icons/check"
import { LinkIcon } from "@/components/icons/link"
import { SendIcon } from "@/components/icons/send"
import { Button } from "@/components/ui/button"
import { track } from "@/lib/analytics"
import type { InviteStats } from "@/lib/invites"

/**
 * Convite na Carteira (sql/028_invites.sql). A recompensa é grátis a mais no dia em que o convite vira, nunca crédito.
 * Só vira quando a pessoa convidada confirma o WhatsApp e faz a primeira figurinha (recebe pelo bot ou publica no site).
 */
export function InviteCard({
  stats,
  accountExtra,
  perInvite,
  maxPerDay,
  verified,
}: {
  stats: InviteStats
  /** Grátis a mais por dia de quem confirma o WhatsApp (o que a pessoa convidada ganha). */
  accountExtra: number
  perInvite: number
  maxPerDay: number
  /** O WhatsApp desta conta está confirmado: sem isso, o bot não sabe de quem são as grátis. */
  verified: boolean
}) {
  const [copied, setCopied] = useState(false)

  function link() {
    return `${window.location.origin}/convite/${stats.code}`
  }

  function message() {
    const gift = accountExtra > 0 ? ` Cria a conta, confirma o Zap e ganha +${accountExtra} grátis por dia.` : ""
    return `Faz figurinha com som pro WhatsApp aqui, de graça: ${link()}${gift}`
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link())
      setCopied(true)
      track("convite_copiado")
      toast.success("Link copiado.")
    } catch {
      toast.error("Não deu para copiar. Seleciona o link e copia na mão.")
    }
  }

  function send() {
    track("convite_enviado_whatsapp")
    window.open(`https://wa.me/?text=${encodeURIComponent(message())}`, "_blank", "noopener,noreferrer")
  }

  const friends = stats.converted === 1 ? "1 amigo já entrou" : `${stats.converted} amigos já entraram`

  return (
    <section id="convite" aria-labelledby="convite-titulo" className="scroll-mt-24 rounded-[1.75rem] bg-white p-5 ring-1 ring-[#111B21]/8 sm:p-6">
      <h2 id="convite-titulo" className="text-xl font-bold tracking-tight">
        Convide e ganhe figurinhas grátis
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-[#111B21]/70">
        Cada amigo que criar a conta pelo seu link (ou pelo link de uma figurinha que você compartilhar), confirmar o
        WhatsApp e fizer a primeira figurinha, no bot ou no site, te dá{" "}
        <strong className="font-semibold text-[#111B21]">+{perInvite} grátis</strong> naquele dia (até +{maxPerDay} por
        dia).
        {accountExtra > 0 ? ` Ele também ganha +${accountExtra} grátis por dia.` : null}
      </p>

      <p className="mt-4 truncate rounded-2xl bg-[#FCF5EB] px-4 py-3 font-mono text-sm" data-testid="invite-link">
        /convite/{stats.code}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="h-11 rounded-full" onClick={() => void copy()}>
          <AnimatedIcon icon={copied ? CheckIcon : LinkIcon} size={16} autoplay={copied} />
          {copied ? "Copiado" : "Copiar link"}
        </Button>
        <Button type="button" className="h-11 rounded-full font-semibold" onClick={send}>
          <AnimatedIcon icon={SendIcon} size={16} />
          Mandar no Zap
        </Button>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-2xl bg-[#E6FFDA] p-3">
          <dt className="text-xs font-medium text-[#103928]/70">Convites que valeram</dt>
          <dd className="mt-1 font-bold text-[#103928]">{friends}</dd>
        </div>
        <div className="rounded-2xl bg-[#E6FFDA] p-3">
          <dt className="text-xs font-medium text-[#103928]/70">Extras hoje</dt>
          <dd className="mt-1 font-bold text-[#103928]">+{stats.extraToday} grátis</dd>
        </div>
      </dl>
      {stats.pending > 0 ? (
        <p className="mt-3 text-xs leading-relaxed text-[#111B21]/60">
          {stats.pending === 1 ? "1 pessoa criou" : `${stats.pending} pessoas criaram`} a conta pelo seu link e ainda
          não fez a primeira figurinha com o WhatsApp confirmado. O convite vale quando ela fizer, no bot ou no site.
        </p>
      ) : null}
      {!verified ? (
        <p className="mt-3 rounded-2xl bg-[#FFF3D6] p-3 text-xs leading-relaxed text-[#5c3d00]">
          Confirme o seu WhatsApp para as grátis dos convites valerem no seu número.
        </p>
      ) : null}
    </section>
  )
}
