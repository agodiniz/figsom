import { useSyncExternalStore } from "react"
import { isBotDown, subscribeBotStatus } from "@/lib/bot-status"

/** true quando o número do WhatsApp não está entregando figurinhas. */
export function useBotDown() {
  return useSyncExternalStore(subscribeBotStatus, isBotDown, () => false)
}
