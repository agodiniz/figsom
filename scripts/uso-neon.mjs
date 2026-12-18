/**
 * Confere o consumo do mês no Neon (API v2, GET /projects/:id) e projeta até o fim do período de cobrança. Sai com
 * erro quando a projeção passa dos limites abaixo: no GitHub Actions (.github/workflows/uso-neon.yml) isso vira um
 * e-mail. Também dá para rodar à mão: NEON_API_KEY=... NEON_PROJECT_ID=... node scripts/uso-neon.mjs
 *
 * Os limites ficam abaixo do que o projeto gastava antes dos cortes de dez/2026 (cerca de 160 CU-h e 9 GB por mês):
 * passar deles é sinal de que algo novo está lendo demais do banco.
 */
const LIMITS = {
  /** CU-hora no mês. Com o compute fixo em 0,25 CU, o mês inteiro ligado dá 186. */
  computeHours: Number(process.env.NEON_ALERT_CU_HOURS) || 120,
  /** Transferência no mês, em GB. */
  transferGb: Number(process.env.NEON_ALERT_TRANSFER_GB) || 3,
}

const key = process.env.NEON_API_KEY?.trim()
const projectId = process.env.NEON_PROJECT_ID?.trim()
if (!key || !projectId) {
  console.error("Defina NEON_API_KEY e NEON_PROJECT_ID.")
  process.exit(1)
}

const response = await fetch(`https://console.neon.tech/api/v2/projects/${encodeURIComponent(projectId)}`, {
  headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
})
if (!response.ok) {
  console.error(`A API do Neon respondeu ${response.status}.`)
  process.exit(1)
}
const { project } = await response.json()
const required = ["compute_time_seconds", "data_transfer_bytes", "consumption_period_start", "consumption_period_end"]
const missing = required.filter((field) => project?.[field] === undefined)
if (missing.length > 0) {
  console.error(`A resposta do Neon veio sem ${missing.join(", ")}: confira a API e ajuste este script.`)
  process.exit(1)
}

const start = new Date(project.consumption_period_start).getTime()
const end = new Date(project.consumption_period_end).getTime()
const now = Date.now()
// Fração do período que já passou (no mínimo um dia, para a projeção do dia 1 não explodir).
const elapsed = Math.min(1, Math.max((now - start) / (end - start), 1 / 31))

const computeHours = Number(project.compute_time_seconds) / 3600
const transferGb = Number(project.data_transfer_bytes) / 1e9
const rows = [
  ["Compute (CU-h)", computeHours, computeHours / elapsed, LIMITS.computeHours],
  ["Transferência (GB)", transferGb, transferGb / elapsed, LIMITS.transferGb],
]

const lines = [
  `Período: ${new Date(start).toISOString().slice(0, 10)} a ${new Date(end).toISOString().slice(0, 10)} (${Math.round(elapsed * 100)}% passado)`,
  "",
  "| Item | Até agora | Projeção no mês | Limite |",
  "| --- | ---: | ---: | ---: |",
  ...rows.map(([name, used, projected, limit]) => `| ${name} | ${used.toFixed(2)} | ${projected.toFixed(2)} | ${limit} |`),
]
console.log(lines.join("\n"))
if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFileSync } = await import("node:fs")
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`)
}

const over = rows.filter(([, , projected, limit]) => projected > limit)
if (over.length > 0) {
  console.error(`\nAcima do limite: ${over.map(([name]) => name).join(", ")}. Veja o que mudou no feed e nas consultas.`)
  process.exit(1)
}
