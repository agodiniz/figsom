import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"
import { mockPublish } from "./helpers"

const SAMPLE = "e2e/fixtures/sample.mp4"

test("nome e categoria são obrigatórios, vão na publicação e o editor volta vazio", async ({ page }) => {
  const sent = await mockPublish(page)
  await page.goto("/criar")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  await page.getByTestId("video-input").setInputFiles(SAMPLE)
  await page.getByTestId("crop-stage").waitFor()
  await expect(page.getByRole("heading", { name: "Editar · 1 de 2" })).toBeVisible()
  await page.getByTestId("continue-editor").click()
  await expect(page.getByRole("heading", { name: "Dados · 2 de 2" })).toBeVisible()
  await expect(page.getByText("Falta: nome e categoria")).toBeVisible()

  await page.getByRole("button", { name: "Exportar figurinha" }).first().click()
  await expect(page.getByText("Dê um nome à figurinha (pelo menos 3 letras).")).toBeVisible()
  await expect(page.getByLabel("Nome da figurinha")).toBeFocused()
  await page.getByLabel("Nome da figurinha").fill("Gol de placa")
  await expect(page.getByText("Dê um nome à figurinha (pelo menos 3 letras).")).toHaveCount(0)

  await page.getByRole("button", { name: "Exportar figurinha" }).first().click()
  await expect(page.getByText("Escolha uma categoria para a figurinha.")).toBeVisible()

  const futebol = page.getByTestId("category-picker").getByRole("button", { name: "Futebol" })
  await futebol.click()
  await expect(futebol).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByText("Escolha uma categoria para a figurinha.")).toHaveCount(0)
  await expect(page.getByText("Tudo pronto para exportar")).toBeVisible()
  await page.getByRole("button", { name: "Exportar figurinha" }).first().click()
  await expect(page.getByRole("button", { name: "Fazer outra" })).toBeVisible({ timeout: 150_000 })
  await expect.poll(() => sent.length).toBe(1)
  expect(sent[0]?.title).toBe("Gol de placa")
  expect(sent[0]?.category).toBe("futebol")
  expect(sent[0]?.visibility).toBe("publica")

  await page.getByRole("link", { name: "Feed" }).click()
  await page.waitForURL("**/feed")
  await page.getByRole("link", { name: /Criar/ }).first().click()
  await page.waitForURL("**/criar")
  await expect(page.getByTestId("video-input")).toBeAttached()
  await expect(page.getByRole("button", { name: "Fazer outra" })).toHaveCount(0)
})

