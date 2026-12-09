"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { WhatsappConfirmHint } from "@/components/account/whatsapp-confirm-hint"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ClapIcon } from "@/components/icons/clap"
import { CircleAlertIcon, CompassIcon } from "@/components/icons/custom"
import { DownloadIcon } from "@/components/icons/download"
import { Spinner } from "@/components/icons/spinner"
import { RotateCCWIcon } from "@/components/icons/rotate-ccw"
import { UploadIcon } from "@/components/icons/upload"
import { MAX_PUBLISH_THUMB_BYTES, MAX_PUBLISH_VIDEO_BYTES, MIN_DURATION_SECONDS } from "@/lib/constants"
import { CATEGORIES } from "@/lib/categories"
import { computeCrop } from "@/lib/crop"
import { isValidTitle, sanitizeTitle, TITLE_MAX_LENGTH, TITLE_MIN_LENGTH, TITLE_REQUIRED_MESSAGE } from "@/lib/sanitize"
import { exportPlan, isIOSDevice, sniffVideoCodec } from "@/lib/export-plan"
import { clipEncoded, exportSourceFile, sealEncoded, transcodeToWhatsApp } from "@/lib/export-sticker"
import { MP4_SEAL } from "@/lib/mp4-seal"
import { FILE_ACCEPT, validateSourceFile } from "@/lib/source-file"
import { PUBLISHED_EVENT, publishForm, queueSticker, type StickerDraft } from "@/lib/publish-sticker"
import { armReadySignal } from "@/lib/ready-signal"
import { useBotDown, useBotNumber } from "@/hooks/use-bot-down"
import { useSealedMp4 } from "@/hooks/use-sealed-mp4"
import { readMp4Info } from "@/lib/mp4"
import { EDITOR_CLIP_SECONDS, needsSeparateWhatsappFile, WHATSAPP_CLIP_SECONDS } from "@/lib/sticker-versions"
import { formatSpeed, maxSelectionSeconds, outputSeconds, SPEEDS } from "@/lib/speed"
import { authClient } from "@/lib/auth-client"
import type { Visibility } from "@/lib/visibility"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"
import { CreateQuotaBar, CreditPriceLine, useBotRequest } from "@/components/credits/create-quota"
import { SaveToPack } from "@/components/packs/save-to-pack"
import { InviteNudge } from "@/components/invite/invite-nudge"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { canCapturePreview, captureTrim } from "@/components/editor/capture"
import { CropStage } from "@/components/editor/crop-stage"
import { LinkRequest } from "@/components/editor/link-request"
import { captureThumbnail, readSource } from "@/components/editor/source"
import { TrimBar } from "@/components/editor/trim-bar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { track, videoOrigin } from "@/lib/analytics"

type Source = Awaited<ReturnType<typeof readSource>>
type Phase = "pick" | "edit" | "exporting" | "done"
type PublishState =
  | { status: "idle" }
  | { status: "publishing"; progress: number }
  | { status: "published"; id: string }
  | { status: "queued"; draftId: string }
  | { status: "unavailable"; message: string }
  | { status: "failed"; message: string }

const VISIBILITY_OPTIONS: { value: Visibility; label: string; hint: string }[] = [
  { value: "publica", label: "Pública", hint: "Aparece no feed e na busca para todo mundo." },
  { value: "privada", label: "Privada", hint: "Fica fora do feed e da busca. Não é secreta: quem tiver o código dela também consegue abrir." },
]

/**
 * Cada clique em "Criar figurinha" começa vazio. Com cacheComponents o Next guarda a página no
 * <Activity> e devolveria a última figurinha; o bfcacheId muda a cada navegação nova e só se mantém
 * no voltar/avançar do navegador.
 */
export function VideoEditor() {
  const { bfcacheId } = useRouter()
  return (
    <>
      <CreateQuotaBar />
      <Editor key={bfcacheId} />
    </>
  )
}

