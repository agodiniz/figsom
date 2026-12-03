import { expect, test } from "@playwright/test"

// O botão vem do layout de app/(internas). Se a home o renderizar, o HTML do servidor diverge do navegador, a
// hidratação falha e a página trava logo depois de abrir.
test("o voltar ao início aparece nas páginas internas e nunca na home", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  const back = page.getByRole("link", { name: "Voltar ao início" })

  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Figurinhas", exact: true })).toBeVisible()
  await expect(back).toHaveCount(0)

  await page.goto("/feed")
  await expect(back).toBeVisible()
  await back.click()
  await expect(page).toHaveURL(/\/$/)
  await expect(back).toBeHidden()

  // A página continua respondendo (antes ela travava alguns segundos depois de carregar).
  await page.waitForTimeout(3000)
  expect(await page.evaluate(() => document.title)).toBeTruthy()
  expect(errors.filter((message) => /418|hydrat/i.test(message))).toEqual([])
})
