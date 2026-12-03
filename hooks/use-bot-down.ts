import { useSyncExternalStore } from "react"
import { botNumber } from "@/lib/whatsapp-bot"
import { currentBotNumber, isBotDown, subscribeBotStatus } from "@/lib/bot-status"

/** true quando nenhum número do WhatsApp está entregando figurinhas. */
export function useBotDown() {
  return useSyncExternalStore(subscribeBotStatus, isBotDown, () => false)
}

/** Número do bot para abrir a conversa: o principal, ou o reserva quando o principal está fora do ar. */
export function useBotNumber() {
  return useSyncExternalStore(subscribeBotStatus, currentBotNumber, botNumber)
}