test("passo 1: tira, velocidade, posição e sair do editor", async ({ page }) => {
  await page.goto("/criar")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  await page.getByTestId("video-input").setInputFiles(SAMPLE)
  await page.getByTestId("crop-stage").waitFor()

  // A tira rola 0,1 s por seta; as alças encurtam, nunca passam de 5 s.
  const strip = page.getByRole("slider", { name: "Trecho do vídeo" })
  const end = page.getByRole("button", { name: "Fim do recorte" })
  for (let step = 0; step < 3; step++) await end.press("ArrowLeft")
  await expect(strip).toHaveAttribute("aria-valuetext", "0,0s a 4,7s")

  // Velocidade: ✕ descarta, ✓ confirma.
  await page.getByRole("button", { name: "Velocidade" }).click()
  await page.getByTestId("speed-picker").getByRole("button", { name: "2x" }).click()
  // Escolher já mostra o trecho maior: a 2x cabe o dobro do vídeo (4,7 s viram 9,4 s, presos ao fim do vídeo de 6 s).
  await expect(strip).toHaveAttribute("aria-valuetext", "0,0s a 6,0s")
  await page.getByRole("button", { name: "Descartar mudança" }).click()
  await expect(page.getByRole("button", { name: "Velocidade" })).not.toContainText("2x")
  await expect(strip).toHaveAttribute("aria-valuetext", "0,0s a 4,7s")
  await page.getByRole("button", { name: "Velocidade" }).click()
  await page.getByTestId("speed-picker").getByRole("button", { name: "2x" }).click()
  await page.getByRole("button", { name: "Confirmar" }).click()
  await expect(page.getByRole("button", { name: /Velocidade/ })).toContainText("2x")
  // A 2x cabe o dobro do vídeo nos mesmos 5 s: os 4,7 s viram 9,4 s, presos ao fim do vídeo de 6 s.
  await expect(strip).toHaveAttribute("aria-valuetext", "0,0s a 6,0s")

  // Posição: em repouso a prévia não tem marcador; aberta, os cantos aparecem e tocar/som saem.
  const stage = page.getByTestId("crop-stage")
  await expect(page.getByTestId("frame-corners")).toHaveCount(0)
  await expect(stage.getByRole("button", { name: "Ativar som" }).or(stage.getByRole("button", { name: "Silenciar prévia" }))).toBeVisible()
  await page.getByRole("button", { name: "Posição" }).click()
  await expect(page.getByTestId("frame-corners")).toBeAttached()
  await expect(stage.getByRole("button")).toHaveCount(0)
  // + aproxima; arrastar mostra o selo com o zoom, que some ao soltar.
  await page.getByRole("button", { name: "Aproximar" }).click()
  await expect(page.getByRole("dialog", { name: "Posição e zoom" })).toContainText("1,3×")
  const box = (await stage.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 4 })
  await expect(page.getByTestId("stage-zoom")).toHaveText("1,3×")
  await page.mouse.up()
  await expect(page.getByTestId("stage-zoom")).toHaveCount(0)
  // ✕ volta ao zoom de antes e tira os cantos.
  await page.getByRole("button", { name: "Descartar mudança" }).click()
  await expect(page.getByRole("button", { name: /Posição/ })).not.toContainText("×")
  await expect(page.getByTestId("frame-corners")).toHaveCount(0)

  // Sair pergunta antes de descartar.
  await page.getByRole("button", { name: "Sair do editor" }).click()
  await expect(page.getByText("Descartar esta figurinha?")).toBeVisible()
  await page.getByRole("button", { name: "Continuar editando" }).click()
  await expect(page.getByTestId("crop-stage")).toBeVisible()
  await page.getByRole("button", { name: "Sair do editor" }).click()
  await page.getByRole("button", { name: "Descartar", exact: true }).click()
  await expect(page.getByTestId("video-input")).toBeAttached()
})

test("busca pelo nome ou pelo link fica na URL", async ({ page }) => {
  await page.goto("/feed")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  const search = page.getByTestId("gallery-search")
  const message = page.getByRole("heading", { name: /feed|Nenhuma figurinha/i, level: 3 })
  await expect(search.or(message).first()).toBeVisible()
  test.skip((await search.count()) === 0, "feed vazio ou sem banco: a busca não aparece")

  await search.fill("nada-com-esse-nome-zzz")
  await page.waitForURL(/q=nada-com-esse-nome-zzz/)
  await expect(page.getByText(/Nenhuma figurinha com “nada-com-esse-nome-zzz” no nome/)).toBeVisible()

  await page.getByTestId("gallery-search").fill("https://www.tiktok.com/@ninguem/video/1?x=1")
  await page.waitForURL(/q=https/)
  await expect(page.getByText("Nenhuma figurinha feita com esse link.")).toBeVisible()

  await page.getByRole("button", { name: "Limpar busca" }).click()
  await page.waitForURL((url) => url.search === "")
})

