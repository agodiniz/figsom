"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { Button } from "@/components/ui/button"
import { ResponsiveSheet } from "@/components/ui/responsive-sheet"
import { rememberSignupPlace, track } from "@/lib/analytics"
import { authClient } from "@/lib/auth-client"
import { saveSignupContext, signupHref } from "@/lib/whatsapp-signup"

export type WhatsappEntryProps = {
  /** Para onde voltar depois de entrar. */
  returnTo: string
  /** Figurinha recém-criada sem conta e o segredo que prova que foi esta pessoa que publicou. */
  stickerId?: string | null
  claim?: string | null
  /** Onde a folha abriu, para a medição. */
  place: string
  /** Entrar com e-mail e senha, voltando para o mesmo lugar. */
  haveAccountHref?: string
}

/**
 * S02 · A folha de conta, por cima de onde a pessoa estava, para não perder a figurinha. Ela só escolhe o jeito de
 * entrar: o cadastro pelo WhatsApp segue em tela cheia (/cadastro/whatsapp), e é ele o caminho principal.
 */
export function WhatsappEntrySheet({
  open,
  onOpenChange,
  title = "Crie sua conta para receber no WhatsApp",
  description = "A figurinha chega no número que você ativar. Leva uns 10 segundos.",
  returnTo,
  stickerId = null,
  claim = null,
  place,
  haveAccountHref,
}: { open: boolean; onOpenChange: (open: boolean) => void; title?: string; description?: string } & WhatsappEntryProps) {
  const router = useRouter()
  const { data: session } = authClient.useSession()
  useEffect(() => {
    if (!open) return
    track("cadastro_folha_aberta", { lugar: place })
    rememberSignupPlace(place)
  }, [open, place])

  // Fechou sem entrar: onde o pedido de conta perde gente. Depois de entrar, fechar a folha é só sair dela.
  function change(next: boolean) {
    if (!next && open && !session) track("cadastro_folha_fechada", { lugar: place })
    onOpenChange(next)
  }

  function continueWithWhatsapp() {
    saveSignupContext({ returnTo, stickerId, claim, place })
    router.push(signupHref({ returnTo, place }))
  }

  return (
    <ResponsiveSheet open={open} onOpenChange={change} title={title} description={description} wrap aboveWatch>
      <div data-testid="whatsapp-entry-sheet" className="grid gap-3">
        <Button type="button" data-testid="whatsapp-entry-continue" className="h-12 w-full text-base" onClick={continueWithWhatsapp}>
          <WhatsappIcon className="size-5" />
          Continuar com WhatsApp
        </Button>
        {haveAccountHref ? (
          <Button asChild variant="outline" className="h-12 w-full text-base">
            <Link href={haveAccountHref} onClick={() => track("cadastro_metodo", { metodo: "email", lugar: place })}>
              Entrar com e-mail
            </Link>
          </Button>
        ) : null}
        <Button type="button" variant="link" className="h-11 text-sm text-[#008069]" onClick={() => change(false)}>
          Agora não
        </Button>
        <p className="text-center text-xs leading-relaxed text-[#111B21]/60">
          Ao continuar, você aceita os{" "}
          <Link href="/termos" className="font-semibold underline underline-offset-2">
            Termos
          </Link>{" "}
          e a{" "}
          <Link href="/privacidade" className="font-semibold underline underline-offset-2">
            Política de Privacidade
          </Link>
          .
        </p>
      </div>
    </ResponsiveSheet>
  )
}
