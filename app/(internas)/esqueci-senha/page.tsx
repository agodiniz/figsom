import type { Metadata } from "next"
import { ForgotPasswordForm } from "@/components/auth/password-reset"
import { Logo } from "@/components/brand/logo"
import { emailConfigured } from "@/lib/email"

export const metadata: Metadata = {
  title: "Esqueci a senha · Figurinhas com áudio",
  robots: { index: false },
}

export default function EsqueciSenhaPage() {
  return (
    <div className="mx-auto w-full max-w-sm py-6 sm:py-14">
      <div className="mb-6 flex flex-col items-center gap-2 text-center sm:mb-8 sm:gap-3">
        <Logo className="size-10 sm:size-12" />
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Esqueci a senha</h1>
        <p className="text-sm text-[#111B21]/70 sm:text-base">Mandamos um link para o seu e-mail criar uma senha nova.</p>
      </div>
      {emailConfigured() ? (
        <ForgotPasswordForm />
      ) : (
        <p role="alert" className="rounded-2xl bg-[#FCF5EB] p-4 text-center text-sm">
          A troca de senha por e-mail ainda não está disponível. Fale com o suporte.
        </p>
      )}
    </div>
  )
}
