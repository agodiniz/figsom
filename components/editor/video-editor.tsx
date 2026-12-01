"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { CircleAlert, CircleCheck, Download, LoaderCircle, RotateCcw } from "lucide-react"
import { MAX_DURATION_SECONDS, MAX_PUBLISH_THUMB_BYTES, MAX_PUBLISH_VIDEO_BYTES, MIN_DURATION_SECONDS } from "@/lib/constants"
import { CATEGORIES } from "@/lib/categories"
import { computeCrop } from "@/lib/crop"
import { exportPlan, isIOSDevice, sniffVideoCodec } from "@/lib/export-plan"
import { clipEncoded, exportSourceFile, transcodeToWhatsApp } from "@/lib/export-sticker"
import { FILE_ACCEPT, validateSourceFile } from "@/lib/source-file"
import { needsSeparateWhatsappFile, WHATSAPP_STICKER_SECONDS } from "@/lib/sticker-versions"
import { whatsappFile } from "@/lib/whatsapp-share"
import { WhatsappSendButton } from "@/components/share/whatsapp-send-button"
import { CoffeeNudge } from "@/components/donate/coffee-nudge"
import { canCapturePreview, captureTrim } from "@/components/editor/capture"
import { CropStage } from "@/components/editor/crop-stage"
import { LinkRequest } from "@/components/editor/link-request"
import { captureThumbnail, readSource } from "@/components/editor/source"
import { TrimBar } from "@/components/editor/trim-bar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type Source = Awaited<ReturnType<typeof readSource>>
type Phase = "pick" | "edit" | "exporting" | "done"
type PublishState =
  | { status: "idle" }
  | { status: "publishing"; progress: number }
  | { status: "published"; id: string }
  | { status: "unavailable"; message: string }
  | { status: "failed"; message: string }

/**
 * Cada clique em "Criar figurinha" começa vazio. Com cacheComponents o Next guarda a página no
 * <Activity> e devolveria a última figurinha; o bfcacheId muda a cada navegação nova e só se mantém
 * no voltar/avançar do navegador.
 */
export function VideoEditor() {
  const { bfcacheId } = useRouter()
  return <Editor key={bfcacheId} />
}