test("tocar numa capa abre o modo Assistir com endereço próprio; Esc volta para a grade", async ({ page }) => {
  await page.goto("/feed")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  const tile = page.getByTestId("feed-tile").first()
  const message = page.getByRole("heading", { name: /feed|Nenhuma figurinha/i, level: 3 })
  await expect(tile.or(message).first()).toBeVisible()
  test.skip((await tile.count()) === 0, "feed vazio ou sem banco")

  await tile.click()
  const watch = page.getByTestId("feed-watch")
  await expect(watch).toBeVisible()
  await page.waitForURL(/\/feed\/[^/?#]+$/)
  const first = new URL(page.url()).pathname
  await expect(watch.getByTestId("sticker-actions").first()).toBeVisible()

  await page.keyboard.press("ArrowDown")
  if ((await page.getByTestId("feed-tile").count()) > 1) {
    await expect.poll(() => new URL(page.url()).pathname).not.toBe(first)
  }

  await page.keyboard.press("Escape")
  await expect(watch).toHaveCount(0)
  await page.waitForURL((url) => url.pathname === "/feed")

  // O endereço próprio abre direto no modo Assistir.
  await page.goto(first)
  await expect(page.getByTestId("feed-watch")).toBeVisible()
  await page.getByRole("button", { name: "Fechar e voltar para a grade" }).click()
  await page.waitForURL((url) => url.pathname === "/feed")
})

test("link de vídeo abre no mesmo editor de corte e enquadramento", async ({ page }) => {
  const video = readFileSync(SAMPLE)
  let asked: string | undefined
  await page.route("**/api/link-video", async (route) => {
    asked = (route.request().postDataJSON() as { url: string }).url
    await route.fulfill({ body: video, contentType: "video/mp4", headers: { "Content-Length": String(video.length) } })
  })
  await page.goto("/criar")
  await page.getByRole("button", { name: "Só o essencial" }).click()

  // Link de outro site: Enter avisa que não é vídeo aceito. Texto digitado antes da hidratação não chega
  // ao estado do React, e repetir o mesmo valor não dispara onChange; por isso limpa e tenta de novo.
  await expect(async () => {
    await page.getByTestId("link-input").fill("")
    await page.getByTestId("link-input").fill("https://exemplo.com/video.mp4")
    await page.getByTestId("link-input").press("Enter")
    await expect(page.getByText("Esse não parece um link de vídeo")).toBeVisible({ timeout: 1_000 })
  }).toPass()

  // YouTube está pausado no site: avisa e não busca.
  await page.getByTestId("link-input").fill("youtube.com/shorts/dQw4w9WgXcQ")
  await expect(page.getByText("Por enquanto não dá para buscar vídeos do YouTube")).toBeVisible()
  await expect(page.getByTestId("link-submit")).toHaveCount(0)

  await page.getByTestId("link-input").fill("instagram.com/reel/C1a2b3/")
  await expect(page.getByText("Link do Instagram ✓")).toBeVisible()
  await page.getByTestId("link-submit").click()
  await expect(page.getByTestId("crop-stage")).toBeVisible()
  expect(asked).toBe("https://instagram.com/reel/C1a2b3/")
  await page.getByTestId("continue-editor").click()
  await expect(page.getByTestId("category-picker")).toBeVisible()
})

test("botão Colar lê a área de transferência", async ({ page, context }, testInfo) => {
  test.skip(!testInfo.project.name.endsWith("chromium"), "só o Chromium deixa o teste liberar a área de transferência")
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  const video = readFileSync(SAMPLE)
  await page.route("**/api/link-video", (route) => route.fulfill({ body: video, contentType: "video/mp4" }))
  await page.goto("/criar")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  await page.evaluate(() => navigator.clipboard.writeText("https://vm.tiktok.com/ZMabc123/"))
  await page.getByTestId("link-paste").click()
  await expect(page.getByTestId("crop-stage")).toBeVisible()
})

test("colar o link no campo já busca o vídeo; sem permissão o botão abre o teclado", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "Android é o caso do teclado")
  const video = readFileSync(SAMPLE)
  await page.route("**/api/link-video", (route) => route.fulfill({ body: video, contentType: "video/mp4" }))
  await page.goto("/criar")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  const input = page.getByTestId("link-input")
  await expect(async () => {
    await page.getByTestId("link-paste").click()
    await expect(input).toBeFocused({ timeout: 1_000 })
  }).toPass()
  await expect(page.getByText("Toque no link copiado que aparece no teclado")).toBeVisible()
  await input.evaluate((node) => {
    const data = new DataTransfer()
    data.setData("text", "https://www.instagram.com/reel/abc123/")
    node.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }))
  })
  await expect(page.getByTestId("crop-stage")).toBeVisible()
})
