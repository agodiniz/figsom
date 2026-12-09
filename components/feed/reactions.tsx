"use client"

import { Glass } from "glisse"
import { AnimatePresence, motion } from "motion/react"
import { usePathname, useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { toast } from "sonner"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { HeartIcon } from "@/components/icons/heart"
import { REACTION_ICONS } from "@/components/icons/reactions"
import { sheetToast } from "@/components/ui/responsive-sheet"
import { useFeedSpot } from "@/components/feed/feed-spot"
import { feedRequestContext } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import type { FeedSpot, ReactionVia } from "@/lib/feed-analytics"
import { formatCount } from "@/lib/format"
import { DEFAULT_REACTION, REACTIONS, reactionInfo, type Reaction } from "@/lib/reactions"
import { setStickerReaction, useStickerReaction, type ReactionState } from "@/lib/reaction-store"
import { isSocialSticker, type Sticker } from "@/lib/types"

/** Segurar o botão (ou parar o mouse em cima) por este tempo abre as reações. */
const HOLD_MS = 420
/** Altura que a barra ocupa acima do botão: a bolha (44), o vidro (16), a margem (12) e a reação do dedo crescendo com o nome (≈40). */
const PICKER_ROOM = 112

/**
 * Caixa visível do ancestral mais próximo que corta o que passa dele (a lista da folha rola e corta), ou a tela.
 */
function clippingBox(element: HTMLElement) {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "hidden") return node.getBoundingClientRect()
  }
  return { top: 0, bottom: window.innerHeight }
}

/** Mouse saiu de cima: espera um pouco antes de fechar, para dar tempo de chegar nas reações. */
const LEAVE_MS = 350
/** Dedo andou mais que isso antes de abrir: é rolagem, não toque longo. */
const MOVE_TOLERANCE = 10

/**
 * Aviso de entrar na conta, com o botão "Entrar" que volta para a figurinha. Devolve se há conta e a função do aviso.
 */
export function useAskLogin(stickerId: string) {
  const { data: session } = authClient.useSession()
  const router = useRouter()
  const pathname = usePathname()
  const signedIn = Boolean(session?.user)

  const askLogin = useCallback(
    (message: string) => {
      const back = encodeURIComponent(pathname === "/feed" ? `/feed/${stickerId}` : pathname)
      toast(message, {
        ...sheetToast(),
        action: { label: "Entrar", onClick: () => router.push(`/entrar?volta=${back}`) },
      })
    },
    [pathname, router, stickerId],
  )

  return { signedIn, askLogin }
}

/**
 * Reagir a uma figurinha, com a sessão e o aviso de entrar na conta. `react(null)` tira a reação.
 * Devolve false quando não reagiu (sem conta). `spot`: onde ela está, quando quem chama fica fora do
 * FeedSpotProvider (a tela do modo Assistir, que é quem cria o dela).
 */
export function useReactToSticker(sticker: Sticker, spot?: FeedSpot) {
  const state = useStickerReaction(sticker)
  const { signedIn, askLogin } = useAskLogin(sticker.id)
  const around = useFeedSpot()
  const where = spot ?? around

  const react = useCallback(
    (next: Reaction | null, via: ReactionVia = "botao") => {
      // Privada ou fora do ar não recebe reação (o toque duplo no modo Assistir, por exemplo, não faz nada).
      if (!isSocialSticker(sticker)) return false
      if (!signedIn) {
        askLogin(LOGIN_TO_REACT)
        return false
      }
      navigator.vibrate?.(10)
      void setStickerReaction(sticker, state, next, feedRequestContext(where, via)).then(({ result, message }) => {
        if (result === "login") askLogin(LOGIN_TO_REACT)
        else if (result === "error") toast.error(message || "Não deu para reagir agora. Tenta de novo.")
      })
      return true
    },
    [askLogin, signedIn, state, sticker, where],
  )

  return { state, react }
}

const LOGIN_TO_REACT = "Entre na sua conta para reagir às figurinhas."

/** Botão de reagir da figurinha (modo Assistir e prévia). O seletor é o ReactionPicker. */
export function ReactionButton({
  sticker,
  layout,
  className,
  bubbleClassName,
}: {
  sticker: Sticker
  layout: "rail" | "row" | "bar"
  className: string
  bubbleClassName: string
}) {
  const { state, react } = useReactToSticker(sticker)
  return (
    <ReactionPicker
      state={state}
      react={react}
      title={sticker.title || "Figurinha"}
      layout={layout}
      className={className}
      bubbleClassName={bubbleClassName}
      testId="react-sticker"
    />
  )
}

