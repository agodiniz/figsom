/**
 * Quem já entrou não vê a landing de `/`: a entrada da conta é criar a figurinha.
 * A home social (o que aconteceu, tema do dia, amigos) fica em `/inicio`.
 * O nome do cookie é o do Better Auth (lib/auth.ts, prefixo better-auth, com __Secure- em https).
 */
export const SESSION_ENTRY = "/criar"

export const SESSION_COOKIE_NAMES = [
  "__Secure-better-auth.session_token",
  "better-auth.session_token",
  "__Secure-better-auth-session_token",
  "better-auth-session_token",
] as const

const FEED_QUERY_KEYS = ["q", "categoria"] as const

/**
 * Para onde `/` manda quem tem sessão. A query segue junto.
 * Busca antiga (`?q=` ou `?categoria=`) continua indo para o feed, como no next.config, e vem antes de criar.
 * Qualquer outro caminho (créditos, WhatsApp, convite) fica intacto.
 */
export function sessionEntryPath(path: string | null | undefined): string {
  if (path == null || path === "" || path === "/" || path === "/?" || path === "/#") return SESSION_ENTRY
  if (path.startsWith("/#")) return `${SESSION_ENTRY}${path.slice(1)}`
  if (!path.startsWith("/?")) return path

  const params = new URLSearchParams(path.slice(2))
  const qs = params.toString()
  if ([...params.keys()].some((key) => (FEED_QUERY_KEYS as readonly string[]).includes(key))) {
    return qs ? `/feed?${qs}` : "/feed"
  }
  return qs ? `${SESSION_ENTRY}?${qs}` : SESSION_ENTRY
}

/**
 * Destino de quem JÁ tem sessão e abriu o login ou o cadastro.
 * Não volta para `/entrar`, `/cadastro` nem para a landing: isso fecharia um laço.
 */
export function redirectForSession(path: string | null | undefined): string {
  const target = sessionEntryPath(path)
  const pathname = target.split(/[?#]/)[0] || "/"
  if (pathname === "/" || pathname === "/entrar" || pathname === "/cadastro") return SESSION_ENTRY
  return target
}

/** Regras de `/` no next.config: a busca do feed vem primeiro; o cookie da sessão manda para criar. */
export function rootEntryRedirects() {
  return [
    { source: "/", has: [{ type: "query" as const, key: "q" }], destination: "/feed", permanent: true },
    {
      source: "/",
      has: [{ type: "query" as const, key: "categoria" }],
      destination: "/feed",
      permanent: true,
    },
    ...SESSION_COOKIE_NAMES.map((key) => ({
      source: "/",
      has: [{ type: "cookie" as const, key }],
      destination: SESSION_ENTRY,
      permanent: false,
    })),
  ]
}
