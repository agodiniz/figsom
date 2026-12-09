"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react"
import { track } from "@/lib/analytics"
import type { FeedSurface } from "@/lib/feed-analytics"

/** Quanto precisa puxar (já com a resistência) para atualizar, e até onde o conteúdo desce. */
const TRIGGER_PX = 72
const MAX_PX = 120
/** Onde o conteúdo fica parado enquanto carrega, com a rodinha à mostra. */
const HOLD_PX = 56
/** A rodinha fica pelo menos isso na tela, para o gesto não parecer que falhou. */
const MIN_SPIN_MS = 600

/**
 * Puxar para atualizar, como no Instagram: no topo da página, arrastar para baixo desce o conteúdo e mostra uma
 * rodinha que vai se fechando; soltando depois do ponto, ela gira, a página busca o servidor de novo
 * (router.refresh) e a lista volta do começo com o que chegou. Só no toque; o bounce do iOS fica desligado
 * enquanto a página está aberta, para o fundo escuro do app não aparecer por trás.
 */
export function PullToRefresh({ surface, children }: { surface: FeedSurface; children: ReactNode }) {
  const router = useRouter()
  const rootRef = useRef<HTMLDivElement>(null)
  const [pull, setPull] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [generation, setGeneration] = useState(0)
  // Voltando ao lugar: o transform fica até a animação acabar, e só então sai (veja o estilo abaixo).
  const [settling, setSettling] = useState(false)
  const [pending, startTransition] = useTransition()
  const startedAt = useRef(0)
  const pullRef = useRef(0)
  const busyRef = useRef(false)

  useEffect(() => {
    const html = document.documentElement
    const previous = html.style.overscrollBehaviorY
    html.style.overscrollBehaviorY = "none"
    return () => {
      html.style.overscrollBehaviorY = previous
    }
  }, [])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let startY: number | null = null
    let active = false

    function setBoth(value: number) {
      pullRef.current = value
      setPull(value)
    }

    function onStart(event: TouchEvent) {
      startY = null
      active = false
      if (busyRef.current || event.touches.length !== 1 || window.scrollY > 0) return
      const target = event.target as Element | null
      // Modo Assistir, a prévia e outras janelas por cima têm a rolagem delas.
      if (target?.closest("[role='dialog'], [aria-modal='true'], input, textarea")) return
      if (getComputedStyle(document.documentElement).overflow === "hidden") return
      startY = event.touches[0].clientY
    }

    function onMove(event: TouchEvent) {
      if (startY === null) return
      const dy = event.touches[0].clientY - startY
      if (!active) {
        if (dy <= 4 || window.scrollY > 0) {
          if (dy < 0) startY = null
          return
        }
        active = true
        setDragging(true)
      }
      if (!event.cancelable) return
      event.preventDefault()
      // Resistência: quanto mais puxa, menos desce.
      const eased = Math.min(MAX_PX, (dy - 4) * 0.5)
      setBoth(Math.max(0, eased))
    }

    function onEnd() {
      if (!active) {
        startY = null
        return
      }
      active = false
      startY = null
      setDragging(false)
      if (pullRef.current >= TRIGGER_PX) {
        busyRef.current = true
        startedAt.current = performance.now()
        setRefreshing(true)
        setBoth(HOLD_PX)
        // No /feed a aba "Seguindo" fica na URL (?aba=seguindo).
        const following = surface === "para_voce" && new URLSearchParams(window.location.search).get("aba") === "seguindo"
        track("feed_atualizado", { superficie: following ? "seguindo" : surface })
        startTransition(() => router.refresh())
      } else {
        setSettling(true)
        setBoth(0)
      }
    }

    root.addEventListener("touchstart", onStart, { passive: true })
    root.addEventListener("touchmove", onMove, { passive: false })
    root.addEventListener("touchend", onEnd)
    root.addEventListener("touchcancel", onEnd)
    return () => {
      root.removeEventListener("touchstart", onStart)
      root.removeEventListener("touchmove", onMove)
      root.removeEventListener("touchend", onEnd)
      root.removeEventListener("touchcancel", onEnd)
    }
  }, [router, surface])

  // O servidor respondeu: a lista recomeça com as figurinhas novas e o conteúdo sobe de volta.
  useEffect(() => {
    if (!refreshing || pending) return
    const wait = Math.max(0, MIN_SPIN_MS - (performance.now() - startedAt.current))
    const timer = window.setTimeout(() => {
      setGeneration((value) => value + 1)
      setRefreshing(false)
      setSettling(true)
      pullRef.current = 0
      setPull(0)
      busyRef.current = false
    }, wait)
    return () => window.clearTimeout(timer)
  }, [refreshing, pending])

  const progress = Math.min(1, pull / TRIGGER_PX)
  const visible = pull > 0 || refreshing
  return (
    <div ref={rootRef} className="relative" data-testid="pull-to-refresh">
      <div
        aria-hidden={!refreshing}
        role={refreshing ? "status" : undefined}
        aria-label={refreshing ? "Atualizando" : undefined}
        className="pointer-events-none absolute inset-x-0 top-0 flex justify-center"
        style={{
          height: pull,
          opacity: visible ? Math.max(0.25, progress) : 0,
          transition: dragging ? "none" : "height 250ms ease, opacity 250ms ease",
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width={28}
          height={28}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.4}
          strokeLinecap="round"
          className={`self-center text-[#111B21]/60 ${refreshing ? "animate-spin" : ""}`}
          style={refreshing ? undefined : { transform: `rotate(${progress * 270}deg)` }}
        >
          {/* Arco que vai se fechando conforme puxa; girando, fica com 3/4 de volta. */}
          <circle
            cx="12"
            cy="12"
            r="9"
            pathLength={100}
            strokeDasharray={`${refreshing ? 75 : progress * 75} 100`}
          />
        </svg>
      </div>
      <div
        // Sem transform parado: um transform no pai prende o "fixed" do modo Assistir dentro dele.
        style={{
          transform: pull > 0 || settling ? `translateY(${pull}px)` : undefined,
          transition: dragging ? "none" : "transform 250ms ease",
        }}
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && pull === 0) setSettling(false)
        }}
      >
        <div key={generation}>{children}</div>
      </div>
    </div>
  )
}
