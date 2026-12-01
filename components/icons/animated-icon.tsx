"use client"

import { useEffect, useRef, type ComponentType, type RefAttributes } from "react"
import { cn } from "@/lib/utils"

type Handle = { startAnimation: () => void; stopAnimation: () => void }
export type IconComponent = ComponentType<{ size?: number; className?: string } & RefAttributes<Handle>>

/**
 * Ícone do lucide-animated (components/icons) que anima pelo botão ou link em volta: mouse em cima,
 * foco do teclado ou toque no celular. Sozinho, o ícone só anima com o mouse em cima dele.
 * `trigger` troca o que dispara a animação por outro ancestral (ex.: "form", para a lupa animar com o foco
 * no campo de busca). `autoplay` anima uma vez ao aparecer, para ícones de status (deu certo, deu erro). Respeita "reduzir movimento".
 */
export function AnimatedIcon({
  icon: Icon,
  size = 20,
  className,
  autoplay = false,
  trigger = "a, button, [role='button'], label",
}: {
  icon: IconComponent
  size?: number
  className?: string
  autoplay?: boolean
  trigger?: string
}) {
  const iconRef = useRef<Handle>(null)
  const wrapRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    if (autoplay) iconRef.current?.startAnimation()
    const host = wrap.closest<HTMLElement>(trigger) ?? wrap
    let timer: number | undefined
    const start = () => {
      window.clearTimeout(timer)
      iconRef.current?.startAnimation()
    }
    const stop = () => iconRef.current?.stopAnimation()
    // No toque não há "sair de cima": a animação roda e volta sozinha.
    const tap = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return
      start()
      timer = window.setTimeout(stop, 600)
    }
    const enter = (event: PointerEvent) => event.pointerType === "mouse" && start()
    const leave = (event: PointerEvent) => event.pointerType === "mouse" && stop()
    host.addEventListener("pointerenter", enter)
    host.addEventListener("pointerleave", leave)
    host.addEventListener("pointerdown", tap)
    host.addEventListener("focusin", start)
    host.addEventListener("focusout", stop)
    return () => {
      window.clearTimeout(timer)
      host.removeEventListener("pointerenter", enter)
      host.removeEventListener("pointerleave", leave)
      host.removeEventListener("pointerdown", tap)
      host.removeEventListener("focusin", start)
      host.removeEventListener("focusout", stop)
    }
  }, [autoplay, trigger])

  return (
    <span ref={wrapRef} aria-hidden="true" className={cn("inline-flex shrink-0", className)}>
      <Icon ref={iconRef} size={size} className="pointer-events-none" />
    </span>
  )
}
