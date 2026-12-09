"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { toast } from "sonner"
import {
  HANDLE_MAX,
  HANDLE_PROBLEM_MESSAGES,
  handleProblem,
  normalizeHandle,
  profilePath,
} from "@/lib/profiles"

/**
 * Ativar o perfil público com um @apelido, trocar o @apelido ou desativar. Sem perfil, a conta continua anônima no
 * feed e ninguém consegue seguir.
 */
export function ProfileSettings({ handle: saved, name }: { handle: string | null; name: string }) {
  const router = useRouter()
  const [value, setValue] = useState(saved ?? "")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmOff, setConfirmOff] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    const handle = normalizeHandle(value)
    const problem = handleProblem(handle)
    if (problem) return setError(HANDLE_PROBLEM_MESSAGES[problem])
    if (handle === saved) return
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/perfil", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle }),
      })
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) return setError(body.error || "Não deu certo agora. Tenta de novo.")
      toast.success(saved ? "@apelido trocado." : "Perfil ativado. Agora as pessoas podem te seguir.")
      router.refresh()
    } catch {
      setError("Não deu certo agora. Confere a internet e tenta de novo.")
    } finally {
      setBusy(false)
    }
  }

  async function turnOff() {
    setBusy(true)
    try {
      const response = await fetch("/api/perfil", { method: "DELETE" })
      if (!response.ok) throw new Error(String(response.status))
      toast.success("Perfil desativado. Suas figurinhas voltaram a ser anônimas.")
      setValue("")
      setConfirmOff(false)
      router.refresh()
    } catch {
      toast.error("Não deu para desativar agora. Tenta de novo.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-4">
      <form onSubmit={save} className="grid gap-3 rounded-[2rem] bg-white p-6 ring-1 ring-[#111B21]/8" noValidate>
        <label htmlFor="handle" className="text-lg font-semibold">
          {saved ? "Seu @apelido" : "Escolha seu @apelido"}
        </label>
        <p className="-mt-2 text-sm text-[#111B21]/65">
          Aparece nas suas figurinhas públicas, junto com {name}. Use letras, números, “_” e “.”.
        </p>
        <div className="flex h-12 items-center rounded-full border border-[#111B21]/15 bg-white pl-4 focus-within:border-[#008069] focus-within:ring-4 focus-within:ring-[#25D366]/30">
          <span className="text-[#111B21]/50" aria-hidden="true">
            @
          </span>
          <input
            id="handle"
            name="handle"
            value={value}
            onChange={(event) => {
              setValue(event.target.value.replace(/\s/g, "").slice(0, HANDLE_MAX + 1))
              setError(null)
            }}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={HANDLE_MAX + 1}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "handle-error" : undefined}
            data-testid="handle-input"
            className="h-full min-w-0 flex-1 bg-transparent pr-4 pl-0.5 text-base outline-none"
            placeholder="seu.apelido"
          />
        </div>
        {error ? (
          <p id="handle-error" role="alert" className="text-sm text-[#B3261E]">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={busy || !value.trim() || normalizeHandle(value) === saved}
          data-testid="handle-save"
          className="h-12 rounded-full bg-[#25D366] px-6 text-base font-semibold text-[#111B21] outline-none transition-colors hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/40 disabled:opacity-50"
        >
          {busy ? "Salvando…" : saved ? "Trocar @apelido" : "Ativar perfil"}
        </button>
      </form>

      {saved ? (
        <div className="grid gap-3 rounded-[2rem] bg-white p-6 ring-1 ring-[#111B21]/8">
          <p className="text-sm text-[#111B21]/65">Seu perfil está no ar.</p>
          <Link
            href={profilePath(saved)}
            data-testid="profile-link"
            className="inline-flex h-11 items-center justify-center rounded-full border border-[#111B21]/15 px-5 text-sm font-semibold outline-none hover:bg-[#111B21]/5 focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
          >
            Ver meu perfil
          </Link>
          {confirmOff ? (
            <div className="grid gap-2 rounded-2xl bg-[#FCF5EB] p-4 text-sm">
              <p>
                Suas figurinhas voltam a ser anônimas, o @{saved} fica livre e quem te seguia deixa de seguir. Quer
                desativar?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void turnOff()}
                  className="h-10 rounded-full bg-[#B3261E] px-4 font-semibold text-white disabled:opacity-50"
                >
                  Desativar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmOff(false)}
                  className="h-10 rounded-full px-4 font-semibold hover:bg-[#111B21]/5"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmOff(true)}
              data-testid="profile-off"
              className="h-10 justify-self-start rounded-full px-2 text-sm font-semibold text-[#B3261E] hover:underline"
            >
              Desativar perfil
            </button>
          )}
        </div>
      ) : null}
    </div>
  )
}
