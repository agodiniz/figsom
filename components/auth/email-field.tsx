"use client"

import { useId, useState, type KeyboardEvent } from "react"
import { Input } from "@/components/ui/input"
import { emailCompletion, emailSuggestions } from "@/lib/signup-rules"

/**
 * E-mail que completa o provedor: depois do @ aparece o resto em cinza (Tab ou → aceita) e, embaixo,
 * botões com os provedores mais comuns (gmail.com, hotmail.com, outlook.com…) para tocar no celular.
 */
export function EmailField({
  id,
  className,
  invalid,
  describedBy,
  onCheck,
}: {
  id: string
  className: string
  invalid?: boolean
  describedBy?: string
  /** Chamado ao sair do campo e ao escolher uma sugestão, com o e-mail atual. */
  onCheck?: (value: string, final: boolean) => void
}) {
  const [value, setValue] = useState("")
  const [focused, setFocused] = useState(false)
  const listId = useId()
  const completion = focused ? emailCompletion(value) : ""
  const suggestions = focused ? emailSuggestions(value) : []

  function accept(next: string) {
    setValue(next)
    onCheck?.(next, true)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!completion) return
    const input = event.currentTarget
    const atEnd = input.selectionStart === input.value.length && input.selectionEnd === input.value.length
    if (event.key === "Tab" || (event.key === "ArrowRight" && atEnd)) {
      event.preventDefault()
      accept(value.trim() + completion)
    }
  }

  return (
    <div className="grid gap-2">
      <div className="relative">
        <Input
          id={id}
          name="email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          onChange={(event) => {
            const next = event.target.value.replace(/\s/g, "")
            setValue(next)
            onCheck?.(next, false)
          }}
          enterKeyHint="next"
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          // Espera o toque no botão de sugestão antes de esconder.
          onBlur={(event) => {
            const current = event.currentTarget.value
            window.setTimeout(() => setFocused(false), 150)
            onCheck?.(current, true)
          }}
          aria-invalid={invalid || undefined}
          aria-describedby={[suggestions.length ? listId : null, describedBy].filter(Boolean).join(" ") || undefined}
          className={className}
          placeholder="voce@email.com"
        />
        {completion ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center overflow-hidden border border-transparent px-4 text-base whitespace-pre"
          >
            <span className="invisible">{value}</span>
            <span className="text-[#111B21]/35">{completion}</span>
          </span>
        ) : null}
      </div>
      {suggestions.length ? (
        <div id={listId} className="flex flex-wrap gap-1.5" aria-label="Sugestões de e-mail">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => accept(suggestion)}
              className="rounded-full bg-[#E6FFDA] px-3 py-1.5 text-sm font-medium text-[#103928] transition-colors hover:bg-[#d4f8c4]"
            >
              @{suggestion.split("@")[1]}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
