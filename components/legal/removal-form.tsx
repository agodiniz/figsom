"use client"

import { useState, type FormEvent } from "react"
import { Spinner } from "@/components/icons/spinner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { parseRemovalRequest, REMOVAL_LIMITS, REMOVAL_REASONS } from "@/lib/removal-request"

const fieldClass = "h-12 rounded-2xl bg-white px-4 text-base"
const areaClass =
  "min-h-28 w-full rounded-2xl border border-input bg-white px-4 py-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"

/** Formulário de /remocao: grava o pedido e avisa quem modera (app/api/remocao/route.ts). */
export function RemovalForm() {
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      links: String(form.get("links") ?? ""),
      reason: String(form.get("reason") ?? ""),
      details: String(form.get("details") ?? ""),
      truthful: form.get("truthful") === "on",
    }
    const checked = parseRemovalRequest(body)
    if ("error" in checked) {
      setError(checked.error)
      return
    }
    setError(null)
    setSending(true)
    try {
      const response = await fetch("/api/remocao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const result = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) setError(result.error ?? "Não deu para mandar agora. Tenta de novo.")
      else setSentTo(checked.request.email)
    } catch {
      setError("Sem conexão. Confere a internet e tenta de novo.")
    } finally {
      setSending(false)
    }
  }

  if (sentTo) {
    return (
      <p role="status" className="rounded-[1.75rem] bg-white p-6 text-center text-sm leading-relaxed text-[#111B21]/70 ring-1 ring-[#111B21]/8">
        Recebemos o seu pedido. A gente revisa e responde em <strong className="break-all text-[#111B21]">{sentTo}</strong>.
      </p>
    )
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="removal-name">Seu nome</Label>
        <Input id="removal-name" name="name" required maxLength={REMOVAL_LIMITS.name} autoComplete="name" className={fieldClass} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="removal-email">E-mail para a resposta</Label>
        <Input
          id="removal-email"
          name="email"
          type="email"
          required
          maxLength={REMOVAL_LIMITS.email}
          autoComplete="email"
          inputMode="email"
          className={fieldClass}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="removal-links">Link ou código das figurinhas</Label>
        <textarea
          id="removal-links"
          name="links"
          required
          maxLength={REMOVAL_LIMITS.links}
          className={areaClass}
          placeholder="Um por linha. Ex.: FIG-… ou o link da figurinha"
        />
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Motivo</legend>
        {REMOVAL_REASONS.map((option) => (
          <label
            key={option.id}
            className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 py-3 text-sm font-medium ring-1 ring-[#111B21]/10 has-[:checked]:ring-2 has-[:checked]:ring-[#25D366]"
          >
            <input type="radio" name="reason" value={option.id} required className="size-4 accent-[#1DAA61]" />
            {option.label}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor="removal-details">O que tem de errado</Label>
        <textarea id="removal-details" name="details" required maxLength={REMOVAL_LIMITS.details} className={areaClass} />
      </div>
      <label className="flex items-start gap-3 text-sm leading-relaxed text-[#111B21]/80">
        <input type="checkbox" name="truthful" required className="mt-1 size-4 accent-[#1DAA61]" />
        Declaro que as informações são verdadeiras e que tenho direito de pedir a remoção (ou represento quem tem).
      </label>
      {error ? (
        <p role="alert" className="rounded-2xl bg-[#FDECEC] px-4 py-3 text-sm text-[#7a1717]">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="h-12 w-full text-base" disabled={sending} aria-busy={sending}>
        {sending ? <Spinner /> : null}
        {sending ? "Mandando…" : "Mandar pedido"}
      </Button>
    </form>
  )
}
