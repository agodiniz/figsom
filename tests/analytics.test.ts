import assert from "node:assert/strict"
import test from "node:test"
import { ageRange, analyticsPath, videoOrigin } from "../lib/analytics-shared.ts"
import { captureServer, identifyServer, posthogDistinctId } from "../lib/analytics-server.ts"
import {
  botLinkDestination,
  botOfferPoint,
  BOT_LINK_ORIGINS,
  creditsSearch,
  planSearch,
  readOrigem,
  sanitizeBotOrigin,
} from "../lib/bot-attribution.ts"
import { creditsQuery, offerPoint, planQuery, type BotOrigem } from "../bot/src/request.ts"
import { safeReturnPath } from "../lib/return-path.ts"

const AVISO =
  "de=bot&origem=aviso_sem_selo&ponto=perfil&utm_source=whatsapp_bot&utm_medium=bot&utm_campaign=aviso_sem_selo"

test("faixa de idade e origem do vídeo não guardam o dado cru", () => {
  assert.equal(ageRange(17), "menor")
  assert.equal(ageRange(18), "18")
  assert.equal(ageRange(24), "19-24")
  assert.equal(ageRange(34), "25-34")
  assert.equal(ageRange(40), "35+")
  assert.equal(videoOrigin(null), "arquivo")
  assert.equal(videoOrigin("https://www.tiktok.com/@a/video/1"), "tiktok")
  assert.equal(videoOrigin("https://instagram.com/reel/abc"), "instagram")
  assert.equal(videoOrigin("https://youtu.be/abc"), "youtube")
  assert.equal(videoOrigin("https://exemplo.com/v"), "link")
  assert.equal(videoOrigin("não é url"), "link")
})

test("o caminho do evento não leva o token do WhatsApp", () => {
  const token = "IfsKgS3YpQPNDvQAVZEZDg"
  assert.equal(analyticsPath(`/whatsapp/${token}?origem=aviso_sem_selo`), "/whatsapp?origem=aviso_sem_selo")
  assert.equal(
    analyticsPath(`/cadastro?volta=${encodeURIComponent(`/whatsapp/${token}`)}`),
    "/cadastro?volta=%2Fwhatsapp",
  )
  assert.equal(analyticsPath(`/creditos?pacote=p30&token=${token}`), "/creditos?pacote=p30")
  assert.ok(!analyticsPath(`/whatsapp/${token}`).includes(token))
})

test("link do bot leva origem, ponto e UTM, e cabe no volta do cadastro", () => {
  assert.equal(planSearch("aviso_sem_selo"), AVISO)
  assert.equal(planSearch("limite_envio").includes("ponto=limite_envio"), true)
  assert.equal(planSearch("limite_gratis").includes("utm_campaign=limite_gratis"), true)
  assert.equal(planSearch("pacote_incompleto").includes("ponto=pacote"), true)
  assert.equal(sanitizeBotOrigin("aviso_sem_selo"), "aviso_sem_selo")
  assert.equal(sanitizeBotOrigin("menu"), null)
  assert.equal(planSearch("menu"), planSearch(null))
  assert.equal(readOrigem("saldo_baixo"), "saldo_baixo")
  assert.equal(readOrigem("a".repeat(41)), null)

  const token = "a".repeat(22)
  const back = `/whatsapp/${token}?origem=aviso_sem_selo&utm_source=whatsapp_bot&utm_medium=bot&utm_campaign=aviso_sem_selo`
  assert.equal(safeReturnPath(back), back)
  const plan = `/plano?${planSearch("pacote")}`
  assert.equal(safeReturnPath(plan), plan)
})

test("o bot e o site montam a mesma query do plano", () => {
  const old = ["limite_gratis", "pacote_incompleto"]
  for (const origem of BOT_LINK_ORIGINS.filter((value) => !old.includes(value))) {
    assert.equal(offerPoint(origem as BotOrigem), botOfferPoint(origem), origem)
    assert.equal(planQuery(origem as BotOrigem), planSearch(origem), origem)
  }
})

