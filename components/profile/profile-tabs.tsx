import Link from "next/link"
import { formatCount } from "@/lib/format"
import { profilePath } from "@/lib/profiles"

/** Abas embaixo do topo do perfil, como as do X. */
export function ProfileTabs({ handle, active, count }: { handle: string; active: "figurinhas" | "populares"; count: number }) {
  const tab = (key: "figurinhas" | "populares", href: string, label: string) => (
    <Link
      href={href}
      scroll={false}
      aria-current={active === key ? "page" : undefined}
      className={`relative flex h-12 flex-1 items-center justify-center text-[15px] font-semibold outline-none hover:bg-[#111B21]/5 focus-visible:bg-[#111B21]/5 ${
        active === key ? "text-[#111B21]" : "text-[#111B21]/55"
      }`}
    >
      {label}
      {active === key ? <span aria-hidden="true" className="absolute bottom-0 h-1 w-14 rounded-full bg-[#25D366]" /> : null}
    </Link>
  )
  return (
    <nav aria-label="Abas do perfil" className="-mx-4 mt-4 flex border-b border-[#111B21]/10 sm:mx-0">
      {tab("figurinhas", profilePath(handle), count > 0 ? `Figurinhas · ${formatCount(count)}` : "Figurinhas")}
      {tab("populares", `${profilePath(handle)}?aba=populares`, "Populares")}
    </nav>
  )
}
