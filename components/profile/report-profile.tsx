"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Spinner } from "@/components/icons/spinner"
import { Button } from "@/components/ui/button"
import { ResponsiveSheet, sheetToast } from "@/components/ui/responsive-sheet"
import { REPORT_REASONS, type ReportReason } from "@/lib/report-reasons"

/** Denunciar perfil (foto, capa, nome ou bio). Abre pelo menu "…" do perfil, então não tem gatilho próprio. */
export function ReportProfile({ handle, open, onOpenChange }: { handle: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [sending, setSending] = useState(false)

  async function send() {
    if (!reason) return
    setSending(true)
    try {
      const response = await fetch(`/api/perfis/${encodeURIComponent(handle)}/denunciar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      })
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        toast.error(body.error ?? "Não deu para mandar agora. Tenta de novo.", sheetToast())
        return
      }
      onOpenChange(false)
      setReason(null)
      toast.success("Denúncia enviada. Obrigado por avisar.")
    } catch {
      toast.error("Sem conexão. Confere a internet e tenta de novo.", sheetToast())
    } finally {
      setSending(false)
    }
  }

  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange} title="Denunciar perfil" description={`@${handle}`}>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm text-[#111B21]/70">O que tem de errado na foto, na capa, no nome ou na bio?</legend>
        {REPORT_REASONS.map((option) => (
          <label
            key={option.id}
            className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white px-4 py-3 text-sm font-medium ring-1 ring-[#111B21]/10 has-[:checked]:ring-2 has-[:checked]:ring-[#25D366]"
          >
            <input
              type="radio"
              name={`report-profile-${handle}`}
              value={option.id}
              checked={reason === option.id}
              onChange={() => setReason(option.id)}
              className="size-4 accent-[#1DAA61]"
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      <Button type="button" className="h-12 w-full text-base" onClick={send} disabled={!reason || sending} aria-busy={sending}>
        {sending ? <Spinner /> : null}
        Mandar denúncia
      </Button>
      <p className="-mt-2 text-center text-xs leading-relaxed text-[#111B21]/55">
        A foto e a capa saem do ar enquanto a gente revisa quando o motivo é grave ou quando várias contas denunciam.
      </p>
    </ResponsiveSheet>
  )
}
