import { redirect } from "next/navigation"
import { getCurrentUser } from "@/lib/auth"
import { profilePath } from "@/lib/profiles"
import { myHandle } from "@/lib/profiles-db"

// Lê a sessão na hora do pedido.
export const instant = false

/**
 * "Meu perfil" no menu da conta: abre a página pública da conta, como no X. Sem perfil ativado, vai para o editor
 * (/perfil/editar), que explica e ativa.
 */
export default async function MeuPerfilPage() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Fperfil")
  const handle = await myHandle(user.id).catch(() => null)
  redirect(handle ? profilePath(handle) : "/perfil/editar")
}
