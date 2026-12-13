"use client"

import { useState, useSyncExternalStore, type ReactNode } from "react"
import { toast } from "sonner"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ArrowUpRightIcon } from "@/components/icons/arrow-up-right"
import { CheckIcon } from "@/components/icons/check"
import { StickerIcon } from "@/components/icons/custom"
import { LinkIcon } from "@/components/icons/link"
import { SendIcon } from "@/components/icons/send"
import { track } from "@/lib/analytics"
import type { InviteStats } from "@/lib/invites"
import { openConfirmPrompt } from "@/lib/phone-status"
import { cn } from "@/lib/utils"

/**
 * Convite, na página /convidar (sql/028_invites.sql). A recompensa são créditos, quando a pessoa convidada cria a
 * conta e confirma o WhatsApp com um número novo, até um teto de contas.
 *
 * Ordem da tela: o que a pessoa ganha; o aviso de WhatsApp não confirmado; o link e os jeitos de mandar; como o
 * convite vale; e quem já entrou (só depois do primeiro convite: "0 amigos" desanima).
 */
export function InviteCard({
  stats,
  accountPerDay,
  verified,
}: {
  stats: InviteStats
  /** Envios por dia de quem confirma o WhatsApp (o que a pessoa convidada ganha). */
  accountPerDay: number
  /** O WhatsApp desta conta está confirmado: sem isso, o bot não sabe de quem são os créditos. */
  verified: boolean
}) {
  const [copied, setCopied] = useState(false)
  // Só no navegador: no servidor o link aparece sem o domínio, e o "Mais" (folha de compartilhar) não aparece.
  const host = useSyncExternalStore(subscribeNothing, () => window.location.host, () => null)
  const canShare = useSyncExternalStore(subscribeNothing, () => typeof navigator.share === "function", () => false)

  const path = `/convite/${stats.code}`
  const link = () => `${window.location.origin}${path}`
  const message = () => {
    const gift = ` Cria a conta, confirma o Zap e manda ${accountPerDay} por dia de graça.`
    return `Faz figurinha com som pro WhatsApp aqui, de graça: ${link()}${gift}`
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link())
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
      track("convite_copiado")
    } catch {
      toast.error("Não deu para copiar. Seleciona o link e copia na mão.")
    }
  }

  function sendWhatsapp() {
    track("convite_enviado_whatsapp")
    window.open(`https://wa.me/?text=${encodeURIComponent(message())}`, "_blank", "noopener,noreferrer")
  }

  async function share() {
    try {
      await navigator.share({ title: "Figurinhas com áudio", text: message() })
      track("convite_compartilhado")
    } catch {
      // Fechou a folha de compartilhar: nada a fazer.
    }
  }

  const reachedCap = stats.converted >= stats.cap

  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <section aria-labelledby="convite-titulo" className="rounded-[1.75rem] bg-[#103928] p-5 text-white sm:p-6">
        <div className="flex items-center gap-2 text-sm font-medium text-white/70">
          <AnimatedIcon icon={SendIcon} size={18} />
          Por amigo que entrar, você ganha
        </div>
        <div className="mt-4 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white/12 text-white" aria-hidden="true">
            <AnimatedIcon icon={StickerIcon} size={26} autoplay />
          </span>
          <h2 id="convite-titulo" className="flex items-baseline gap-2">
            <span className="text-4xl leading-none font-bold tabular-nums">+{stats.credits}</span>
            <span className="text-lg font-semibold">créditos</span>
          </h2>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-white/70">
          Cada crédito é 1 envio além do limite do dia, e não vence. Vale para até {stats.cap} amigos.
        </p>
        {reachedCap ? (
          <p className="mt-2 text-xs leading-relaxed text-white/60">Você chegou ao máximo de amigos que dão créditos.</p>
        ) : null}
      </section>

      {!verified ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-[#FFF3D6] p-4 text-sm leading-relaxed text-[#5c3d00]"
        >
          <p className="min-w-48 flex-1">
            <strong className="font-semibold">Confirme o seu WhatsApp primeiro.</strong> Sem isso, os créditos dos
            convites não valem no seu número.
          </p>
          <button
            type="button"
            onClick={openConfirmPrompt}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#5c3d00] px-4 font-semibold text-white outline-none transition-colors hover:bg-[#4a3100] focus-visible:ring-4 focus-visible:ring-[#5c3d00]/30"
          >
            <WhatsappIcon className="size-4" />
            Confirmar
          </button>
        </div>
      ) : null}

      <section aria-labelledby="convite-link" className="rounded-[1.75rem] bg-white p-5 ring-1 ring-[#111B21]/8 sm:p-6">
        <h2 id="convite-link" className="text-sm font-semibold">
          Seu link de convite
        </h2>
        <button
          type="button"
          onClick={() => void copy()}
          data-testid="invite-link"
          aria-label={copied ? "Link de convite copiado" : "Copiar o link de convite"}
          className="mt-2 flex h-14 w-full items-center gap-3 rounded-2xl bg-[#FCF5EB] pr-2 pl-4 text-left ring-1 ring-[#111B21]/6 outline-none transition-colors hover:bg-[#F7EBDA] focus-visible:ring-3 focus-visible:ring-[#25D366]/50"
        >
          {/* O código fica sempre inteiro; o domínio só aparece em tela larga, e encolhe primeiro. */}
          <span className="flex min-w-0 flex-1 font-mono text-sm">
            {host ? <span className="hidden min-w-0 truncate text-[#111B21]/50 sm:block">{host}</span> : null}
            <span className="shrink-0">{path}</span>
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors",
              copied ? "bg-[#E6FFDA] text-[#103928]" : "bg-white text-[#111B21] ring-1 ring-[#111B21]/10",
            )}
          >
            <AnimatedIcon icon={copied ? CheckIcon : LinkIcon} size={16} autoplay={copied} />
            {copied ? "Copiado" : "Copiar"}
          </span>
        </button>
        <span aria-live="polite" className="sr-only">
          {copied ? "Link copiado." : ""}
        </span>

        <div className={cn("mt-3 grid gap-2", canShare ? "grid-cols-[1fr_auto]" : "grid-cols-1")}>
          <button
            type="button"
            onClick={sendWhatsapp}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 text-base font-bold text-[#103928] outline-none transition-colors hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
          >
            <WhatsappIcon className="size-5" />
            Mandar no Zap
          </button>
          {canShare ? (
            <button
              type="button"
              onClick={() => void share()}
              aria-label="Mais jeitos de compartilhar"
              className="inline-flex h-12 items-center justify-center gap-1.5 rounded-full bg-white px-5 text-sm font-semibold text-[#111B21] ring-1 ring-[#111B21]/12 outline-none transition-colors hover:bg-[#111B21]/5 focus-visible:ring-3 focus-visible:ring-[#25D366]/50"
            >
              <AnimatedIcon icon={ArrowUpRightIcon} size={16} />
              Mais
            </button>
          ) : null}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#111B21]/55">
          Os links das figurinhas que você compartilha com a conta aberta também valem como convite.
        </p>
      </section>

      <section aria-labelledby="convite-como" className="rounded-[1.75rem] bg-white p-5 ring-1 ring-[#111B21]/8 sm:p-6">
        <h2 id="convite-como" className="text-sm font-semibold">
          Como o convite vale
        </h2>
        <ol className="mt-3 grid gap-3">
          <Step n={1} title="Seu amigo abre o link e cria a conta" />
          <Step n={2} title="Confirma o WhatsApp no nosso bot" />
          <Step n={3} title="Os créditos entram na sua conta">
            Na hora, {stats.credits} créditos. Vale para número de WhatsApp que ainda não foi usado em outra conta.
          </Step>
        </ol>
      </section>

      {stats.converted + stats.pending > 0 ? (
        <section aria-label="Seus convites" className="grid grid-cols-2 gap-3">
          <Stat label="Já entraram" value={stats.converted} unit={stats.converted === 1 ? "amigo" : "amigos"} highlight />
          <Stat
            label="Falta confirmar o Zap"
            value={stats.pending}
            unit={stats.pending === 1 ? "conta criada" : "contas criadas"}
          />
        </section>
      ) : null}
    </div>
  )
}

function subscribeNothing() {
  return () => {}
}

function Step({ n, title, children }: { n: number; title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden="true"
        className="grid size-7 shrink-0 place-items-center rounded-full bg-[#E6FFDA] text-sm font-bold text-[#103928]"
      >
        {n}
      </span>
      <span className="pt-0.5 text-sm leading-relaxed">
        <span className="font-semibold">{title}</span>
        {children ? <span className="block text-[#111B21]/65">{children}</span> : null}
      </span>
    </li>
  )
}

function Stat({ label, value, unit, highlight = false }: { label: string; value: number; unit: string; highlight?: boolean }) {
  return (
    <div className={cn("rounded-2xl p-4", highlight ? "bg-[#E6FFDA] text-[#103928]" : "bg-white ring-1 ring-[#111B21]/8")}>
      <p className={cn("text-xs font-medium", highlight ? "text-[#103928]/70" : "text-[#111B21]/60")}>{label}</p>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className="text-2xl font-bold tabular-nums">{value}</span>
        <span className={cn("text-sm", highlight ? "text-[#103928]/70" : "text-[#111B21]/60")}>{unit}</span>
      </p>
    </div>
  )
}
