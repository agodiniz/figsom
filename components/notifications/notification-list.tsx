"use client"

import Link from "next/link"
import { useState } from "react"
import { ProfileAvatar } from "@/components/profile/profile-avatar"
import { commentAge } from "@/lib/comments"
import { mediaSrc } from "@/lib/media-url"
import type { AppNotification, NotificationKind } from "@/lib/notifications"

/** Selo no canto da foto: o que aconteceu, numa olhada. */
const KIND_BADGE: Record<NotificationKind, { label: string; className: string; path: string }> = {
  envio: { label: "Enviou", className: "bg-[#25D366] text-[#103928]", path: "M22 2 11 13M22 2l-7 20-4-9-9-4z" },
  seguidor: { label: "Seguiu", className: "bg-[#008069] text-white", path: "M16 21v-2a4 4 0 0 0-8 0v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6" },
  reacao: {
    label: "Reagiu",
    className: "bg-[#E5484D] text-white",
    path: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z",
  },
  comentario: { label: "Comentou", className: "bg-[#3E63DD] text-white", path: "M7.9 20A9 9 0 1 0 4 16.1L2 22Z" },
  resposta: { label: "Respondeu", className: "bg-[#3E63DD] text-white", path: "M7.9 20A9 9 0 1 0 4 16.1L2 22Z" },
}

function text(notification: AppNotification) {
  const title = notification.sticker ? `“${notification.sticker.title}”` : null
  switch (notification.kind) {
    case "envio":
      return <>te enviou {title ?? "uma figurinha"}</>
    case "seguidor":
      return <>começou a te seguir</>
    case "reacao":
      return <>reagiu a {title ?? "sua figurinha"}</>
    case "comentario":
      return <>comentou em {title ?? "sua figurinha"}</>
    case "resposta":
      return <>respondeu seu comentário em {title ?? "uma figurinha"}</>
  }
}

function href(notification: AppNotification) {
  if (notification.kind === "seguidor") return notification.actor.handle ? `/perfil/${notification.actor.handle}` : null
  return notification.sticker ? `/feed/${notification.sticker.id}` : null
}

/** As linhas de /notificacoes: quem, o quê, quando e a figurinha. "Ver mais" busca a próxima página. */
export function NotificationList({
  notifications: initial,
  nextCursor,
}: {
  notifications: AppNotification[]
  nextCursor: string | null
}) {
  const [items, setItems] = useState(initial)
  const [cursor, setCursor] = useState(nextCursor)
  const [loading, setLoading] = useState(false)

  async function more() {
    if (!cursor || loading) return
    setLoading(true)
    try {
      const response = await fetch(`/api/notificacoes?cursor=${encodeURIComponent(cursor)}`, { cache: "no-store" })
      const data = (await response.json()) as { notifications?: AppNotification[]; nextCursor?: string | null }
      if (!response.ok || !data.notifications) throw new Error()
      setItems((current) => [...current, ...data.notifications!])
      setCursor(data.nextCursor ?? null)
    } catch {
      // Fica o botão para tentar de novo.
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <ul className="mt-4 grid divide-y divide-[#111B21]/8" data-testid="notification-list">
        {items.map((notification) => {
          const badge = KIND_BADGE[notification.kind]
          const target = href(notification)
          const body = (
            <>
              <span className="relative shrink-0">
                <ProfileAvatar
                  handle={notification.actor.handle ?? notification.actor.name}
                  url={notification.actor.avatarUrl}
                  className="size-11 text-lg"
                />
                <span
                  aria-label={badge.label}
                  className={`absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full ring-2 ring-[#FCF5EB] ${badge.className}`}
                >
                  <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={badge.path} />
                  </svg>
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-snug">
                  <strong className="font-bold">{notification.actor.name}</strong> {text(notification)}
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[#111B21]/55">
                  {notification.seen ? null : <span aria-label="Nova" className="size-2 rounded-full bg-[#25D366]" />}
                  {commentAge(notification.createdAt)}
                </span>
              </span>
              {notification.sticker ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mediaSrc(notification.sticker.thumbnailUrl)}
                  alt=""
                  loading="lazy"
                  className="size-12 shrink-0 rounded-xl bg-[#111B21] object-cover"
                />
              ) : null}
            </>
          )
          return (
            <li key={notification.id} className={notification.seen ? "" : "-mx-3 rounded-2xl bg-[#D9F7C8]/40 px-3"}>
              {target ? (
                <Link href={target} className="flex items-center gap-3 py-3 outline-none focus-visible:underline">
                  {body}
                </Link>
              ) : (
                <div className="flex items-center gap-3 py-3">{body}</div>
              )}
            </li>
          )
        })}
      </ul>
      {cursor ? (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => void more()}
            disabled={loading}
            className="h-11 rounded-full border border-[#111B21]/15 bg-white px-5 text-sm font-semibold hover:bg-[#111B21]/5 disabled:opacity-60"
          >
            {loading ? "Carregando…" : "Ver mais"}
          </button>
        </div>
      ) : null}
    </>
  )
}
