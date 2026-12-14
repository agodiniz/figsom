import { createHash } from "node:crypto"
import nodemailer, { type Transporter } from "nodemailer"
import { safeErrorMessage } from "@/lib/sanitize"
import { sharedRateLimit } from "@/lib/shared-rate-limit"
import { isPlaceholderEmail } from "@/lib/whatsapp-entry"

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

async function send(input: {
  to: string
  subject: string
  html: string
  text: string
  replyTo?: string
}) {
  // Conta criada pelo WhatsApp não tem e-mail de verdade (lib/whatsapp-entry.ts).
  if (isPlaceholderEmail(input.to)) return
  const smtp = smtpSettings()
  if (smtp) {
    const from = process.env.EMAIL_FROM?.trim() || `${SENDER_NAME} <${smtp.user}>`
    await gmail(smtp).sendMail({
      from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
      replyTo: input.replyTo,
    })
    return
  }
  const resend = resendSettings()
  if (!resend) throw new EmailError("Envio de e-mail não configurado.")
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resend.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: resend.from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
      reply_to: input.replyTo,
    }),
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

const FONT = "'Figtree',Arial,Helvetica,sans-serif"
const HELP_TEXT = "Precisa de ajuda? É só responder este e-mail. Uma pessoa do time lê e responde."

/** Para onde vão as respostas: SUPPORT_EMAIL, ou o próprio endereço do Gmail que envia. */
function supportAddress() {
  return process.env.SUPPORT_EMAIL?.trim() || smtpSettings()?.user || null
}

/**
 * Modelo com a cara do site: fundo creme, logo e nome no topo, cartão branco, botão verde e, embaixo, o convite para
 * responder o e-mail em caso de dúvida. Tabelas e estilos inline, que é o que os leitores de e-mail aceitam.
 * A logo é o ícone do app no próprio site (fundo creme igual ao do e-mail), por link: anexo aparece como arquivo
 * no Gmail. `fallbackLink` escreve o endereço do botão por extenso, só onde ele carrega um código (confirmação, senha).
 */
type Template = {
  title: string
  paragraphs: string[]
  action: { label: string; url: string }
  footer: string
  fallbackLink?: boolean
}

function brandLayout(input: Template) {
  const url = escapeHtml(input.action.url)
  const logo = escapeHtml(`${new URL(input.action.url).origin}/icons/icon-192.png`)
  const fallback = input.fallbackLink
    ? `<p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#667781">Se o botão não abrir, copie este endereço no navegador:<br><span style="word-break:break-all">${url}</span></p>`
    : ""
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(input.title)}</title></head>
<body style="margin:0;padding:0;background:#FCF5EB;font-family:${FONT};color:#111B21">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FCF5EB"><tr><td align="center" style="padding:28px 16px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding:0 0 16px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:6px;vertical-align:middle"><img src="${logo}" width="48" height="48" alt="" style="display:block;border:0"></td>
    <td style="vertical-align:middle;font-family:${FONT};font-size:20px;font-weight:bold;letter-spacing:-0.3px;color:#111B21">Figurinhas <span style="color:#008069">com áudio</span></td>
  </tr></table>
