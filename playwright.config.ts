import { defineConfig, devices } from "@playwright/test"

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:43123"

export default defineConfig({
  testDir: "e2e",
  timeout: 180_000,
  expect: { timeout: 20_000 },
  workers: 1,
  retries: 0,
  use: {
    baseURL,
    // Com o service worker, as rotas simuladas dos testes poderiam não pegar. e2e/offline.spec.ts liga de novo.
    serviceWorkers: "block",
    // O convite de instalar cobriria a página. e2e/install.spec.ts liga de novo.
    storageState: {
      cookies: [],
      origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: "figsom-install", value: "9999999999999" }] }],
    },
  },
  projects: [
    { name: "mobile-webkit", use: { ...devices["iPhone 13"] } },
    { name: "mobile-chromium", use: { ...devices["Pixel 5"] } },
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
})
