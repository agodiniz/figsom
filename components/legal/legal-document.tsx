import type { ReactNode } from "react"

/** Data da versão em vigor dos Termos, da Política de Privacidade e das Preferências de cookies. */
export const LEGAL_UPDATED_AT = "3 de dezembro de 2026"

export function LegalDocument({
  title,
  intro,
  children,
}: {
  title: string
  intro?: ReactNode
  children: ReactNode
}) {
  return (
    <article className="mx-auto max-w-2xl py-8">
      <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-[#111B21]/60">Última atualização: {LEGAL_UPDATED_AT}</p>
      {intro ? <div className="mt-6 text-base leading-relaxed text-[#111B21]/85">{intro}</div> : null}
      <div className="mt-8 space-y-8 text-sm leading-relaxed text-[#111B21]/85">{children}</div>
    </article>
  )
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-[#111B21]">{title}</h2>
      {children}
    </section>
  )
}

export function LegalList({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5">{children}</ul>
}

