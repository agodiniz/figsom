"use client"

import type { ReactNode } from "react"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

/** Páginas de campanha com menu, rodapé e largura próprios: o cabeçalho e o rodapé do site saem. */
function useIsLanding() {
  return usePathname() === "/natal"
}

export function HideOnLanding({ children }: { children: ReactNode }) {
  return useIsLanding() ? null : children
}

export function PageShell({ children }: { children: ReactNode }) {
  const landing = useIsLanding()
  return (
    <div className={cn("flex flex-1 flex-col overflow-clip bg-background", !landing && "rounded-b-[2.5rem]")}>
      {children}
    </div>
  )
}

export function MainShell({ children }: { children: ReactNode }) {
  const landing = useIsLanding()
  return <main className={cn("w-full flex-1", !landing && "mx-auto max-w-6xl px-4")}>{children}</main>
}
