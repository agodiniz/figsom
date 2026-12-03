import { createHash } from "node:crypto"
import nodemailer, { type Transporter } from "nodemailer"
import { safeErrorMessage } from "@/lib/sanitize"
import { sharedRateLimit } from "@/lib/shared-rate-limit"

/**
 * E-mails da conta (confirmação e nova senha). Dois jeitos de enviar:
 * - Gmail: SMTP_USER (o endereço) e SMTP_PASSWORD (senha de app do Google, não a senha da conta).
 *   Limite de uns 500 e-mails por dia. EMAIL_FROM é opcional e, se vier, precisa ser o mesmo endereço.
 * - Resend: RESEND_API_KEY e EMAIL_FROM de um domínio verificado no Resend.
 * O Gmail tem preferência. Sem nenhum dos dois, o login segue sem confirmar e-mail e "Esqueci a senha"
 * avisa que não está disponível.
 *
 * Tetos, para ninguém usar o site para encher a caixa de outra pessoa nem gastar a cota do Gmail:
 * EMAILS_PER_ADDRESS_HOUR e EMAILS_PER_ADDRESS_DAY por destinatário, EMAIL_DAILY_LIMIT no total (padrão 450,
 * abaixo dos ~500 do Gmail). Passou do teto, o e-mail não sai e fica só o registro no log.
 * Avisos de moderação vão para MODERATION_EMAIL (ou, sem ele, para o próprio SMTP_USER).
 */

const SENDER_NAME = "Figurinhas com áudio"

function smtpSettings() {
  const user = process.env.SMTP_USER?.trim()
  const pass = process.env.SMTP_PASSWORD?.replace(/\s+/g, "")
  return user && pass ? { user, pass } : null
}

function resendSettings() {
  const key = process.env.RESEND_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim()
  return key && from ? { key, from } : null
}

export function emailConfigured() {
  return Boolean(smtpSettings() || resendSettings())
}

export class EmailError extends Error {}

let transporter: Transporter | null = null

function gmail(settings: { user: string; pass: string }) {
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT || 465),
    secure: Number(process.env.SMTP_PORT || 465) === 465,
    auth: settings,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  })
  return transporter
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

function firstName(name: string | null | undefined) {
  return (name ?? "").trim().split(/\s+/)[0] || "oi"
}

async function send(input: { to: string; subject: string; html: string; text: string }) {
  const smtp = smtpSettings()
  if (smtp) {
    const from = process.env.EMAIL_FROM?.trim() || `${SENDER_NAME} <${smtp.user}>`
    await gmail(smtp).sendMail({ from, to: input.to, subject: input.subject, html: input.html, text: input.text })
    return
  }
  const resend = resendSettings()
  if (!resend) throw new EmailError("Envio de e-mail não configurado.")
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resend.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: resend.from, to: [input.to], subject: input.subject, html: input.html, text: input.text }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null
    throw new EmailError(`Resend: ${body?.message ?? `HTTP ${response.status}`}`)
  }
}

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const EMAILS_PER_ADDRESS_HOUR = 3
const EMAILS_PER_ADDRESS_DAY = 8
const MODERATION_ALERTS_PER_DAY = 40

function dailyLimit() {
  const value = Number(process.env.EMAIL_DAILY_LIMIT)
  return Number.isFinite(value) && value > 0 ? value : 450
}

/** Confere os tetos antes de mandar. O endereço entra no banco só como hash. */
async function allowSend(to: string) {
  const who = createHash("sha256").update(to.trim().toLowerCase()).digest("hex").slice(0, 24)
  if (!(await sharedRateLimit(`email-to:${who}`, EMAILS_PER_ADDRESS_HOUR, HOUR)).ok) {
    throw new EmailError("Muitos e-mails para o mesmo endereço; este não saiu.")
  }
  if (!(await sharedRateLimit(`email-to-day:${who}`, EMAILS_PER_ADDRESS_DAY, DAY)).ok) {
    throw new EmailError("Teto diário do endereço; este não saiu.")
  }
  if (!(await sharedRateLimit("email-day", dailyLimit(), DAY)).ok) {
    throw new EmailError("Teto diário de e-mails do site atingido; este não saiu.")
  }
}

