import { initBotId } from "botid/client/core"
import posthog from "posthog-js"
import { automatedBrowser } from "@/lib/analytics-shared"
import { BOT_PROTECTED_ROUTES } from "@/lib/bot-routes"

// Desafio invisível do Vercel BotID nos pedidos que robôs mais abusam (lib/bot-routes.ts).
initBotId({ protect: BOT_PROTECTED_ROUTES })

// PostHog (analytics). Os eventos vão por /ingest, no próprio domínio (rewrites no next.config.ts),
// então a CSP continua só com 'self' e bloqueadores de anúncio não derrubam a coleta.
//
// Respeita o aviso de cookies (lib/consent.ts). Sem aceite da medição, conta o uso de forma anônima, só na memória
// da aba: nenhum cookie nem armazenamento local do PostHog, e sem gravação de sessão. Com aceite, guarda o cookie
// ph_<chave>_posthog para reconhecer a visita e grava a sessão (com os campos de texto mascarados).
const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY
// Sem gravação de sessão (replay) em desenvolvimento nem na própria máquina; os eventos continuam.
const isLocal =
  process.env.NODE_ENV === "development" ||
  /^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$/.test(window.location.hostname)

function measurementAccepted() {
  try {
    return localStorage.getItem("figsom-consent") === "measurement"
  } catch {
    return false
  }
}

/** Apaga o que o PostHog guardou no navegador (cookie e armazenamento local), quando a medição é recusada. */
function forgetPosthogStorage(key: string) {
  const name = `ph_${key}_posthog`
  try {
    localStorage.removeItem(name)
    sessionStorage.removeItem(name)
  } catch {
    // Sem armazenamento: nada a apagar.
  }
  const host = window.location.hostname
  for (const domain of ["", `; Domain=${host}`, `; Domain=.${host.split(".").slice(-2).join(".")}`]) {
    document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax${domain}`
  }
}

type CapturedEvent = { event: string; properties: Record<string, unknown> }
type ExceptionEntry = { value?: string; stacktrace?: { frames?: { filename?: string }[] } }

/**
 * Erro que não é do site: extensões e navegadores embutidos (Instagram, carteiras de cripto, tradutores) injetam
 * scripts que quebram por conta própria ("Can't find variable: CONFIG", "window.ethereum..."), e scripts de outro
 * domínio chegam como "Script error." sem nada. Fica no Error tracking só o que passa pelos nossos /_next/.
 */
function foreignException(event: CapturedEvent) {
  const list = event.properties.$exception_list as ExceptionEntry[] | undefined
  if (!Array.isArray(list) || !list.length) return false
  if (list.every((entry) => /^Script error\.?$/.test(entry.value ?? ""))) return true
  const frames = list.flatMap((entry) => entry.stacktrace?.frames ?? [])
  // Sem pilha (uma promessa rejeitada com texto, por exemplo) não dá para saber de onde veio: fica.
  if (!frames.length) return false
  return !frames.some((frame) => frame.filename?.startsWith(`${window.location.origin}/_next/`))
}

function applyConsent(key: string, accepted: boolean) {
  try {
    posthog.set_config({ persistence: accepted ? "localStorage+cookie" : "memory" })
    if (accepted && !isLocal) posthog.startSessionRecording()
    if (!accepted) {
      posthog.stopSessionRecording()
      forgetPosthogStorage(key)
    }
  } catch {
    // Analytics nunca pode quebrar o site.
  }
}

if (posthogKey && !automatedBrowser(navigator.userAgent, navigator.webdriver === true)) {
  try {
    const accepted = measurementAccepted()
    posthog.init(posthogKey, {
      api_host: "/ingest",
      ui_host: process.env.NEXT_PUBLIC_POSTHOG_REGION === "eu" ? "https://eu.posthog.com" : "https://us.posthog.com",
      defaults: "2025-05-24",
      persistence: accepted ? "localStorage+cookie" : "memory",
      disable_session_recording: isLocal || !accepted,
      // O site não usa pesquisas do PostHog: sem isto, o surveys.js (cerca de 50 KB) carrega em toda página.
      disable_surveys: true,
      // Na própria máquina os erros são do desenvolvimento (módulo faltando no meio de uma edição, por exemplo) e
      // misturariam com os de quem usa o site.
      capture_exceptions: !isLocal,
      before_send: (event) => (event && event.event === "$exception" && foreignException(event) ? null : event),
      debug: process.env.NODE_ENV === "development",
    })
    if (!accepted) forgetPosthogStorage(posthogKey)
    window.addEventListener("figsom:consent", (event) => {
      applyConsent(posthogKey, (event as CustomEvent<string>).detail === "measurement")
    })
  } catch {
    // Analytics nunca pode quebrar o site.
  }
}
