import type { Metadata } from "next"
import { AuthPage } from "@/components/auth/auth-page"

export const metadata: Metadata = {
  title: "Entrar · Figurinhas com áudio",
  robots: { index: false },
}

export default function EntrarPage({ searchParams }: PageProps<"/entrar">) {
  return <AuthPage mode="entrar" searchParams={searchParams} />
}
