import Link from "next/link"
import { CATEGORIES } from "@/lib/categories"
import { categoryPath } from "@/lib/seo"

/** Links para as páginas de categoria: navegação para quem lê e caminho para o Google achar as figurinhas. */
export function CategoryLinks({ current, tone = "light" }: { current?: string; tone?: "light" | "dark" }) {
  const dark = tone === "dark"
  return (
    <ul className="flex flex-wrap gap-2">
      {CATEGORIES.map((category) => {
        const active = category.slug === current
        return (
          <li key={category.slug}>
            <Link
              href={categoryPath(category.slug)}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-medium transition-colors ${
                active
                  ? "border-[#25D366]/50 bg-[#E6FFDA] text-[#103928]"
                  : dark
                    ? "border-white/20 text-white hover:border-[#25D366]/60"
                    : "border-[#111B21]/15 bg-white text-[#111B21] hover:border-[#008069]/50"
              }`}
            >
              {category.label}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
