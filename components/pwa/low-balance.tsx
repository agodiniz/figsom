"use client"

import { usePathname, useRouter } from "next/navigation"
import { useState, useSyncExternalStore } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { DollarSignIcon } from "@/components/icons/custom"
import { XIcon } from "@/components/icons/x"
import { useBotDown } from "@/hooks/use-bot-down"
import { useOnline } from "@/hooks/use-online"
import { useNeedsPhoneConfirm } from "@/hooks/use-phone-status"
import { authClient } from "@/lib/auth-client"
import { creditsHref } from "@/lib/bot-attribution"
import { findCreditPackage } from "@/lib/credit-packages"
import { readCreditStatus, subscribeCreditStatus, type CreditStatus } from "@/lib/credit-status"
import { formatBRL } from "@/lib/format"
import { requestRecharge } from "@/lib/pending-pix"

const SNOOZE_KEY = "figsom-saldo"
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000

/** Faixa abaixo do topo quando os créditos estão acabando. */
export function LowBalance() {
  const { data } = authClient.useSession()
  const status = useSyncExternalStore(subscribeCreditStatus, readCreditStatus, () => null)
  const pathname = usePathname()
  const online = useOnline()
  const botDown = useBotDown()
  const needsConfirm = useNeedsPhoneConfirm()
  // Com o bot parado, oferecer recarga só frustraria. Sem a conta ativada, a faixa de ativação vem antes.
  if (!online || botDown || needsConfirm || !data || !status || status.userId !== data.user.id) return null
  // Na compra o aviso sobra; no editor e no login, atrapalha.
  if (["/creditos", "/criar", "/entrar", "/cadastro"].includes(pathname)) return null
  return <LowBalanceBar key={status.balance} status={status} />
}

function isSnoozed(balance: number) {
  try {
    const [seen, at] = (localStorage.getItem(SNOOZE_KEY) ?? "").split(":").map(Number)
    return Number.isFinite(at) && balance >= seen && Date.now() - at < SNOOZE_MS
  } catch {
    return false
  }
}

function LowBalanceBar({ status }: { status: CreditStatus }) {
  const router = useRouter()
  const { balance } = status
  const [hidden, setHidden] = useState(() => isSnoozed(balance))
  const pack = findCreditPackage(status.recharge?.packageId)
  if (!pack || hidden) return null

  return (
    <div
      role="status"
      data-testid="low-balance"
      className="flex items-center gap-2 bg-[#E6FFDA] py-2 pr-2 pl-4 text-sm text-[#103928]"
    >
      <p className="min-w-0 flex-1 font-semibold">
        {balance <= 0 ? "Seus créditos acabaram." : balance === 1 ? "Resta 1 crédito." : `Restam ${balance} créditos.`}
      </p>
      <button
        type="button"
        onClick={() => {
          requestRecharge(pack.id)
          router.push(creditsHref("saldo_baixo"))
        }}
        className="inline-flex h-11 shrink-0 touch-manipulation items-center gap-1.5 rounded-full bg-[#25D366] px-4 font-bold text-[#103928] outline-none hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50"
      >
        <AnimatedIcon icon={DollarSignIcon} size={16} />
        Recarregar {formatBRL(pack.amountCents / 100)}
      </button>
      <button
        type="button"
        aria-label="Dispensar aviso de saldo"
        onClick={() => {
          setHidden(true)
          try {
            localStorage.setItem(SNOOZE_KEY, `${balance}:${Date.now()}`)
          } catch {
            // Sem armazenamento, vale até recarregar a página.
          }
        }}
        className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-[#103928]/8"
      >
        <AnimatedIcon icon={XIcon} size={16} />
      </button>
    </div>
  )
}