test("o convite do bot para criar a conta termina na Carteira; os outros links, na compra de créditos", () => {
  const wallet = botLinkDestination("conta_gratis")
  assert.equal(wallet, "/carteira?origem=conta_gratis&utm_source=whatsapp_bot&utm_medium=bot&utm_campaign=conta_gratis")
  assert.equal(safeReturnPath(wallet), wallet)
  assert.equal(botLinkDestination("limite_envio"), `/creditos?${creditsSearch("limite_envio")}`)
  assert.equal(botLinkDestination("lixo"), `/creditos?${creditsSearch(null)}`)
  assert.equal(botLinkDestination(null), `/creditos?${creditsSearch(null)}`)
})

test("o bot e o site montam a mesma query da compra de créditos", () => {
  const old = ["limite_gratis", "pacote_incompleto"]
  for (const origem of BOT_LINK_ORIGINS.filter((value) => !old.includes(value))) {
    assert.equal(creditsQuery(origem as BotOrigem), creditsSearch(origem), origem)
  }
})

test("o servidor espera o envio e identifica com o id da conta", async () => {
  const previous = process.env.NEXT_PUBLIC_POSTHOG_KEY
  process.env.NEXT_PUBLIC_POSTHOG_KEY = "phc_test"
  const sent: { event: string; distinct_id: string; properties: Record<string, unknown> }[] = []
  const original = globalThis.fetch
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)))
    return new Response("ok")
  }) as typeof fetch
  try {
    const cookie = `ph_phc_test_posthog=${encodeURIComponent(JSON.stringify({ distinct_id: "anon-9" }))}`
    assert.equal(posthogDistinctId(cookie), "anon-9")
    assert.equal(posthogDistinctId("outro=1"), null)
    await identifyServer("user-1", "anon-9")
    await captureServer("pix_pago", "user-1", { pacote: "p30", valor: 4.99 })
    await identifyServer("user-1", "user-1")
  } finally {
    globalThis.fetch = original
    if (previous === undefined) delete process.env.NEXT_PUBLIC_POSTHOG_KEY
    else process.env.NEXT_PUBLIC_POSTHOG_KEY = previous
  }
  assert.equal(sent.length, 3)
  assert.equal(sent[0]!.event, "$identify")
  assert.equal(sent[0]!.distinct_id, "user-1")
  assert.equal(sent[0]!.properties.$anon_distinct_id, "anon-9")
  assert.equal(sent[0]!.properties.$lib, "figsom-servidor")
  assert.equal(sent[1]!.event, "pix_pago")
  assert.equal(sent[1]!.distinct_id, "user-1")
  assert.equal(sent[1]!.properties.pacote, "p30")
  assert.equal(sent[1]!.properties.valor, 4.99)
  assert.equal(sent[1]!.properties.cota_base, 5)
  assert.equal(sent[2]!.properties.$anon_distinct_id, undefined)
  assert.ok(!JSON.stringify(sent).includes("@"))
})

test("robots, headless browsers and agents do not start PostHog", async () => {
  const { automatedBrowser } = await import("../lib/analytics-shared.ts")
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"
  assert.equal(automatedBrowser(iphone, false), false)
  assert.equal(automatedBrowser(iphone, true), true)
  assert.equal(automatedBrowser("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0 Safari/537.36", false), true)
  assert.equal(automatedBrowser("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", false), true)
  assert.equal(automatedBrowser("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)", false), true)
})

test("readPosthogId accepts PostHog ids and rejects anything else", async () => {
  const { readPosthogId } = await import("../lib/analytics-shared.ts")
  assert.equal(readPosthogId("01a28410-99d8-7f72-9406-20d47dcac880"), "01a28410-99d8-7f72-9406-20d47dcac880")
  assert.equal(readPosthogId("a b"), null)
  assert.equal(readPosthogId(""), null)
  assert.equal(readPosthogId("x".repeat(201)), null)
  assert.equal(readPosthogId(42), null)
  assert.equal(readPosthogId(undefined), null)
})
