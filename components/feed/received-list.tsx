"use client"

import Link from "next/link"
import { useState } from "react"
import { ProfileAvatar } from "@/components/profile/profile-avatar"
import { commentAge } from "@/lib/comments"
import { mediaSrc } from "@/lib/media-url"
import { profilePath } from "@/lib/profiles"
import type { ReceivedShare } from "@/lib/shares-db"

/** As linhas de /recebidas: quem enviou, quando e a figurinha, que abre em tela cheia. "Ver mais" busca a próxima página. */
export function ReceivedList({ shares: initial, nextCursor }: { shares: ReceivedShare[]; nextCursor: string | null }) {
  const [shares, setShares] = useState(initial)
  const [cursor, setCursor] = useState(nextCursor)
  const [loading, setLoading] = useState(false)

  async function more() {
    if (!cursor || loading) return
    setLoading(true)
    try {
      const response = await fetch(`/api/recebidas?cursor=${encodeURIComponent(cursor)}`, { cache: "no-store" })
      const data = (await response.json()) as { shares?: ReceivedShare[]; nextCursor?: string | null }
      if (!response.ok || !data.shares) throw new Error()
      setShares((current) => [...current, ...data.shares!])
      setCursor(data.nextCursor ?? null)
    } catch {
      // Fica o botão para tentar de novo.
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <ul className="mt-4 grid divide-y divide-[#111B21]/8" data-testid="received-list">
        {shares.map((share) => (
          <li key={`${share.sender.handle}:${share.stickerId}:${share.sentAt}`} className="flex items-center gap-3 py-3">
            <Link href={profilePath(share.sender.handle)} className="shrink-0" aria-label={`Perfil de ${share.sender.name}`}>
              <ProfileAvatar handle={share.sender.handle} url={share.sender.avatarUrl} className="size-11 text-lg" />
            </Link>
            <Link href={`/feed/${share.stickerId}`} className="flex min-w-0 flex-1 items-center gap-3 outline-none focus-visible:underline">
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-snug">
                  <strong className="font-bold">{share.sender.name}</strong> te enviou{" "}
                  <span className="font-semibold">{share.title}</span>
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[#111B21]/55">
                  {share.seen ? null : <span aria-label="Nova" className="size-2 rounded-full bg-[#25D366]" />}
                  {commentAge(share.sentAt)}
                </span>
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaSrc(share.thumbnailUrl)} alt="" loading="lazy" className="size-14 shrink-0 rounded-2xl bg-[#111B21] object-cover" />
            </Link>
          </li>
        ))}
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
