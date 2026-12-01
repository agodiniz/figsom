"use client"

import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CoffeeIcon } from "@/components/icons/coffee"
import { DonationDialog } from "@/components/donate/donation-dialog"

/** Convite no fim da exportação: o momento em que a pessoa acabou de ganhar a figurinha. */
export function CoffeeNudge() {
  return (
    <div data-testid="coffee-nudge" className="mt-2 flex items-center gap-4 rounded-3xl bg-[#E6FFDA] p-4">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-2xl" aria-hidden="true">
        ☕
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-[#103928]">Essa saiu de graça 🎉</p>
        <p className="text-sm leading-snug text-[#103928]/80">Se o grupo riu, paga um café. É o que mantém o bot no ar.</p>
      </div>
      <DonationDialog>
        <button
          type="button"
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#103928] px-4 text-sm font-semibold text-white"
        >
          <AnimatedIcon icon={CoffeeIcon} size={16} />
          <span>R$ 5</span>
        </button>
      </DonationDialog>
    </div>
  )
}