function Editor() {
  const { data: session, isPending: sessionPending } = authClient.useSession()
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
  const [end, setEnd] = useState(EDITOR_CLIP_SECONDS)
  const [current, setCurrent] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [center, setCenter] = useState({ x: 0, y: 0 })
  const [muted, setMuted] = useState(true)
  const [title, setTitle] = useState("")
  const [titleMissing, setTitleMissing] = useState(false)
  const [category, setCategory] = useState<string | null>(null)
  const [categoryMissing, setCategoryMissing] = useState(false)
  const [visibility, setVisibility] = useState<Visibility>("publica")
  // Link do TikTok/Instagram de onde veio o vídeo (nulo para vídeo do aparelho): a busca do feed acha por ele.
  const [originLink, setOriginLink] = useState<string | null>(null)
  const logado = Boolean(session?.user)

  function failSticker(erro: string, origem = videoOrigin(originLink)) {
    track("figurinha_falhou", { erro, origem, logado })
  }
  const categoryRef = useRef<HTMLFieldSetElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef<HTMLElement>(null)
  const publishArgs = useRef<[string, Blob, Blob | null, Blob | null] | null>(null)
  const [status, setStatus] = useState("")
  const [progress, setProgress] = useState(0)
  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null)
  // Cópia com selo do MP4 do WhatsApp (lib/mp4-seal.ts); só existe com a chave ligada.
  const [sealedUrl, setSealedUrl] = useState<string | null>(null)
  const sealedRef = useRef<string | null>(null)
  const withSeal = useSealedMp4()
  const [publish, setPublish] = useState<PublishState>({ status: "idle" })

  useEffect(() => {
    sourceRef.current = source
    resultRef.current = resultUrl
    whatsappRef.current = whatsappUrl
    sealedRef.current = sealedUrl
  }, [resultUrl, sealedUrl, source, whatsappUrl])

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

  // A prévia toca na velocidade escolhida, para ouvir como a figurinha vai ficar.
  useEffect(() => {
    const video = videoRef.current
    if (!video || phase !== "edit") return
    video.preservesPitch = true
    video.playbackRate = speed
  }, [phase, speed, source])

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
      if (sealedRef.current) URL.revokeObjectURL(sealedRef.current)
    }
  }, [])

  // A fila publicou a figurinha que ficou esperando a internet.
  useEffect(() => {
    const onPublished = (event: Event) => {
      const { draftId, id } = (event as CustomEvent<{ draftId: string; id: string }>).detail
      setPublish((state) =>
        state.status === "queued" && state.draftId === draftId ? { status: "published", id } : state,
      )
    }
    window.addEventListener(PUBLISHED_EVENT, onPublished)
    return () => window.removeEventListener(PUBLISHED_EVENT, onPublished)
  }, [])

  async function accept(file: File, link?: string) {
    const message = validateSourceFile(file)
    if (message) {
      setError(message)
      failSticker("arquivo", link ? videoOrigin(link) : "arquivo")
      return
    }
    setError(null)
    setReading(true)
    try {
      const next = await readSource(file)
      if (next.duration < MIN_DURATION_SECONDS) {
        URL.revokeObjectURL(next.url)
        setError("Esse vídeo é curto demais.")
        failSticker("curto", link ? videoOrigin(link) : "arquivo")
        return
      }
      setSource((previous) => {
        if (previous) URL.revokeObjectURL(previous.url)
        return next
      })
      setStart(0)
      setEnd(Math.min(EDITOR_CLIP_SECONDS, next.duration))
      setSpeed(1)
      setZoom(1)
      setCenter({ x: next.width / 2, y: next.height / 2 })
      setMuted(false)
      setTitle("")
      setTitleMissing(false)
      setCategory(null)
      setCategoryMissing(false)
      setVisibility("publica")
      setOriginLink(link ?? null)
      setPhase("edit")
      const heavyPhone =
        isIOSDevice() || file.size > 40 * 1024 * 1024 || next.width * next.height > 1280 * 720
      if (!heavyPhone) void loadWarmup()
    } catch {
      setError("Não consegui ler esse vídeo. Tenta outro MP4, MOV ou WebM.")
      failSticker("leitura", link ? videoOrigin(link) : "arquivo")
    } finally {
      setReading(false)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  async function onExport() {
    if (!source) return
    if (!isValidTitle(sanitizeTitle(title))) {
      setTitleMissing(true)
      titleRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
      titleRef.current?.focus({ preventScroll: true })
      return
    }
    if (!category) {
      setCategoryMissing(true)
      categoryRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
      categoryRef.current?.querySelector("button")?.focus({ preventScroll: true })
      return
    }
    const ready = armReadySignal()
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
    // duration é o trecho do original; a figurinha dura duration / speed, no máximo 5s (o arquivo do WhatsApp sai com 4,9s).
    const duration = Math.min(
      maxSelectionSeconds(speed, source.duration),
      Math.max(MIN_DURATION_SECONDS * speed, end - start),
    )
    const finalSeconds = outputSeconds(duration, speed)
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
            speed,
            onProgress: setProgress,
          })
          capturingRef.current = false
          setStatus("Convertendo para o formato do WhatsApp…")
          setProgress(0.2)
          const parked = parkVideo(video)
          try {
            const extension = recorded.type.includes("mp4") ? "mp4" : "webm"
            blob = await transcodeToWhatsApp(recorded, `gravacao.${extension}`, undefined, finalSeconds)
          } catch (transcodeError) {
            parked.restore()
            throw transcodeError
          }
        } catch (captureError) {
          capturingRef.current = false
          console.error(captureError)
          setStatus("A gravação da prévia falhou. Tentando converter o arquivo…")
          blob = await exportSourceFile(source.file, start, duration, crop, speed)
        }
      } else {
        setStatus("Exportando no seu celular…")
        blob = await exportSourceFile(source.file, start, duration, crop, speed)
      }
      const full = blob
      let whatsapp: Blob | null = full
      // Decide pela duração de verdade do arquivo, não só pelo trecho escolhido: se ele saiu mais longo (gravação
      // que atrasou), o servidor recusaria a versão do WhatsApp.
      const realSeconds = readMp4Info(new Uint8Array(await full.arrayBuffer())).duration ?? finalSeconds
      if (needsSeparateWhatsappFile(Math.max(finalSeconds, realSeconds))) {
        setStatus("Cortando os primeiros 5 segundos para o WhatsApp…")
        setProgress(0.92)
        try {
          whatsapp = await clipEncoded(full, WHATSAPP_CLIP_SECONDS)
        } catch (clipError) {
          console.error(clipError)
          whatsapp = null
        }
      }
      if (whatsapp && whatsapp.size > MAX_PUBLISH_VIDEO_BYTES) {
        whatsapp = null
      }
      let sealed: Blob | null = null
      if (MP4_SEAL && whatsapp) {
        setStatus("Preparando a versão com selo…")
        setProgress(0.96)
        try {
          sealed = await sealEncoded(whatsapp)
        } catch (sealError) {
          // Sem a cópia com selo, a figurinha sai só com o arquivo limpo, como antes da chave.
          console.error(sealError)
        }
        if (sealed && sealed.size > MAX_PUBLISH_VIDEO_BYTES) sealed = null
      }
      const fullUrl = URL.createObjectURL(full)
      const waUrl = whatsapp && whatsapp !== full ? URL.createObjectURL(whatsapp) : whatsapp ? fullUrl : null
      setResultUrl(fullUrl)
      setWhatsappUrl(waUrl)
      setSealedUrl(sealed ? URL.createObjectURL(sealed) : null)
      setPhase("done")
      ready.play()
      track("figurinha_criada", {
        origem: videoOrigin(originLink),
        duracao: Math.round(finalSeconds * 10) / 10,
        velocidade: speed,
        logado,
        // A escolhida na hora de exportar: pública vai para o feed (feed_figurinha_publicada sai do servidor).
        visibilidade: visibility,
      })
      if (full.size > MAX_PUBLISH_VIDEO_BYTES || !whatsapp) {
        setPublish({
          status: "failed",
          message: !whatsapp
            ? "Não consegui cortar a versão de 5s. A prévia é o trecho inteiro; tenta exportar de novo para o WhatsApp."
            : "A figurinha ficou pesada demais para enviar. Dá para baixar mesmo assim.",
        })
        return
      }
      publishArgs.current = [crypto.randomUUID(), full, whatsapp === full ? null : whatsapp, sealed]
      void publishSticker(...publishArgs.current)
    } catch (exportError) {
      ready.cancel()
      console.error(exportError)
      failSticker("exportacao")
      setPhase("edit")
      setError(
        exportError instanceof Error && /Não consegui|aparelho|prévia|HEVC/i.test(exportError.message)
          ? exportError.message
          : "Não consegui exportar neste aparelho. Tenta um vídeo mais curto ou outro navegador.",
      )
    }
  }

  async function publishSticker(draftId: string, video: Blob, whatsapp: Blob | null, sealed: Blob | null) {
    setPublish({ status: "publishing", progress: 0 })
    let thumb: Blob
    try {
      thumb = await thumbnailFromBlob(video)
    } catch (thumbError) {
      console.error(thumbError)
      setPublish({
        status: "failed",
        message: "Não consegui gerar a capa da figurinha. Toca em tentar de novo ou baixa o arquivo.",
      })
      return
    }
    if (thumb.size > MAX_PUBLISH_THUMB_BYTES) {
      setPublish({
        status: "failed",
        message: "A capa ficou pesada demais. A figurinha está pronta para baixar.",
      })
      return
    }
    setPublish({ status: "publishing", progress: 0 })
    const draft: StickerDraft = {
      id: draftId,
      userId: session?.user.id ?? null,
      video,
      whatsapp,
      sealed,
      thumb,
      title: title.trim(),
      category: category ?? "",
      visibility,
      origin: originLink,
    }
    if (!navigator.onLine) {
      await keepForLater(draft)
      return
    }
    try {
      const response = await uploadWithProgress("/api/stickers", publishForm(draft), (progress) =>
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
      await keepForLater(draft)
    }
  }

  async function keepForLater(draft: StickerDraft) {
    // Antes de guardar: a fila pode publicar na hora e avisar este estado.
    setPublish({ status: "queued", draftId: draft.id })
    try {
      await queueSticker(draft)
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
    setSealedUrl((url) => {
      if (url) URL.revokeObjectURL(url)
      return null
    })
    setPublish({ status: "idle" })
    setError(null)
    setStatus("")
  }

  const isPrivate = visibility === "privada"
  const signedIn = Boolean(session)
  const keepHint = signedIn
    ? "Ela fica guardada em Minhas figurinhas, onde dá para trocar entre pública e privada."
    : isPrivate
      ? "Você não está conectado: para achá-la depois, entre antes de criar ou salve num pacote."
      : "Você não está conectado: entre antes de criar para guardá-la em Minhas figurinhas."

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
        <LinkRequest onFile={accept} busy={reading} />
        <div className="my-5 flex items-center gap-3 text-sm text-[#111B21]/50" aria-hidden="true">
          <span className="h-px flex-1 bg-[#111B21]/10" />
          ou
          <span className="h-px flex-1 bg-[#111B21]/10" />
        </div>
        <label
          className={`relative flex min-h-16 cursor-pointer items-center gap-3 rounded-[1.75rem] border-2 border-dashed px-5 py-4 transition-colors ${
            over ? "border-[#25D366] bg-[#E6FFDA]" : "border-[#111B21]/15 bg-white/60 hover:border-[#008069]/40"
          }`}
        >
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
          <span className="pointer-events-none grid size-11 shrink-0 place-items-center rounded-full bg-[#F0EBE3] text-[#103928]">
            {reading ? <Spinner /> : <AnimatedIcon icon={UploadIcon} />}
          </span>
          <span className="pointer-events-none min-w-0">
            <span className="block font-semibold">
              {reading ? "Lendo o vídeo…" : over ? "Pode soltar" : "Enviar um vídeo do celular"}
            </span>
            <span className="block text-sm text-[#111B21]/60">MP4, MOV ou WebM, até 100 MB. Também dá para arrastar.</span>
          </span>
        </label>
        {sessionPending || signedIn ? null : (
          <p className="mt-4 text-sm text-[#111B21]/70">
            <Link
              href="/entrar?volta=%2Fcriar"
              className="font-semibold text-[#008069] underline-offset-4 hover:underline"
            >
              Entre
            </Link>{" "}
            antes de criar para guardar tudo em Minhas figurinhas.
          </p>
        )}
        {error ? (
          <p role="alert" className="mt-4 text-sm font-medium text-[#9b1c1c]">
            {error}
          </p>
        ) : null}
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
          <PublishChip state={publish} isPrivate={isPrivate} />
        </div>
        <div className="grid content-start gap-3">
          <h2 className="text-xl font-semibold">Figurinha pronta</h2>
          <PublishStatus state={publish} isPrivate={isPrivate} signedIn={signedIn} onRetry={retryPublish} />
          <ReceiveAction
            publish={publish}
            downloadHref={withSeal && sealedUrl ? sealedUrl : (whatsappUrl ?? resultUrl)}
            comSelo={Boolean(withSeal && sealedUrl)}
          />
          {publish.status === "published" && signedIn ? (
            <InviteNudge stickerId={publish.id} isPrivate={isPrivate} />
          ) : null}
          <Button type="button" variant="outline" className="h-14 bg-white text-base" onClick={reset}>
            Fazer outra
            <AnimatedIcon icon={RotateCCWIcon} />
          </Button>
        </div>
      </section>
    )
  }

  const heavy = source.file.size > 40 * 1024 * 1024 || isIOSDevice()

  return (
    <section className="mt-6 grid gap-6 pb-[calc(10rem+var(--cookie-offset,0px))] lg:grid-cols-[minmax(0,440px)_1fr] lg:items-start lg:pb-0">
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
          maxSelection={maxSelectionSeconds(speed, source.duration)}
          speed={speed}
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
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Velocidade</legend>
          <div className="grid grid-cols-5 gap-2" data-testid="speed-picker">
            {SPEEDS.map((option) => {
              const selected = speed === option
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={selected}
                  disabled={phase === "exporting"}
                  onClick={() => {
                    // Mantém o início e ajusta o fim ao novo limite: 5s de figurinha nessa velocidade.
                    const limit = maxSelectionSeconds(option, source.duration)
                    const minimum = Math.min(MIN_DURATION_SECONDS * option, source.duration)
                    const span = Math.min(limit, Math.max(minimum, end - start))
                    const nextStart = Math.max(0, Math.min(start, source.duration - span))
                    setSpeed(option)
                    setStart(nextStart)
                    setEnd(nextStart + span)
                    const video = videoRef.current
                    if (video && (video.currentTime < nextStart || video.currentTime > nextStart + span)) {
                      video.currentTime = nextStart
                    }
                  }}
                  className={`h-11 touch-manipulation rounded-2xl border text-sm font-semibold transition-colors ${
                    selected
                      ? "border-[#25D366]/50 bg-[#E6FFDA] text-[#103928]"
                      : "border-[#111B21]/15 bg-white text-[#111B21] hover:border-[#008069]/50"
                  }`}
                >
                  {formatSpeed(option)}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#111B21]/60">
            Acelerar cabe mais do vídeo nos 5 segundos que o WhatsApp toca: a 2x dá para escolher até 9,8s.
          </p>
        </fieldset>
        <div className="grid gap-2">
          <Label htmlFor="titulo">Nome da figurinha</Label>
          <Input
            ref={titleRef}
            id="titulo"
            value={title}
            required
            minLength={TITLE_MIN_LENGTH}
            maxLength={TITLE_MAX_LENGTH}
            placeholder="Ex.: risada da tia"
            className="h-12 text-base"
            aria-invalid={titleMissing || undefined}
            aria-describedby={titleMissing ? "titulo-erro titulo-dica" : "titulo-dica"}
            onChange={(event) => {
              setTitle(event.target.value)
              if (titleMissing && isValidTitle(sanitizeTitle(event.target.value))) setTitleMissing(false)
            }}
          />
          {titleMissing ? (
            <p id="titulo-erro" role="alert" className="text-sm font-medium text-[#9b1c1c]">
              {TITLE_REQUIRED_MESSAGE}
            </p>
          ) : null}
          <p id="titulo-dica" className="text-xs text-[#111B21]/60">
            Escreva o que ela diz ou mostra. É pelo nome que as pessoas acham a figurinha na busca e no Google.
          </p>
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
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Quem pode ver</legend>
          <div className="grid gap-2 sm:grid-cols-2" data-testid="visibility-picker">
            {VISIBILITY_OPTIONS.map((option) => {
              const selected = visibility === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  disabled={phase === "exporting"}
                  onClick={() => setVisibility(option.value)}
                  className={`touch-manipulation rounded-2xl border px-4 py-3 text-left transition-colors ${
                    selected
                      ? "border-[#25D366]/50 bg-[#E6FFDA] text-[#103928]"
                      : "border-[#111B21]/15 bg-white text-[#111B21] hover:border-[#008069]/50"
                  }`}
                >
                  <span className="block text-sm font-semibold">{option.label}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed opacity-70">{option.hint}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
        <p className="text-sm leading-relaxed text-[#111B21]/70">
          O corte acontece neste aparelho e o vídeo original não fica salvo.{" "}
          {isPrivate
            ? "Ao exportar, a figurinha fica fora do feed e da busca. Ela tem até 5 segundos, o limite do WhatsApp."
            : "Ao exportar, a figurinha entra no feed pública, com até 5 segundos, o mesmo que chega no WhatsApp."}{" "}
          {sessionPending ? null : keepHint}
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
      {/* Fica acima da barra de navegação; o espaço embaixo é do círculo "Criar", que sobe além dela. */}
      <div
        data-export-bar=""
        className="fixed inset-x-0 z-30 border-t border-black/5 bg-[#FCF5EB]/95 p-3 pb-9 backdrop-blur lg:hidden"
        style={{ bottom: "calc(var(--bottom-nav-height) + var(--cookie-offset, 0px))" }}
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

/** Status da publicação no feed, com o envio em porcentagem e o que muda quando termina. */
function PublishStatus({
  state,
  isPrivate,
  signedIn,
  onRetry,
}: {
  state: PublishState
  isPrivate: boolean
  signedIn: boolean
  onRetry: () => void
}) {
  if (state.status === "idle") return null
  if (state.status === "publishing") {
    const sending = state.progress < 1
    const percent = Math.round(state.progress * 100)
    return (
      <div data-testid="publish-status" aria-live="polite" className="rounded-2xl bg-white p-4 ring-1 ring-[#111B21]/8">
        <div className="flex items-center gap-2.5">
          <Spinner className="text-[#008069]" />
          <p className="flex-1 text-sm font-semibold">
            {isPrivate
              ? sending
                ? "Enviando a figurinha…"
                : "Quase lá, salvando…"
              : sending
                ? "Publicando no feed…"
                : "Quase lá, salvando no feed…"}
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
          Assim que {isPrivate ? "salvar" : "publicar"}, o botão do WhatsApp libera.
        </p>
      </div>
    )
  }
  if (state.status === "published") {
    return (
      <div
        data-testid="publish-status"
        aria-live="polite"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-[#E6FFDA] p-4 text-[#103928]"
      >
        <AnimatedIcon icon={ClapIcon} autoplay className="text-[#008069]" />
        <p className="flex-1 text-sm font-semibold">
          {isPrivate ? "Salva como privada. Não aparece no feed." : "Publicada. Já está no feed."}
        </p>
        <SaveToPack
          stickerId={state.id}
          title="Sua figurinha"
          trigger={
            <button type="button" className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
              Salvar no pacote
            </button>
          }
        />
        {signedIn ? (
          <Link href="/figurinhas" className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
            Minhas figurinhas
          </Link>
        ) : null}
        {isPrivate ? null : (
          <Link href={`/feed/${state.id}`} className="text-sm font-semibold text-[#008069] underline-offset-4 hover:underline">
            Ver
          </Link>
        )}
      </div>
    )
  }
  if (state.status === "queued") {
    return (
      <div
        data-testid="publish-status"
        aria-live="polite"
        className="flex items-start gap-2.5 rounded-2xl bg-white p-4 text-sm leading-relaxed ring-1 ring-[#111B21]/8"
      >
        <AnimatedIcon icon={CircleAlertIcon} autoplay className="mt-0.5 text-[#008069]" />
        <p className="flex-1">
          Sem internet. A figurinha ficou guardada neste aparelho e será {isPrivate ? "salva" : "publicada"} quando a
          conexão voltar e o app estiver aberto.
        </p>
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
      <AnimatedIcon icon={CircleAlertIcon} autoplay className="mt-0.5" />
      <p className="flex-1 text-sm leading-relaxed">{state.message}</p>
      {state.status === "failed" ? (
        <button type="button" onClick={onRetry} className="shrink-0 text-sm font-semibold underline underline-offset-4">
          Tentar de novo
        </button>
      ) : null}
    </div>
  )
}

/**
 * Uma ação só: receber a figurinha com som pelo nosso número. Sem publicação ou sem número
 * configurado, o arquivo é baixado, para a figurinha não se perder.
 */
function ReceiveAction({
  publish,
  downloadHref,
  comSelo,
}: {
  publish: PublishState
  downloadHref: string
  comSelo: boolean
}) {
  const botDown = useBotDown()
  const botNumber = useBotNumber()
  const request = useBotRequest({
    stickerId: publish.status === "published" ? publish.id : null,
    number: botNumber,
    lugar: "criar",
    downloadHref,
    onOpen: () => track("bot_pedido_aberto", { lugar: "criar", com_selo: comSelo }),
  })
  const primary =
    "inline-flex h-14 w-full touch-manipulation items-center justify-center gap-2.5 rounded-full bg-[#25D366] px-5 text-base font-semibold text-[#111B21] transition-colors hover:bg-[#1ebe5d]"
  if (publish.status === "idle" || publish.status === "publishing") {
    return (
      <button type="button" disabled data-testid="receive-pending" className={`${primary} cursor-wait opacity-60`}>
        <Spinner />
        Preparando para o WhatsApp…
      </button>
    )
  }
  const botHref = publish.status === "published" && !botDown ? soundStickerChatHref(publish.id, botNumber) : null
  if (botHref) {
    return (
      <div className="grid gap-2">
        <a
          href={botHref}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="receive-sound-sticker"
          className={primary}
          onClick={request.onClick}
        >
          <WhatsappIcon className="size-6" />
          Receber no WhatsApp
        </a>
        {request.sheet}
        <p className="text-center text-sm text-[#111B21]/65">
          Abre a conversa com a mensagem pronta. Envie e a figurinha chega com som.
        </p>
        <CreditPriceLine lugar="criar" />
        <WhatsappConfirmHint />
      </div>
    )
  }
  return (
    <div className="grid gap-2">
      <a
        data-testid="download-sticker"
        href={downloadHref}
        download="figurinha-com-audio-whatsapp.mp4"
        className={primary}
        onClick={() => track("mp4_baixado", { botao: "baixar", com_selo: comSelo })}
      >
        <AnimatedIcon icon={DownloadIcon} />
        Baixar figurinha
      </a>
      {botDown ? (
        <p data-testid="bot-down-hint" className="text-center text-sm text-[#111B21]/65">
          Nosso número do WhatsApp está fora do ar. Baixe agora; quando ele voltar, dá para receber com som
          {publish.status === "published" ? " a partir da figurinha salva." : "."}
        </p>
      ) : null}
    </div>
  )
}

/** Selo sobre o vídeo pronto: no celular, o quadro de status fica abaixo da dobra. */
function PublishChip({ state, isPrivate }: { state: PublishState; isPrivate: boolean }) {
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
          <AnimatedIcon icon={CompassIcon} size={16} autoplay />
          {isPrivate ? "Privada" : "No feed"}
        </>
      ) : (
        <>
          <Spinner size={16} />
          {isPrivate ? "Salvando" : "Publicando"}
          {state.progress > 0 && state.progress < 1 ? ` ${Math.round(state.progress * 100)}%` : "…"}
        </>
      )}
    </span>
  )
}

/** Sem resposta nesse tempo, a publicação vira erro com "Tentar de novo" em vez de girar para sempre. */
const UPLOAD_TIMEOUT_MS = 120_000
const THUMB_TIMEOUT_MS = 10_000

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
    request.ontimeout = () => reject(new Error("timeout"))
    request.timeout = UPLOAD_TIMEOUT_MS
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

/**
 * Capa da figurinha a partir do MP4 exportado. O Safari do iPhone às vezes não carrega um vídeo fora da
 * tela até alguém dar play, então damos um play mudo e desistimos depois de THUMB_TIMEOUT_MS.
 */
async function thumbnailFromBlob(blob: Blob) {
  const url = URL.createObjectURL(blob)
  const video = document.createElement("video")
  video.muted = true
  video.defaultMuted = true
  video.playsInline = true
  video.setAttribute("playsinline", "")
  video.setAttribute("muted", "")
  video.preload = "auto"
  video.style.cssText = "position:fixed;width:8px;height:8px;left:0;top:0;opacity:0;pointer-events:none"
  document.body.appendChild(video)
  video.src = url
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("thumb timeout")), THUMB_TIMEOUT_MS)
  })
  try {
    return await Promise.race([timeout, grabFrame(video)])
  } finally {
    clearTimeout(timer)
    video.pause()
    video.remove()
    URL.revokeObjectURL(url)
  }
}

async function grabFrame(video: HTMLVideoElement) {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve()
      video.onerror = () => reject(new Error("thumb"))
      video.load()
      void video.play().then(
        () => video.pause(),
        () => undefined,
      )
    })
  }
  video.pause()
  const target = Math.min(0.15, (video.duration || 0.2) / 2)
  if (Math.abs(video.currentTime - target) > 0.01) {
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve()
      // Alguns navegadores não disparam seeked; o quadro atual serve de capa.
      setTimeout(resolve, 1500)
      video.currentTime = target
    })
  }
  return captureThumbnail(video, { x: 0, y: 0, size: Math.min(video.videoWidth, video.videoHeight) || 512 })
}

function loadWarmup() {
  return import("@/lib/export-sticker").then((mod) => mod.loadFfmpeg()).catch(() => undefined)
}
