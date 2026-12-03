import Link from "next/link"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ChevronLeftIcon } from "@/components/icons/chevron-left"

/** Voltar para a home, no topo das páginas de app/(internas). */
export function BackHome() {
  return (
    <Link
      href="/"
      className="mt-3 -mb-2 -ml-2 inline-flex h-11 items-center gap-1 rounded-full px-2 text-sm font-semibold text-[#008069] hover:bg-[#008069]/8"
    >
      <AnimatedIcon icon={ChevronLeftIcon} size={16} />
      Voltar ao início
    </Link>
  )
}
