"use client"

import { ADSENSE_COOKIES } from "@/lib/ads"

export type ConsentChoice = "essential" | "measurement"

const STORAGE_KEY = "figsom-consent"

export function readConsent(): ConsentChoice | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (value === "essential" || value === "measurement") return value
  } catch {
    return null
  }
  return null
}

export function writeConsent(choice: ConsentChoice) {
  localStorage.setItem(STORAGE_KEY, choice)
  const secure = location.protocol === "https:" ? "; Secure" : ""
  document.cookie = `figsom_consent=${choice}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
  if (choice === "measurement") {
    document.cookie = `figsom_measure=1; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
  } else {
    document.cookie = "figsom_measure=; Path=/; Max-Age=0; SameSite=Lax"
    // Os do AdSense ficam no domínio do site (com e sem o ponto na frente, conforme o Google gravou).
    const domain = location.hostname
    for (const name of ADSENSE_COOKIES) {
      document.cookie = `${name}=; Path=/; Max-Age=0`
      document.cookie = `${name}=; Path=/; Max-Age=0; Domain=.${domain}`
    }
  }
  window.dispatchEvent(new CustomEvent("figsom:consent", { detail: choice }))
}

export function openCookiePreferences() {
  window.dispatchEvent(new Event("figsom:cookies"))
}
