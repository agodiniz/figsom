import Link from "next/link"

const TABS = [
  { href: "/figurinhas", label: "Minhas figurinhas" },
  { href: "/pacotes", label: "Meus pacotes" },
] as const

/** Abas da área da conta. */
export function AccountTabs({ current }: { current: (typeof TABS)[number]["href"] }) {
  return (
    <nav aria-label="Sua conta" className="mb-6 grid grid-cols-2 gap-1 rounded-full bg-[#111B21]/6 p-1 sm:inline-grid">
      {TABS.map((tab) => {
        const active = tab.href === current
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex h-11 items-center justify-center rounded-full px-4 text-sm font-semibold transition-colors ${
              active ? "bg-white text-[#103928] shadow-sm" : "text-[#111B21]/65 hover:text-[#111B21]"
            }`}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
