import { expect, test } from "@playwright/test"
import { mockPublish, shots } from "./helpers"

test.beforeEach(async ({ page }) => {
  await mockPublish(page)
})

test("mobile shell, cookies, legal pages, editor and donation", async ({ page }, testInfo) => {
  const shot = (name: string, fullPage = false) =>
    page.screenshot({ path: `${shots}/${name}_${testInfo.project.name}.png`, fullPage })

  const home = await page.goto("/")
  const headers = home?.headers() ?? {}
  expect(headers["x-content-type-options"]).toBe("nosniff")
  expect(headers["x-frame-options"]).toBe("DENY")
  expect(headers["content-security-policy"] ?? "").toContain("frame-ancestors 'none'")
  expect(headers["content-security-policy"] ?? "").not.toContain("require-corp")
  expect(headers["cross-origin-embedder-policy"]).toBeUndefined()
  expect(headers["cross-origin-opener-policy"]).toBeUndefined()
  await expect(page.getByRole("heading", { name: /Seu vídeo vira\s*figurinha com áudio/ })).toBeVisible()
  await expect(page.getByTestId("coffee-widget")).toBeVisible()
  await expect(page.getByTestId("cookie-banner")).toBeVisible()
  await shot("cookies", true)
  await page.getByRole("button", { name: "Só o essencial" }).click()
  await expect(page.getByTestId("cookie-banner")).toHaveCount(0)
  await shot("gallery", true)

  await page.getByRole("button", { name: "Preferências de cookies" }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.getByRole("button", { name: "Fechar" }).click()

  await page.goto("/termos")
  await expect(page.getByText("TEXTO PROVISÓRIO")).toBeVisible()
  await page.goto("/privacidade")
  await expect(page.getByText("TEXTO PROVISÓRIO")).toBeVisible()

  await page.goto("/criar")
  const input = page.getByTestId("video-input")
  await expect(input).toHaveAttribute("accept", /video\/quicktime/)
  await expect(input).toHaveAttribute("accept", /\.mov/)
  await input.setInputFiles("e2e/fixtures/sample.mp4")
  await expect(page.getByTestId("crop-stage")).toBeVisible()
  await expect(page.getByTestId("trim-bar")).toBeVisible()
  await expect(page.getByTestId("whatsapp-hint")).toContainText("5")
  await shot("editor")

  await page.getByRole("button", { name: "Pague um café" }).first().click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await expect(
    page.getByText("O Pix deste projeto ainda não foi configurado.").or(page.getByAltText("QR Code Pix para pagar um café")),
  ).toBeVisible()
  await shot("donation")
  await page.getByRole("button", { name: "Fechar" }).click()

  await page.getByTestId("category-picker").getByRole("button", { name: "Memes" }).click()
  await page.getByRole("button", { name: "Exportar figurinha" }).click()
  const download = page.getByTestId("download-sticker")
  const failure = page.locator("p[role='alert']")
  await expect(download.or(failure)).toBeVisible({ timeout: 150_000 })
  await expect(download).toHaveText("Baixar para WhatsApp")
  await expect(page.getByTestId("coffee-nudge")).toBeVisible()
  testInfo.annotations.push({ type: "export", description: "download disponível" })
})
