"use client"

import { memo, type RefObject } from "react"
import { CATEGORIES } from "@/lib/categories"
import { TITLE_MAX_LENGTH, TITLE_REQUIRED_MESSAGE } from "@/lib/sanitize"
import type { Visibility } from "@/lib/visibility"

const VISIBILITY_OPTIONS: { value: Visibility; label: string; hint: string }[] = [
  { value: "publica", label: "Pública", hint: "Aparece no feed e na busca" },
  { value: "privada", label: "Privada", hint: "Fora do feed e da busca" },
]

type Props = {
  coverUrl: string | null
  title: string
  titleReady: boolean
  titleError: boolean
  category: string | null
  categoryError: boolean
  visibility: Visibility
  /** Sem conta: Privada aparece desligada. */
  privateLocked: boolean
  titleRef: RefObject<HTMLInputElement | null>
  categoryRef: RefObject<HTMLFieldSetElement | null>
  onTitle: (value: string) => void
  onCategory: (slug: string) => void
  onVisibility: (value: Visibility) => void
  onChangeCover: () => void
}

/** Passo 2: capa, nome, categoria e quem pode ver. Fica separado da prévia: digitar não renderiza o vídeo. */
export const DetailsStep = memo(function DetailsStep({
  coverUrl,
  title,
  titleReady,
  titleError,
  category,
  categoryError,
  visibility,
  privateLocked,
  titleRef,
  categoryRef,
  onTitle,
  onCategory,
  onVisibility,
  onChangeCover,
}: Props) {
  return (
    <div className="grid gap-6 pb-4">
      <div className="flex items-center gap-3 rounded-[1.25rem] bg-white p-3 ring-1 ring-[#111B21]/10">
        <span className="size-16 shrink-0 overflow-hidden rounded-xl bg-[#111B21]">
          {coverUrl ? (
            // Capa local, gerada no aparelho.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverUrl} alt="Capa da figurinha" className="size-full object-cover" />
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">Capa da figurinha</span>
          <span className="block text-xs leading-snug text-[#111B21]/60">
            Aparece quando ela não está tocando.
          </span>
        </span>
        <button
          type="button"
          onClick={onChangeCover}
          className="h-10 shrink-0 touch-manipulation rounded-full px-3 text-sm font-bold text-[#008069] active:bg-[#008069]/10"
        >
          Trocar
        </button>
      </div>

      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="titulo" className="text-sm font-bold">
            Nome da figurinha
          </label>
          <Badge ready={titleReady} />
        </div>
        <input
          ref={titleRef}
          id="titulo"
          value={title}
          required
          maxLength={TITLE_MAX_LENGTH}
          placeholder="Ex.: risada da tia"
          autoComplete="off"
          autoCapitalize="sentences"
          autoCorrect="on"
          enterKeyHint="done"
          aria-invalid={titleError || undefined}
          aria-describedby={titleError ? "titulo-erro titulo-dica" : "titulo-dica"}
          onChange={(event) => onTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur()
          }}
          className={`h-13 w-full rounded-2xl border-2 bg-white px-4 text-base outline-none transition-colors placeholder:text-[#111B21]/40 focus:border-[#008069] ${
            titleError ? "border-[#E5484D]" : "border-[#111B21]/15"
          }`}
        />
        {titleError ? (
          <p id="titulo-erro" role="alert" className="text-sm font-medium text-[#9B1C1C]">
            {TITLE_REQUIRED_MESSAGE}
          </p>
        ) : null}
        <p id="titulo-dica" className="text-xs leading-relaxed text-[#111B21]/60">
          Escreva o que ela diz ou mostra. É pelo nome que as pessoas acham na busca.
        </p>
      </div>

      <fieldset
        ref={categoryRef}
        className="grid gap-2"
        aria-invalid={categoryError || undefined}
        aria-describedby={categoryError ? "categoria-erro" : undefined}
      >
        <div className="flex items-center justify-between gap-2">
          <legend className="text-sm font-bold">Categoria</legend>
          <Badge ready={Boolean(category)} />
        </div>
        <div className="flex flex-wrap gap-2" data-testid="category-picker">
          {CATEGORIES.map((option) => {
            const selected = category === option.slug
            return (
              <button
                key={option.slug}
                type="button"
                aria-pressed={selected}
                onClick={() => onCategory(option.slug)}
                className={`h-10 touch-manipulation rounded-full px-4 text-sm font-semibold transition-colors ${
                  selected
                    ? "bg-[#25D366] text-[#111B21]"
                    : `bg-white text-[#111B21] ring-1 ${categoryError ? "ring-[#E5484D]" : "ring-[#111B21]/15"}`
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
        {categoryError ? (
          <p id="categoria-erro" role="alert" className="text-sm font-medium text-[#9B1C1C]">
            Escolha uma categoria para a figurinha.
          </p>
        ) : null}
      </fieldset>

      <fieldset className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <legend className="text-sm font-bold">Quem pode ver</legend>
          <span className="text-xs font-semibold text-[#111B21]/55">Já escolhido</span>
        </div>
        <div className="grid grid-cols-2 gap-2" data-testid="visibility-picker">
          {VISIBILITY_OPTIONS.map((option) => {
            const selected = visibility === option.value
            const locked = privateLocked && option.value === "privada"
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                disabled={locked}
                onClick={() => onVisibility(option.value)}
                className={`touch-manipulation rounded-2xl px-3.5 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  selected ? "bg-[#E6FFDA] ring-2 ring-[#25D366]" : "bg-white ring-1 ring-[#111B21]/15"
                }`}
              >
                <span className="block text-sm font-bold">{option.label}</span>
                <span className="mt-0.5 block text-xs leading-snug text-[#111B21]/65">
                  {locked ? "Só para quem tem conta" : option.hint}
                </span>
              </button>
            )
          })}
        </div>
        {privateLocked ? (
          <p className="text-xs leading-relaxed text-[#111B21]/60">
            Com conta, você pode deixar a figurinha privada. A conta é criada quando você recebe no WhatsApp.
          </p>
        ) : null}
        {visibility === "privada" ? (
          <p className="text-xs leading-relaxed text-[#111B21]/60">
            Privada não é secreta: quem tiver o código dela também consegue abrir.
          </p>
        ) : null}
      </fieldset>
    </div>
  )
})

function Badge({ ready }: { ready: boolean }) {
  return ready ? (
    <span className="rounded-full bg-[#E6FFDA] px-2 py-0.5 text-xs font-bold text-[#103928]">Pronto</span>
  ) : (
    <span className="rounded-full bg-[#FFF3C4] px-2 py-0.5 text-xs font-bold text-[#9A5B00]">Obrigatório</span>
  )
}

/** "Falta: nome e categoria", "Falta: nome", "Falta: categoria" ou "Tudo pronto para exportar". */
export function missingLabel(titleReady: boolean, categoryReady: boolean) {
  const missing = [titleReady ? null : "nome", categoryReady ? null : "categoria"].filter(Boolean)
  return missing.length ? `Falta: ${missing.join(" e ")}` : "Tudo pronto para exportar"
}
