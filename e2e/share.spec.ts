import { expect, test, type Page } from "@playwright/test"
import { FAKE_STICKER_ID, mockPublish, shots } from "./helpers"

async function exportSticker(page: Page, visibility?: "Privada") {
  await page.goto("/criar")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  await page.getByTestId("video-input").setInputFiles("e2e/fixtures/sample.mp4")
  await page.getByTestId("crop-stage").waitFor()
  await page.getByTestId("continue-editor").click()
  await page.getByLabel("Nome da figurinha").fill("Figurinha de teste")
  await page.getByTestId("category-picker").getByRole("button", { name: "Memes" }).click()
  if (visibility) await page.getByTestId("visibility-picker").getByRole("button", { name: visibility }).click()
  await page.getByRole("button", { name: "Exportar figurinha" }).first().click()
  await expect(page.getByRole("button", { name: "Fazer outra" })).toBeVisible({ timeout: 150_000 })
}

test("figurinha pronta mostra só receber no WhatsApp e fazer outra", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile-webkit", "a tela pronta é a mesma; basta Chromium")
  await mockPublish(page)
  await exportSticker(page)
  const receive = page.getByTestId("receive-sound-sticker")
  const download = page.getByTestId("download-sticker")
  await expect(receive.or(download)).toBeVisible({ timeout: 20_000 })
  if (await receive.count()) {
    // Número do bot configurado: o link abre a conversa com o código da figurinha.
    const href = (await receive.getAttribute("href")) ?? ""
    expect(href).toMatch(/^https:\/\/wa\.me\/\d+\?text=/)
    expect(decodeURIComponent(href)).toContain(`FIG-${FAKE_STICKER_ID}`)
    await expect(receive).toHaveText("Receber no WhatsApp")
  } else {
    await expect(download).toHaveText("Baixar figurinha")
  }
  await expect(page.getByTestId("publish-status")).toContainText("Publicada")
  await expect(page.getByTestId("create-sound-sticker")).toHaveCount(0)
  await expect(page.getByTestId("share-sticker")).toHaveCount(0)
  await page.screenshot({ path: `${shots}/done_${testInfo.project.name}.png` })
})

test("figurinha privada vai marcada e não oferece o link do feed", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile-webkit", "a tela pronta é a mesma; basta Chromium")
  const sent = await mockPublish(page)
  await exportSticker(page, "Privada")
  const status = page.getByTestId("publish-status")
  await expect(status).toContainText("Salva como privada")
  await expect(status.getByRole("link", { name: "Ver" })).toHaveCount(0)
  expect(sent[0]?.visibility).toBe("privada")
  await page.screenshot({ path: `${shots}/private_${testInfo.project.name}.png` })
})

test("sem publicação, a figurinha pronta oferece baixar", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "um projeto basta")
  await page.route("**/api/stickers", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 503, json: { error: "Publicação ainda não está configurada.", code: "not_configured" } })
      : route.continue(),
  )
  await exportSticker(page)
  const download = page.getByTestId("download-sticker")
  await expect(download).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId("receive-sound-sticker")).toHaveCount(0)
  await expect(page.getByTestId("publish-status")).toContainText("Publicação ainda não está configurada.")
  const downloadPromise = page.waitForEvent("download")
  await download.click()
  expect((await downloadPromise).suggestedFilename()).toBe("figurinha-com-audio-whatsapp.mp4")
})
