"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react"
import { Check, LoaderCircle, Plus } from "lucide-react"
import { toast } from "sonner"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { BookmarkPlusIcon } from "@/components/icons/bookmark-plus"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { authClient } from "@/lib/auth-client"
import { MAX_PACK_NAME } from "@/lib/pack-rules"

type PackSummary = { id: string; name: string; count: number }
type PackList = { packs: PackSummary[]; containing: string[] }

function fetchPacks(stickerId: string) {
  return request<PackList>(`/api/packs?figurinha=${encodeURIComponent(stickerId)}`)
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  })
  const body = (await response.json().catch(() => ({}))) as T & { error?: string }
  if (!response.ok) throw new Error(body.error || "Não deu certo agora. Tenta de novo.")
  return body
}

/**
 * Guarda a figurinha em um ou mais pacotes do usuário. Sem login, explica e leva para entrar.
 * `trigger` é o botão que abre o diálogo.
 */
export function SaveToPack({ stickerId, title, trigger }: { stickerId: string; title: string; trigger: ReactNode }) {
  const { data: session } = authClient.useSession()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [packs, setPacks] = useState<PackSummary[] | null>(null)
  const [inside, setInside] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const apply = useCallback((data: PackList) => {
    setLoadError(null)
    setPacks(data.packs)
    setInside(new Set(data.containing))
  }, [])

  const fail = useCallback((error: unknown) => {
    setLoadError(error instanceof Error ? error.message : "Não carregou seus pacotes.")
  }, [])

  const userId = session?.user.id

  // Carrega ao abrir. Também quando a sessão chega com o diálogo já aberto: o Next guarda a tela anterior,
  // então quem volta do login encontra o diálogo do jeito que deixou.
  useEffect(() => {
    if (!open || !userId) return
    let current = true
    fetchPacks(stickerId)
      .then((data) => current && apply(data))
      .catch((error) => current && fail(error))
    return () => {
      current = false
    }
  }, [open, userId, stickerId, apply, fail])

  function load() {
    fetchPacks(stickerId).then(apply, fail)
  }

  function onOpenChange(next: boolean) {
    setOpen(next)
    if (!next) setPacks(null)
  }

  async function toggle(pack: PackSummary) {
    const has = inside.has(pack.id)
    setBusy(pack.id)
    try {
      await request(`/api/packs/${pack.id}/stickers`, {
        method: has ? "DELETE" : "POST",
        body: JSON.stringify({ stickerId }),
      })
      const next = new Set(inside)
      if (has) next.delete(pack.id)
      else next.add(pack.id)
      setInside(next)
      setPacks((list) =>
        list?.map((item) => (item.id === pack.id ? { ...item, count: item.count + (has ? -1 : 1) } : item)) ?? null,
      )
      toast.success(has ? `Saiu de ${pack.name}.` : `Salva em ${pack.name}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não deu certo agora.")
    } finally {
      setBusy(null)
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const name = String(new FormData(form).get("name") ?? "").trim()
    if (!name) return
    setBusy("new")
    try {
      const { pack } = await request<{ pack: PackSummary }>("/api/packs", {
        method: "POST",
        body: JSON.stringify({ name }),
      })
      await request(`/api/packs/${pack.id}/stickers`, { method: "POST", body: JSON.stringify({ stickerId }) })
      setPacks((list) => [{ ...pack, count: 1 }, ...(list ?? [])])
      setInside((set) => new Set(set).add(pack.id))
      form.reset()
      toast.success(`Pacote ${pack.name} criado com a figurinha.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não deu para criar o pacote.")
    } finally {
      setBusy(null)
    }
  }

  const back = encodeURIComponent(pathname === "/" ? `/#figurinha-${stickerId}` : pathname)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="top-auto bottom-0 max-h-[85dvh] max-w-full translate-y-0 gap-5 overflow-y-auto rounded-t-[2rem] rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:top-1/2 sm:bottom-auto sm:max-w-md sm:-translate-y-1/2 sm:rounded-[2rem] sm:p-6">
        <span className="mx-auto -mt-1 block h-1 w-10 rounded-full bg-[#111B21]/15 sm:hidden" aria-hidden="true" />
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="text-lg font-bold">Salvar no pacote</DialogTitle>
          <DialogDescription className="truncate">{title}</DialogDescription>
        </DialogHeader>

        {!session ? (
          <div className="grid gap-4">
            <p className="text-sm leading-relaxed text-[#111B21]/75">
              Entre para montar pacotes com suas figurinhas e receber o pacote inteiro no WhatsApp de uma vez.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button asChild className="h-12">
                <Link href={`/cadastro?volta=${back}`}>Criar conta</Link>
              </Button>
              <Button asChild variant="outline" className="h-12">
                <Link href={`/entrar?volta=${back}`}>Entrar</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4">
            <form onSubmit={create} className="flex gap-2">
              <Input
                name="name"
                required
                maxLength={MAX_PACK_NAME}
                placeholder="Novo pacote"
                aria-label="Nome do novo pacote"
                className="h-12 flex-1 rounded-full bg-white px-4"
              />
              <Button type="submit" className="h-12 px-4" disabled={busy !== null} aria-label="Criar pacote com esta figurinha">
                {busy === "new" ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : <Plus className="size-5" aria-hidden="true" />}
                <span className="hidden sm:inline">Criar</span>
              </Button>
            </form>

            {loadError ? (
              <p role="alert" className="text-sm text-[#7a1717]">
                {loadError}{" "}
                <button type="button" onClick={load} className="font-semibold underline underline-offset-4">
                  Tentar de novo
                </button>
              </p>
            ) : packs === null ? (
              <div className="grid place-items-center py-6 text-[#111B21]/50">
                <LoaderCircle className="size-6 animate-spin" aria-label="Carregando pacotes" />
              </div>
            ) : packs.length === 0 ? (
              <p className="text-sm text-[#111B21]/65">Você ainda não tem pacotes. Dá um nome acima para criar o primeiro.</p>
            ) : (
              <ul className="grid gap-1.5" aria-label="Seus pacotes">
                {packs.map((pack) => {
                  const has = inside.has(pack.id)
                  return (
                    <li key={pack.id}>
                      <button
                        type="button"
                        onClick={() => toggle(pack)}
                        disabled={busy !== null}
                        aria-pressed={has}
                        className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-[#111B21]/5 disabled:opacity-60"
                      >
                        <span
                          className={`grid size-7 shrink-0 place-items-center rounded-full border-2 transition-colors ${
                            has ? "border-[#25D366] bg-[#25D366] text-white" : "border-[#111B21]/25"
                          }`}
                        >
                          {busy === pack.id ? (
                            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                          ) : has ? (
                            <Check className="size-4" aria-hidden="true" />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-semibold">{pack.name}</span>
                        <span className="text-xs text-[#111B21]/55 tabular-nums">{pack.count}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}

            <Link href="/pacotes" className="text-center text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
              Ver meus pacotes
            </Link>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Ícone para a barra de ações do card da galeria. */
export function SaveToPackIcon({ stickerId, title, className }: { stickerId: string; title: string; className: string }) {
  return (
    <SaveToPack
      stickerId={stickerId}
      title={title}
      trigger={
        <button type="button" aria-label={`Salvar ${title} num pacote`} title="Salvar no pacote" className={className}>
          <AnimatedIcon icon={BookmarkPlusIcon} />
        </button>
      }
    />
  )
}
