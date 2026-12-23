"use client"

import { useState } from "react"
import { Spinner } from "@/components/icons/spinner"
import { Button } from "@/components/ui/button"
import { authClient } from "@/lib/auth-client"

/** "Continuar no app": pede o código e devolve a pessoa ao app, que troca o código pela sessão. */
export function AppEntry({ challenge, account, back }: { challenge: string; account: string; back: string }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function enter() {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch("/api/entrar/app", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ desafio: challenge }),
        cache: "no-store",
      })
      const body = (await response.json().catch(() => ({}))) as { codigo?: string; error?: string }
      if (body.codigo) window.location.href = `figurinhas://entrar?codigo=${encodeURIComponent(body.codigo)}`
      else setError(body.error ?? "Não deu certo agora. Tenta de novo.")
    } catch {
      setError("Sem conexão. Confere a internet e tenta de novo.")
    } finally {
      setLoading(false)
    }
  }

  async function switchAccount() {
    await authClient.signOut()
    window.location.replace(`/entrar?volta=${encodeURIComponent(back)}`)
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Entrar no app</h1>
        <p className="text-sm leading-relaxed break-words text-[#111B21]/70">
          Você vai usar o app como <strong className="font-semibold text-[#111B21]">{account}</strong>.
        </p>
      </div>
      <Button onClick={enter} disabled={loading} className="h-12 w-full text-base">
        {loading ? <Spinner size={18} /> : null}
        Continuar no app
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-[#C2410C]">
          {error}
        </p>
      ) : null}
      <Button variant="link" onClick={switchAccount} className="h-11 text-sm text-[#008069]">
        Usar outra conta
      </Button>
    </div>
  )
}
