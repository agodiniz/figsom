"use client"

import { useAnimation } from "motion/react"
import { forwardRef, useImperativeHandle, useRef, type HTMLAttributes, type ReactNode } from "react"
import { cn } from "@/lib/utils"

export interface AnimatedIconHandle {
  startAnimation: () => void
  stopAnimation: () => void
}

type Controls = ReturnType<typeof useAnimation>

interface AnimatedIconProps extends HTMLAttributes<HTMLDivElement> {
  size?: number
}

/**
 * Ícones que o lucide-animated não tem, com a mesma API dos que vêm do registry: o ref expõe
 * startAnimation/stopAnimation e, sem ref, o ícone anima com o mouse em cima. `render` recebe os
 * controles, que alternam entre as variantes "normal" e "animate".
 */
export function createAnimatedIcon(name: string, render: (controls: Controls) => ReactNode) {
  const Icon = forwardRef<AnimatedIconHandle, AnimatedIconProps>(
    ({ onMouseEnter, onMouseLeave, className, size = 28, ...props }, ref) => {
      const controls = useAnimation()
      const controlled = useRef(false)

      useImperativeHandle(ref, () => {
        controlled.current = true
        return {
          startAnimation: () => controls.start("animate"),
          stopAnimation: () => controls.start("normal"),
        }
      })

      return (
        <div
          className={cn(className)}
          onMouseEnter={(event) => (controlled.current ? onMouseEnter?.(event) : controls.start("animate"))}
          onMouseLeave={(event) => (controlled.current ? onMouseLeave?.(event) : controls.start("normal"))}
          {...props}
        >
          <svg
            fill="none"
            height={size}
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width={size}
            xmlns="http://www.w3.org/2000/svg"
          >
            {render(controls)}
          </svg>
        </div>
      )
    },
  )
  Icon.displayName = name
  return Icon
}

/** Origem de rotação/escala num ponto do viewBox 24×24, não na caixa do próprio elemento. */
export function origin(x: number, y: number) {
  return { transformBox: "view-box", transformOrigin: `${x}px ${y}px` } as const
}
