import type { Page } from "@playwright/test"

/** Onde os testes gravam prints. E2E_SHOTS muda a pasta. */
export const shots = process.env.E2E_SHOTS ?? "test-results/shots"

export const FAKE_STICKER_ID = "00000000-0000-4000-8000-000000000000"

/** O bot do WhatsApp, ligado ou fora do ar, sem depender do banco. */
export function botIs(page: Page, online: boolean) {
  return page.route("**/api/bot", (route) => route.fulfill({ json: { online } }))
}

/**
 * O dev costuma estar ligado ao Neon e ao Blob de verdade. A publicação é simulada para os testes
 * não colocarem figurinhas na galeria pública. Guarda o que foi enviado para conferir.
 */
export async function mockPublish(page: Page) {
  await botIs(page, true)
  const sent: { category: string | null; title: string | null; visibility: string | null }[] = []
  await page.route("**/api/stickers", async (route) => {
    if (route.request().method() !== "POST") return route.continue()
    const body = route.request().postDataBuffer()?.toString("latin1") ?? ""
    const field = (name: string) =>
      new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`).exec(body)?.[1] ?? null
    sent.push({ category: field("category"), title: field("title"), visibility: field("visibility") })
    await route.fulfill({ json: { id: FAKE_STICKER_ID } })
  })
  return sent
}
