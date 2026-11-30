import { expect, test, type Page } from "@playwright/test"
import { mockPublish, shots } from "./helpers"

test.beforeEach(async ({ page }) => {
  await mockPublish(page)
})

async function installShareMock(page: Page) {
  await page.addInitScript(() => {
    const record: { calls: Array<{ names: string[]; types: string[]; keys: string[] }> } = { calls: [] }
    Object.assign(window, { __figsomShare: record })
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: (data?: { files?: File[] }) => Boolean(data?.files?.length),
    })
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: { files?: File[] }) => {
        record.calls.push({
          names: (data.files ?? []).map((file) => file.name),
          types: (data.files ?? []).map((file) => file.type),
          keys: Object.keys(data),
        })
      },
    })
  })
}

async function shareCalls(page: Page) {
  return page.evaluate(
    () =>
      (window as unknown as { __figsomShare: { calls: Array<{ names: string[]; types: string[]; keys: string[] }> } })
        .__figsomShare.calls,
  )
}

async function exportSticker(page: Page) {
  await page.goto("/criar")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  await page.getByTestId("video-input").setInputFiles("e2e/fixtures/sample.mp4")
  await page.getByTestId("crop-stage").waitFor()
  await page.getByTestId("category-picker").getByRole("button", { name: "Memes" }).click()
  await page.getByRole("button", { name: "Exportar figurinha" }).click()
  await expect(page.getByTestId("create-sound-sticker")).toBeVisible({ timeout: 150_000 })
  await page.getByTestId("create-sound-sticker").scrollIntoViewIfNeeded()
}

async function expectSteps(page: Page, project: string) {
  const steps = page.getByTestId("sticker-steps")
  await expect(steps).toBeVisible()
  await expect(steps.getByRole("listitem")).toHaveCount(5)
  await expect(steps).toContainText("Toque no botão de som e mantenha o áudio original")
  await expect(steps).toContainText("sendo liberada aos poucos")
  await expect(steps.getByTestId("open-whatsapp")).toBeVisible()
  await steps.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${shots}/steps_${project}.png` })
}

test("saves the clip and shows how to create a sound sticker", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "desktop-chromium", "the save path is checked on the phones")
  await installShareMock(page)
  await exportSticker(page)
  const ios = testInfo.project.name === "mobile-webkit"
  if (ios) {
    await page.getByTestId("create-sound-sticker").click()
    await expect.poll(() => shareCalls(page)).toEqual([{ names: ["figurinha-com-audio.mp4"], types: ["video/mp4"], keys: ["files"] }])
  } else {
    const downloadPromise = page.waitForEvent("download")
    await page.getByTestId("create-sound-sticker").click()
    expect((await downloadPromise).suggestedFilename()).toBe("figurinha-com-audio.mp4")
    await expect.poll(() => shareCalls(page)).toEqual([])
  }
  await expectSteps(page, testInfo.project.name)
  await page.getByTestId("share-sticker").click()
  await expect.poll(() => shareCalls(page)).toHaveLength(ios ? 2 : 1)
  const calls = await shareCalls(page)
  expect(calls.at(-1)).toEqual({ names: ["figurinha-com-audio.mp4"], types: ["video/mp4"], keys: ["files"] })
  await expect(page.getByTestId("share-hint")).toHaveCount(0)
})

test("sends the mp4 as a video when file share is unavailable", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "fallback is the desktop path")
  // Sem publicação, o texto não leva link da galeria.
  await page.route("**/api/stickers", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 503, json: { error: "Publicação ainda não está configurada.", code: "not_configured" } })
      : route.continue(),
  )
  await page.addInitScript(() => {
    const record: { calls: number } = { calls: 0 }
    Object.assign(window, { __figsomShare: record })
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => false })
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async () => {
        record.calls += 1
      },
    })
  })
  await exportSticker(page)
  const popupPromise = page.waitForEvent("popup")
  const downloadPromise = page.waitForEvent("download")
  await page.getByTestId("share-sticker").click()
  const [popup, download] = await Promise.all([popupPromise, downloadPromise])
  expect(popup.url()).toMatch(/wa\.me|whatsapp\.com/)
  const text = new URL(popup.url()).searchParams.get("text") ?? ""
  expect(text).toContain("Figurinhas com áudio")
  expect(text).not.toContain("#figurinha-")
  expect(download.suggestedFilename()).toBe("figurinha-com-audio.mp4")
  await expect(page.getByTestId("share-hint")).toHaveText(
    "Baixamos o vídeo. No WhatsApp, toque no clipe e anexe o arquivo.",
  )
  await expect.poll(async () => page.evaluate(() => (window as unknown as { __figsomShare: { calls: number } }).__figsomShare.calls)).toBe(0)
})
