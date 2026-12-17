"use client"

import { ChevronLeft } from "lucide-react"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { CardCheckout } from "@/components/natal/card-checkout"
import { CardView } from "@/components/natal/card-view"
import { EnvelopeArt } from "@/components/natal/envelope"
import { StickerPicker, type Picked } from "@/components/natal/sticker-picker"
import { track } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import {
  cardPath,
  cardShareText,
  ENVELOPES,
  MAX_STICKERS,
  MESSAGE_MAX,
  MIN_STICKERS,
  NAME_MAX,
  publishProblem,
  SUGGESTIONS,
  TIERS,
  type CardTier,
  type Envelope,
} from "@/lib/card-rules"

type Draft = {
  id: string | null
  recipient: string
  sender: string
  message: string
  envelope: Envelope
  stickers: Picked[]
  /** Criadas neste cartão, mesmo as tiradas dele. */
  created?: Picked[]
}

type Server = Draft & { id: string; code: string; tier: CardTier | null; paid: boolean; published: boolean }

const EMPTY: Draft = { id: null, recipient: "", sender: "", message: "", envelope: "vermelho", stickers: [] }
/** Rascunho no aparelho: sobrevive ao login, que tira a pessoa da página. */
const STORAGE = "figsom-cartao"
const STEPS = ["Escreva a mensagem", "Escolha o envelope", "Escolha as figurinhas", "Veja como fica"]
const PRIMARY = "h-14 w-full rounded-full bg-[#25D366] text-base font-extrabold text-[#111B21] disabled:bg-[#111B21]/10 disabled:text-[#111B21]/45"
const FIELD = "w-full rounded-[1.8rem] bg-white p-4 text-base font-bold ring-1 ring-[#111B21]/10 outline-none focus:ring-4 focus:ring-[#25D366]"

