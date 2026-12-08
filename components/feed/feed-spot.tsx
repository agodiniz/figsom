"use client"

import { createContext, useContext, type ReactNode } from "react"
import type { FeedSpot } from "@/lib/feed-analytics"

const FeedSpotContext = createContext<FeedSpot | null>(null)

/**
 * Onde a figurinha está (superfície e posição), para os eventos do PostHog das ações dela: reagir, comentar,
 * compartilhar, salvar, mandar e denunciar. O modo Assistir põe um em cada tela; a prévia do toque longo, um também.
 */
export function FeedSpotProvider({ value, children }: { value: FeedSpot; children: ReactNode }) {
  return <FeedSpotContext.Provider value={value}>{children}</FeedSpotContext.Provider>
}

/** A superfície e a posição de quem está em volta; null fora do feed (o card antigo da galeria). */
export function useFeedSpot(): FeedSpot | null {
  return useContext(FeedSpotContext)
}
