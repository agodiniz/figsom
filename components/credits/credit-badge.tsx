"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DollarSignIcon } from "@/components/icons/custom"
import { creditsHref } from "@/lib/bot-attribution"
import { authClient } from "@/lib/auth-client"
import { setCreditStatus, type FreeStatus, type Recharge } from "@/lib/credit-status"
import { cn } from "@/lib/utils"

/** Evento que a loja dispara quando um Pix é pago, para o saldo do topo atualizar na hora. */
export const CREDITS_CHANGED = "creditos:mudou"

export function notifyCreditsChanged() {
  window.dispatchEvent(new Event(CREDITS_CHANGED))
}

/** Saldo de créditos no cabeçalho, para quem entrou. Relê ao trocar de página, ao voltar à aba e depois de uma compra. */
export function CreditBadge() {
  const { data } = authClient.useSession()
  const pathname = usePathname()
  const [balance, setBalance] = useState<number | null>(null)
  const [free, setFree] = useState<{ left: number; perDay: number } | null>(null)
  const userId = data?.user.id ?? null

  useEffect(() => {
    if (!userId) return
    let stopped = false
    async function load() {
      try {
        const response = await fetch("/api/creditos", { cache: "no-store" })
        if (!response.ok) return
        const body = (await response.json()) as {
          balance?: number
          free?: FreeStatus | null
          recharge?: Recharge | null
        }
        if (stopped || typeof body.balance !== "number") return
        setBalance(body.balance)
        setFree(body.free ?? null)
        setCreditStatus({
          userId: userId as string,
          balance: body.balance,
          recharge: body.recharge ?? null,
          free: body.free ?? null,
        })
      } catch {
        // Sem rede: fica o último saldo.
      }
    }
    void load()
    const onVisible = () => document.visibilityState === "visible" && void load()
    window.addEventListener(CREDITS_CHANGED, load)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      stopped = true
      window.removeEventListener(CREDITS_CHANGED, load)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [userId, pathname])

  if (!userId) return null
  const active = pathname === "/creditos"
  // Sem crédito, o selo vira a cota grátis do dia ("2 de 3") e leva à carteira.
  if (balance === 0 && free) {
    return (
      <Link
        href="/carteira"
        data-testid="free-badge"
        aria-label={`${free.left} de ${free.perDay} figurinhas grátis hoje. Ver carteira`}
        aria-current={pathname === "/carteira" ? "page" : undefined}
        className="inline-flex h-10 shrink-0 items-center rounded-full border-2 border-[#103928] px-3.5 text-sm font-bold text-[#103928] tabular-nums outline-none transition-colors hover:bg-[#103928]/5 focus-visible:ring-3 focus-visible:ring-[#25D366]/50"
      >
        {free.left} de {free.perDay}
        <span className="ml-1 hidden font-semibold text-[#103928]/70 sm:inline">grátis hoje</span>
      </Link>
    )
  }
  const label = balance === null ? "Créditos" : balance === 1 ? "1 crédito" : `${balance} créditos`

  return (
    <Link
        href={creditsHref("menu")}
      aria-label={`${label}. Comprar créditos`}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#103928] pr-3.5 pl-1.5 text-sm font-bold text-white outline-none transition-colors hover:bg-[#0b2a1d] focus-visible:ring-3 focus-visible:ring-[#25D366]/50",
        active && "ring-2 ring-[#25D366] ring-offset-2 ring-offset-[#FCF5EB]",
      )}
    >
      <span className="grid size-7 place-items-center rounded-full bg-[#25D366] text-[#103928]" aria-hidden="true">
        <AnimatedIcon icon={DollarSignIcon} size={15} />
      </span>
      <span className="tabular-nums">{balance === null ? "…" : balance}</span>
      <span className="hidden font-semibold text-white/75 sm:inline">{balance === 1 ? "crédito" : "créditos"}</span>
    </Link>
  )
}
