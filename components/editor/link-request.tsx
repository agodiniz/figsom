"use client"

import { ClipboardPaste } from "lucide-react"
import { useId, useRef, useState } from "react"
import { parseVideoLink, VIDEO_PLATFORM_NAME } from "@/lib/whatsapp-bot"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/**
 * Link de TikTok, Instagram ou YouTube. O servidor busca o vídeo (/api/link-video) e o editor
 * recebe o arquivo como se fosse um upload, com o mesmo corte e enquadramento.
 */
export function LinkRequest({ onFile, busy }: { onFile: (file: File) => Promise<void> | void; busy: boolean }) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [link, setLink] = useState("")
  const [loading, setLoading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const parsed = parseVideoLink(link)
  const disabled = busy || loading !== null

  async function load(raw: string) {
    const target = parseVideoLink(raw)
    if (!target) {
      setError("Cole um link de vídeo do TikTok, Instagram ou YouTube.")
      return
    }
    const name = VIDEO_PLATFORM_NAME[target.platform]
    setError(null)
    setLoading(`Buscando o vídeo do ${name}…`)
    try {
      const response = await fetch("/api/link-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target.url }),
      })
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null
        setError(data?.error ?? `Não consegui pegar esse vídeo do ${name}.`)
        return
      }
      const blob = await readWithProgress(response, (percent) =>
        setLoading(`Baixando o vídeo do ${name}… ${percent}%`),
      )
      setLoading(null)
      await onFile(new File([blob], `${target.platform}.mp4`, { type: "video/mp4" }))
      setLink("")
    } catch {
      setError(`A conexão caiu enquanto baixava o vídeo do ${name}. Tenta de novo.`)
    } finally {
      setLoading(null)
    }
  }

  async function paste() {
    setError(null)
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (!text) {
        setError("A área de transferência está vazia. Copie o link do vídeo primeiro.")
        return
      }
      setLink(text)
      await load(text)
    } catch {
      setError("Não consegui ler a área de transferência. Toque no campo e cole o link.")
      inputRef.current?.focus()
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void load(link)
      }}
      noValidate
      data-testid="link-request"
      className="mt-4 grid gap-3 rounded-[1.75rem] border border-[#111B21]/10 bg-white px-6 py-6"
    >
      <div>
        <h2 className="text-lg font-semibold">Ou use um link</h2>
        <p className="mt-1 text-sm text-[#111B21]/70">
          Copie o link do vídeo no TikTok, Instagram ou YouTube e toque em <strong>Colar link</strong>. Depois é só
          escolher o trecho e enquadrar.
        </p>
      </div>
      <button
        type="button"
        data-testid="link-paste"
        onClick={() => void paste()}
        disabled={disabled}
        className="inline-flex min-h-12 w-full touch-manipulation items-center justify-center rounded-full bg-[#25D366] px-4 py-3 text-center text-sm font-semibold leading-tight text-[#111B21] disabled:opacity-60"
      >
        {loading ?? (
          <>
            Colar link
            <ClipboardPaste className="ml-1.5 size-4 shrink-0" aria-hidden="true" />
          </>
        )}
      </button>
      <div className="grid gap-1.5">
        <Label htmlFor={inputId} className="text-[#111B21]/70">
          Ou cole aqui
        </Label>
        <div className="flex gap-2">
          <Input
            ref={inputRef}
            id={inputId}
            data-testid="link-input"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://www.tiktok.com/@…/video/…"
            value={link}
            disabled={disabled}
            onChange={(event) => {
              setLink(event.target.value)
              setError(null)
            }}
            className="h-11 bg-white"
          />
          <button
            type="submit"
            data-testid="link-submit"
            disabled={disabled || !link.trim()}
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-[#111B21] bg-white px-4 text-sm font-semibold text-[#111B21] disabled:opacity-50"
          >
            Buscar
          </button>
        </div>
        {parsed && !loading ? (
          <span className="text-xs text-[#008069]">Link do {VIDEO_PLATFORM_NAME[parsed.platform]} ✓</span>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-[#9b1c1c]">
          {error}
        </p>
      ) : (
        <p className="text-xs text-[#111B21]/60">
          Só vídeos públicos. Use apenas vídeos que você tenha direito de usar.
        </p>
      )}
    </form>
  )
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
