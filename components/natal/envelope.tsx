import { ENVELOPES, type Envelope } from "@/lib/card-rules"
import { cn } from "@/lib/utils"

/** O envelope desenhado, na cor escolhida, com o "Para …, de …". */
export function EnvelopeArt({ envelope, label, className }: { envelope: Envelope; label?: string; className?: string }) {
  const colors = ENVELOPES.find((item) => item.id === envelope) ?? ENVELOPES[0]!
  return (
    <div
      aria-hidden={label ? undefined : true}
      className={cn("relative aspect-[3/2] w-full overflow-hidden rounded-[1.8rem]", className)}
      style={{ background: colors.paper }}
    >
      <span
        className="absolute inset-x-0 top-0 h-3/5 [clip-path:polygon(0_0,100%_0,50%_100%)]"
        style={{ background: colors.flap }}
      />
      <span
        className="absolute top-[60%] left-1/2 grid aspect-square w-[15%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[#103928]"
        style={{ background: colors.seal }}
      >
        ❄
      </span>
      {label ? <span className="absolute bottom-3 left-4 text-sm font-bold text-[#FCF5EB]">{label}</span> : null}
    </div>
  )
}