</td></tr>
<tr><td style="background:#FFFFFF;border-radius:28px;padding:32px 28px;border:1px solid #EDE6DB">
  <h1 style="margin:0 0 18px;font-family:${FONT};font-size:24px;line-height:1.25;letter-spacing:-0.3px;color:#111B21">${escapeHtml(input.title)}</h1>
  ${input.paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:#111B21">${p}</p>`).join("\n  ")}
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 8px"><tr><td style="background:#25D366;border-radius:999px">
    <a href="${url}" style="display:inline-block;padding:15px 28px;font-family:${FONT};font-size:16px;font-weight:bold;color:#103928;text-decoration:none">${escapeHtml(input.action.label)}</a>
  </td></tr></table>
  ${fallback}
</td></tr>
<tr><td style="padding:16px 0 0">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#D9FDD3;border-radius:20px;padding:16px 20px;font-size:15px;line-height:1.5;color:#103928">
    <strong>Precisa de ajuda?</strong> É só responder este e-mail. Uma pessoa do time lê e responde.
  </td></tr></table>
</td></tr>
<tr><td style="padding:20px 8px 0;font-size:12px;line-height:1.55;color:#667781;text-align:center">${escapeHtml(input.footer)}</td></tr>
</table>
</td></tr></table>
</body></html>`
}

/** Versão só texto do mesmo modelo: parágrafos sem HTML, o botão como endereço, a ajuda e o rodapé. */
function plainText(input: Template) {
  return [
    ...input.paragraphs.map((p) => p.replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))),
    `${input.action.label}: ${input.action.url}`,
    HELP_TEXT,
    input.footer,
  ].join("\n\n")
}

export type EmailContent = { subject: string; html: string; text: string }

function render(subject: string, template: Template): EmailContent {
  return { subject, html: brandLayout(template), text: plainText(template) }
}

export function verificationEmail(user: { name?: string | null }, url: string) {
  return render("Confirme seu e-mail · Figurinhas com áudio", {
    title: "Confirme seu e-mail",
    paragraphs: [
      `Olá, ${escapeHtml(firstName(user.name))}!`,
      "Toque no botão para confirmar seu e-mail e entrar na sua conta do Figurinhas com áudio.",
    ],
    action: { label: "Confirmar e-mail", url },
    footer: "O link vale por 1 hora. Se você não criou essa conta, pode ignorar este e-mail.",
    fallbackLink: true,
  })
}

export function resetPasswordEmail(user: { name?: string | null }, url: string) {
  return render("Criar uma nova senha · Figurinhas com áudio", {
    title: "Criar uma nova senha",
    paragraphs: [
      `Olá, ${escapeHtml(firstName(user.name))}!`,
      "Recebemos um pedido para trocar a senha da sua conta. Toque no botão para criar uma nova.",
    ],
    action: { label: "Criar nova senha", url },
    footer: "O link vale por 1 hora e funciona uma vez. Se você não pediu, ignore este e-mail: sua senha continua a mesma.",
    fallbackLink: true,
  })
}

/**
 * Aviso único de que o bot voltou com número novo (scripts/bot-voltou-email.ts). Quem ainda não ativou o WhatsApp
 * fica sabendo que já dá para tentar de novo (as tentativas no número antigo ficaram sem resposta); quem já ativou,
 * que tudo continua igual. Sem o número, sem link de login e sem "ative sua conta" no assunto: menos cara de golpe.
 */
export function botBackEmail(user: { name?: string | null }, input: { siteUrl: string; needsActivation: boolean }) {
  return render("O bot do Figurinhas com áudio voltou", {
    title: "O bot voltou!",
    paragraphs: [
      `Olá, ${escapeHtml(firstName(user.name))}!`,
      "O bot do WhatsApp ficou fora do ar e já voltou, com um número novo.",
      input.needsActivation
        ? "Se você tentou ativar sua conta nesses dias e não teve resposta, a falha foi nossa. Já funciona de novo: é só abrir o site e tentar outra vez. Leva uns 10 segundos."
        : "Para pedir suas figurinhas, use os botões do site: eles já abrem a conversa com o número novo. Sua conta, seus créditos e suas figurinhas continuam do mesmo jeito.",
    ],
    action: { label: "Abrir o site", url: input.siteUrl },
    footer:
      "Você recebeu este e-mail porque tem conta no Figurinhas com áudio. É um aviso único sobre o serviço; não mandamos propaganda por aqui.",
  })
}

/**
 * Aviso único da nova versão (rede social de figurinhas) para quem tem conta e ainda não ativou o perfil. Conta as
 * novidades e convida a escolher o @apelido. Perfil é opcional: o e-mail diz que dá para continuar anônimo.
 */
export function profileInviteEmail(user: { name?: string | null }, input: { siteUrl: string }) {
  const item = (title: string, text: string) =>
    `<span style="display:block;margin:0 0 10px">• <strong>${title}</strong> ${text}</span>`
  return render("Novidade: agora dá para seguir quem faz figurinha", {
    title: "Viramos uma rede social de figurinhas",
    paragraphs: [
      `Olá, ${escapeHtml(firstName(user.name))}!`,
      "O Figurinhas com áudio mudou. Além de criar figurinhas e mandar no WhatsApp, agora você descobre figurinhas novas, segue quem cria e conversa com outras pessoas no site.",
      [
        item("Feed “Para você”:", "figurinhas escolhidas pelo seu gosto, com o som tocando enquanto você rola."),
        item("Aba “Seguindo”:", "só as figurinhas de quem você segue."),
        item("Explorar:", "o que está em alta agora e atalhos por categoria."),
        item("Reações e comentários:", "diga o que achou de cada figurinha."),
        item("Mandar para amigos:", "envie uma figurinha direto para quem você segue e te segue de volta."),
        item("Avisos:", "saiba quando alguém te segue, reage, comenta ou te manda uma figurinha."),
      ].join("\n"),
      "Para aparecer no site, ser seguido e ter suas figurinhas públicas com o seu nome, ative seu perfil: é só escolher um <strong>@apelido</strong>. Foto, capa e bio são opcionais. Leva menos de um minuto.",
      "Se preferir ficar anônimo, tudo bem: sua conta, seus créditos e suas figurinhas continuam do mesmo jeito.",
    ],
    action: { label: "Ativar meu perfil", url: `${input.siteUrl}/perfil/editar` },
    footer:
      "Você recebeu este e-mail porque tem conta no Figurinhas com áudio. É um aviso único sobre a nova versão; não mandamos propaganda por aqui.",
  })
}

async function deliver(to: string, email: EmailContent) {
  await send({ to, ...email, replyTo: supportAddress() ?? undefined })
}

export async function sendVerificationEmail(user: { email: string; name?: string | null }, url: string) {
  try {
    await allowSend(user.email)
    await deliver(user.email, verificationEmail(user, url))
  } catch (error) {
    console.error("verification email failed", safeErrorMessage(error))
    throw error
  }
}

export async function sendResetPasswordEmail(user: { email: string; name?: string | null }, url: string) {
  try {
    await allowSend(user.email)
    await deliver(user.email, resetPasswordEmail(user, url))
  } catch (error) {
    console.error("reset email failed", safeErrorMessage(error))
    throw error
  }
}

export async function sendBotBackEmail(
  user: { email: string; name?: string | null },
  input: { siteUrl: string; needsActivation: boolean },
) {
  await allowSend(user.email)
  await deliver(user.email, botBackEmail(user, input))
}

/**
 * Teste de todos os modelos para quem cuida do site (scripts/email-modelos.ts --teste=...). Sem os tetos por
 * endereço, que existem contra abuso pelo site: este só roda na mão, com acesso ao servidor. Conta no teto diário.
 */
export async function sendTemplateSamples(to: string, siteUrl: string) {
  const samples: EmailContent[] = [
    verificationEmail({ name: "Teste" }, `${siteUrl}/api/auth/verify-email?token=exemplo`),
    resetPasswordEmail({ name: "Teste" }, `${siteUrl}/redefinir-senha?token=exemplo`),
    botBackEmail({ name: "Teste" }, { siteUrl, needsActivation: true }),
    botBackEmail({ name: "Teste" }, { siteUrl, needsActivation: false }),
    profileInviteEmail({ name: "Teste" }, { siteUrl }),
  ]
  for (const email of samples) {
    if (!(await sharedRateLimit("email-day", dailyLimit(), DAY)).ok) throw new EmailError("Teto diário de e-mails do site atingido.")
    await deliver(to, { ...email, subject: `[Teste] ${email.subject}` })
  }
  return samples.length
}

export async function sendProfileInviteEmail(user: { email: string; name?: string | null }, input: { siteUrl: string }) {
  await allowSend(user.email)
  await deliver(user.email, profileInviteEmail(user, input))
}
