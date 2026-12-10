import { expect, test, type BrowserContext, type Page } from "@playwright/test"
import { FAKE_STICKER_ID, shots } from "./helpers"

// Precisa do build de produção (`npm run build && npm start`): em desenvolvimento o service worker não é registrado.
test.use({ serviceWorkers: "allow" })
test.skip(({ browserName }) => browserName !== "chromium", "o Playwright só controla service worker no Chromium")

const USER = { id: "teste", name: "Ana Souza", email: "ana@example.com" }

async function fakeAccount(context: BrowserContext, state: { signedIn: boolean; balance: number }) {
  await context.route("**/api/auth/get-session*", (route) =>
    route.fulfill({ json: state.signedIn ? { session: { id: "s", token: "segredo", userId: USER.id }, user: USER } : null }),
  )
  await context.route("**/api/bot", (route) => route.fulfill({ json: { online: true } }))
  await context.route("**/api/creditos", (route) =>
    route.fulfill({ json: { balance: state.balance, recharge: state.balance <= 5 ? { packageId: "p70" } : null } }),
  )
}

/** Faz o app se achar instalado, para guardar também o conversor de vídeo. */
async function pretendInstalled(page: Page) {
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window)
    window.matchMedia = (query) =>
      query.includes("display-mode: standalone")
        ? ({ ...original("all"), matches: true, addEventListener() {}, removeEventListener() {} } as MediaQueryList)
        : original(query)
  })
}

async function saved(page: Page, full: boolean) {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const state = await caches.match("/__estado")
          return state ? ((await state.json()) as { full: boolean }).full : null
        }),
      { timeout: 90_000 },
    )
    .toBe(full)
}

test("sem internet: abre as páginas, cria a figurinha e publica quando a conexão volta", async ({ page, context }, info) => {
  let posts = 0
  let envio: string | null = null
  await context.route("**/api/stickers", (route) => {
    if (route.request().method() !== "POST") return route.continue()
    posts += 1
    const body = route.request().postDataBuffer()?.toString("latin1") ?? ""
    envio = /name="envio"\r\n\r\n([0-9a-f-]{36})/.exec(body)?.[1] ?? null
    return route.fulfill({ json: { id: FAKE_STICKER_ID } })
  })
  await pretendInstalled(page)
  await page.goto("/")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  await saved(page, true)

  await context.setOffline(true)
  for (const [path, heading] of [["/", /Seu vídeo vira/], ["/feed", "Feed"]] as const) {
    await page.goto(path)
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible()
    await expect(page.getByTestId("offline-notice")).toBeVisible()
    const cover = page.locator("article img, [data-testid=feed-tile] img").first()
    if (await cover.count()) {
      await cover.scrollIntoViewIfNeeded()
      await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
    }
  }
  await page.screenshot({ path: `${shots}/offline_feed_${info.project.name}.png` })
  await page.getByRole("link", { name: /Criar/ }).first().click()
  await expect(page.getByTestId("video-input")).toBeAttached()
  await page.reload()
  await page.getByTestId("video-input").setInputFiles("e2e/fixtures/sample.mp4")
  await page.getByTestId("crop-stage").waitFor()
  await page.getByTestId("continue-editor").click()
  await page.getByLabel("Nome da figurinha").fill("Figurinha de teste")
  await page.getByTestId("category-picker").getByRole("button", { name: "Futebol" }).click()
  await page.getByRole("button", { name: "Exportar figurinha" }).first().click()
  await expect(page.getByTestId("publish-status")).toContainText("ficou guardada neste aparelho", { timeout: 150_000 })
  await page.screenshot({ path: `${shots}/offline_fila_${info.project.name}.png` })
  expect(posts).toBe(0)

  await context.setOffline(false)
  await expect(page.getByTestId("offline-notice")).toHaveCount(0)
  await expect(page.getByTestId("publish-status")).toContainText("Publicada")
  expect(posts).toBe(1)
  expect(envio).toBeTruthy()

  await context.setOffline(true)
  await page.goto("/pacotes/11111111-1111-4111-8111-111111111111")
  await expect(page.getByRole("heading", { name: "Você está sem internet" })).toBeVisible()
  await context.setOffline(false)
})

