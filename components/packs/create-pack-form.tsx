"use client"

import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { LoaderCircle } from "lucide-react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { BookmarkPlusIcon } from "@/components/icons/bookmark-plus"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { MAX_PACK_NAME } from "@/lib/pack-rules"

export function CreatePackForm() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim()
    if (!name) return
    setBusy(true)
    try {
      const response = await fetch("/api/packs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || "Não deu para criar o pacote.")
      router.push(`/pacotes/${body.pack.id}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não deu para criar o pacote.")
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full gap-2 sm:max-w-md">
      <Input
        name="name"
        required
        maxLength={MAX_PACK_NAME}
        placeholder="Nome do novo pacote"
        aria-label="Nome do novo pacote"
        className="h-12 flex-1 rounded-full bg-white px-4"
      />
      <Button type="submit" className="h-12 px-5" disabled={busy}>
        {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : <AnimatedIcon icon={BookmarkPlusIcon} />}
        Criar
      </Button>
    </form>
  )
}
