"use client"

import posthog from "posthog-js"
import { soundStickerChatHref } from "@/lib/whatsapp-bot"

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789"

function newBotRef() {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("")
}

/**
 * No toque em "Receber no WhatsApp": troca o link por um com o código curto ("FIG-<id> #abc12345") e manda ao site o
 * id anônimo do PostHog deste navegador com o código (app/api/bot-ref). O bot usa esse id nos eventos de quem não tem
 * conta, e o funil site → bot → limite → compra fica numa pessoa só.
 *
 * Roda no onClick, antes de o navegador seguir o link: o código nasce aqui, e não no render, para não mudar o HTML
 * do servidor (erro de hidratação). Sem PostHog, ou com erro, o link segue sem código, como antes.
 */
export function tagBotRequest(link: HTMLAnchorElement, stickerId: string, number: string | null) {
  try {
    if (!process.env.NEXT_PUBLIC_POSTHOG_KEY || !posthog.__loaded) return
    const distinctId = posthog.get_distinct_id()
    if (!distinctId) return
    const ref = newBotRef()
    const href = soundStickerChatHref(stickerId, number, ref)
    if (!href) return
    const body = JSON.stringify({ ref, distinctId })
    const queued = navigator.sendBeacon?.("/api/bot-ref", new Blob([body], { type: "application/json" }))
    if (!queued) {
      void fetch("/api/bot-ref", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => undefined)
    }
    link.href = href
  } catch {
    // Analytics nunca pode quebrar o pedido.
  }
}
