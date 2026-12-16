"use client"

import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ClipboardPasteIcon } from "@/components/icons/custom"
import { Spinner } from "@/components/icons/spinner"
import { ArrowRightIcon } from "@/components/icons/arrow-right"
import Link from "next/link"
import { useEffect, useEffectEvent, useId, useRef, useState } from "react"
import { track } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import { PLAN_NAME, planHref } from "@/lib/plan-options"
import {
  linkSite,
  looksLikeUrl,
  parseVideoLink,
  pausedPlatformMessage,
  SITE_LINK_PLATFORMS,
  SITE_PAUSED_PLATFORMS,
  VIDEO_PLATFORM_NAME,
} from "@/lib/whatsapp-bot"

const NOT_A_LINK =
  "Aceitamos links do TikTok e do Instagram. No app, toque em Compartilhar › Copiar link e cole aqui."
/** Colar com outra coisa copiada: a pessoa ainda não copiou o link no app. */
const NO_LINK_COPIED =
  "O que está copiado não é um link. No TikTok ou no Instagram, toque em Compartilhar › Copiar link e volte aqui."

/**
 * Entrada principal do editor: link de TikTok ou Instagram (o YouTube está pausado, ver SITE_PAUSED_PLATFORMS). O servidor busca o vídeo
 * (/api/link-video) e o editor recebe o arquivo como se fosse um upload.
 *
 * Colar é o gesto que mais trava. Por isso: colar um link válido já começa a busca, Ctrl+V em
 * qualquer lugar da página funciona e o botão Colar lê a área de transferência na hora. Só quando
 * o navegador não deixa ler (sem a API, permissão negada) o botão abre o teclado no campo.
 */
