import { Logo } from "@/components/brand/logo"

/**
 * Ilustrações do cadastro pelo WhatsApp (pen.dev, "Proposta · E3 e E4 · Ilustrações no estilo WhatsApp"): formas
 * simples, contorno de 3 px em #111B21 sempre fechado, sombra deslocada em menta, ícone central em verde-escuro.
 */
const INK = "#111B21"
const GREEN = "#25D366"
const MINT = "#D9FDD3"
const CREAM = "#FCF5EB"
const DARK = "#103928"

const line = { stroke: INK, strokeWidth: 3, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" }

/** E3 · Link expirado: janela com o painel do chat, link quebrado e relógio. */
export function ExpiredLinkArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 130" className={className} role="img" aria-label="Link quebrado e relógio">
      <path d="M12 16 18 20M180 22l8-4M184 34h8" {...line} />
      <rect x="34" y="30" width="140" height="88" rx="12" fill={MINT} stroke={INK} strokeWidth="3" />
      <rect x="26" y="20" width="140" height="88" rx="12" fill={CREAM} stroke={INK} strokeWidth="3" />
      <path d="M38 20h40v88H38a12 12 0 0 1-12-12V32a12 12 0 0 1 12-12Z" fill={GREEN} stroke={INK} strokeWidth="3" />
      <path d="m34 28 5 5m0-5-5 5" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <path d="M38 48h26M38 60h18M38 72h26" {...line} />
      <g transform="translate(104 44) scale(1.5)" stroke={DARK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="m18.84 12.25 1.72-1.71h-.02a5 5 0 0 0-.12-7.07 5 5 0 0 0-6.95 0l-1.72 1.71" />
        <path d="m5.17 11.75-1.71 1.71a5 5 0 0 0 .12 7.07 5 5 0 0 0 6.95 0l1.71-1.71" />
        <path d="M8 2v3M2 8h3M16 19v3M19 16h3" />
      </g>
      <circle cx="160" cy="100" r="18" fill={GREEN} stroke={INK} strokeWidth="3" />
      <circle cx="160" cy="100" r="9" fill="none" stroke={DARK} strokeWidth="2.5" />
      <path d="M160 95v5l3.5 2.5" stroke={DARK} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  )
}

/** E4 · Número já usado: celular com a conta, cadeado e o balão de chamada. */
export function NumberTakenArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 140" className={className} role="img" aria-label="Celular com uma conta e cadeado">
      <path d="M50 38l9 4M174 54l9-4M174 68l9 2" {...line} />
      <rect x="98" y="26" width="66" height="106" rx="14" fill={MINT} stroke={INK} strokeWidth="3" />
      <rect x="88" y="16" width="66" height="106" rx="14" fill={GREEN} stroke={INK} strokeWidth="3" />
      <rect x="96" y="24" width="50" height="90" rx="8" fill={CREAM} stroke={INK} strokeWidth="3" />
      <circle cx="121" cy="50" r="11" fill={MINT} stroke={DARK} strokeWidth="2.5" />
      <circle cx="121" cy="47" r="3.5" fill="none" stroke={DARK} strokeWidth="2.5" />
      <path d="M114.5 57.5a7 6 0 0 1 13 0" fill="none" stroke={DARK} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M108 78h26M112 88h18" {...line} />
      <circle cx="154" cy="18" r="13" fill={GREEN} stroke={INK} strokeWidth="3" />
      <rect x="148" y="17" width="12" height="9" rx="2" fill="none" stroke={INK} strokeWidth="2.5" />
      <path d="M151 17v-3a3 3 0 0 1 6 0v3" fill="none" stroke={INK} strokeWidth="2.5" />
      <rect x="34" y="64" width="60" height="38" rx="10" fill={CREAM} stroke={INK} strokeWidth="3" />
      <g transform="translate(54 73) scale(0.85)" stroke={DARK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M13 2a9 9 0 0 1 9 9M13 6a5 5 0 0 1 5 5" />
        <path d="M13.83 16.57a1 1 0 0 0 1.21-.3l.36-.47A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.47.35a1 1 0 0 0-.29 1.23 14 14 0 0 0 6.39 6.39" />
      </g>
    </svg>
  )
}

/** A conversa com o bot: o código que a pessoa manda e o link que volta. Só mostra, não é clicável. */
/** A conversa com o bot. `text` é a mensagem inteira que a pessoa vai enviar; sem ela, só o código. */
export function ChatPreview({ code, text, sent = false }: { code: string; text?: string; sent?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="grid gap-2.5 rounded-[1.75rem] bg-[#EFE7DD] p-4 text-sm ring-1 ring-[#111B21]/6"
    >
      <div className="flex items-center gap-2 font-semibold">
        <Logo className="size-6" />
        Figurinhas com áudio
      </div>
      {text ? (
        <p className="max-w-[85%] justify-self-end rounded-2xl rounded-tr-md bg-[#D9FDD3] px-3 py-2 leading-relaxed break-words">
          {text}
        </p>
      ) : (
        <p className="justify-self-end rounded-2xl rounded-tr-md bg-[#D9FDD3] px-3 py-2 font-semibold tracking-wide tabular-nums">
          {code}
        </p>
      )}
      <p className={`max-w-[85%] rounded-2xl rounded-tl-md bg-white px-3 py-2 leading-relaxed ${sent ? "" : "opacity-90"}`}>
        Pronto! Toque para entrar na sua conta:{" "}
        <span className="font-semibold break-all text-[#008069]">figurinhascomaudio.app/e/…</span>
      </p>
    </div>
  )
}
