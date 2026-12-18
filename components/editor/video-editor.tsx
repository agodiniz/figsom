"use client"

import { ChevronLeft, FolderPlus, Pencil, RotateCcw, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { Spinner } from "@/components/icons/spinner"
import { UploadIcon } from "@/components/icons/upload"
import { CreateQuotaBar } from "@/components/credits/create-quota"
import { captureFrameCover, imageFileCover } from "@/components/editor/cover"
import { DetailsStep, missingLabel } from "@/components/editor/details-step"
import { LinkRequest } from "@/components/editor/link-request"
import { PreviewStage, type StagePosition } from "@/components/editor/preview-stage"
import { PublishStatus, ReceiveAction, type PublishState } from "@/components/editor/publish-status"
import { thumbnailFromBlob, uploadWithProgress } from "@/components/editor/publish-upload"
import { readSource } from "@/components/editor/source"
import { useStripFrames } from "@/components/editor/strip-frames"
import {
  CoverPanel,
  PositionPanel,
  SpeedPanel,
  ToolBar,
  ToolSheet,
  type Tool,
} from "@/components/editor/tool-panels"
import { TrimStrip } from "@/components/editor/trim-strip"
import { InviteNudge } from "@/components/invite/invite-nudge"
import { PaleTrees, StringLights } from "@/components/natal/decor"
import { SaveToPack } from "@/components/packs/save-to-pack"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { useSealedMp4 } from "@/hooks/use-sealed-mp4"
import { track, videoOrigin } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import { MAX_PUBLISH_THUMB_BYTES, MAX_PUBLISH_VIDEO_BYTES, MIN_DURATION_SECONDS } from "@/lib/constants"
import { computeCrop } from "@/lib/crop"
import { canWarmFfmpeg, startEditorPerf, type PerfSession } from "@/lib/editor/perf"
import { runExport, type ExportStage } from "@/lib/editor/run-export"
import { isIOSDevice } from "@/lib/export-plan"
import { PUBLISHED_EVENT, publishForm, queueSticker, type StickerDraft } from "@/lib/publish-sticker"
import { armReadySignal } from "@/lib/ready-signal"
import { isValidTitle, sanitizeTitle } from "@/lib/sanitize"
import { copySourceToMemory, errorCause, FILE_ACCEPT, validateSourceFile } from "@/lib/source-file"
import { maxSelectionSeconds } from "@/lib/speed"
import { changeSpeed, clampCover, initialTrim, type TrimState } from "@/lib/trim"
import type { Visibility } from "@/lib/visibility"

type Source = Awaited<ReturnType<typeof readSource>>
type Phase = "pick" | "edit" | "details" | "exporting" | "done"
type Cover = { kind: "frame"; time: number | null } | { kind: "image"; blob: Blob; url: string }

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

/** Cartão de Natal que recebe a figurinha criada. Sem passo de nome e categoria, e sem cota diária. */
export type CardTarget = {
  /** Null enquanto o cartão não está numa conta. */
  id: string | null
  onSticker: (sticker: { id: string; title: string | null; thumbnailUrl: string; videoUrl: string; claim?: string }) => void
}

export function CardStickerEditor({ card }: { card: CardTarget }) {
  return <Editor card={card} />
}

/**
 * Editor v4: passo 1 (editar) e passo 2 (dados) em tela cheia, depois a figurinha pronta. Feito para celular fraco:
 * a prévia, a tira e o formulário são componentes separados e memorizados, e nada que muda a cada quadro (agulha,
 * arraste, pinça) passa pelo estado do React. O ffmpeg só carrega no passo 2, em aparelho com folga.
 */
function Editor({ card }: { card?: CardTarget }) {
  const { data: session, isPending: sessionPending } = authClient.useSession()
  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const categoryRef = useRef<HTMLFieldSetElement>(null)
  const doneRef = useRef<HTMLElement>(null)
  const playheadRef = useRef<((time: number) => void) | null>(null)
  const scrubbingRef = useRef(false)
  const capturingRef = useRef(false)
  const perfRef = useRef<PerfSession | null>(null)
  const leavingRef = useRef(false)
  const trackTimer = useRef(0)

  const [phase, setPhase] = useState<Phase>("pick")
  const [source, setSource] = useState<Source | null>(null)
  const [pickError, setPickError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [over, setOver] = useState(false)
  const [playingOnce, setPlayingOnce] = useState(false)

  const [trim, setTrim] = useState<TrimState>(() => initialTrim(5))
  const [speed, setSpeed] = useState(1)
  const [position, setPosition] = useState<StagePosition>({ zoom: 1, x: 0, y: 0 })
  const [muted, setMuted] = useState(false)
  const [soundHint, setSoundHint] = useState(false)
  const [cover, setCover] = useState<Cover>({ kind: "frame", time: null })
  const [coverShot, setCoverShot] = useState<{ blob: Blob; url: string } | null>(null)

  const [tool, setTool] = useState<Tool | null>(null)
  const [speedDraft, setSpeedDraft] = useState(1)
  const [positionBefore, setPositionBefore] = useState<StagePosition | null>(null)
  /** Trecho de quando o painel de velocidade abriu: a escolha muda o trecho na hora e o ✕ volta a ele. */
  const [trimBefore, setTrimBefore] = useState<TrimState | null>(null)
  const [coverDraft, setCoverDraft] = useState(0)
  const [coverError, setCoverError] = useState<string | null>(null)

  const [title, setTitle] = useState("")
  const [titleError, setTitleError] = useState(false)
  const [category, setCategory] = useState<string | null>(null)
  const [categoryError, setCategoryError] = useState(false)
  const [chosenVisibility, setVisibility] = useState<Visibility>("publica")
  // Privada é só com conta: sem conta, a figurinha volta para a página dela no feed depois do cadastro, e a privada
  // não abriria para quem ainda não é dona.
  const privateLocked = !session
  const visibility: Visibility = privateLocked ? "publica" : chosenVisibility
  // Link do TikTok/Instagram de onde veio o vídeo (nulo para vídeo do aparelho): a busca do feed acha por ele.
  const [originLink, setOriginLink] = useState<string | null>(null)

  const [status, setStatus] = useState("")
  const [progress, setProgress] = useState(0)
  const [exportError, setExportError] = useState<string | null>(null)
  const [discardOpen, setDiscardOpen] = useState(false)

  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null)
  // Cópia com selo do MP4 do WhatsApp (lib/mp4-seal.ts); só existe com a chave ligada.
  const [sealedUrl, setSealedUrl] = useState<string | null>(null)
  const withSeal = useSealedMp4()
  const [publish, setPublish] = useState<PublishState>({ status: "idle" })
  const publishArgs = useRef<[string, Blob, Blob | null, Blob | null, Blob | null] | null>(null)

  const logado = Boolean(session?.user)
  const editing = phase === "edit" || phase === "details" || phase === "exporting"
  const trimRef = useRef(trim)
  const urlsRef = useRef<string[]>([])

  useLayoutEffect(() => {
    trimRef.current = trim
  }, [trim])

  // Guarda as URLs locais para soltar quando o editor sai da tela.
  useEffect(() => {
    urlsRef.current = [
      source?.url,
      resultUrl,
      whatsappUrl,
      sealedUrl,
      coverShot?.url,
      cover.kind === "image" ? cover.url : undefined,
    ].filter((url): url is string => Boolean(url))
  }, [cover, coverShot, resultUrl, sealedUrl, source, whatsappUrl])

  useEffect(
    () => () => {
      for (const url of new Set(urlsRef.current)) URL.revokeObjectURL(url)
      perfRef.current?.stop("saiu")
      window.clearTimeout(trackTimer.current)
    },
    [],
  )

  function failSticker(erro: string, origem = videoOrigin(originLink), detail: Record<string, string> = {}) {
    track("figurinha_falhou", { erro, origem, logado, ...detail })
  }

  /** Eventos de mudança no passo 1 saem só depois que a pessoa para de mexer. */
  function trackSoon(event: "trecho_alterado" | "zoom_alterado", properties: Record<string, number>) {
    window.clearTimeout(trackTimer.current)
    trackTimer.current = window.setTimeout(() => track(event, properties), 1500)
  }

  // Laço da prévia: volta ao início do trecho e move a agulha da tira. Usa o callback por quadro do vídeo quando o
  // navegador tem (mais barato e preciso que timeupdate) e nunca renderiza o React.
  useEffect(() => {
    const video = videoRef.current
    if (!video || phase !== "edit") return
    let handle = 0
    let stopped = false
    const tick = (time: number) => {
      const current = trimRef.current
      if (!scrubbingRef.current && !capturingRef.current && !video.paused && time >= current.end - 0.04) {
        video.currentTime = current.start
      }
      playheadRef.current?.(time)
    }
    if (typeof video.requestVideoFrameCallback === "function") {
      const onFrame = (_now: number, metadata: VideoFrameCallbackMetadata) => {
        if (stopped) return
        tick(metadata.mediaTime)
        handle = video.requestVideoFrameCallback(onFrame)
      }
      handle = video.requestVideoFrameCallback(onFrame)
      // Parado, o vídeo não entrega quadros: a agulha segue o tempo nas buscas.
      const onSeeked = () => playheadRef.current?.(video.currentTime)
      video.addEventListener("seeked", onSeeked)
      return () => {
        stopped = true
        video.cancelVideoFrameCallback(handle)
        video.removeEventListener("seeked", onSeeked)
      }
    }
    const onTime = () => tick(video.currentTime)
    video.addEventListener("timeupdate", onTime)
    return () => video.removeEventListener("timeupdate", onTime)
  }, [phase, source])

  // A prévia toca na velocidade escolhida (ou na do painel aberto), para ouvir como a figurinha vai ficar.
  const previewSpeed = tool === "speed" ? speedDraft : speed
  useEffect(() => {
    const video = videoRef.current
    if (!video || !editing) return
    video.preservesPitch = true
    video.playbackRate = previewSpeed
  }, [editing, previewSpeed, source])

  // Tela cheia: a página por trás não rola e o editor acompanha o teclado (a barra de baixo fica logo acima dele).
  useEffect(() => {
    if (!editing) return
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = "hidden"
    const viewport = window.visualViewport
    const fit = () => {
      const element = overlayRef.current
      if (!element || !viewport) return
      element.style.height = `${viewport.height}px`
      element.style.transform = `translateY(${viewport.offsetTop}px)`
      const focused = document.activeElement
      if (focused instanceof HTMLInputElement && element.contains(focused)) {
        focused.scrollIntoView({ block: "center" })
      }
    }
    fit()
    viewport?.addEventListener("resize", fit)
    viewport?.addEventListener("scroll", fit)
    return () => {
      root.style.overflow = previous
      viewport?.removeEventListener("resize", fit)
      viewport?.removeEventListener("scroll", fit)
    }
  }, [editing])

  // Figurinha pronta: volta para o topo do resultado.
  useEffect(() => {
    if (phase === "done") doneRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [phase])

  // A fila publicou a figurinha que ficou esperando a internet.
  useEffect(() => {
    const onPublished = (event: Event) => {
      const { draftId, id } = (event as CustomEvent<{ draftId: string; id: string }>).detail
      setPublish((state) => (state.status === "queued" && state.draftId === draftId ? { status: "published", id } : state))
    }
    window.addEventListener(PUBLISHED_EVENT, onPublished)
    return () => window.removeEventListener(PUBLISHED_EVENT, onPublished)
  }, [])

  // Voltar do aparelho dentro do editor: fecha o painel, volta ao passo 1 ou pergunta antes de descartar.
  const backState = useRef({ phase, tool, cancelTool: () => {} })
  useLayoutEffect(() => {
    // Voltar com um painel aberto é o mesmo que o ✕: desfaz o que mudou nele.
    backState.current = { phase, tool, cancelTool: () => closeTool(false) }
  })
  useEffect(() => {
    if (!editing) return
    leavingRef.current = false
    window.history.pushState({ figsomEditor: true }, "")
    const onPop = () => {
      if (leavingRef.current) {
        leavingRef.current = false
        return
      }
      const current = backState.current
      window.history.pushState({ figsomEditor: true }, "")
      if (current.phase === "exporting") {
        toast("Espera terminar de exportar. Leva só uns segundos.")
        return
      }
      if (current.tool) {
        current.cancelTool()
        return
      }
      if (current.phase === "details") {
        goBackToEdit()
        return
      }
      setDiscardOpen(true)
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
    // Só ao entrar e sair do editor; o resto vem de backState.
  }, [editing])

  // Exportando, fechar a aba perde a figurinha.
  useEffect(() => {
    if (phase !== "exporting") return
    const onLeave = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", onLeave)
    return () => window.removeEventListener("beforeunload", onLeave)
  }, [phase])

  const frames = useStripFrames(source?.url ?? "", source?.duration ?? 1, Boolean(source) && !isIOSDevice(), playingOnce)

  async function accept(file: File, link?: string) {
    const message = validateSourceFile(file)
    if (message) {
      setPickError(message)
      failSticker("arquivo", link ? videoOrigin(link) : "arquivo")
      return
    }
    setPickError(null)
    setReading(true)
    let readProblem: string | null = null
    try {
      // O vídeo de um link já está na memória; o do aparelho é copiado antes que a leitura possa ser negada.
      const local = link ? { file, problem: null } : await copySourceToMemory(file)
      readProblem = local.problem
      const next = await readSource(local.file)
      if (next.duration < MIN_DURATION_SECONDS) {
        URL.revokeObjectURL(next.url)
        setPickError("Esse vídeo é curto demais.")
        failSticker("curto", link ? videoOrigin(link) : "arquivo")
        return
      }
      setSource((previous) => {
        if (previous) URL.revokeObjectURL(previous.url)
        return next
      })
      setTrim(initialTrim(next.duration))
      setSpeed(1)
      setPosition({ zoom: 1, x: next.width / 2, y: next.height / 2 })
      setMuted(false)
      setSoundHint(false)
      replaceCover({ kind: "frame", time: null })
      setCoverShot((shot) => {
        if (shot) URL.revokeObjectURL(shot.url)
        return null
      })
      setTool(null)
      setTitle(card ? "Cartão de Natal" : "")
      setTitleError(false)
      setCategory(card ? "outros" : null)
      setCategoryError(false)
      setVisibility(card ? "privada" : "publica")
      setOriginLink(link ?? null)
      setExportError(null)
      setPlayingOnce(false)
      setPhase("edit")
      perfRef.current?.stop("video_novo")
      perfRef.current = startEditorPerf({ origem: videoOrigin(link), largura: next.width, altura: next.height })
      track("editor_aberto", {
        origem: link ? videoOrigin(link) : "arquivo",
        duracao: Math.round(next.duration * 10) / 10,
        ...(readProblem ? { falha_leitura: readProblem } : {}),
      })
    } catch {
      setPickError("Não consegui ler esse vídeo. Tenta outro MP4, MOV ou WebM.")
      failSticker("leitura", link ? videoOrigin(link) : "arquivo", readProblem ? { causa: readProblem } : {})
    } finally {
      setReading(false)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  function replaceCover(next: Cover) {
    setCover((previous) => {
      if (previous.kind === "image" && (next.kind !== "image" || next.url !== previous.url)) URL.revokeObjectURL(previous.url)
      return next
    })
  }

  // ----- Passo 1 -----

  const onPosition = useCallback((next: StagePosition) => {
    setPosition((previous) => {
      if (Math.abs(previous.zoom - next.zoom) > 0.001) trackSoonRef.current("zoom_alterado", { zoom: Math.round(next.zoom * 100) / 100 })
      return next
    })
    setExportError(null)
  }, [])
  const trackSoonRef = useRef(trackSoon)
  useLayoutEffect(() => {
    trackSoonRef.current = trackSoon
  })

  const onToggleMuted = useCallback(() => {
    const video = videoRef.current
    setSoundHint(false)
    setMuted((current) => {
      const next = !current
      if (video) {
        video.muted = next
        if (!next && video.paused) void video.play().catch(() => undefined)
      }
      return next
    })
  }, [])

  const onSoundBlocked = useCallback(() => {
    setMuted(true)
    setSoundHint(true)
  }, [])

  const onPlaying = useCallback(() => setPlayingOnce(true), [])
  const onScrub = useCallback((active: boolean) => {
    scrubbingRef.current = active
  }, [])
  const onTrimCommit = useCallback((next: TrimState) => {
    setTrim(next)
    setExportError(null)
    trackSoonRef.current("trecho_alterado", {
      inicio: Math.round(next.start * 10) / 10,
      duracao: Math.round((next.end - next.start) * 10) / 10,
    })
  }, [])

  const openTool = useCallback(
    (next: Tool) => {
      setCoverError(null)
      if (next === "speed") {
        setSpeedDraft(speed)
        setTrimBefore(trim)
      }
      if (next === "position") setPositionBefore(position)
      if (next === "cover") {
        const time = clampCover(cover.kind === "frame" && cover.time != null ? cover.time : trim.start, trim)
        setCoverDraft(time)
        const video = videoRef.current
        if (video) {
          video.pause()
          video.currentTime = time
        }
      }
      setTool(next)
    },
    [cover, position, speed, trim],
  )

  function closeTool(confirm: boolean) {
    const video = videoRef.current
    if (tool === "speed" && confirm && speedDraft !== speed) {
      setSpeed(speedDraft)
      track("velocidade_escolhida", { velocidade: speedDraft })
    }
    if (tool === "speed" && !confirm && trimBefore) applyTrim(trimBefore)
    if (tool === "position" && !confirm && positionBefore) setPosition(positionBefore)
    if (tool === "cover") {
      if (confirm) {
        replaceCover({ kind: "frame", time: coverDraft })
        track("capa_trocada", { tipo: "quadro" })
      }
      if (video) {
        video.currentTime = trimRef.current.start
        void video.play().catch(() => undefined)
      }
    }
    setTool(null)
  }

  /** Escolher outra velocidade no painel já mostra o trecho novo: a 2x, os 5 s de figurinha pegam 10 s do vídeo. */
  function previewSpeedChoice(next: number) {
    if (!source || !trimBefore) return
    setSpeedDraft(next)
    applyTrim(changeSpeed(trimBefore, speed, next, source.duration))
  }

  function applyTrim(next: TrimState) {
    const moved = next.start !== trimRef.current.start
    trimRef.current = next
    setTrim(next)
    const video = videoRef.current
    if (video && moved) video.currentTime = next.start
  }

  async function onCoverImage(file: File) {
    try {
      const blob = await imageFileCover(file)
      replaceCover({ kind: "image", blob, url: URL.createObjectURL(blob) })
      setCoverError(null)
      track("capa_trocada", { tipo: "imagem" })
      const video = videoRef.current
      if (video) {
        video.currentTime = trimRef.current.start
        void video.play().catch(() => undefined)
      }
      setTool(null)
    } catch (error) {
      setCoverError(error instanceof Error ? error.message : "Não consegui usar essa imagem.")
    }
  }

  async function goToDetails() {
    if (!source) return
    setTool(null)
    setExportError(null)
    const video = videoRef.current
    video?.pause()
    setPhase("details")
    scrollRef.current?.scrollTo({ top: 0 })
    if (canWarmFfmpeg() && !isIOSDevice()) {
      void import("@/lib/export-sticker").then((mod) => mod.loadFfmpeg()).catch(() => undefined)
    }
    if (cover.kind === "frame" && video) {
      const crop = computeCrop(source.width, source.height, position.zoom, position.x, position.y)
      try {
        const blob = await captureFrameCover(video, clampCover(cover.time ?? trim.start, trim), crop)
        setCoverShot((shot) => {
          if (shot) URL.revokeObjectURL(shot.url)
          return { blob, url: URL.createObjectURL(blob) }
        })
      } catch (error) {
        // Sem a capa agora, ela sai do arquivo exportado (thumbnailFromBlob).
        console.error(error)
        setCoverShot(null)
      }
    }
  }

  function goBackToEdit() {
    setPhase("edit")
    const video = videoRef.current
    if (video) {
      video.currentTime = trimRef.current.start
      void video.play().catch(() => undefined)
    }
  }

  function discard() {
    setDiscardOpen(false)
    track("editor_descartado", { passo: phase === "details" ? 2 : 1 })
    perfRef.current?.stop("descartou")
    perfRef.current = null
    leavingRef.current = true
    window.history.back()
    resetAll()
  }

  // ----- Passo 2 -----

  const onTitle = useCallback((value: string) => {
    setTitle(value)
    if (isValidTitle(sanitizeTitle(value))) setTitleError(false)
  }, [])
  const onCategory = useCallback((slug: string) => {
    setCategory(slug)
    setCategoryError(false)
  }, [])
  const onVisibility = useCallback((value: Visibility) => setVisibility(value), [])
  const onChangeCover = useCallback(() => {
    goBackToEditRef.current()
    openToolRef.current("cover")
  }, [])
  const goBackToEditRef = useRef(goBackToEdit)
  const openToolRef = useRef(openTool)
  useLayoutEffect(() => {
    goBackToEditRef.current = goBackToEdit
    openToolRef.current = openTool
  })

  const titleReady = isValidTitle(sanitizeTitle(title))

  async function onExport() {
    if (!source) return
    if (!titleReady || !category) {
      setTitleError(!titleReady)
      setCategoryError(!category)
      track("dados_erro", { campo: !titleReady ? "nome" : "categoria" })
      if (phase !== "details") setPhase("details")
      requestAnimationFrame(() => {
        const target = !titleReady ? titleRef.current : categoryRef.current
        target?.scrollIntoView({ behavior: "smooth", block: "center" })
        if (!titleReady) titleRef.current?.focus({ preventScroll: true })
        else categoryRef.current?.querySelector("button")?.focus({ preventScroll: true })
      })
      return
    }
    const ready = armReadySignal()
    const video = videoRef.current
    const duration = Math.min(
      maxSelectionSeconds(speed, source.duration),
      Math.max(MIN_DURATION_SECONDS * speed, trim.end - trim.start),
    )
    const crop = computeCrop(source.width, source.height, position.zoom, position.x, position.y)
    titleRef.current?.blur()
    setPhase("exporting")
    setProgress(0)
    setStatus("Preparando…")
    setExportError(null)
    perfRef.current?.stop("exportou")
    perfRef.current = null
    if (video) {
      video.muted = false
      setMuted(false)
      try {
        await video.play()
      } catch {
        // A exportação tenta mesmo se o navegador barrar o som.
      }
      video.pause()
    }
    track("exportar_iniciado", { duracao: Math.round((duration / speed) * 10) / 10, velocidade: speed })
    const startedAt = performance.now()
    let stage: ExportStage = "ler_arquivo"
    try {
      const result = await runExport({
        file: source.file,
        width: source.width,
        height: source.height,
        video,
        crop,
        start: trim.start,
        duration,
        speed,
        onStatus: setStatus,
        onProgress: setProgress,
        onStage: (value) => {
          stage = value
        },
        onCapturing: (value) => {
          capturingRef.current = value
        },
        parkVideo: () => parkVideo(video),
      })
      const fullUrl = URL.createObjectURL(result.full)
      const waUrl =
        result.whatsapp && result.whatsapp !== result.full ? URL.createObjectURL(result.whatsapp) : result.whatsapp ? fullUrl : null
      setResultUrl(fullUrl)
      setWhatsappUrl(waUrl)
      setSealedUrl(result.sealed ? URL.createObjectURL(result.sealed) : null)
      setPhase("done")
      ready.play()
      track("figurinha_criada", {
        origem: videoOrigin(originLink),
        duracao: Math.round(result.seconds * 10) / 10,
        velocidade: speed,
        logado,
        ...(card ? { cartao_id: card.id, tag: "natal" } : {}),
        com_marca: !logado,
        // A escolhida na hora de exportar: pública vai para o feed (feed_figurinha_publicada sai do servidor).
        visibilidade: visibility,
        rota: result.route,
        tempo_exportacao_ms: Math.round(performance.now() - startedAt),
      })
      if (result.full.size > MAX_PUBLISH_VIDEO_BYTES || !result.whatsapp) {
        setPublish({
          status: "failed",
          message: !result.whatsapp
            ? "Não consegui cortar a versão de 5s. A prévia é o trecho inteiro; tenta exportar de novo para o WhatsApp."
            : "A figurinha ficou pesada demais para enviar. Dá para baixar mesmo assim.",
        })
        return
      }
      const thumb = cover.kind === "image" ? cover.blob : (coverShot?.blob ?? null)
      publishArgs.current = [
        crypto.randomUUID(),
        result.full,
        result.whatsapp === result.full ? null : result.whatsapp,
        result.sealed,
        thumb,
      ]
      void publishSticker(...publishArgs.current)
    } catch (error) {
      ready.cancel()
      console.error(error)
      const detail = { etapa: stage, causa: errorCause(error) }
      failSticker("exportacao", videoOrigin(originLink), detail)
      const message =
        error instanceof Error && /Não consegui|aparelho|prévia|HEVC/i.test(error.message)
          ? error.message
          : "Não consegui exportar neste aparelho. Tenta um vídeo mais curto ou outro navegador."
      track("exportar_falhou", { velocidade: speed, erro: message.slice(0, 80), ...detail })
      setExportError(message)
      setPhase("edit")
    }
  }

  async function publishSticker(draftId: string, video: Blob, whatsapp: Blob | null, sealed: Blob | null, cover: Blob | null) {
    setPublish({ status: "publishing", progress: 0 })
    let thumb: Blob
    try {
      thumb = cover ?? (await thumbnailFromBlob(video))
    } catch (thumbError) {
      console.error(thumbError)
      setPublish({ status: "failed", message: "Não consegui gerar a capa da figurinha. Toca em tentar de novo ou baixa o arquivo." })
      track("publicacao_falhou", { privacidade: visibility, motivo: "capa" })
      return
    }
    if (thumb.size > MAX_PUBLISH_THUMB_BYTES) {
      setPublish({ status: "failed", message: "A capa ficou pesada demais. A figurinha está pronta para baixar." })
      track("publicacao_falhou", { privacidade: visibility, motivo: "capa_pesada" })
      return
    }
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
      card: card ? (card.id ?? "novo") : undefined,
    }
    // No cartão não há fila: publicada depois, a figurinha não voltaria para ele.
    const offline = async () => {
      if (!card) return keepForLater(draft)
      setPublish({ status: "failed", message: "Sem conexão. Toca em tentar de novo quando a internet voltar." })
    }
    if (!navigator.onLine) {
      await offline()
      return
    }
    try {
      const response = await uploadWithProgress(card ? "/api/stickers?cartao=1" : "/api/stickers", publishForm(draft), (value) =>
        setPublish((state) => (state.status === "publishing" ? { status: "publishing", progress: value } : state)),
      )
      const data = response.data
      if (response.ok && data.id) {
        setPublish({ status: "published", id: data.id, claim: data.claim })
        track("publicacao_concluida", { privacidade: visibility })
        if (card) {
          card.onSticker({
            id: data.id,
            title: data.title ?? null,
            thumbnailUrl: data.thumbnailUrl!,
            videoUrl: data.videoUrl!,
            claim: data.claim,
          })
          resetAll()
        }
        return
      }
      track("publicacao_falhou", { privacidade: visibility, motivo: String(response.status) })
      if (response.status === 503) {
        setPublish({ status: "unavailable", message: data.error ?? "Publicação ainda não configurada. Baixa a figurinha por aqui." })
        return
      }
      setPublish({ status: "failed", message: data.error ?? "Não deu para publicar. O arquivo está pronto para baixar." })
    } catch {
      await offline()
    }
  }

  async function keepForLater(draft: StickerDraft) {
    // Antes de guardar: a fila pode publicar na hora e avisar este estado.
    setPublish({ status: "queued", draftId: draft.id })
    try {
      await queueSticker(draft)
    } catch {
      setPublish({ status: "failed", message: "Sem conexão para publicar. O arquivo está pronto para baixar." })
      track("publicacao_falhou", { privacidade: draft.visibility, motivo: "sem_conexao" })
    }
  }

  function retryPublish() {
    const args = publishArgs.current
    if (args) void publishSticker(...args)
  }

  function clearResult() {
    publishArgs.current = null
    setResultUrl((url) => {
      if (url) URL.revokeObjectURL(url)
      return null
    })
    setWhatsappUrl((url) => {
      if (url && url !== resultUrl) URL.revokeObjectURL(url)
      return null
    })
    setSealedUrl((url) => {
      if (url) URL.revokeObjectURL(url)
      return null
    })
    setPublish({ status: "idle" })
    setStatus("")
  }

  /** Editar depois de pronta: volta ao passo 1 com tudo guardado. Exportar de novo cria outra figurinha. */
  function editAgain() {
    clearResult()
    setExportError(null)
    setPhase("edit")
    perfRef.current = startEditorPerf({ origem: videoOrigin(originLink), editar_de_novo: true })
  }

  function resetAll() {
    clearResult()
    setPhase("pick")
    setSource((previous) => {
      if (previous) URL.revokeObjectURL(previous.url)
      return null
    })
    replaceCover({ kind: "frame", time: null })
    setCoverShot((shot) => {
      if (shot) URL.revokeObjectURL(shot.url)
      return null
    })
    setTool(null)
    setExportError(null)
    setPickError(null)
  }

  const isPrivate = visibility === "privada"
  const signedIn = Boolean(session)

  if (phase === "pick" || !source) {
    return (
      <section
        className={card ? undefined : "mt-6"}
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
        <LinkRequest onFile={accept} onPickFile={() => inputRef.current?.click()} busy={reading} card={card ? (card.id ?? "novo") : undefined} />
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
        {card || sessionPending || signedIn ? null : (
          <p className="mt-4 text-sm text-[#111B21]/70">
            <Link href="/entrar?volta=%2Fcriar" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
              Entre
            </Link>{" "}
            antes de criar para guardar tudo em Minhas figurinhas.
          </p>
        )}
        {pickError ? (
          <p role="alert" className="mt-4 text-sm font-medium text-[#9b1c1c]">
            {pickError}
          </p>
        ) : null}
      </section>
    )
  }

  // No cartão, a figurinha pronta só salva e volta para as escolhidas: sem WhatsApp, pacote ou convite.
  if (card && phase === "done" && resultUrl) {
    const seconds = Math.round(Math.min(trim.end - trim.start, maxSelectionSeconds(speed, source.duration)) / speed)
    const stuck = publish.status === "failed" || publish.status === "unavailable" || publish.status === "queued"
    return (
      <div data-testid="card-sticker-ready" className="fixed inset-0 z-[60] overflow-y-auto bg-[#FCF5EB] text-[#111B21]">
        <StringLights className="top-0" />
        <div className="relative mx-auto min-h-full max-w-[480px]">
          <PaleTrees />
          <div className="relative flex flex-col gap-4 px-4 pb-6">
          <h2 className="flex h-18 items-end justify-center text-base font-extrabold">Figurinha pronta</h2>
          <video src={resultUrl} playsInline autoPlay muted loop className="aspect-square w-full rounded-[1.75rem] bg-[#111B21]" />
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 truncate text-lg font-extrabold">{title.trim()}</p>
            <p className="shrink-0 text-xs text-[#111B21]/55 tabular-nums">
              #{category} · 0:{String(seconds).padStart(2, "0")}
            </p>
          </div>
          <PublishStatus state={publish} isPrivate={isPrivate} onRetry={retryPublish} />
          {stuck ? (
            <button type="button" className="h-12 rounded-full bg-white font-bold ring-1 ring-[#111B21]/15" onClick={resetAll}>
              Voltar ao cartão
            </button>
          ) : null}
          </div>
        </div>
      </div>
    )
  }

  if (phase === "done" && resultUrl) {
    const published = publish.status === "published" ? publish : null
    const seconds = Math.round(Math.min(trim.end - trim.start, maxSelectionSeconds(speed, source.duration)) / speed)
    const shortcut =
      "flex min-h-14 touch-manipulation flex-col items-center justify-center gap-1 rounded-2xl text-xs font-semibold text-[#111B21] transition-colors hover:bg-[#111B21]/5 disabled:cursor-not-allowed disabled:opacity-40"
    return (
      <section ref={doneRef} className="mt-6 grid scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:items-start">
        <h2 className="text-center text-base font-bold lg:col-span-2 lg:text-left lg:text-xl lg:font-extrabold">Figurinha pronta</h2>
        <div className="mx-auto w-full max-w-[440px]">
          <video
            src={resultUrl}
            playsInline
            autoPlay
            muted
            loop
            controls
            className="aspect-square w-full rounded-[1.75rem] bg-[#111B21]"
          />
        </div>
        <div className="mx-auto grid w-full min-w-0 max-w-[440px] grid-cols-[minmax(0,1fr)] content-start gap-3 lg:mx-0">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5">
            <div className="flex min-w-0 items-baseline justify-between gap-3">
              <p className="min-w-0 truncate text-lg font-extrabold">{title.trim()}</p>
              <p className="shrink-0 text-xs text-[#111B21]/55 tabular-nums">
                #{category} · 0:{String(seconds).padStart(2, "0")}
              </p>
            </div>
            <PublishStatus state={publish} isPrivate={isPrivate} onRetry={retryPublish} />
          </div>
          <ReceiveAction
            publish={publish}
            downloadHref={withSeal && sealedUrl ? sealedUrl : (whatsappUrl ?? resultUrl)}
            comSelo={Boolean(withSeal && sealedUrl)}
          />
          <div className="grid grid-cols-3 gap-1">
            {published ? (
              <SaveToPack
                stickerId={published.id}
                title="Sua figurinha"
                trigger={
                  <button type="button" className={shortcut}>
                    <FolderPlus size={20} aria-hidden="true" />
                    Salvar no pacote
                  </button>
                }
              />
            ) : (
              <button type="button" className={shortcut} disabled title="Libera quando a figurinha for publicada">
                <FolderPlus size={20} aria-hidden="true" />
                Salvar no pacote
              </button>
            )}
            <button type="button" className={shortcut} onClick={editAgain}>
              <Pencil size={20} aria-hidden="true" />
              Editar
            </button>
            <button type="button" className={shortcut} onClick={resetAll}>
              <RotateCcw size={20} aria-hidden="true" />
              Fazer outra
            </button>
          </div>
          {published && signedIn ? <InviteNudge stickerId={published.id} isPrivate={isPrivate} /> : null}
        </div>
      </section>
    )
  }

  const exporting = phase === "exporting"
  const locked = exporting
  const stageOverlay = exporting
    ? { status: status || "Preparando…", progress, tone: "busy" as const }
    : exportError && !card
      ? { status: exportError, progress: null, tone: "error" as const }
      : null
  const stepTitle = card ? "Editar" : exporting ? "Exportando…" : phase === "details" ? "Dados · 2 de 2" : "Editar · 1 de 2"
  const panelOpen = tool !== null && phase === "edit"

  return (
    <div
      ref={overlayRef}
      data-testid="editor"
      className="fixed inset-x-0 top-0 z-[60] flex h-dvh flex-col bg-[#FCF5EB] text-[#111B21]"
    >
      {card ? <StringLights className="top-0" /> : null}
      <header className="flex h-14 shrink-0 items-center justify-between px-2">
        {phase === "details" ? (
          <button
            type="button"
            aria-label="Voltar para editar"
            onClick={goBackToEdit}
            className="grid size-11 touch-manipulation place-items-center rounded-full active:bg-[#111B21]/5"
          >
            <ChevronLeft size={26} />
          </button>
        ) : (
          <button
            type="button"
            aria-label="Sair do editor"
            disabled={exporting}
            onClick={() => {
              videoRef.current?.pause()
              setDiscardOpen(true)
            }}
            className="grid size-11 touch-manipulation place-items-center rounded-full active:bg-[#111B21]/5 disabled:opacity-40"
          >
            <X size={24} />
          </button>
        )}
        <h2 className="text-base font-extrabold" aria-live="polite">
          {stepTitle}
        </h2>
        <span className="size-11" aria-hidden="true" />
      </header>

      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
        {/* O passo 1 fica montado no passo 2 (escondido e parado): voltar é instantâneo e a exportação usa a prévia. */}
        <div className={phase === "details" ? "invisible absolute inset-x-4 top-0 h-0 overflow-hidden" : "mx-auto grid max-w-[480px] gap-4 pb-4"}>
          <div className="mx-auto w-full" style={{ maxWidth: "min(100%, calc(100dvh - 22rem))" }}>
            <PreviewStage
              src={source.url}
              videoRef={videoRef}
              videoWidth={source.width}
              videoHeight={source.height}
              position={position}
              muted={muted}
              framing={tool === "position" && phase === "edit"}
              locked={locked}
              overlay={stageOverlay}
              hint={soundHint ? "Toque no som para ouvir" : null}
              onPosition={onPosition}
              onToggleMuted={onToggleMuted}
              onSoundBlocked={onSoundBlocked}
              onPlaying={onPlaying}
            />
          </div>
          <TrimStrip
            duration={source.duration}
            speed={previewSpeed}
            trim={trim}
            frames={frames}
            videoRef={videoRef}
            disabled={locked || tool === "cover"}
            playheadRef={playheadRef}
            onScrub={onScrub}
            onCommit={onTrimCommit}
          />
          {panelOpen ? null : (
            <ToolBar
              speed={speed}
              zoom={position.zoom}
              muted={muted}
              hasCover={cover.kind === "image" || cover.time != null}
              disabled={locked}
              onOpen={openTool}
              onToggleMuted={onToggleMuted}
            />
          )}
        </div>
        {phase === "details" ? (
          <div className="mx-auto max-w-[480px] pt-1">
            <DetailsStep
              coverUrl={cover.kind === "image" ? cover.url : (coverShot?.url ?? null)}
              title={title}
              titleReady={titleReady}
              titleError={titleError}
              category={category}
              categoryError={categoryError}
              visibility={visibility}
              privateLocked={privateLocked}
              titleRef={titleRef}
              categoryRef={categoryRef}
              onTitle={onTitle}
              onCategory={onCategory}
              onVisibility={onVisibility}
              onChangeCover={onChangeCover}
            />
          </div>
        ) : null}
      </div>

      {panelOpen ? (
        <div className="shrink-0">
          {tool === "speed" ? (
            <ToolSheet title="Velocidade" onCancel={() => closeTool(false)} onConfirm={() => closeTool(true)}>
              <SpeedPanel value={speedDraft} duration={source.duration} onChange={previewSpeedChoice} />
            </ToolSheet>
          ) : tool === "position" ? (
            <ToolSheet title="Posição e zoom" onCancel={() => closeTool(false)} onConfirm={() => closeTool(true)}>
              <PositionPanel
                zoom={position.zoom}
                onZoom={(zoom) => {
                  const crop = computeCrop(source.width, source.height, zoom, position.x, position.y)
                  onPosition({ zoom, x: crop.x + crop.size / 2, y: crop.y + crop.size / 2 })
                }}
              />
            </ToolSheet>
          ) : (
            <ToolSheet title="Capa" onCancel={() => closeTool(false)} onConfirm={() => closeTool(true)}>
              <CoverPanel
                frames={frames}
                start={trim.start}
                end={trim.end}
                value={coverDraft}
                videoRef={videoRef}
                error={coverError}
                onChange={setCoverDraft}
                onImage={(file) => void onCoverImage(file)}
              />
            </ToolSheet>
          )}
        </div>
      ) : (
        <footer className="shrink-0 border-t border-[#111B21]/8 bg-[#FCF5EB] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-[480px]">
            {card && exportError && !exporting ? (
              <p role="alert" className="mb-3 text-center text-sm font-semibold text-[#9b1c1c]">
                {exportError}
              </p>
            ) : null}
            {phase === "details" ? (
              <>
                <p
                  id="exportar-falta"
                  className={`mb-2 text-center text-sm font-semibold ${titleReady && category ? "text-[#103928]" : "text-[#9A5B00]"}`}
                  aria-live="polite"
                >
                  {missingLabel(titleReady, Boolean(category))}
                </p>
                <button
                  type="button"
                  data-testid="export-sticker"
                  aria-describedby="exportar-falta"
                  onClick={() => void onExport()}
                  className={`h-14 w-full touch-manipulation rounded-full text-base font-extrabold transition-colors ${
                    titleReady && category ? "bg-[#25D366] text-[#111B21]" : "bg-[#111B21]/8 text-[#111B21]/45"
                  }`}
                >
                  Exportar figurinha
                </button>
              </>
            ) : exporting ? (
              <button type="button" disabled className="h-14 w-full rounded-full bg-[#111B21]/8 text-base font-extrabold text-[#111B21]/45">
                Exportando…
              </button>
            ) : exportError ? (
              <button
                type="button"
                onClick={() => void onExport()}
                className="h-14 w-full touch-manipulation rounded-full bg-[#25D366] text-base font-extrabold text-[#111B21]"
              >
                Tentar de novo
              </button>
            ) : (
              <button
                type="button"
                data-testid="continue-editor"
                onClick={() => void (card ? onExport() : goToDetails())}
                className="h-14 w-full touch-manipulation rounded-full bg-[#25D366] text-base font-extrabold text-[#111B21]"
              >
                Continuar
              </button>
            )}
          </div>
        </footer>
      )}

      <Dialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <DialogContent className="z-[80]" overlayClassName="z-[80]" showCloseButton={false}>
          <DialogTitle className="text-lg font-extrabold">Descartar esta figurinha?</DialogTitle>
          <DialogDescription className="text-sm text-[#111B21]/70">
            Você perde o corte e as mudanças. O vídeo original não fica salvo.
          </DialogDescription>
          <div className="grid gap-2">
            <button
              type="button"
              onClick={discard}
              className="h-12 rounded-full bg-[#E5484D] text-base font-bold text-white"
            >
              Descartar
            </button>
            <button
              type="button"
              onClick={() => {
                setDiscardOpen(false)
                void videoRef.current?.play().catch(() => undefined)
              }}
              className="h-12 rounded-full bg-white text-base font-bold ring-1 ring-[#111B21]/15"
            >
              Continuar editando
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function parkVideo(video: HTMLVideoElement | null) {
  if (!video) return { restore() {} }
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
