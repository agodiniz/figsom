"use client"

/**
 * Push no aparelho (Web Push): pedir permissão, inscrever e avisar o servidor (/api/push). No iPhone só funciona com o
 * app na tela de início (iOS 16.4+); no Safari aberto, o PushManager nem existe.
 */

export type PushState = "unsupported" | "ios-install" | "denied" | "off" | "on"

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
}

function supported() {
  return (
    Boolean(VAPID_PUBLIC_KEY) &&
    process.env.NODE_ENV === "production" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  )
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }))
}

export async function readPushState(): Promise<PushState> {
  if (!supported()) return isIos() && Boolean(VAPID_PUBLIC_KEY) ? "ios-install" : "unsupported"
  if (Notification.permission === "denied") return "denied"
  const reg = await navigator.serviceWorker.getRegistration()
  const subscription = await reg?.pushManager.getSubscription()
  return subscription && Notification.permission === "granted" ? "on" : "off"
}

function keyBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")
  const raw = atob(padded)
  return Uint8Array.from(raw, (char) => char.charCodeAt(0))
}

/** Liga o push. Precisa rodar dentro do toque (o pedido de permissão do iPhone exige). */
export async function enablePush(): Promise<PushState> {
  if (!supported()) return readPushState()
  const permission = await Notification.requestPermission()
  if (permission !== "granted") return permission === "denied" ? "denied" : "off"
  const reg = await registration()
  await navigator.serviceWorker.ready
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  const response = await fetch("/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  })
  if (!response.ok) throw new Error("push subscribe failed")
  return "on"
}

/** Desliga o push deste aparelho (também ao sair da conta: o aparelho não pode receber avisos da conta anterior). */
export async function disablePush(): Promise<PushState> {
  if (!("serviceWorker" in navigator)) return "unsupported"
  const reg = await navigator.serviceWorker.getRegistration()
  const subscription = await reg?.pushManager?.getSubscription()
  if (subscription) {
    await fetch("/api/push", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    }).catch(() => undefined)
    await subscription.unsubscribe().catch(() => false)
  }
  return supported() ? "off" : "unsupported"
}
