import { expect, test } from "@playwright/test"
import { shots } from "./helpers"

test.use({ storageState: { cookies: [], origins: [] } })

test("convite para instalar aparece na entrada e não volta depois de fechado", async ({ page }, testInfo) => {
  const ios = testInfo.project.name === "mobile-webkit"
  await page.goto("/")
  const prompt = page.getByTestId("install-prompt")
  if (!ios) {
    // O navegador de teste não oferece instalação sozinho: simula o evento dele.
    await page.evaluate(() => {
      const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => {
          document.body.dataset.prompted = "sim"
        },
      })
      window.dispatchEvent(event)
    })
  }
  await expect(prompt).toBeVisible()
  await page.screenshot({ path: `${shots}/install_${testInfo.project.name}.png` })
  if (ios) {
    await expect(prompt).toContainText("Adicionar à Tela de Início")
    await prompt.getByRole("button", { name: "Entendi" }).click()
  } else {
    await prompt.getByRole("button", { name: "Instalar" }).click()
    await expect(page.locator("body")).toHaveAttribute("data-prompted", "sim")
  }
  await expect(prompt).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId("cookie-banner")).toBeVisible()
  await expect(prompt).toHaveCount(0)
})

test("manifesto e ícones respondem", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json()
  expect(manifest.display).toBe("standalone")
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src)
    expect(response.headers()["content-type"]).toBe("image/png")
  }
})
