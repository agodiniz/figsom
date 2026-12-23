import { getCurrentUser } from "@/lib/auth"
import { parseSeen } from "@/lib/seen-stickers"
import { limitRequest } from "@/lib/shared-rate-limit"

/**
 * Leitura do feed para o app nativo (/api/app/*). O BotID depende de um desafio que só o navegador resolve, então o app
 * levaria 403 em /api/stickers. Aqui valem os mesmos limites por IP, contados JUNTO com os do site (mesmos baldes): esta
 * porta não dá a ninguém mais pedidos do que a outra. Só leitura do que já é público ou da própria conta. Quem entra no app
 * passa pelo BotID no navegador (lib/auth-app.ts), e essa sessão comenta e denuncia pelas rotas do site.
 */
const MESSAGE = "Calma aí. Espera um pouco antes de atualizar o feed."

export async function limitAppRead(request: Request) {
  return (
    (await limitRequest(request, "gallery", 60, 60 * 1000, { message: MESSAGE })) ??
    (await limitRequest(request, "gallery-hour", 600, 60 * 60 * 1000, { message: MESSAGE }))
  )
}

/** Cabeçalho com o mesmo texto do cookie figsom_vistas: o app não tem os cookies do navegador. */
export const APP_SEEN_HEADER = "x-figsom-vistas"

export async function readAppViewer(request: Request): Promise<{ seen: string[]; userId: string | null }> {
  const user = await getCurrentUser(request.headers)
  return { seen: parseSeen(request.headers.get(APP_SEEN_HEADER)), userId: user?.id ?? null }
}
