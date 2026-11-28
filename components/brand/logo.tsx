"use client"

import { useId } from "react"
import { cn } from "@/lib/utils"

export function Logo({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "")
  return (
    <svg viewBox="0 0 48 48" className={cn("size-9", className)} aria-hidden="true">
      <rect width="48" height="48" rx="14" fill={`url(#${id})`} />
      <g fill="#111B21" className="figsom-wave">
        <rect x="14" y="18" width="3.5" height="12" rx="1.75" style={{ animationDelay: "0ms" }} />
        <rect x="20.5" y="12" width="3.5" height="24" rx="1.75" style={{ animationDelay: "120ms" }} />
        <rect x="27" y="16" width="3.5" height="16" rx="1.75" style={{ animationDelay: "240ms" }} />
        <rect x="33.5" y="20" width="3.5" height="8" rx="1.75" style={{ animationDelay: "80ms" }} />
      </g>
      <defs>
        <linearGradient id={id} x1="4" y1="2" x2="44" y2="46">
          <stop stopColor="#25D366" />
          <stop offset="1" stopColor="#128C7E" />
        </linearGradient>
      </defs>
    </svg>
  )
}
