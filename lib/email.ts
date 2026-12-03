import nodemailer, { type Transporter } from "nodemailer"
import { safeErrorMessage } from "@/lib/sanitize"

/**
 * E-mails da conta (confirmação e nova senha). Dois jeitos de enviar:
 * - Gmail: SMTP_USER (o endereço) e SMTP_PASSWORD (senha de app do Google, não a senha da conta).
 *   Limite de uns 500 e-mails por dia. EMAIL_FROM é opcional e, se vier, precisa ser o mesmo endereço.
 * - Resend: RESEND_API_KEY e EMAIL_FROM de um domínio verificado no Resend.
 * O Gmail tem preferência. Sem nenhum dos dois, o login segue sem confirmar e-mail e "Esqueci a senha"
 * avisa que não está disponível.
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