/**
 * Botão de reagir, como no LinkedIn: o toque reage com "amei" (ou tira a reação); segurar, ou parar o mouse em cima,
 * abre as seis reações. No celular dá para segurar, arrastar o dedo até a reação e soltar.
 * Teclado: Enter reage; seta para cima abre as reações.
 * "rail" e "row": bolha com ícone e total embaixo (figurinha). "inline": só texto, como o "Gostei" de um comentário
 * do LinkedIn, com o nome da reação escolhida na cor dela.
 */
export function ReactionPicker({
  state,
  react,
  title,
  layout,
  className,
  bubbleClassName = "",
  testId,
}: {
  state: ReactionState
  /** `via`: toque no botão ou segurar e escolher (para o evento do PostHog). */
  react: (next: Reaction | null, via: ReactionVia) => boolean
  title: string
  /** "bar": linha de ações do cartão do feed, como no X (ícone e número lado a lado, sem "Reagir" quando zerado). */
  layout: "rail" | "row" | "inline" | "bar"
  className: string
  bubbleClassName?: string
  testId?: string
}) {
  const [open, setOpen] = useState(false)
  // Dentro de algo que rola (a folha de comentários), a barra abre para baixo quando não cabe em cima.
  const [below, setBelow] = useState(false)
  const [hovered, setHovered] = useState<Reaction | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const holdTimer = useRef<number | undefined>(undefined)
  const leaveTimer = useRef<number | undefined>(undefined)
  const press = useRef<{ x: number; y: number; dragging: boolean } | null>(null)
  // O toque longo já abriu as reações: o "click" que vem ao soltar não reage.
  const skipClick = useRef(false)
  const rail = layout === "rail"
  const inline = layout === "inline"
  const mine = state.mine ? reactionInfo(state.mine) : null
  // A reação que já veio da página não anima ao aparecer; a que a pessoa escolhe agora, sim.
  const [loadedWith] = useState(state.mine)

  const clearTimers = useCallback(() => {
    window.clearTimeout(holdTimer.current)
    window.clearTimeout(leaveTimer.current)
  }, [])

  const close = useCallback(() => {
    clearTimers()
    setOpen(false)
    setHovered(null)
    press.current = null
  }, [clearTimers])

  const openPicker = useCallback(() => {
    const button = buttonRef.current
    if (button && inline) {
      const rect = button.getBoundingClientRect()
      const clip = clippingBox(button)
      const above = rect.top - clip.top
      setBelow(above < PICKER_ROOM && clip.bottom - rect.bottom > above)
    } else {
      setBelow(false)
    }
    setOpen(true)
  }, [inline])

  useEffect(() => clearTimers, [clearTimers])

  // Toque fora fecha; Esc também (sem fechar o modo Assistir junto).
  useEffect(() => {
    if (!open) return
    function onDown(event: globalThis.PointerEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) close()
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return
      event.preventDefault()
      event.stopPropagation()
      close()
      buttonRef.current?.focus()
    }
    document.addEventListener("pointerdown", onDown)
    window.addEventListener("keydown", onKey, true)
    return () => {
      document.removeEventListener("pointerdown", onDown)
      window.removeEventListener("keydown", onKey, true)
    }
  }, [open, close])

  function choose(reaction: Reaction) {
    close()
    react(state.mine === reaction ? null : reaction, "segurar")
  }

  function onClick() {
    if (skipClick.current) {
      skipClick.current = false
      return
    }
    close()
    react(state.mine ? null : DEFAULT_REACTION, "botao")
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return
    skipClick.current = false
    press.current = { x: event.clientX, y: event.clientY, dragging: false }
    window.clearTimeout(holdTimer.current)
    holdTimer.current = window.setTimeout(() => {
      if (!press.current) return
      press.current.dragging = true
      skipClick.current = true
      navigator.vibrate?.(8)
      openPicker()
    }, HOLD_MS)
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const current = press.current
    if (!current) return
    if (!current.dragging) {
      if (Math.hypot(event.clientX - current.x, event.clientY - current.y) > MOVE_TOLERANCE) {
        window.clearTimeout(holdTimer.current)
        press.current = null
      }
      return
    }
    // Arrastando o dedo depois do toque longo: a reação embaixo dele fica em destaque.
    const target = document.elementFromPoint(event.clientX, event.clientY)
    const id = target?.closest<HTMLElement>("[data-reaction]")?.dataset.reaction
    setHovered(REACTIONS.some((item) => item.id === id) ? (id as Reaction) : null)
  }

  function onPointerUp() {
    window.clearTimeout(holdTimer.current)
    const current = press.current
    press.current = null
    if (current?.dragging && hovered) {
      const reaction = hovered
      setHovered(null)
      choose(reaction)
    }
  }

  function onPointerEnter(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return
    window.clearTimeout(leaveTimer.current)
    if (open) return
    window.clearTimeout(holdTimer.current)
    holdTimer.current = window.setTimeout(openPicker, HOLD_MS)
  }

  function onPointerLeave(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return
    window.clearTimeout(holdTimer.current)
    if (open) leaveTimer.current = window.setTimeout(close, LEAVE_MS)
  }

  function onButtonKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowUp" && !(rail && event.key === "ArrowLeft")) return
    event.preventDefault()
    event.stopPropagation()
    openPicker()
    requestAnimationFrame(() => wrapperRef.current?.querySelector<HTMLButtonElement>("[data-reaction]")?.focus())
  }

  function onPickerKey(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = [...(wrapperRef.current?.querySelectorAll<HTMLButtonElement>("[data-reaction]") ?? [])]
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    let next = -1
    if (event.key === "ArrowRight") next = (index + 1) % buttons.length
    else if (event.key === "ArrowLeft") next = (index - 1 + buttons.length) % buttons.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = buttons.length - 1
    else if (event.key === "Tab") close()
    if (next < 0) return
    event.preventDefault()
    event.stopPropagation()
    buttons[next]?.focus()
  }

  const label = state.mine
    ? `Você reagiu com ${mine?.label} a ${title}. Tocar tira a reação; segurar troca`
    : `Reagir a ${title}. Segure para escolher a reação`

  return (
    <div
      ref={wrapperRef}
      className={rail ? "relative" : inline ? "relative inline-flex" : "contents"}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <button
        ref={buttonRef}
        type="button"
        data-testid={testId}
        aria-label={label}
        aria-pressed={Boolean(state.mine)}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={onClick}
        onKeyDown={onButtonKey}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          window.clearTimeout(holdTimer.current)
          press.current = null
        }}
        onContextMenu={(event) => event.preventDefault()}
        className={`${className} touch-none select-none [-webkit-touch-callout:none]`}
      >
        {inline ? (
          <span className="font-semibold" style={mine ? { color: mine.color } : undefined}>
            {mine ? mine.label : "Reagir"}
          </span>
        ) : (
          <>
            {/* Com reação, a bolha ganha a cor dela e o ícone fica branco, como na barra. */}
            <span
              className={`${bubbleClassName} transition-colors duration-200`}
              style={mine ? { backgroundColor: mine.color, color: "#fff" } : undefined}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={mine?.id ?? "none"}
                  className="inline-flex"
                  initial={{ scale: 0.2, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  exit={{ scale: 0.2, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 520, damping: 18 }}
                >
                  <AnimatedIcon
                    icon={mine ? REACTION_ICONS[mine.id] : HeartIcon}
                    size={rail ? 24 : 20}
                    autoplay={Boolean(mine) && mine?.id !== loadedWith}
                  />
                </motion.span>
              </AnimatePresence>
            </span>
            <span className="text-[11px] leading-none font-semibold whitespace-nowrap tabular-nums">
              {state.count > 0 ? formatCount(state.count) : layout === "bar" ? "" : "Reagir"}
            </span>
          </>
        )}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="toolbar"
            aria-label={`Reações para ${title}`}
            onKeyDown={onPickerKey}
            initial={{ opacity: 0, scale: 0.85, y: below ? -12 : 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: below ? -8 : 8 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            // Como no LinkedIn: barra larga acima do botão, um círculo colorido por reação. O vidro (glisse) fica
            // por baixo, à parte, no modo "clear" (o do glisse para vidro sobre vídeo): ele recorta o que tem dentro, e a reação do dedo precisa crescer para fora.
            className={`absolute z-40 flex items-center justify-between px-2 py-2 ${below ? "top-full mt-2" : "bottom-full mb-3"} ${
              inline
                ? `left-0 w-[min(calc(100vw-5rem),20rem)] ${below ? "origin-top-left" : "origin-bottom-left"}`
                : `w-[min(calc(100vw-1.5rem),24rem)] ${rail ? "right-0 origin-bottom-right" : "left-1/2 -translate-x-1/2 origin-bottom"}`
            }`}
          >
            <Glass
              variant="clear"
              aria-hidden="true"
              className="pointer-events-none shadow-2xl"
              style={{ position: "absolute", inset: 0, borderRadius: 9999 }}
            />
            {REACTIONS.map((reaction, index) => {
              const active = hovered === reaction.id
              const chosen = state.mine === reaction.id
              // A do dedo cresce para cima; as outras encolhem um pouco para dar espaço. As das pontas crescem
              // para dentro, sem sair da tela.
              const scale = active ? 1.65 : hovered ? 0.88 : 1
              const originX = index === 0 ? 0 : index === REACTIONS.length - 1 ? 1 : 0.5
              return (
                <motion.button
                  key={reaction.id}
                  type="button"
                  data-reaction={reaction.id}
                  aria-label={chosen ? `${reaction.label} (sua reação; tocar tira)` : reaction.label}
                  aria-pressed={chosen}
                  onClick={() => choose(reaction.id)}
                  onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(reaction.id)}
                  onPointerLeave={(event) => event.pointerType === "mouse" && setHovered(null)}
                  initial={{ opacity: 0, y: below ? -14 : 14, scale: 0.4 }}
                  animate={{ opacity: 1, y: active ? (below ? 6 : -6) : 0, scale }}
                  transition={{ delay: hovered ? 0 : index * 0.03, type: "spring", stiffness: 620, damping: 26 }}
                  style={{ backgroundColor: reaction.color, zIndex: active ? 2 : 1, originX, originY: below ? 0 : 1 }}
                  className={`group relative grid size-11 shrink-0 place-items-center rounded-full text-white shadow-md outline-none focus-visible:ring-4 focus-visible:ring-[#111B21]/40 ${
                    chosen ? "ring-[3px] ring-[#111B21] ring-offset-2" : ""
                  }`}
                >
                  {/* Mouse e foco animam pelo botão; o dedo arrastando (sem passar por ele) anima ao chegar. */}
                  <AnimatedIcon key={active ? "on" : "off"} icon={REACTION_ICONS[reaction.id]} size={24} autoplay={active} />
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute ${below ? "-bottom-8" : "-top-8"} scale-[0.6] rounded-full bg-[#111B21] px-3 py-1 text-[15px] font-semibold whitespace-nowrap text-white shadow-lg transition-opacity ${
                      active ? "opacity-100" : "opacity-0 group-focus-visible:opacity-100"
                    }`}
                  >
                    {reaction.label}
                  </span>
                </motion.button>
              )
            })}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

/** Pilha das reações mais usadas e o total, como embaixo de um post do LinkedIn. Nada sem reações. */
export function ReactionSummary({ sticker, className = "" }: { sticker: Sticker; className?: string }) {
  const state = useStickerReaction(sticker)
  return <ReactionSummaryView state={state} className={className} />
}

function ReactionSummaryView({ state, className }: { state: ReactionState; className: string }) {
  if (state.count === 0 || state.top.length === 0) return null
  const names = state.top.map((id) => reactionInfo(id).label.toLowerCase()).join(", ")
  return (
    <span className={`inline-flex items-center gap-1.5 tabular-nums ${className}`}>
      <span className="flex -space-x-1" aria-hidden="true">
        {state.top.map((id) => (
          <ReactionBadge key={id} reaction={id} className="size-5 ring-2 ring-black/25" iconSize={12} />
        ))}
      </span>
      <span>
        {formatCount(state.count)}
        <span className="sr-only"> {state.count === 1 ? "reação" : "reações"} ({names})</span>
      </span>
    </span>
  )
}

/** Círculo na cor da reação com o ícone branco: pilha do resumo e o estouro do toque duplo. */
export function ReactionBadge({
  reaction,
  className = "",
  iconSize,
  autoplay = false,
}: {
  reaction: Reaction
  className?: string
  iconSize: number
  autoplay?: boolean
}) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full text-white ${className}`}
      style={{ backgroundColor: reactionInfo(reaction).color }}
    >
      <AnimatedIcon icon={REACTION_ICONS[reaction]} size={iconSize} autoplay={autoplay} />
    </span>
  )
}