function moderationAddress() {
  return process.env.MODERATION_EMAIL?.trim() || smtpSettings()?.user || null
}

/** Aviso para quem modera (denúncia grave, figurinha fora do ar, pedido de remoção). Nunca derruba o pedido. */
export async function sendModerationAlert(subject: string, lines: string[]) {
  const to = moderationAddress()
  if (!to || !emailConfigured()) return
  try {
    if (!(await sharedRateLimit("moderation-alert-day", MODERATION_ALERTS_PER_DAY, DAY)).ok) return
    const text = lines.join("\n")
    await send({
      to,
      subject: `[Moderação] ${subject}`,
      text,
      html: `<pre style="font-family:Arial,Helvetica,sans-serif;font-size:14px;white-space:pre-wrap">${escapeHtml(text)}</pre>`,
    })
  } catch (error) {
    console.error("moderation alert failed", safeErrorMessage(error))
  }
}

function layout(title: string, paragraphs: string[], action: { label: string; url: string }, footer: string) {
  const url = escapeHtml(action.url)
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#F0F2F5;font-family:Arial,Helvetica,sans-serif;color:#111B21">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:24px;padding:32px">
<tr><td>
<h1 style="margin:0 0 16px;font-size:22px">${escapeHtml(title)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.5">${p}</p>`).join("")}
<p style="margin:24px 0"><a href="${url}" style="display:inline-block;background:#25D366;color:#103928;font-weight:bold;text-decoration:none;padding:14px 24px;border-radius:999px">${escapeHtml(action.label)}</a></p>
<p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#667781">Se o botão não abrir, copie este endereço no navegador:<br><span style="word-break:break-all">${url}</span></p>
<p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#667781">${escapeHtml(footer)}</p>
</td></tr></table></td></tr></table></body></html>`
}

export async function sendVerificationEmail(user: { email: string; name?: string | null }, url: string) {
  const name = escapeHtml(firstName(user.name))
  try {
    await allowSend(user.email)
    await send({
      to: user.email,
      subject: "Confirme seu e-mail · Figurinhas com áudio",
      html: layout(
        "Confirme seu e-mail",
        [`Olá, ${name}!`, "Toque no botão para confirmar seu e-mail e entrar na sua conta do Figurinhas com áudio."],
        { label: "Confirmar e-mail", url },
        "O link vale por 1 hora. Se você não criou essa conta, pode ignorar este e-mail.",
      ),
      text: `Olá, ${firstName(user.name)}!\n\nConfirme seu e-mail do Figurinhas com áudio: ${url}\n\nO link vale por 1 hora. Se você não criou essa conta, ignore este e-mail.`,
    })
  } catch (error) {
    console.error("verification email failed", safeErrorMessage(error))
    throw error
  }
}

export async function sendResetPasswordEmail(user: { email: string; name?: string | null }, url: string) {
  const name = escapeHtml(firstName(user.name))
  try {
    await allowSend(user.email)
    await send({
      to: user.email,
      subject: "Criar uma nova senha · Figurinhas com áudio",
      html: layout(
        "Criar uma nova senha",
        [`Olá, ${name}!`, "Recebemos um pedido para trocar a senha da sua conta. Toque no botão para criar uma nova."],
        { label: "Criar nova senha", url },
        "O link vale por 1 hora e funciona uma vez. Se você não pediu, ignore este e-mail: sua senha continua a mesma.",
      ),
      text: `Olá, ${firstName(user.name)}!\n\nPara criar uma nova senha do Figurinhas com áudio, abra: ${url}\n\nO link vale por 1 hora. Se você não pediu, ignore este e-mail.`,
    })
  } catch (error) {
    console.error("reset email failed", safeErrorMessage(error))
    throw error
  }
}