test("sair da conta apaga as cópias da conta e o token nunca é guardado", async ({ page, context }) => {
  const state = { signedIn: true, balance: 50 }
  await fakeAccount(context, state)
  await page.goto("/")
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  await page.reload()
  const read = () =>
    page.evaluate(async () => {
      const session = await (await caches.open("figsom-data-v1")).match("/__sessao")
      const pages = await caches.open("figsom-pages-v1")
      return { session: session ? await session.text() : "", mine: Boolean(await pages.match("/figurinhas")) }
    })
  await expect.poll(async () => (await read()).session).toContain(USER.id)
  expect((await read()).session).not.toContain("segredo")
  await page.evaluate(async () => {
    await (await caches.open("figsom-pages-v1")).put("/figurinhas", new Response("minhas"))
  })
  state.signedIn = false
  await page.reload()
  await expect.poll(async () => (await read()).mine).toBe(false)
  expect((await read()).session).not.toContain(USER.id)
})

test("aviso de offline fica preso ao topo e some quando a conexão volta", async ({ page, context }, info) => {
  await page.goto("/feed")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  const notice = page.getByTestId("offline-notice")
  await expect(notice).toHaveCount(0)
  await context.setOffline(true)
  await expect(notice).toContainText("Você está offline")
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect(notice).toBeInViewport()
  await page.screenshot({ path: `${shots}/offline_aviso_${info.project.name}.png` })
  await context.setOffline(false)
  await expect(notice).toHaveCount(0)
  await expect(page.getByText("Você está online de novo.")).toBeVisible()
})

test("Wi-Fi sem internet também mostra o aviso", async ({ page, context }) => {
  await page.goto("/feed")
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  let down = true
  await context.route("**/api/**", (route) => (down ? route.abort() : route.continue()))
  await page.evaluate(() => fetch("/api/stickers").catch(() => undefined))
  await expect(page.getByTestId("offline-notice")).toBeVisible()
  down = false
  await expect(page.getByTestId("offline-notice")).toHaveCount(0)
})

test("quem entra vai para o feed; quem foi barrado volta para onde estava", async ({ page, context }) => {
  await context.route("**/api/auth/sign-in/email", (route) => route.fulfill({ json: { token: "t", user: USER } }))
  async function enter(path: string) {
    await page.goto(path, { waitUntil: "networkidle" })
    await page.locator("#auth-email:visible").fill("ana@example.com")
    await page.locator("#auth-password:visible").fill("Senha123!")
    await page.locator("form button[type=submit]:visible").click()
  }
  await page.goto("/")
  await expect(page.getByRole("link", { name: "Entrar", exact: true })).toHaveAttribute("href", "/entrar")
  await enter("/entrar")
  await page.waitForURL("**/feed")
  await enter("/entrar?volta=%2Fcriar")
  await page.waitForURL("**/criar")
})

test("saldo baixo oferece recarga e some ao dispensar", async ({ page, context }, info) => {
  const state = { signedIn: true, balance: 3 }
  await fakeAccount(context, state)
  await page.goto("/")
  const bar = page.getByTestId("low-balance")
  await expect(bar).toContainText("Restam 3 créditos")
  await expect(bar.getByRole("button", { name: /Recarregar R\$/ })).toBeVisible()
  await page.screenshot({ path: `${shots}/saldo_${info.project.name}.png` })
  await bar.getByRole("button", { name: "Dispensar aviso de saldo" }).click()
  await page.reload()
  await expect(page.getByLabel(/3 créditos/)).toBeVisible()
  await expect(bar).toHaveCount(0)
  state.balance = 2
  await page.reload()
  await expect(bar).toContainText("Restam 2 créditos")
})

test("versão nova mostra o que mudou e atualiza no toque", async ({ page, context }, info) => {
  let build: string | null = "versao-nova"
  await context.route("**/api/versao", async (route) => {
    if (!build) return route.continue()
    await route.fulfill({ json: { build, notes: [{ id: "nova", title: "Título novo", items: ["Item novo"] }] } })
  })
  await page.goto("/criar")
  await expect(page.getByTestId("video-input")).toBeAttached()
  await expect(page.getByTestId("app-update")).toHaveCount(0)
  await page.goto("/feed")
  await page.getByRole("button", { name: "Só o essencial" }).click()
  const card = page.getByTestId("app-update")
  await expect(card).toContainText("Item novo")
  await page.screenshot({ path: `${shots}/versao_${info.project.name}.png` })
  build = null
  await Promise.all([page.waitForEvent("load"), card.getByRole("button", { name: "Atualizar" }).click()])
  await expect(page.getByRole("heading", { name: "Feed", level: 1 })).toBeVisible()
  await expect.poll(() => page.evaluate(() => localStorage.getItem("figsom-novidades"))).not.toBeNull()
})
