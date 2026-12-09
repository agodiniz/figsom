"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { useFeedSpot } from "@/components/feed/feed-spot"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { LinkIcon } from "@/components/icons/link"
import { SendIcon } from "@/components/icons/send"
import { Spinner } from "@/components/icons/spinner"
import { ProfileAvatar } from "@/components/profile/profile-avatar"
import { ResponsiveSheet } from "@/components/ui/responsive-sheet"
import { feedRequestContext, trackFeed } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import { shareSticker } from "@/lib/share-sticker"
import type { Sticker } from "@/lib/types"

type Friend = { handle: string; name: string; avatarUrl: string | null }

/** Igual a MAX_RECIPIENTS de lib/shares-db.ts. */
const MAX_RECIPIENTS = 10

/**
 * O avião de papel da figurinha, como o do Instagram: abre a folha com os amigos (quem se segue mutuamente com a
 * conta) para escolher e enviar, e o "Compartilhar link" embaixo. Quem recebe vê em /recebidas. Sem conta, só o link.
 */
export function SendToFriendsButton({
  sticker,
  poster,
  className,
  bubbleClassName,
  iconSize,
  caption,
  aboveWatch = false,
}: {
  sticker: Sticker
  poster: string
  className: string
  bubbleClassName: string
  iconSize: number
  /** Legenda embaixo do ícone (modo Assistir e prévia); a barra do cartão não tem. */
  caption: ReactNode
  aboveWatch?: boolean
}) {
  const [open, setOpen] = useState(false)
  const spot = useFeedSpot()
  const title = sticker.title || "Figurinha"
  const changeOpen = (next: boolean) => {
    if (next) trackFeed("feed_compartilhamento_aberto", sticker, spot)
    setOpen(next)
  }
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={changeOpen}
      aboveWatch={aboveWatch}
      title="Enviar"
      description={title}
      media={
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" className="size-12 shrink-0 rounded-2xl bg-[#111B21] object-cover" />
      }
      trigger={
        <button type="button" data-testid="share-sticker" aria-label={`Enviar ${title}`} className={className}>
          <span className={bubbleClassName}>
            <AnimatedIcon icon={SendIcon} size={iconSize} />
          </span>
          {caption}
        </button>
      }
    >
      {open ? <SendPanel sticker={sticker} title={title} onDone={() => setOpen(false)} /> : null}
    </ResponsiveSheet>
  )
}

function SendPanel({ sticker, title, onDone }: { sticker: Sticker; title: string; onDone: () => void }) {
  const { data: session, isPending } = authClient.useSession()
  const spot = useFeedSpot()
  const shareLink = () => {
    void shareSticker(sticker.id, title, (canal) => trackFeed("feed_figurinha_compartilhada", sticker, spot, { canal }))
  }
  const linkRow = (
    <button
      type="button"
      onClick={shareLink}
      data-testid="share-link"
      className="flex h-12 w-full items-center gap-3 rounded-2xl px-3 text-sm font-semibold outline-none hover:bg-[#111B21]/5 focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
    >
      <span className="grid size-9 place-items-center rounded-full bg-[#111B21]/6">
        <AnimatedIcon icon={LinkIcon} size={18} />
      </span>
      Compartilhar link
    </button>
  )
  if (isPending) return <div className="grid h-40 place-items-center"><Spinner size={24} label="Carregando" /></div>
  if (!session) {
    return (
      <div className="grid gap-4">
        <p className="text-sm text-[#111B21]/70">
          Entre na sua conta para enviar figurinhas para os amigos. Elas chegam em Recebidas, no app.
        </p>
        <Link
          href={`/entrar?volta=${encodeURIComponent(`/feed/${sticker.id}`)}`}
          className="inline-flex h-11 items-center justify-center rounded-full bg-[#25D366] px-5 text-sm font-semibold text-[#111B21] hover:bg-[#1ebe5d]"
        >
          Entrar
        </Link>
        {linkRow}
      </div>
    )
  }
  return <FriendsPicker sticker={sticker} onDone={onDone} linkRow={linkRow} />
}

