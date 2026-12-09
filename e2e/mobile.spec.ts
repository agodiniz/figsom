import { expect, test } from "@playwright/test"
import { mockPublish, shots } from "./helpers"

test.beforeEach(async ({ page }) => {
  await mockPublish(page)
})

test("mobile shell, cookies, legal pages and editor", async ({ page }, testInfo) => {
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
  await expect(page.getByTestId("floating-actions")).toBeAttached()
  await expect(page.getByTestId("cookie-banner")).toBeVisible()
  await shot("cookies", true)
  await page.getByRole("button", { name: "Só o essencial" }).click()
  await expect(page.getByTestId("cookie-banner")).toHaveCount(0)
  await shot("gallery", true)

  await page.getByRole("link", { name: "Preferências de cookies" }).click()
  await expect(page.getByRole("heading", { name: "Preferências de cookies", level: 1 })).toBeVisible()
  await page.getByRole("button", { name: "Mudar minha escolha" }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.getByRole("button", { name: "Fechar" }).click()

  await page.goto("/termos")
  await expect(page.getByRole("heading", { name: "Termos de Uso", level: 1 })).toBeVisible()
  await expect(page.getByText("TEXTO PROVISÓRIO")).toHaveCount(0)
  await page.goto("/privacidade")
  await expect(page.getByRole("heading", { name: "Política de Privacidade", level: 1 })).toBeVisible()
  await expect(page.getByText("TEXTO PROVISÓRIO")).toHaveCount(0)

  await page.goto("/criar")
  const input = page.getByTestId("video-input")
  await expect(input).toHaveAttribute("accept", /video\/quicktime/)
  await expect(input).toHaveAttribute("accept", /\.mov/)
  await input.setInputFiles("e2e/fixtures/sample.mp4")
  await expect(page.getByTestId("crop-stage")).toBeVisible()
  await expect(page.getByTestId("trim-bar")).toBeVisible()
  // O corte começa em 4,9 s; o aviso dos 5 s só aparece quando o trecho passa disso.
  const end = page.getByRole("button", { name: "Fim do trecho" })
  for (let step = 0; step < 5; step++) await end.press("ArrowRight")
  await expect(page.getByTestId("whatsapp-hint")).toContainText("5")
  await shot("editor")

  await page.getByLabel("Nome da figurinha").fill("Figurinha de teste")

  await page.getByTestId("category-picker").getByRole("button", { name: "Memes" }).click()
  await page.getByRole("button", { name: "Exportar figurinha" }).click()
  const done = page.getByRole("button", { name: "Fazer outra" })
  const failure = page.locator("p[role='alert']")
  await expect(done.or(failure)).toBeVisible({ timeout: 150_000 })
  await expect(done).toBeVisible()
  testInfo.annotations.push({ type: "export", description: "figurinha pronta" })
})
