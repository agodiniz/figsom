"use client"

import { useId } from "react"
import { BUBBLE_PATH, WAVE_BARS } from "@/lib/brand"
import { cn } from "@/lib/utils"

export function Logo({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "")
  return (
    <svg viewBox="0 0 48 48" className={cn("size-9", className)} aria-hidden="true">
      <path d={BUBBLE_PATH} fill={`url(#${id})`} />
      <g fill="#103928" className="figsom-wave">
        {WAVE_BARS.map((bar) => (
          <rect
            key={bar.x}
            x={bar.x}
            y={bar.y}
            width="3.5"
            height={bar.height}
            rx="1.75"
            style={{ animationDelay: `${bar.delay}ms` }}
          />
        ))}
      </g>
      <defs>
        <linearGradient id={id} x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop stopColor="#25D366" />
          <stop offset="1" stopColor="#1DAA61" />
        </linearGradient>
      </defs>
    </svg>
  )
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-bold tracking-tight text-[#111B21]", className)}>
      Figurinhas <span className="text-[#008069]">com áudio</span>
    </span>
  )
}
