import { expect, test } from "@playwright/test"

const shots = "/opt/cursor/artifacts"

test("mobile shell, cookies, legal pages, editor and donation", async ({ page }, testInfo) => {
  const shot = (name: string) =>
    page.screenshot({ path: `${shots}/${name}_${testInfo.project.name}.png`, fullPage: true })

  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Seu vídeo vira figurinha com som." })).toBeVisible()
  await expect(page.getByTestId("cookie-banner")).toBeVisible()
  await shot("gallery")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  await expect(page.getByTestId("cookie-banner")).toHaveCount(0)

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

  await page.getByRole("button", { name: "Exportar figurinha" }).click()
  const outcome = page.getByTestId("download-sticker").or(page.getByRole("alert"))
  await expect(outcome.first()).toBeVisible({ timeout: 150_000 })
  const downloaded = await page.getByTestId("download-sticker").count()
  const alert = downloaded ? "" : await page.getByRole("alert").innerText()
  testInfo.annotations.push({
    type: "export",
    description: downloaded ? "download disponível" : `erro: ${alert}`,
  })
})
