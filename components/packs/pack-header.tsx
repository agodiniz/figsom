"use client"

import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { BookmarkXIcon } from "@/components/icons/bookmark-x"
import { Spinner } from "@/components/icons/spinner"
import { SquarePenIcon } from "@/components/icons/square-pen"
import { toast } from "sonner"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { MAX_PACK_NAME, MAX_STICKERS_PER_PACK } from "@/lib/pack-rules"
import { packChatHref } from "@/lib/whatsapp-bot"

type Props = {
  id: string
  name: string
  count: number
  botReady: boolean
}

/** Nome do pacote, ações (renomear, apagar) e o envio em lote pelo bot do WhatsApp. */
export function PackHeader({ id, name, count, botReady }: Props) {
  const router = useRouter()
  const botDown = useBotDown()
  const botNumber = useBotNumber()
  const whatsappHref = count > 0 ? packChatHref(id, name, botNumber) : null
  const [renameOpen, setRenameOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function call(method: "PATCH" | "DELETE", body?: unknown) {
    const response = await fetch(`/api/packs/${id}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || "Não deu certo agora.")
  }

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = String(new FormData(event.currentTarget).get("name") ?? "").trim()
    if (!next || next === name) return setRenameOpen(false)
    setBusy(true)
    try {
      await call("PATCH", { name: next })
      setRenameOpen(false)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não deu para renomear.")
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await call("DELETE")
      toast.success(`Pacote ${name} apagado.`)
      router.replace("/pacotes")
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não deu para apagar.")
      setBusy(false)
    }
  }

  return (
    <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-3xl font-bold tracking-tight sm:text-4xl">{name}</h1>
        <p className="mt-1 text-[#111B21]/65">
          {count === 1 ? "1 figurinha" : `${count} figurinhas`} de {MAX_STICKERS_PER_PACK}
          {count >= MAX_STICKERS_PER_PACK ? " · pacote cheio" : null}
        </p>
        <span className="mt-2 block h-1.5 max-w-xs overflow-hidden rounded-full bg-[#111B21]/8" aria-hidden="true">
          <span
            className="block h-full rounded-full bg-[#25D366]"
            style={{ width: `${Math.min(100, Math.round((count / MAX_STICKERS_PER_PACK) * 100))}%` }}
          />
        </span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {whatsappHref && !botDown ? (
          <Button asChild className="h-12 px-5 text-base">
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer" data-testid="send-pack">
              <WhatsappIcon className="size-5" />
              Receber o pacote no WhatsApp
            </a>
          </Button>
        ) : null}
        <div className="flex gap-2">
          <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="h-12 flex-1 px-4 sm:flex-none" aria-label="Renomear o pacote">
                <AnimatedIcon icon={SquarePenIcon} size={16} />
                <span className="sm:sr-only">Renomear</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-[2rem] [--dialog-pad:--spacing(6)] sm:max-w-sm">
              <DialogHeader>
                <DialogTitle>Renomear pacote</DialogTitle>
                <DialogDescription className="sr-only">Escolha um novo nome para o pacote.</DialogDescription>
              </DialogHeader>
              <form onSubmit={rename} className="grid gap-3">
                <Input
                  name="name"
                  defaultValue={name}
                  required
                  maxLength={MAX_PACK_NAME}
                  aria-label="Nome do pacote"
                  className="h-12 rounded-full bg-white px-4"
                  autoFocus
                />
                <Button type="submit" className="h-12" disabled={busy}>
                  {busy ? <Spinner /> : null}
                  Salvar
                </Button>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive" className="h-12 flex-1 px-4 sm:flex-none" aria-label="Apagar o pacote">
                <AnimatedIcon icon={BookmarkXIcon} size={16} />
                <span className="sm:sr-only">Apagar</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-[2rem] [--dialog-pad:--spacing(6)] sm:max-w-sm">
              <DialogHeader>
                <DialogTitle>Apagar {name}?</DialogTitle>
                <DialogDescription>As figurinhas continuam no feed. Só o pacote some.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button variant="outline" className="h-12" onClick={() => setDeleteOpen(false)} disabled={busy}>
                  Cancelar
                </Button>
                <Button variant="destructive" className="h-12" onClick={remove} disabled={busy}>
                  {busy ? <Spinner /> : null}
                  Apagar
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {count > 0 && botReady && botDown ? (
        <p className="text-sm text-[#5c3d00] sm:order-last">
          Nosso número do WhatsApp está fora do ar. O envio do pacote volta junto com ele.
        </p>
      ) : null}
      {count > 0 && !botReady ? (
        <p className="text-sm text-[#111B21]/60 sm:order-last">O envio do pacote pelo WhatsApp ainda não está ligado.</p>
      ) : null}
    </div>
  )
}
