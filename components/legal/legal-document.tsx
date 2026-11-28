import type { ReactNode } from "react"

export function LegalDocument({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <article className="mx-auto max-w-2xl py-8">
      <div className="rounded-2xl border-2 border-dashed border-[#c9a227] bg-[#FFD93D]/40 px-4 py-3">
        <p className="text-sm font-bold tracking-wide text-[#111B21]">TEXTO PROVISÓRIO</p>
        <p className="mt-1 text-sm leading-relaxed text-[#111B21]/80">
          Rascunho para o lançamento. Não passou por revisão jurídica. Troque este conteúdo antes de tratá-lo
          como texto oficial.
        </p>
      </div>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">{title}</h1>
      <div className="mt-6 space-y-4 text-sm leading-relaxed text-[#111B21]/85">{children}</div>
    </article>
  )
}
