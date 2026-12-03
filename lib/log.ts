import { SeverityNumber, type Logger } from "@opentelemetry/api-logs"

// Logs do servidor no PostHog (página Logs). O logger é criado em instrumentation.ts, só no runtime Node
// e só com NEXT_PUBLIC_POSTHOG_KEY definida; sem ele, estas funções não fazem nada.
type Level = "debug" | "info" | "warn" | "error"

const severity: Record<Level, SeverityNumber> = {
  debug: SeverityNumber.DEBUG,
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
}

type Attributes = Record<string, string | number | boolean | undefined>

function logger(): Logger | undefined {
  return (globalThis as { __posthogLogger?: Logger }).__posthogLogger
}

export function log(level: Level, body: string, attributes?: Attributes) {
  try {
    logger()?.emit({
      severityNumber: severity[level],
      severityText: level.toUpperCase(),
      body,
      attributes,
    })
  } catch {
    // Log nunca pode derrubar um pedido.
  }
}

// Em serverless a função pode congelar logo após a resposta: chame antes de terminar quando precisar garantir o envio.
export async function flushLogs() {
  try {
    await (globalThis as { __posthogLoggerFlush?: () => Promise<void> }).__posthogLoggerFlush?.()
  } catch {
    // Idem.
  }
}