export function LinkRequest({
  onFile,
  onPickFile,
  busy,
  card,
}: {
  /** Dentro do cartão de Natal: a busca vale pela compra dele, fora da cota diária. */
  card?: string
  /** Abre a escolha de um vídeo da galeria, a saída quando o link não dá. */
  onPickFile: () => void
  /** `link` é o endereço do vídeo: vai junto na publicação para a figurinha aparecer na busca por link. */
  onFile: (file: File, link: string) => Promise<void> | void
  busy: boolean
}) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [link, setLink] = useState("")
  const [loading, setLoading] = useState<{ text: string; percent: number | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [keyboardHint, setKeyboardHint] = useState(false)
  // Limite de criação por link de hoje: mostra a saída pela galeria e o plano.
  const [limit, setLimit] = useState<{ temConta: boolean; plano: boolean } | null>(null)
  const { data: session } = authClient.useSession()
  const logado = Boolean(session?.user)
  const parsed = parseVideoLink(link)
  const paused = parsed !== null && SITE_PAUSED_PLATFORMS.includes(parsed.platform)
  const disabled = busy || loading !== null
  const platformChips = (
    <div className="flex flex-wrap items-center gap-2 text-xs text-[#111B21]/60">
      Funciona com
      {SITE_LINK_PLATFORMS.map((platform) => (
        <span key={platform} className="rounded-full bg-[#F0EBE3] px-2.5 py-1 font-semibold text-[#111B21]/80">
          {VIDEO_PLATFORM_NAME[platform]}
        </span>
      ))}
    </div>
  )

  function failLink(plataforma: string, erro: string, extras?: Record<string, string>) {
    track("link_falhou", { plataforma, erro, logado, ...extras })
  }

  /**
   * Texto sem link de vídeo aceito. Link de outro site: "invalido". Nenhum link (Colar com outra coisa copiada, ou
   * texto digitado): "sem_link", com o passo de copiar o link no app, porque o problema não é o link.
   * Vai ao PostHog só o domínio e o formato do que foi colado, nunca o texto.
   */
  function reject(text: string) {
    if (looksLikeUrl(text)) {
      setError(NOT_A_LINK)
      // Só a rede (kwai, facebook, x… ou "outro"), nunca o link: diz qual plataforma as pessoas querem.
      failLink("nenhuma", "invalido", { dominio: linkSite(text) ?? "outro", formato: pastedFormat(text) })
    } else {
      setError(NO_LINK_COPIED)
      failLink("nenhuma", "sem_link", { formato: "sem_link" })
    }
  }

  async function load(raw: string) {
    const target = parseVideoLink(raw)
    if (!target) {
      reject(raw)
      return
    }
    if (SITE_PAUSED_PLATFORMS.includes(target.platform)) {
      setError(pausedPlatformMessage(target.platform))
      failLink(target.platform, "pausado")
      return
    }
    const name = VIDEO_PLATFORM_NAME[target.platform]
    if (!navigator.onLine) {
      setError("Sem internet não dá para buscar o link. Envie um vídeo do celular.")
      failLink(target.platform, "offline")
      return
    }
    setError(null)
    setLimit(null)
    setKeyboardHint(false)
    track("link_enviado", { plataforma: target.platform, logado })
    setLoading({ text: `Buscando o vídeo do ${name}…`, percent: null })
    try {
      const response = await fetch("/api/link-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target.url, cartao: card }),
      })
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => null)) as {
          error?: string
          motivo?: unknown
          limite?: boolean
          temConta?: boolean
          plano?: boolean
          usados?: number
        } | null
        setError(data?.error ?? `Não consegui pegar esse vídeo do ${name}.`)
        if (data?.limite) {
          const temConta = Boolean(data.temConta)
          setLimit({ temConta, plano: Boolean(data.plano) })
          track("limite_link_atingido", { tem_conta: temConta, links_hoje: data.usados ?? null, canal: "site" })
          if (!data.plano) track("oferta_mostrada", { ponto: "limite_link", tem_conta: temConta })
          if (!temConta) track("convite_conta_mostrado", { ponto: "limite_link" })
          return
        }
        // O motivo de cada fonte, em códigos do servidor (app/api/link-video): é o que diz por que o download falhou.
        const motivo = typeof data?.motivo === "string" && /^[\w:|-]{1,200}$/.test(data.motivo) ? data.motivo : "sem_motivo"
        failLink(target.platform, "resposta", { status: String(response.status), motivo })
        return
      }
      const blob = await readWithProgress(response, (percent) =>
        setLoading({ text: "Carregando o vídeo…", percent }),
      )
      setLoading(null)
      await onFile(new File([blob], `${target.platform}.mp4`, { type: "video/mp4" }), target.url)
      setLink("")
    } catch {
      setError("A conexão caiu enquanto carregava o vídeo. Tenta de novo.")
      failLink(target.platform, "conexao")
    } finally {
      setLoading(null)
    }
  }

  /** Texto colado: se for link de vídeo, já busca. */
  function takePasted(text: string) {
    const value = text.trim()
    if (!value) return false
    const target = parseVideoLink(value)
    if (!target) {
      // Sem link nenhum, o texto copiado não vai para o campo: é outra coisa que a pessoa copiou antes.
      if (looksLikeUrl(value)) setLink(value)
      reject(value)
      return true
    }
    // Só o link vai para o campo, sem a frase que o app cola junto.
    setLink(target.url)
    void load(target.url)
    return true
  }

  async function onPasteButton() {
    setError(null)
    if (!navigator.clipboard?.readText || (await clipboardReadDenied())) {
      openKeyboard()
      return
    }
    try {
      const text = await navigator.clipboard.readText()
      if (!takePasted(text)) {
        setError("Nada copiado ainda. Copie o link do vídeo no app e volte aqui.")
      }
    } catch {
      openKeyboard()
    }
  }

  function openKeyboard() {
    setKeyboardHint(true)
    inputRef.current?.focus()
  }

  // Ctrl+V / Cmd+V em qualquer lugar da página, fora de outros campos.
  const onDocumentPaste = useEffectEvent((event: ClipboardEvent) => {
    if (disabled) return
    const target = event.target as HTMLElement | null
    if (target?.closest("input, textarea, [contenteditable='true']")) return
    const text = event.clipboardData?.getData("text") ?? ""
    if (parseVideoLink(text)) {
      event.preventDefault()
      takePasted(text)
    }
  })
  useEffect(() => {
    const listener = (event: ClipboardEvent) => onDocumentPaste(event)
    document.addEventListener("paste", listener)
    return () => document.removeEventListener("paste", listener)
  }, [])

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void load(link)
      }}
      noValidate
      data-testid="link-request"
      className="grid gap-4 rounded-[1.75rem] bg-white p-5 shadow-[0_24px_48px_-36px_rgba(17,27,33,0.5)] ring-1 ring-[#111B21]/8 sm:p-6"
    >
      <div>
        <h2 className="text-xl font-bold tracking-tight">Cole o link do vídeo</h2>
        <ol className="mt-2 grid gap-1 text-sm text-[#111B21]/70">
          <li>
            <span className="font-semibold text-[#111B21]">1.</span> No app, toque em <strong>Compartilhar</strong> ›{" "}
            <strong>Copiar link</strong>
          </li>
          <li>
            <span className="font-semibold text-[#111B21]">2.</span> Volte aqui e cole no campo abaixo
          </li>
        </ol>
      </div>

      <label htmlFor={inputId} className="sr-only">
        Link do vídeo
      </label>
      <div
        className={`flex h-14 items-center gap-1 rounded-full border-2 bg-white pr-1.5 pl-5 transition-colors focus-within:border-[#25D366] ${
          error ? "border-[#E5484D]/60" : parsed ? "border-[#25D366]" : "border-[#111B21]/15"
        }`}
      >
        <input
          ref={inputRef}
          id={inputId}
          data-testid="link-input"
          type="url"
          inputMode="url"
          enterKeyHint="go"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="Cole o link do TikTok ou do Instagram"
          value={link}
          disabled={disabled}
          onPaste={(event) => {
            if (takePasted(event.clipboardData.getData("text"))) event.preventDefault()
          }}
          onChange={(event) => {
            setLink(event.target.value)
            setError(null)
            setLimit(null)
          }}
          onBlur={() => setKeyboardHint(false)}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#111B21]/45 disabled:opacity-60"
        />
        {parsed && !paused && !loading && !(card && error) ? (
          <button
            type="submit"
            data-testid="link-submit"
            disabled={disabled}
            aria-label="Buscar o vídeo"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-[#25D366] text-[#111B21] transition-colors hover:bg-[#1ebe5d]"
          >
            <AnimatedIcon icon={ArrowRightIcon} />
          </button>
        ) : loading && !card ? (
          <span className="grid size-11 shrink-0 place-items-center text-[#008069]">
            <Spinner />
          </span>
        ) : (
          <button
            type="button"
            data-testid="link-paste"
            onClick={() => void onPasteButton()}
            disabled={disabled}
            className="inline-flex h-11 shrink-0 touch-manipulation items-center gap-1.5 rounded-full bg-[#25D366] px-4 text-sm font-semibold text-[#111B21] transition-colors hover:bg-[#1ebe5d] disabled:opacity-60"
          >
            <AnimatedIcon icon={ClipboardPasteIcon} size={16} />
            Colar
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid gap-2" aria-live="polite">
          <p className="text-sm font-semibold text-[#103928]">
            {loading.text}
            {loading.percent !== null ? ` ${loading.percent}%` : ""}
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-[#111B21]/8">
            <div
              className={`h-full rounded-full bg-[#25D366] transition-[width] duration-300 ${loading.percent === null ? "animate-pulse" : ""}`}
              style={{ width: `${Math.max(8, loading.percent ?? 30)}%` }}
            />
          </div>
        </div>
      ) : error ? (
        <div className="grid justify-items-start gap-2">
          <p role="alert" className="text-sm font-medium text-[#9b1c1c]">
            {error}
          </p>
          {/* No cartão, a caixa de envio logo abaixo já é a saída. */}
          {card ? null : (
            <button
              type="button"
              data-testid="link-gallery"
              onClick={onPickFile}
              className="inline-flex h-10 items-center rounded-full bg-[#F0EBE3] px-4 text-sm font-semibold text-[#103928]"
            >
              Envie o vídeo da galeria
            </button>
          )}
          {limit && !limit.temConta ? (
            <Link
              href="/cadastro?volta=%2Fcriar"
              onClick={() => track("convite_conta_clicado", { ponto: "limite_link" })}
              className="text-sm font-semibold text-[#008069] underline underline-offset-4"
            >
              Crie sua conta grátis e crie mais por link
            </Link>
          ) : null}
          {limit && !limit.plano ? (
            <Link
              href={planHref("limite_link")}
              data-testid="link-plan"
              onClick={() => track("oferta_clicada", { ponto: "limite_link", opcao: null })}
              className="text-sm font-semibold text-[#008069] underline underline-offset-4"
            >
              Ver o {PLAN_NAME}
            </Link>
          ) : null}
        </div>
      ) : keyboardHint ? (
        <p className="text-sm font-medium text-[#103928]" aria-live="polite">
          Toque no link copiado que aparece no teclado, ou segure no campo e escolha <strong>Colar</strong>.
        </p>
      ) : paused ? (
        <p role="alert" className="text-sm font-medium text-[#9b1c1c]">
          {pausedPlatformMessage(parsed.platform)}
        </p>
      ) : parsed ? (
        <p className="text-sm font-medium text-[#008069]">Link do {VIDEO_PLATFORM_NAME[parsed.platform]} ✓</p>
      ) : (
        platformChips
      )}
      {card && (loading || error) ? platformChips : null}
      <p className="text-xs text-[#111B21]/50">Só vídeos públicos. Use apenas vídeos que você tenha direito de usar.</p>
    </form>
  )
}

/** O jeito do que foi colado, sem o texto: link curto de compartilhamento, link no meio de uma frase, ou só o link. */
function pastedFormat(text: string) {
  const value = text.trim()
  if (/\b(?:vm\.tiktok|vt\.tiktok|pin\.it|bit\.ly|t\.co|fb\.watch|kw\.ai|youtu\.be)\b/i.test(value)) return "link_curto"
  return /\s/.test(value) ? "texto_com_link" : "so_link"
}

/** Permissão de leitura já negada: perguntar de novo não adianta, vai direto para o teclado. */
async function clipboardReadDenied() {
  try {
    const status = await navigator.permissions.query({ name: "clipboard-read" as PermissionName })
    return status.state === "denied"
  } catch {
    return false
  }
}

async function readWithProgress(response: Response, onProgress: (percent: number) => void) {
  const total = Number(response.headers.get("content-length") ?? 0)
  const reader = response.body!.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let received = 0
  let shown = -1
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.byteLength
    if (total > 0) {
      const percent = Math.min(99, Math.floor((received / total) * 100))
      if (percent !== shown) {
        shown = percent
        onProgress(percent)
      }
    }
  }
  return new Blob(chunks, { type: "video/mp4" })
}
