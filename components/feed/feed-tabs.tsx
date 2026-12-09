import Link from "next/link"

/** "Explorar" (o feed misturado) e "Seguindo" (só de quem a conta segue, das mais novas). Fica na URL: ?aba=seguindo. */
export function FeedTabs({ active }: { active: "explorar" | "seguindo" }) {
  const tab = (key: "explorar" | "seguindo", href: string, label: string) => (
    <Link
      href={href}
      scroll={false}
      aria-current={active === key ? "page" : undefined}
      data-testid={`feed-tab-${key}`}
      className={`inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-4 focus-visible:ring-[#25D366]/40 ${
        active === key ? "bg-[#111B21] text-white" : "text-[#111B21]/70 hover:bg-[#111B21]/5"
      }`}
    >
      {label}
    </Link>
  )
  return (
    <nav aria-label="Abas do feed" className="mb-1 flex gap-1">
      {tab("explorar", "/feed", "Explorar")}
      {tab("seguindo", "/feed?aba=seguindo", "Seguindo")}
    </nav>
  )
}
