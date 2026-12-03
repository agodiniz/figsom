import type { Instrumentation } from "next"

// Logs do servidor no PostHog via OpenTelemetry (lib/log.ts usa o logger criado aqui).
export async function register() {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY
  if (process.env.NEXT_RUNTIME !== "nodejs" || !key) return

  const { OTLPLogExporter } = await import("@opentelemetry/exporter-logs-otlp-http")
  const { resourceFromAttributes } = await import("@opentelemetry/resources")
  const { LoggerProvider, SimpleLogRecordProcessor } = await import("@opentelemetry/sdk-logs")

  const region = process.env.NEXT_PUBLIC_POSTHOG_REGION === "eu" ? "eu" : "us"
  const exporter = new OTLPLogExporter({
    url: `https://${region}.i.posthog.com/i/v1/logs`,
    headers: { Authorization: `Bearer ${key}` },
  })

  const provider = new LoggerProvider({
    resource: resourceFromAttributes({
      "service.name": "figsom",
      "deployment.environment": process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    }),
    processors: [new SimpleLogRecordProcessor({ exporter })],
  })

  const g = globalThis as { __posthogLogger?: unknown; __posthogLoggerFlush?: () => Promise<void> }
  g.__posthogLogger = provider.getLogger("figsom")
  g.__posthogLoggerFlush = () => provider.forceFlush()
}

// Todo erro que o Next captura no servidor (páginas, rotas de API, server actions) vira um log de erro.
// Sem os cabeçalhos do pedido: levariam cookies de sessão para fora.
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const { log, flushLogs } = await import("@/lib/log")
  log("error", err instanceof Error ? err.message : String(err), {
    digest: typeof err === "object" && err !== null && "digest" in err ? String(err.digest) : undefined,
    stack: err instanceof Error ? err.stack?.slice(0, 4000) : undefined,
    method: request.method,
    path: request.path.split("?")[0],
    route: context.routePath,
    routeType: context.routeType,
  })
  await flushLogs()
}
