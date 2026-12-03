import type { Metadata } from "next"
import { AuthPage } from "@/components/auth/auth-page"

export const metadata: Metadata = {
  title: "Criar conta · Figurinhas com áudio",
  robots: { index: false },
}

export default function CadastroPage({ searchParams }: PageProps<"/cadastro">) {
  return <AuthPage mode="cadastro" searchParams={searchParams} />
}
