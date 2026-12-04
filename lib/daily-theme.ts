/**
 * Tema do dia da home logada: uma ideia só, igual para todo mundo no mesmo dia, sem prazo nem prêmio. Pular esconde
 * até o dia seguinte (components/home/daily-theme-card.tsx). Sem dependências de servidor.
 */
export const DAILY_THEMES = [
  "Mande uma com o som do café",
  "Uma figurinha com a risada de alguém da família",
  "O barulho do seu bicho de estimação",
  "Aquele bordão que a turma repete",
  "Um “bom dia” que ninguém esperava",
  "O som da chuva ou do vento",
  "Uma reação de jogo de futebol",
  "Alguém cantando muito mal",
  "O despertador mais irritante",
  "Um “tô chegando” que é mentira",
  "O suspiro de segunda-feira",
  "Uma comemoração exagerada",
  "O áudio de um meme que você ama",
  "Um susto bem dado",
  "A frase que sua mãe sempre fala",
  "O barulho da panela de pressão",
  "Um “kkkk” que vira choro",
  "A trilha sonora do seu fim de semana",
  "Um aplauso para alguém do grupo",
  "Um “parabéns” diferente",
  "O grito do gol",
] as const

/** Dia no fuso do Brasil (o mesmo das grátis do dia em lib/credits.ts), como "2026-12-04". */
export function themeDay(now: Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now)
}

/** O tema de um dia ("2026-12-04"): passa um por dia, na ordem da lista, e recomeça no fim. */
export function dailyTheme(day: string) {
  const days = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000)
  const index = ((Number.isFinite(days) ? days : 0) % DAILY_THEMES.length + DAILY_THEMES.length) % DAILY_THEMES.length
  return DAILY_THEMES[index]
}
