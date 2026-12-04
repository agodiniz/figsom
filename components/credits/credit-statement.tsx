"use client"

import { useState } from "react"
import { Logo } from "@/components/brand/logo"
import { Spinner } from "@/components/icons/spinner"
import { Button } from "@/components/ui/button"
import type { StatementEntry, StatementPage } from "@/lib/credits"
import { formatBRL } from "@/lib/format"
import { mediaPath } from "@/lib/media-url"

const TIME_ZONE = "America/Sao_Paulo"

/**
 * Lista do extrato agrupada por dia. A primeira página vem do servidor; "Carregar mais" busca as anteriores em
 * /api/creditos/extrato e junta no fim. Um dia que começou numa página e continua na outra fica num grupo só.
 */
export function CreditStatement({ initial }: { initial: StatementPage }) {
  const [entries, setEntries] = useState(initial.entries)
  const [next, setNext] = useState(initial.next)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function loadMore() {
    if (!next || loading) return
    setLoading(true)
    setError(null)
    try {
      const response = await fetch(`/api/creditos/extrato?antes=${encodeURIComponent(next)}`, { cache: "no-store" })
      const body = (await response.json().catch(() => null)) as (StatementPage & { error?: string }) | null
      if (!response.ok || !body?.entries) {
        setError(body?.error ?? "Não deu para carregar mais agora. Tenta de novo.")
        return
      }
      // Sem repetir: o mesmo lançamento não entra duas vezes se o toque for duplo.
      setEntries((current) => {
        const seen = new Set(current.map((entry) => entry.id))
        return [...current, ...body.entries.filter((entry) => !seen.has(entry.id))]
      })
      setNext(body.next)
    } catch {
      setError("Sem conexão. Confere a internet e tenta de novo.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5">
      <Days entries={entries} />
      {next ? (
        <div className="grid justify-items-center gap-2">
          <Button type="button" variant="outline" className="h-12 px-6 text-base" disabled={loading} onClick={() => void loadMore()} data-testid="statement-more">
            {loading ? <Spinner /> : null}
            {loading ? "Carregando…" : "Carregar mais"}
          </Button>
          {error ? (
            <p role="alert" className="text-sm text-[#B42318]">
              {error}
            </p>
          ) : null}
        </div>
      ) : entries.length > initial.entries.length ? (
        <p className="text-center text-xs text-[#111B21]/55">Essas são todas as suas movimentações.</p>
      ) : null}
    </div>
  )
}

const dayFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, day: "numeric", month: "long", year: "numeric" })
const keyFormat = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" })
const timeFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" })

function dayLabel(date: Date) {
  const key = keyFormat.format(date)
  const now = new Date()
  if (key === keyFormat.format(now)) return "Hoje"
  if (key === keyFormat.format(new Date(now.getTime() - 86_400_000))) return "Ontem"
  return dayFormat.format(date)
}

function Days({ entries }: { entries: StatementEntry[] }) {
  const days: { key: string; label: string; items: StatementEntry[] }[] = []
  for (const entry of entries) {
    const date = new Date(entry.createdAt)
    const key = keyFormat.format(date)
    const last = days.at(-1)
    if (last?.key === key) last.items.push(entry)
    else days.push({ key, label: dayLabel(date), items: [entry] })
  }
  return (
    <div className="grid grid-cols-1 gap-5">
      {days.map((day) => (
        <section key={day.key} aria-label={day.label}>
          {/* "Hoje" e "Ontem" dependem do relógio: servidor e navegador podem discordar na virada do dia. */}
          <h3 suppressHydrationWarning className="mb-2 px-1 text-sm font-semibold text-[#111B21]/60">
            {day.label}
          </h3>
          <ul className="divide-y divide-[#111B21]/8 overflow-hidden rounded-[1.5rem] bg-white ring-1 ring-[#111B21]/8">
            {day.items.map((entry) => (
              <Row key={entry.id} entry={entry} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function describe(entry: StatementEntry): { title: string; detail: string | null } {
  const price = entry.amountCents !== null ? formatBRL(entry.amountCents / 100) : null
  switch (entry.reason) {
    case "purchase":
      return { title: `Compra de ${entry.delta} créditos`, detail: price ? `Pix de ${price}` : "Pix" }
    case "refund":
      return { title: "Estorno da compra", detail: price ? `Pix de ${price} devolvido` : "Pix devolvido" }
    case "bonus":
      return { title: "Bônus", detail: "Créditos de presente" }
    case "sticker":
      return {
        title: entry.stickerTitle || (entry.stickerId ? "Figurinha do feed" : "Figurinha com som"),
        detail: entry.note ?? "Enviada pelo WhatsApp",
      }
    case "free":
      return {
        title: entry.stickerTitle || (entry.stickerId ? "Figurinha do feed" : "Figurinha com som"),
        detail: entry.note ? `Grátis do dia · ${entry.note}` : "Grátis do dia",
      }
  }
}

function Row({ entry }: { entry: StatementEntry }) {
  const { title, detail } = describe(entry)
  const positive = entry.delta > 0
  const [thumbBroken, setThumbBroken] = useState(false)
  return (
    <li className="flex items-center gap-3 p-3">
      <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#E6FFDA]">
        {entry.thumbnailUrl && !thumbBroken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={mediaPath(entry.thumbnailUrl)}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
            onError={() => setThumbBroken(true)}
          />
        ) : entry.thumbnailUrl || entry.reason === "sticker" || entry.reason === "free" ? (
          <Logo className="size-6" />
        ) : (
          <span className={`text-lg font-bold ${positive ? "text-[#008069]" : "text-[#111B21]/70"}`} aria-hidden="true">
            {positive ? "+" : "−"}
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        <span className="block truncate text-[13px] text-[#111B21]/60">
          {timeFormat.format(new Date(entry.createdAt))}
          {detail ? ` · ${detail}` : ""}
        </span>
      </span>
      {entry.reason === "free" ? (
        <span className="shrink-0 rounded-full bg-[#E6FFDA] px-2.5 py-1 text-xs font-bold text-[#008069]">Grátis</span>
      ) : (
        <span className={`shrink-0 text-base font-bold tabular-nums ${positive ? "text-[#008069]" : "text-[#111B21]"}`}>
          {positive ? `+${entry.delta}` : `−${Math.abs(entry.delta)}`}
        </span>
      )}
    </li>
  )
}
