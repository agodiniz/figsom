import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { Logo } from "@/components/brand/logo"
import { CreditWallet } from "@/components/credits/credit-wallet"
import { getCurrentUser } from "@/lib/auth"
import { creditBalance, creditStatement, freeToday, STATEMENT_PAGE_SIZE, type StatementEntry } from "@/lib/credits"
import { formatBRL } from "@/lib/format"
import { mediaPath } from "@/lib/media-url"
import { WhatsappConfirm } from "@/components/account/whatsapp-confirm"
import { phoneStatus } from "@/lib/phone-confirmation"
import { displayPhone } from "@/lib/phone-code"
import { botNumber } from "@/lib/whatsapp-bot"

// Página privada: lê a sessão e os lançamentos na hora do pedido.
export const instant = false

export const metadata: Metadata = {
  title: "Carteira · Figurinhas com áudio",
  robots: { index: false },
}

const TIME_ZONE = "America/Sao_Paulo"

export default function CarteiraPage() {
  return (
    <div className="mx-auto max-w-xl py-6">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Carteira</h1>
      <p className="mt-2 text-[#111B21]/70">Seu saldo e o extrato: quando seus créditos entraram, em quais figurinhas foram usados e as grátis do dia.</p>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-[2rem] bg-[#111B21]/8" />}>
        <Statement />
      </Suspense>
    </div>
  )
}

async function Statement() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Fcarteira")
  const [balance, entries, free, phone] = await Promise.all([
    creditBalance(user.id).catch(() => null),
    creditStatement(user.id).catch(() => null),
    freeToday(user.id).catch(() => null),
    phoneStatus(user.id).catch(() => null),
  ])

  const confirm = phone ? (
    <WhatsappConfirm initial={{ phone: displayPhone(phone.phone), verified: phone.verified }} botConfigured={botNumber() !== null} />
  ) : null

  return (
    <div className="mt-6 grid grid-cols-1 gap-5">
      {/* Sem confirmação, o aviso vem antes do saldo: o bot manda para cá quem ainda não confirmou. */}
      {confirm && !phone?.verified ? confirm : null}
      <CreditWallet balance={balance} free={free} buy statement={false} />
      {confirm && phone?.verified ? confirm : null}

      <h2 className="mt-2 text-xl font-bold tracking-tight">Extrato</h2>

      {entries === null ? (
        <p role="alert" className="rounded-2xl bg-[#FCF5EB] p-4 text-sm">
          Não deu para carregar o extrato agora. Atualize a página.
        </p>
      ) : entries.length === 0 ? (
        <p className="rounded-[1.75rem] bg-white p-6 text-center text-sm text-[#111B21]/65 ring-1 ring-[#111B21]/8">
          Nenhuma movimentação ainda. Quando você comprar créditos ou usar no WhatsApp, aparece aqui.
        </p>
      ) : (
        <>
          <Summary entries={entries} />
          <Days entries={entries} />
          {entries.length >= STATEMENT_PAGE_SIZE ? (
            <p className="text-center text-xs text-[#111B21]/55">Mostrando as {STATEMENT_PAGE_SIZE} movimentações mais recentes.</p>
          ) : null}
        </>
      )}

      <p className="text-center text-xs leading-relaxed text-[#111B21]/55">
        As grátis do dia não gastam crédito. Aparecem aqui as pedidas pelo WhatsApp confirmado na sua conta.
      </p>
    </div>
  )
}

function Summary({ entries }: { entries: StatementEntry[] }) {
  const added = entries.filter((entry) => entry.delta > 0).reduce((sum, entry) => sum + entry.delta, 0)
  const used = entries.filter((entry) => entry.reason === "sticker").reduce((sum, entry) => sum - entry.delta, 0)
  const free = entries.filter((entry) => entry.reason === "free").length
  return (
    <dl className="grid grid-cols-3 gap-3">
      <div className="rounded-2xl bg-white p-4 ring-1 ring-[#111B21]/8">
        <dt className="text-xs font-medium text-[#111B21]/60">Entraram</dt>
        <dd className="mt-1 text-2xl font-bold text-[#008069] tabular-nums">+{added}</dd>
      </div>
      <div className="rounded-2xl bg-white p-4 ring-1 ring-[#111B21]/8">
        <dt className="text-xs font-medium text-[#111B21]/60">Usados</dt>
        <dd className="mt-1 text-2xl font-bold tabular-nums">−{used}</dd>
      </div>
      <div className="rounded-2xl bg-white p-4 ring-1 ring-[#111B21]/8">
        <dt className="text-xs font-medium text-[#111B21]/60">Grátis</dt>
        <dd className="mt-1 text-2xl font-bold tabular-nums">{free}</dd>
      </div>
    </dl>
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
          <h3 className="mb-2 px-1 text-sm font-semibold text-[#111B21]/60">{day.label}</h3>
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
  return (
    <li className="flex items-center gap-3 p-3">
      <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#E6FFDA]">
        {entry.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaPath(entry.thumbnailUrl)} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
        ) : entry.reason === "sticker" || entry.reason === "free" ? (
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
