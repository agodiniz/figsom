import { expect, test } from "@playwright/test"
import { botIs, mockPublish, shots } from "./helpers"

test("bot fora do ar: avisa, troca o envio por baixar e volta sozinho", async ({ page }, info) => {
  test.skip(info.project.name === "mobile-webkit", "a tela é a mesma; basta Chromium")
  await mockPublish(page)
  await botIs(page, false)
  await page.goto("/feed")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  const notice = page.getByTestId("bot-notice")
  await expect(notice).toContainText("fora do ar")
  await page.screenshot({ path: `${shots}/bot_feed_${info.project.name}.png` })
  const tile = page.getByTestId("feed-tile").first()
  if (await tile.count()) {
    await tile.click()
    await page.getByTestId("feed-watch").getByTestId("send-sticker").first().click()
    await expect(page.getByRole("dialog").last()).toContainText("Nosso número está fora do ar")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
  }

  await page.goto("/criar")
  await page.getByTestId("video-input").setInputFiles("e2e/fixtures/sample.mp4")
  await page.getByTestId("crop-stage").waitFor()
  await page.getByTestId("continue-editor").click()
  await page.getByLabel("Nome da figurinha").fill("Figurinha de teste")
  await page.getByTestId("category-picker").getByRole("button", { name: "Memes" }).click()
  await page.getByRole("button", { name: "Exportar figurinha" }).first().click()
  await expect(page.getByTestId("download-sticker")).toBeVisible({ timeout: 150_000 })
  await expect(page.getByTestId("bot-down-hint")).toBeVisible()
  await expect(page.getByTestId("receive-sound-sticker")).toHaveCount(0)

  await botIs(page, true)
  const answered = page.waitForResponse("**/api/bot")
  await page.goto("/feed")
  await answered
  await expect(notice).toHaveCount(0)
})

test("sem saber do bot, o site não acusa", async ({ page }) => {
  await page.route("**/api/bot", (route) => route.fulfill({ json: { online: null } }))
  const answered = page.waitForResponse("**/api/bot")
  await page.goto("/feed")
  await answered
  await expect(page.getByTestId("bot-notice")).toHaveCount(0)
})