function FriendsPicker({ sticker, onDone, linkRow }: { sticker: Sticker; onDone: () => void; linkRow: ReactNode }) {
  const spot = useFeedSpot()
  const [query, setQuery] = useState("")
  const [friends, setFriends] = useState<Friend[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [chosen, setChosen] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  const request = useRef(0)

  const load = useCallback(async (search: string) => {
    const id = ++request.current
    try {
      const response = await fetch(`/api/amigos${search ? `?q=${encodeURIComponent(search)}` : ""}`, { cache: "no-store" })
      const data = (await response.json().catch(() => ({}))) as { friends?: Friend[] }
      if (id !== request.current) return
      if (!response.ok || !data.friends) throw new Error()
      setFriends(data.friends)
      setFailed(false)
    } catch {
      if (id === request.current) setFailed(true)
    }
  }, [])

  // Busca enquanto digita, com uma pausa curta.
  useEffect(() => {
    const timer = window.setTimeout(() => void load(query.trim()), query ? 250 : 0)
    return () => window.clearTimeout(timer)
  }, [query, load])

  function toggle(handle: string) {
    setChosen((current) => {
      if (current.includes(handle)) return current.filter((item) => item !== handle)
      if (current.length >= MAX_RECIPIENTS) {
        toast.error(`Dá para enviar para até ${MAX_RECIPIENTS} pessoas por vez.`)
        return current
      }
      return [...current, handle]
    })
  }

  async function send() {
    if (chosen.length === 0 || sending) return
    setSending(true)
    try {
      const response = await fetch(`/api/stickers/${encodeURIComponent(sticker.id)}/enviar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apelidos: chosen, contexto: feedRequestContext(spot) }),
      })
      const data = (await response.json().catch(() => ({}))) as { sent?: number; error?: string }
      if (!response.ok || !data.sent) throw new Error(data.error || "Não deu para enviar agora.")
      toast.success(data.sent === 1 ? "Figurinha enviada." : `Figurinha enviada para ${data.sent} amigos.`)
      onDone()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não deu para enviar agora.")
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="grid gap-4">
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Buscar amigos"
        aria-label="Buscar amigos"
        enterKeyHint="search"
        className="h-11 w-full rounded-full bg-[#111B21]/6 px-4 text-[16px] outline-none placeholder:text-[#111B21]/45 focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
      />
      {failed ? (
        <p className="py-6 text-center text-sm text-[#111B21]/60">Não deu para carregar seus amigos.</p>
      ) : friends === null ? (
        <div className="grid h-32 place-items-center">
          <Spinner size={24} label="Carregando amigos" />
        </div>
      ) : friends.length === 0 ? (
        <p className="py-6 text-center text-sm leading-relaxed text-[#111B21]/60" data-testid="friends-empty">
          {query.trim()
            ? "Ninguém com esse nome entre seus amigos."
            : "Seus amigos aparecem aqui: quem você segue e te segue de volta."}
        </p>
      ) : (
        <ul className="grid max-h-[40dvh] grid-cols-4 gap-x-2 gap-y-4 overflow-y-auto py-1" data-testid="friends-list">
          {friends.map((friend) => {
            const selected = chosen.includes(friend.handle)
            return (
              <li key={friend.handle}>
                <button
                  type="button"
                  onClick={() => toggle(friend.handle)}
                  aria-pressed={selected}
                  aria-label={`${selected ? "Tirar" : "Escolher"} ${friend.name} (@${friend.handle})`}
                  className="grid w-full justify-items-center gap-1.5 rounded-2xl py-1 outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
                >
                  <span className="relative">
                    <ProfileAvatar
                      handle={friend.handle}
                      url={friend.avatarUrl}
                      className={`size-14 text-xl transition-shadow ${selected ? "ring-3 ring-[#25D366] ring-offset-2" : ""}`}
                    />
                    {selected ? (
                      <span
                        aria-hidden="true"
                        className="absolute -right-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full bg-[#25D366] text-[#103928] ring-2 ring-white"
                      >
                        <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      </span>
                    ) : null}
                  </span>
                  <span className="w-full truncate text-center text-xs font-semibold">{friend.name}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {chosen.length > 0 ? (
        <button
          type="button"
          onClick={() => void send()}
          disabled={sending}
          data-testid="send-to-friends"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 text-sm font-bold text-[#111B21] outline-none hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/40 disabled:opacity-70"
        >
          {sending ? <Spinner size={18} /> : null}
          {chosen.length === 1 ? "Enviar" : `Enviar para ${chosen.length}`}
        </button>
      ) : (
        linkRow
      )}
    </div>
  )
}