export function CardBuilder({ prices, botNumber }: { prices: Record<CardTier, number>; botNumber: string | null }) {
  const { data: session, isPending } = authClient.useSession()
  const userId = session?.user.id ?? null
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [card, setCard] = useState<{ tier: CardTier | null; paid: boolean }>({ tier: null, paid: false })
  const [step, setStep] = useState(0)
  const [checkout, setCheckout] = useState(false)
  const [preview, setPreview] = useState(false)
  const [code, setCode] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const latest = useRef(draft)
  useEffect(() => {
    latest.current = draft
  }, [draft])

  const apply = useCallback((server: Server) => {
    setCard({ tier: server.tier, paid: server.paid })
    setDraft((current) => ({ ...current, id: server.id, stickers: server.stickers }))
  }, [])

  /** Salva na conta. Devolve o cartão, ou null sem conta ou sem rede. */
  const save = useCallback(
    async (next: Draft = latest.current): Promise<Server | null> => {
      if (!userId) return null
      const response = await fetch("/api/cartao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...next,
          id: next.id ?? undefined,
          stickers: next.stickers.map((s) => s.id),
          claims: next.stickers.filter((s) => s.claim).map(({ id, claim }) => ({ id, claim })),
        }),
      }).catch(() => null)
      const data = (await response?.json().catch(() => null)) as { card?: Server } | null
      if (!data?.card) return null
      latest.current = { ...latest.current, id: data.card.id }
      apply(data.card)
      return data.card
    },
    [apply, userId],
  )

  useEffect(() => {
    track("cartao_iniciado")
  }, [])

  // Abre o rascunho: o do aparelho, ou o que ficou na conta.
  useEffect(() => {
    if (isPending) return
    let stale = false
    async function load() {
      let local: Draft | null = null
      try {
        local = JSON.parse(window.localStorage.getItem(STORAGE) ?? "null") as Draft | null
      } catch {
        local = null
      }
      let remote: Server | null = null
      if (userId) {
        const response = await fetch("/api/cartao").catch(() => null)
        remote = ((await response?.json().catch(() => null)) as { card?: Server } | null)?.card ?? null
      }
      if (stale) return
      // O cartão pago manda; senão vale o que está no aparelho.
      const next: Draft = remote && (remote.paid || !local) ? remote : { ...EMPTY, ...local, id: remote?.id ?? null }
      setDraft(next)
      latest.current = next
      if (remote) setCard({ tier: remote.tier, paid: remote.paid })
      // Quem volta com o cartão completo (depois de entrar na conta, por exemplo) cai direto na conferência.
      if (!publishProblem({ ...next, count: next.stickers.length }, "presente")) setStep(3)
      setReady(true)
    }
    void load()
    return () => {
      stale = true
    }
  }, [isPending, userId])

  useEffect(() => {
    if (ready && !code) window.localStorage.setItem(STORAGE, JSON.stringify(draft))
  }, [draft, ready, code])

  const tier = card.tier
  const max = tier ? TIERS[tier].max : MAX_STICKERS
  const update = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }))

  function toggle(sticker: Picked) {
    const has = draft.stickers.some((item) => item.id === sticker.id)
    const stickers = has ? draft.stickers.filter((item) => item.id !== sticker.id) : [...draft.stickers, sticker]
    update({ stickers })
    // Com o cartão na conta, guarda na hora: a figurinha criada depois entra no fim da lista do servidor.
    if (draft.id) void save({ ...draft, stickers })
  }

  async function unlock() {
    if (!userId) return
    setBusy(true)
    const saved = await save()
    setBusy(false)
    if (saved) setCheckout(true)
    else toast.error("Não deu para salvar o cartão. Tenta de novo.")
  }

  const onPaid = useCallback(() => {
    setCheckout(false)
    const id = latest.current.id
    void fetch(`/api/cartao?id=${id}`)
      .then((response) => response.json())
      .then((data: { card?: Server }) => data.card && apply(data.card))
  }, [apply])

  const onCreated = useCallback(
    (sticker: Picked) => {
      const current = latest.current
      if (current.stickers.some((item) => item.id === sticker.id)) return
      const next = { ...current, stickers: [...current.stickers, sticker], created: [sticker, ...(current.created ?? [])] }
      latest.current = next
      setDraft(next)
      if (next.id) void save(next)
    },
    [save],
  )

  async function publish() {
    setBusy(true)
    try {
      const saved = await save()
      if (!saved) throw new Error("save")
      const response = await fetch("/api/cartao/publicar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: saved.id }),
      })
      const data = (await response.json()) as { card?: Server; error?: string }
      if (!data.card) {
        toast.error(data.error ?? "Não deu para gerar o link.")
        return
      }
      window.localStorage.removeItem(STORAGE)
      setCode(data.card.code)
    } catch {
      toast.error("Não deu para gerar o link. Tenta de novo.")
    } finally {
      setBusy(false)
    }
  }

  if (!ready) return <div className="mt-6 h-96 animate-pulse rounded-[2rem] bg-[#111B21]/8" />

  if (code) return <Share code={code} />

  const login = (
    <div className="grid gap-3 rounded-[1.75rem] bg-white p-5 text-center">
      <p className="text-lg font-extrabold">Entre para publicar seu cartão</p>
      <p className="text-sm text-[#111B21]/65">Nada do que você montou se perde.</p>
      <Link href="/entrar?volta=%2Fnatal%2Fmontar" className={`${PRIMARY} grid place-items-center`}>
        Entrar ou criar conta
      </Link>
    </div>
  )

  if (checkout && draft.id) {
    return (
      <div className="grid gap-4">
        <Header title="Escolha o seu cartão" onBack={() => setCheckout(false)} />
        <CardCheckout
          cardId={draft.id}
          prices={prices}
          count={draft.stickers.length}
          envelope={draft.envelope}
          onPaid={onPaid}
        />
      </div>
    )
  }

  const count = draft.stickers.length
  const problem = publishProblem({ ...draft, count }, tier ?? "presente")
  const blocked =
    step === 0
      ? !draft.recipient.trim() || !draft.sender.trim() || !draft.message.trim()
      : step === 2
        ? count < MIN_STICKERS || count > max
        : false

  return (
    <div className="grid gap-4">
      <Header title={STEPS[step]!} step={step} onBack={step > 0 ? () => setStep(step - 1) : undefined} />

      {step === 0 ? (
        <div className="grid gap-3">
          <label className="grid gap-1 text-sm font-bold">
            Para quem é?
            <input className={FIELD} maxLength={NAME_MAX} value={draft.recipient} onChange={(e) => update({ recipient: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm font-bold">
            De quem?
            <input className={FIELD} maxLength={NAME_MAX} value={draft.sender} onChange={(e) => update({ sender: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm font-bold">
            Dedicatória
            <textarea className={FIELD} rows={5} maxLength={MESSAGE_MAX} value={draft.message} onChange={(e) => update({ message: e.target.value })} />
          </label>
          <p className="text-right text-xs text-[#111B21]/55">
            {draft.message.length} de {MESSAGE_MAX} caracteres
          </p>
          {SUGGESTIONS.map((text) => (
            <button key={text} type="button" onClick={() => update({ message: text })} className="rounded-[1.8rem] bg-[#E6FFDA] p-4 text-left text-sm font-semibold">
              + {text}
            </button>
          ))}
        </div>
      ) : null}

      {step === 1 ? (
        <ul className="grid gap-3">
          {ENVELOPES.map((envelope) => (
            <li key={envelope.id}>
              <button
                type="button"
                aria-pressed={draft.envelope === envelope.id}
                disabled={tier ? !TIERS[tier].envelopes.includes(envelope.id) : false}
                onClick={() => update({ envelope: envelope.id })}
                className={`flex w-full items-center gap-4 rounded-3xl bg-white p-4 text-left disabled:opacity-40 ${
                  draft.envelope === envelope.id ? "shadow-[0_0_5px_#25D366] ring-1 ring-[#25D366]/60" : "ring-1 ring-[#111B21]/10"
                }`}
              >
                <EnvelopeArt envelope={envelope.id} className="w-32 shrink-0" />
                <span>
                  <span className="block font-extrabold">{envelope.label}</span>
                  <span className="text-sm text-[#111B21]/65">{envelope.hint}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {step === 2 ? (
        <StickerPicker cardId={draft.id} max={max} picked={draft.stickers} mine={draft.created ?? []} onToggle={toggle} onCreated={onCreated} />
      ) : null}

      {step === 3 ? (
        preview ? (
          <div className="fixed inset-0 z-[70] overflow-y-auto bg-[#103928]">
            <button type="button" onClick={() => setPreview(false)} className="fixed top-2 right-3 z-20 h-9 rounded-full bg-white px-4 text-sm font-bold text-[#103928]">
              Fechar
            </button>
            <CardView card={{ ...draft, id: draft.id ?? "previa", code: "" }} botNumber={botNumber} preview={!card.paid} />
          </div>
        ) : (
          <div className="grid gap-3">
            <div className="rounded-[1.75rem] bg-[#103928] p-6">
              <EnvelopeArt envelope={draft.envelope} label={`Para ${draft.recipient}, de ${draft.sender}`} />
            </div>
            <p className="rounded-[1.8rem] bg-white p-4 text-sm">
              {count} figurinhas · mensagem de {draft.sender} · envelope {draft.envelope}
            </p>
            <button
              type="button"
              onClick={() => {
                setPreview(true)
                track("cartao_previa_vista")
              }}
              className="h-12 rounded-full bg-white font-bold ring-1 ring-[#111B21]/15"
            >
              Abrir a prévia
            </button>
            {!userId ? login : null}
            {problem && userId ? <p className="text-sm font-semibold text-[#9A5B00]">{problem}</p> : null}
          </div>
        )
      ) : null}

      {/* Fixo no rodapé da tela: o botão não some quando a lista de figurinhas é longa. */}
      <div className="sticky bottom-0 z-30 -mx-4 bg-gradient-to-t from-[#FCF5EB] from-70% to-transparent px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] empty:hidden">
        {step < 3 ? (
          <button
            type="button"
            className={PRIMARY}
            disabled={blocked}
            onClick={() => {
              setStep(step + 1)
              if (draft.id) void save()
              window.scrollTo({ top: 0 })
            }}
          >
            {step === 2 && count < MIN_STICKERS ? `Escolha ${MIN_STICKERS - count} para continuar` : "Continuar"}
          </button>
        ) : !userId ? null : card.paid ? (
          <button type="button" className={PRIMARY} disabled={busy || problem !== null} onClick={() => void publish()}>
            {busy ? "Gerando…" : "Gerar link"}
          </button>
        ) : (
          <button type="button" className={PRIMARY} disabled={busy} onClick={() => void unlock()}>
            Publicar o cartão
          </button>
        )}
      </div>
    </div>
  )
}

function Header({ title, step, onBack }: { title: string; step?: number; onBack?: () => void }) {
  return (
    <div className="grid gap-3">
      <div className="flex h-11 items-center justify-between">
        {onBack ? (
          <button type="button" aria-label="Voltar" onClick={onBack} className="grid size-11 place-items-center rounded-full bg-white">
            <ChevronLeft size={22} />
          </button>
        ) : (
          <span className="size-11" />
        )}
        {step === undefined ? null : <p className="text-sm font-bold text-[#111B21]/55">Passo {step + 1} de 4</p>}
        <span className="size-11" />
      </div>
      {step === undefined ? null : (
        <div className="grid grid-cols-4 gap-1" aria-hidden="true">
          {STEPS.map((name, index) => (
            <span key={name} className={`h-1.5 rounded-full ${index <= step ? "bg-[#25D366]" : "bg-[#111B21]/10"}`} />
          ))}
        </div>
      )}
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
    </div>
  )
}

function Share({ code }: { code: string }) {
  const url = `${window.location.origin}${cardPath(code)}`
  const text = cardShareText(url)
  return (
    <div className="grid gap-3">
      <h1 className="text-3xl font-extrabold tracking-tight">Pronto! Agora é só mandar.</h1>
      <p className="rounded-2xl bg-white p-4 text-sm break-all">{url}</p>
      <p className="rounded-2xl bg-[#E6FFDA] p-4 text-sm">{text}</p>
      <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={`${PRIMARY} grid place-items-center`}>
        Enviar pelo WhatsApp
      </a>
      <button
        type="button"
        className="h-12 rounded-full bg-white font-bold ring-1 ring-[#111B21]/15"
        onClick={() => void navigator.clipboard.writeText(url).then(() => toast.success("Link copiado."))}
      >
        Copiar link
      </button>
      <Link href={cardPath(code)} className="text-center text-sm font-bold underline underline-offset-4">
        Ver como a pessoa vai receber
      </Link>
    </div>
  )
}