function Editor() {
  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const capturingRef = useRef(false)
  const sourceRef = useRef<Source | null>(null)
  const resultRef = useRef<string | null>(null)
  const whatsappRef = useRef<string | null>(null)
  const [phase, setPhase] = useState<Phase>("pick")
  const [source, setSource] = useState<Source | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [over, setOver] = useState(false)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(MAX_DURATION_SECONDS)
  const [current, setCurrent] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [center, setCenter] = useState({ x: 0, y: 0 })
  const [muted, setMuted] = useState(true)
  const [title, setTitle] = useState("")
  const [category, setCategory] = useState<string | null>(null)
  const [categoryMissing, setCategoryMissing] = useState(false)
  const categoryRef = useRef<HTMLFieldSetElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef<HTMLElement>(null)
  const publishArgs = useRef<[Blob, Blob | null, Blob] | null>(null)
  const [status, setStatus] = useState("")
  const [progress, setProgress] = useState(0)
  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null)
  const [whatsappFileState, setWhatsappFileState] = useState<File | null>(null)
  const [publish, setPublish] = useState<PublishState>({ status: "idle" })

  useEffect(() => {
    sourceRef.current = source
    resultRef.current = resultUrl
    whatsappRef.current = whatsappUrl
  }, [resultUrl, source, whatsappUrl])

  useEffect(() => {
    const video = videoRef.current
    if (!video || phase !== "edit") return
    const onTime = () => {
      setCurrent(video.currentTime)
      if (!capturingRef.current && video.currentTime >= end - 0.05) {
        video.currentTime = start
      }
    }
    video.addEventListener("timeupdate", onTime)
    return () => video.removeEventListener("timeupdate", onTime)
  }, [end, phase, start])

  // Figurinha pronta: volta para o topo do resultado, onde estão o vídeo e o status da publicação.
  useEffect(() => {
    if (phase === "done") doneRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [phase])

  useEffect(() => {
    return () => {
      if (sourceRef.current) URL.revokeObjectURL(sourceRef.current.url)
      if (resultRef.current) URL.revokeObjectURL(resultRef.current)
      if (whatsappRef.current && whatsappRef.current !== resultRef.current) {
        URL.revokeObjectURL(whatsappRef.current)
      }
    }
  }, [])

  async function accept(file: File) {
    const message = validateSourceFile(file)
    if (message) {
      setError(message)
      return
    }
    setError(null)
    setReading(true)
    try {
      const next = await readSource(file)
      if (next.duration < MIN_DURATION_SECONDS) {
        URL.revokeObjectURL(next.url)
        setError("Esse vídeo é curto demais.")
        return
      }
      setSource((previous) => {
        if (previous) URL.revokeObjectURL(previous.url)
        return next
      })
      setStart(0)
      setEnd(Math.min(MAX_DURATION_SECONDS, next.duration))
      setZoom(1)
      setCenter({ x: next.width / 2, y: next.height / 2 })
      setMuted(false)
      setTitle("")
      setCategory(null)
      setCategoryMissing(false)
      setPhase("edit")
      const heavyPhone =
        isIOSDevice() || file.size > 40 * 1024 * 1024 || next.width * next.height > 1280 * 720
      if (!heavyPhone) void loadWarmup()
    } catch {
      setError("Não consegui ler esse vídeo. Tenta outro MP4, MOV ou WebM.")
    } finally {
      setReading(false)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  async function onExport() {
    if (!source) return
    if (!category) {
      setCategoryMissing(true)
      categoryRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
      categoryRef.current?.querySelector("button")?.focus({ preventScroll: true })
      return
    }
    stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    const video = videoRef.current
    if (video) {
      video.muted = false
      setMuted(false)
      try {
        await video.play()
      } catch {
        // The export still tries if autoplay with sound is blocked.
      }
      video.pause()
    }
    const duration = Math.min(MAX_DURATION_SECONDS, Math.max(MIN_DURATION_SECONDS, end - start))
    const crop = computeCrop(source.width, source.height, zoom, center.x, center.y)
    setPhase("exporting")
    setProgress(0)
    setError(null)
    try {
      const codec = await sniffVideoCodec(source.file)
      const plan = exportPlan({
        ios: isIOSDevice(),
        codec,
        width: source.width,
        height: source.height,
      })
      let blob: Blob
      if (plan === "capture" && video && canCapturePreview()) {
        setStatus("Gravando a figurinha. Deixa a tela ligada por uns segundos.")
        capturingRef.current = true
        try {
          const recorded = await captureTrim({
            video,
            crop,
            start,
            duration,
            onProgress: setProgress,
          })
          capturingRef.current = false
          setStatus("Convertendo para o formato do WhatsApp…")
          setProgress(0.2)
          const parked = parkVideo(video)
          try {
            const extension = recorded.type.includes("mp4") ? "mp4" : "webm"
            blob = await transcodeToWhatsApp(recorded, `gravacao.${extension}`)
          } catch (transcodeError) {
            parked.restore()
            throw transcodeError
          }
        } catch (captureError) {
          capturingRef.current = false
          console.error(captureError)
          setStatus("A gravação da prévia falhou. Tentando converter o arquivo…")
          blob = await exportSourceFile(source.file, start, duration, crop)
        }
      } else {
        setStatus("Exportando no seu celular…")
        blob = await exportSourceFile(source.file, start, duration, crop)
      }
      const full = blob
      let whatsapp: Blob | null = full
      if (needsSeparateWhatsappFile(duration)) {
        setStatus("Cortando os primeiros 5 segundos para o WhatsApp…")
        setProgress(0.92)
        try {
          whatsapp = await clipEncoded(full, WHATSAPP_STICKER_SECONDS)
        } catch (clipError) {
          console.error(clipError)
          whatsapp = null
        }
      }
      if (whatsapp && whatsapp.size > MAX_PUBLISH_VIDEO_BYTES) {
        whatsapp = null
      }
      const fullUrl = URL.createObjectURL(full)
      const waUrl = whatsapp && whatsapp !== full ? URL.createObjectURL(whatsapp) : whatsapp ? fullUrl : null
      setResultUrl(fullUrl)
      setWhatsappUrl(waUrl)
      setWhatsappFileState(whatsapp ? whatsappFile(whatsapp) : null)
      setPhase("done")
      if (full.size > MAX_PUBLISH_VIDEO_BYTES || !whatsapp) {
        setPublish({
          status: "failed",
          message: !whatsapp
            ? "Não consegui cortar a versão de 5s. A prévia é o trecho inteiro; tenta exportar de novo para o WhatsApp."
            : "A figurinha ficou pesada demais para enviar. Dá para baixar mesmo assim.",
        })
        return
      }
      const thumb = await thumbnailFromBlob(full)
      publishArgs.current = [full, whatsapp === full ? null : whatsapp, thumb]
      void publishSticker(full, whatsapp === full ? null : whatsapp, thumb)
    } catch (exportError) {
      console.error(exportError)
      setPhase("edit")
      setError(
        exportError instanceof Error && /Não consegui|aparelho|prévia|HEVC/i.test(exportError.message)
          ? exportError.message
          : "Não consegui exportar neste aparelho. Tenta um vídeo mais curto ou outro navegador.",
      )
    }
  }

  async function publishSticker(video: Blob, whatsapp: Blob | null, thumb: Blob) {
    if (thumb.size > MAX_PUBLISH_THUMB_BYTES) {
      setPublish({
        status: "failed",
        message: "A capa ficou pesada demais. A figurinha está pronta para baixar.",
      })
      return
    }
    setPublish({ status: "publishing", progress: 0 })
    const form = new FormData()
    form.append("video", new File([video], "figurinha.mp4", { type: "video/mp4" }))
    if (whatsapp) {
      form.append("whatsapp", new File([whatsapp], "figurinha-whatsapp.mp4", { type: "video/mp4" }))
    }
    form.append("thumbnail", new File([thumb], "capa.jpg", { type: "image/jpeg" }))
    if (title.trim()) form.append("title", title.trim())
    if (category) form.append("category", category)
    try {
      const response = await uploadWithProgress("/api/stickers", form, (progress) =>
        setPublish((state) => (state.status === "publishing" ? { status: "publishing", progress } : state)),
      )
      const data = response.data
      if (response.ok && data.id) {
        setPublish({ status: "published", id: data.id })
        return
      }
      if (response.status === 503) {
        setPublish({
          status: "unavailable",
          message: data.error ?? "Publicação ainda não configurada. Baixa a figurinha por aqui.",
        })
        return
      }
      setPublish({
        status: "failed",
        message: data.error ?? "Não deu para publicar. O arquivo está pronto para baixar.",
      })
    } catch {
      setPublish({ status: "failed", message: "Sem conexão para publicar. O arquivo está pronto para baixar." })
    }
  }

  function retryPublish() {
    const args = publishArgs.current
    if (args) void publishSticker(...args)
  }

  function reset() {
    publishArgs.current = null
    setPhase("pick")
    setResultUrl((url) => {
      if (url) URL.revokeObjectURL(url)
      return null
    })
    setWhatsappUrl((url) => {
      if (url && url !== resultRef.current) URL.revokeObjectURL(url)
      return null
    })
    setWhatsappFileState(null)
    setPublish({ status: "idle" })
    setError(null)
    setStatus("")
  }

  if (phase === "pick" || !source) {
    return (
      <section
        className="mt-6"
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setOver(false)
          const file = event.dataTransfer.files?.[0]
          if (file) void accept(file)
        }}
      >
        <label className="relative block min-h-56 cursor-pointer rounded-[1.75rem] border-2 border-dashed border-[#008069]/40 bg-white px-6 py-10 text-center">
          <input
            ref={inputRef}
            data-testid="video-input"
            type="file"
            accept={FILE_ACCEPT}
            className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void accept(file)
            }}
          />
          <span className="pointer-events-none block text-lg font-semibold">
            {reading ? "Lendo o vídeo…" : over ? "Pode soltar" : "Arraste o vídeo aqui"}
          </span>
          <span className="pointer-events-none mt-2 block text-sm text-[#111B21]/70">
            ou toque para escolher. MP4, MOV ou WebM · até 100 MB.
          </span>
          <span className="pointer-events-none mt-4 block text-sm text-[#111B21]/60">
            No iPhone, pega o vídeo em Fotos. MOV e HEVC a gente converte na hora.
          </span>
        </label>
        {error ? (
          <p role="alert" className="mt-4 text-sm font-medium text-[#9b1c1c]">
            {error}
          </p>
        ) : null}
        <LinkRequest onFile={accept} busy={reading} />
      </section>
    )
  }

  if (phase === "done" && resultUrl) {
    return (
      <section
        ref={doneRef}
        className="mt-6 grid scroll-mt-20 gap-4 lg:grid-cols-[minmax(0,420px)_1fr] lg:items-start"
      >
        <div className="relative mx-auto w-full max-w-[440px]">
          <video
            src={resultUrl}
            playsInline
            autoPlay
            muted
            loop
            controls
            className="aspect-square w-full rounded-[1.75rem] bg-[#111B21]"
          />
          <PublishChip state={publish} />
        </div>
        <div className="grid content-start gap-3">
          <h2 className="text-xl font-semibold">Figurinha pronta</h2>
          <PublishStatus state={publish} onRetry={retryPublish} />
          {whatsappUrl && whatsappFileState ? (
            <WhatsappSendButton
              file={whatsappFileState}
              downloadHref={whatsappUrl}
              stickerId={publish.status === "published" ? publish.id : null}
            />
          ) : null}
          {whatsappUrl ? (
            <a
              data-testid="download-sticker"
              href={whatsappUrl}
              download="figurinha-com-audio-whatsapp.mp4"
              className="inline-flex h-12 items-center justify-center rounded-full border border-[#111B21] bg-white px-4 text-sm font-semibold text-[#111B21]"
            >
              Baixar para WhatsApp
              <Download className="ml-1.5 size-4" aria-hidden="true" />
            </a>
          ) : (
            <a
              data-testid="download-sticker"
              href={resultUrl}
              download="figurinha-com-audio.mp4"
              className="inline-flex h-12 items-center justify-center rounded-full bg-[#25D366] px-4 text-sm font-semibold text-[#111B21]"
            >
              Baixar versão completa
              <Download className="ml-1.5 size-4" aria-hidden="true" />
            </a>
          )}
          {whatsappUrl && whatsappUrl !== resultUrl ? (
            <p className="text-sm text-[#111B21]/70">
              A prévia é o trecho inteiro, até 8s, e é ela que toca na galeria. O arquivo do WhatsApp leva só os
              primeiros 5s, vídeo e som juntos.
            </p>
          ) : whatsappUrl ? (
            <p className="text-sm text-[#111B21]/70">
              Este trecho tem até 5 segundos, então o mesmo arquivo toca na galeria e vai para o WhatsApp.
            </p>
          ) : (
            <p className="text-sm text-[#111B21]/70">
              O download abaixo é o trecho inteiro. A versão de 5s para o WhatsApp não ficou pronta.
            </p>
          )}
          <Button type="button" variant="outline" className="h-12 bg-white" onClick={reset}>
            Fazer outra
            <RotateCcw aria-hidden="true" />
          </Button>
          <CoffeeNudge />
        </div>
      </section>
    )
  }

  const heavy = source.file.size > 40 * 1024 * 1024 || isIOSDevice()

  return (
    <section className="mt-6 grid gap-6 pb-[calc(7.5rem+var(--cookie-offset,0px))] lg:grid-cols-[minmax(0,440px)_1fr] lg:items-start lg:pb-0">
      <CropStage
        src={source.url}
        videoRef={videoRef}
        videoWidth={source.width}
        videoHeight={source.height}
        zoom={zoom}
        centerX={center.x}
        centerY={center.y}
        muted={muted}
        stageRef={stageRef}
        busy={phase === "exporting" ? { status: status || "Preparando…", progress } : null}
        onSoundBlocked={() => setMuted(true)}
        onToggleMuted={() => {
          const video = videoRef.current
          const next = !muted
          setMuted(next)
          if (video) {
            video.muted = next
            if (!next) void video.play().catch(() => undefined)
          }
        }}
        onPan={(x, y) => {
          const crop = computeCrop(source.width, source.height, zoom, x, y)
          setCenter({ x: crop.x + crop.size / 2, y: crop.y + crop.size / 2 })
        }}
        onZoom={(value) => {
          const next = Math.min(3, Math.max(1, value))
          const crop = computeCrop(source.width, source.height, next, center.x, center.y)
          setZoom(next)
          setCenter({ x: crop.x + crop.size / 2, y: crop.y + crop.size / 2 })
        }}
        onReset={() => {
          setZoom(1)
          setCenter({ x: source.width / 2, y: source.height / 2 })
        }}
      />
      <div className="grid gap-5">
        {error ? (
          <p role="alert" className="rounded-2xl bg-[#FDECEC] px-3 py-2 text-sm font-medium text-[#9b1c1c]">
            {error}
          </p>
        ) : null}
        <TrimBar
          src={source.url}
          duration={source.duration}
          start={start}
          end={end}
          current={current}
          enableFrames={!heavy}
          onChange={(nextStart, nextEnd) => {
            setStart(nextStart)
            setEnd(nextEnd)
            const video = videoRef.current
            if (video && (video.currentTime < nextStart || video.currentTime > nextEnd)) {
              video.currentTime = nextStart
            }
          }}
        />
        {needsSeparateWhatsappFile(end - start) ? (
          <p data-testid="whatsapp-hint" className="rounded-2xl bg-[#E6FFDA] px-3 py-2 text-sm leading-relaxed text-[#111B21]">
            No WhatsApp, figurinha com som guarda no máximo 5 segundos. A versão para baixar corta nos primeiros
            5s, vídeo e som juntos. Na galeria, o trecho inteiro continua.
          </p>
        ) : null}
        <div className="grid gap-2">
          <Label htmlFor="titulo">Nome (opcional)</Label>
          <Input
            id="titulo"
            value={title}
            maxLength={80}
            placeholder="Ex.: risada da tia"
            className="h-12 text-base"
            onChange={(event) => setTitle(event.target.value)}
          />
          <p className="text-xs text-[#111B21]/60">É pelo nome que as pessoas acham a figurinha na busca.</p>
        </div>
        <fieldset
          ref={categoryRef}
          className="grid gap-2"
          aria-invalid={categoryMissing || undefined}
          aria-describedby={categoryMissing ? "categoria-erro" : undefined}
        >
          <legend className="mb-2 text-sm font-medium">Categoria</legend>
          <div className="flex flex-wrap gap-2" data-testid="category-picker">
            {CATEGORIES.map((option) => {
              const selected = category === option.slug
              return (
                <button
                  key={option.slug}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setCategory(option.slug)
                    setCategoryMissing(false)
                  }}
                  className={`min-h-10 touch-manipulation rounded-full border px-3.5 text-sm font-medium transition-colors ${
                    selected
                      ? "border-[#25D366]/50 bg-[#E6FFDA] text-[#103928]"
                      : "border-[#111B21]/15 bg-white text-[#111B21] hover:border-[#008069]/50"
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
          {categoryMissing ? (
            <p id="categoria-erro" role="alert" className="text-sm font-medium text-[#9b1c1c]">
              Escolha uma categoria para a figurinha.
            </p>
          ) : null}
        </fieldset>
        <p className="text-sm leading-relaxed text-[#111B21]/70">
          O corte acontece neste aparelho. O vídeo original não vai para o servidor. A galeria toca o trecho
          inteiro, até 8 segundos. Baixar para WhatsApp entrega no máximo 5 segundos.
        </p>
        <div className="hidden lg:block">
          <Button
            type="button"
            className="h-12 w-full bg-[#25D366] text-base text-[#111B21] hover:bg-[#1ebe5d]"
            disabled={phase === "exporting"}
            onClick={() => void onExport()}
          >
            {phase === "exporting" ? "Exportando…" : "Exportar figurinha"}
          </Button>
        </div>
        <Button type="button" variant="ghost" onClick={reset} disabled={phase === "exporting"}>
          Trocar vídeo
        </Button>
      </div>
      <div
        className="fixed inset-x-0 z-30 border-t border-black/5 bg-[#FCF5EB]/95 p-3 backdrop-blur lg:hidden"
        style={{ bottom: "var(--cookie-offset, 0px)", paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <Button
          type="button"
          data-testid="export-sticker"
          className="h-12 w-full bg-[#25D366] text-base text-[#111B21] hover:bg-[#1ebe5d]"
          disabled={phase === "exporting"}
          onClick={() => void onExport()}
        >
          {phase === "exporting" ? "Exportando…" : "Exportar figurinha"}
        </Button>
      </div>
    </section>
  )
}

/** Status da publicação na galeria, com o envio em porcentagem e o que muda quando termina. */
function PublishStatus({ state, onRetry }: { state: PublishState; onRetry: () => void }) {
  if (state.status === "idle") return null
  if (state.status === "publishing") {
    const sending = state.progress < 1
    const percent = Math.round(state.progress * 100)
    return (
      <div data-testid="publish-status" aria-live="polite" className="rounded-2xl bg-white p-4 ring-1 ring-[#111B21]/8">
        <div className="flex items-center gap-2.5">
          <LoaderCircle className="size-5 shrink-0 animate-spin text-[#008069]" aria-hidden="true" />
          <p className="flex-1 text-sm font-semibold">
            {sending ? "Publicando na galeria…" : "Quase lá, salvando na galeria…"}
          </p>
          {sending && percent > 0 ? <span className="text-sm text-[#111B21]/60 tabular-nums">{percent}%</span> : null}
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#111B21]/8">
          <div
            className={`h-full rounded-full bg-[#25D366] transition-[width] duration-300 ${sending ? "" : "animate-pulse"}`}
            style={{ width: `${Math.max(4, percent)}%` }}
          />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[#111B21]/60">
          Já dá para baixar. O botão para receber com som no WhatsApp aparece assim que publicar.
        </p>
      </div>
    )
  }
  if (state.status === "published") {
    return (
      <div
        data-testid="publish-status"
        aria-live="polite"
        className="flex items-center gap-2.5 rounded-2xl bg-[#E6FFDA] p-4 text-[#103928]"
      >
        <CircleCheck className="size-5 shrink-0 text-[#008069]" aria-hidden="true" />
        <p className="flex-1 text-sm font-semibold">Publicada. Já está na galeria.</p>
        <Link href={`/#figurinha-${state.id}`} className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
          Ver
        </Link>
      </div>
    )
  }
  return (
    <div
      data-testid="publish-status"
      role="alert"
      className={`flex items-start gap-2.5 rounded-2xl p-4 ${
        state.status === "failed" ? "bg-[#FDECEC] text-[#7a1717]" : "bg-white text-[#111B21] ring-1 ring-[#111B21]/8"
      }`}
    >
      <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <p className="flex-1 text-sm leading-relaxed">{state.message}</p>
      {state.status === "failed" ? (
        <button type="button" onClick={onRetry} className="shrink-0 text-sm font-semibold underline underline-offset-4">
          Tentar de novo
        </button>
      ) : null}
    </div>
  )
}

/** Selo sobre o vídeo pronto: no celular, o quadro de status fica abaixo da dobra. */
function PublishChip({ state }: { state: PublishState }) {
  if (state.status !== "publishing" && state.status !== "published") return null
  const done = state.status === "published"
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-md backdrop-blur-md ${
        done ? "bg-[#25D366] text-[#111B21]" : "bg-black/55 text-white"
      }`}
    >
      {done ? (
        <>
          <CircleCheck className="size-4" />
          Na galeria
        </>
      ) : (
        <>
          <LoaderCircle className="size-4 animate-spin" />
          Publicando{state.progress > 0 && state.progress < 1 ? ` ${Math.round(state.progress * 100)}%` : "…"}
        </>
      )}
    </span>
  )
}

/** fetch não informa o andamento do envio; o XHR sim. */
function uploadWithProgress(
  url: string,
  body: FormData,
  onProgress: (fraction: number) => void,
): Promise<{ ok: boolean; status: number; data: { error?: string; id?: string } }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open("POST", url)
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(Math.min(1, event.loaded / event.total))
    }
    request.upload.onload = () => onProgress(1)
    request.onload = () => {
      let data: { error?: string; id?: string } = {}
      try {
        data = JSON.parse(request.responseText) as typeof data
      } catch {
        // Resposta sem JSON: fica o texto padrão de erro.
      }
      resolve({ ok: request.status >= 200 && request.status < 300, status: request.status, data })
    }
    request.onerror = () => reject(new Error("network"))
    request.send(body)
  })
}

function parkVideo(video: HTMLVideoElement) {
  const src = video.currentSrc || video.src
  const time = video.currentTime
  video.pause()
  video.removeAttribute("src")
  video.load()
  return {
    restore() {
      if (!src) return
      video.src = src
      video.currentTime = time
    },
  }
}

async function thumbnailFromBlob(blob: Blob) {
  const url = URL.createObjectURL(blob)
  const video = document.createElement("video")
  video.muted = true
  video.playsInline = true
  video.preload = "auto"
  video.style.cssText = "position:fixed;width:8px;height:8px;left:-9999px"
  document.body.appendChild(video)
  video.src = url
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve()
      video.onerror = () => reject(new Error("thumb"))
    })
    video.currentTime = Math.min(0.15, (video.duration || 0.2) / 2)
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve()
    })
    return await captureThumbnail(video, { x: 0, y: 0, size: Math.min(video.videoWidth, video.videoHeight) || 512 })
  } finally {
    video.remove()
    URL.revokeObjectURL(url)
  }
}

function loadWarmup() {
  return import("@/lib/export-sticker").then((mod) => mod.loadFfmpeg()).catch(() => undefined)
}
