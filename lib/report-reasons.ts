/** Motivos de denúncia (o mesmo CHECK de sql/016_sticker_reports.sql). Sem dependências de servidor. */
export const REPORT_REASONS = [
  { id: "ilegal", label: "Crime ou abuso de criança", severe: true },
  { id: "sexual", label: "Nudez ou conteúdo sexual", severe: false },
  { id: "odio", label: "Ódio, violência ou assédio", severe: false },
  { id: "direitos", label: "Usa meu conteúdo sem permissão", severe: false },
  { id: "spam", label: "Spam ou golpe", severe: false },
  { id: "outro", label: "Outro motivo", severe: false },
] as const

export type ReportReason = (typeof REPORT_REASONS)[number]["id"]

export function isReportReason(value: unknown): value is ReportReason {
  return REPORT_REASONS.some((reason) => reason.id === value)
}

/** Denúncias de pessoas diferentes que tiram a figurinha do ar até a revisão (lib/reports.ts). */
export const HIDE_AFTER_REPORTS = 3

/** Com motivo grave bastam estas pessoas diferentes. Uma só basta quando é conta confiável. */
export const HIDE_AFTER_SEVERE_REPORTS = 2

/** Conta confiável: e-mail confirmado e criada há mais destes dias. */
export const TRUSTED_ACCOUNT_DAYS = 7
