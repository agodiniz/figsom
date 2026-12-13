import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CalendarXIcon, InfinityIcon, StickerIcon, ZapIcon } from "@/components/icons/custom"
import { cn } from "@/lib/utils"

/** O que o plano dá, com os limites que valem agora (lib/app-config.ts). */
export function planPerks({ envios, links }: { envios: number; links: number }) {
  return [
    { icon: InfinityIcon, title: `${envios} envios por dia`, text: `Figurinhas no WhatsApp e ${links} por link, por dia.` },
    { icon: StickerIcon, title: "Pacotes liberados", text: "Receba pacotes inteiros pelo nosso número." },
    { icon: ZapIcon, title: "Fila na frente", text: "Seu pedido é atendido primeiro. E o site sem anúncios." },
    { icon: CalendarXIcon, title: "Sem renovação automática", text: "Paga no Pix, uma vez. Só renova se você quiser." },
  ]
}

export function PlanPerks({ envios, links, tone = "light" }: { envios: number; links: number; tone?: "light" | "dark" }) {
  const dark = tone === "dark"
  return (
    <ul className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
      {planPerks({ envios, links }).map((perk) => (
        <li
          key={perk.title}
          className={cn(
            "grid content-start justify-items-center gap-1.5 rounded-2xl p-3",
            dark ? "bg-white/8 ring-1 ring-white/10" : "bg-white/60 ring-1 ring-[#111B21]/6",
          )}
        >
          <span
            className={cn(
              "grid size-9 place-items-center rounded-full",
              dark ? "bg-[#25D366] text-[#103928]" : "bg-[#E6FFDA] text-[#008069]",
            )}
            aria-hidden="true"
          >
            <AnimatedIcon icon={perk.icon} size={18} />
          </span>
          <span className="text-sm leading-tight font-semibold">{perk.title}</span>
          <span className={cn("text-xs", dark ? "text-white/65" : "text-[#111B21]/60")}>{perk.text}</span>
        </li>
      ))}
    </ul>
  )
}
