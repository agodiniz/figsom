import { expect, test, type Page } from "@playwright/test"
import { shots } from "./helpers"

const USER = { id: "teste-whatsapp", name: "Ana Souza", email: "ana@example.com", phone: "5511912345678", phoneVerified: false }
const CODE = "CONFIRMAR-ABCDEFGHJK"
const TEXT = `Oi! Quero confirmar este WhatsApp na minha conta ✅ (é só enviar esta mensagem) ${CODE}`

/** Conta que entrou sem confirmar o WhatsApp. `bot.confirm()` faz o bot "receber" a mensagem. */
async function fakeAccount(page: Page) {
  const bot = { verified: false, codes: 0, confirm() { this.verified = true } }
  await page.context().route("**/api/auth/get-session*", (route) =>
    route.fulfill({ json: { session: { id: "s", token: "segredo", userId: USER.id }, user: USER } }),
  )
  await page.context().route("**/api/bot", (route) => route.fulfill({ json: { online: true } }))
  await page.context().route("**/api/creditos", (route) => route.fulfill({ json: { balance: 10, recharge: null } }))
  await page.context().route("**/api/whatsapp/confirmar", (route) => {
    if (route.request().method() === "POST") {
      bot.codes++
      return route.fulfill({
        status: 201,
        json: {
          code: CODE,
          text: TEXT,
          href: `https://wa.me/5511900000000?text=${encodeURIComponent(TEXT)}`,
          expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        },
      })
    }
    return route.fulfill({ json: { phone: "(11) 91234-5678", verified: bot.verified } })
  })
  await page.context().route("https://wa.me/**", (route) => route.fulfill({ body: "<title>WhatsApp</title>", contentType: "text/html" }))
  return bot
}

test("quem não confirmou o WhatsApp vê o passo a passo ao entrar e a confirmação chega sozinha", async ({ page }, testInfo) => {
  const bot = await fakeAccount(page)
  await page.goto("/")

  const prompt = page.getByTestId("whatsapp-confirm-prompt")
  await expect(prompt).toBeVisible()
  await expect(prompt).toContainText("Ative sua conta no WhatsApp")
  await expect(prompt).toContainText("Você não vai receber SMS nem código")
  await expect(prompt).toContainText("só aperte enviar")
  // O código não aparece solto: só escondido na prévia da mensagem.
  await expect(prompt).not.toContainText("ABCDEFGHJK")
  await expect(page.getByTestId("account-confirm-dot")).toBeVisible()
  await page.screenshot({ path: `${shots}/whatsapp-confirm_${testInfo.project.name}.png` })

  const popup = page.waitForEvent("popup")
  await prompt.getByTestId("whatsapp-confirm-open").click()
  await (await popup).close()
  await expect(prompt).toContainText("Esperando sua mensagem chegar no bot")
  await page.screenshot({ path: `${shots}/whatsapp-confirm-esperando_${testInfo.project.name}.png` })

  bot.confirm()
  await expect(prompt.getByTestId("whatsapp-confirmed")).toBeVisible({ timeout: 10_000 })
  await page.screenshot({ path: `${shots}/whatsapp-confirm-pronto_${testInfo.project.name}.png` })
  await expect(page.getByTestId("account-confirm-dot")).toHaveCount(0)
  await expect(page.getByTestId("whatsapp-confirm-banner")).toHaveCount(0)
  expect(bot.codes).toBe(1)
})

test("depois de \"Agora não\" o aviso não abre sozinho, mas a faixa e o menu da conta abrem de novo", async ({ page }, testInfo) => {
  await fakeAccount(page)
  await page.goto("/")
  const prompt = page.getByTestId("whatsapp-confirm-prompt")
  await expect(prompt).toBeVisible()
  await prompt.getByRole("button", { name: "Agora não" }).click()
  await expect(prompt).toHaveCount(0)

  await page.reload()
  await expect(page.getByTestId("account-confirm-dot")).toBeVisible()
  await expect(prompt).toHaveCount(0)

  // A faixa no topo continua em todo o site e abre o mesmo modal.
  const banner = page.getByTestId("whatsapp-confirm-banner")
  await expect(banner).toBeVisible()
  await page.screenshot({ path: `${shots}/whatsapp-confirm-faixa_${testInfo.project.name}.png` })
  await banner.getByRole("button", { name: "Ativar agora" }).click()
  await expect(prompt).toBeVisible()
  await prompt.getByRole("button", { name: "Agora não" }).click()

  await page.getByRole("button", { name: /Minha conta/ }).click()
  await page.getByTestId("account-confirm-whatsapp").click()
  await expect(prompt).toBeVisible()
})
