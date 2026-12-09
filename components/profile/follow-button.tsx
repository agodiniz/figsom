"use client"

import { usePathname, useRouter } from "next/navigation"
import { toast } from "sonner"
import { useFeedSpot } from "@/components/feed/feed-spot"
import { sheetToast } from "@/components/ui/responsive-sheet"
import { feedRequestContext } from "@/lib/analytics"
import { setFollowing, useFollowing } from "@/lib/follow-store"

/**
 * Seguir / Seguindo. `tone="dark"`: em cima do vídeo do modo Assistir; `tone="light"`: na página do perfil.
 * Sem conta, avisa e oferece "Entrar" voltando para `back` (ou para a página de agora).
 */
export function FollowButton({
  handle,
  initial,
  tone = "light",
  back,
  onCount,
}: {
  handle: string
  initial: boolean
  tone?: "dark" | "light"
  back?: string
  /** Novo total de seguidores, depois que o servidor responde (a página do perfil mostra). */
  onCount?: (count: number) => void
}) {
  const following = useFollowing(handle, initial)
  const spot = useFeedSpot()
  const router = useRouter()
  const pathname = usePathname()

  async function toggle() {
    const { result, message, followerCount } = await setFollowing(handle, following, !following, feedRequestContext(spot))
    if (result === "login") {
      const to = encodeURIComponent(back ?? pathname)
      toast("Entre na sua conta para seguir as pessoas.", {
        ...sheetToast(),
        action: { label: "Entrar", onClick: () => router.push(`/entrar?volta=${to}`) },
      })
    } else if (result === "error") {
      toast.error(message || "Não deu certo agora. Tenta de novo.", sheetToast())
    } else if (followerCount !== undefined) {
      onCount?.(followerCount)
    }
  }

  const base =
    "inline-flex shrink-0 items-center justify-center rounded-full font-semibold outline-none transition-colors focus-visible:ring-4"
  const style =
    tone === "dark"
      ? following
        ? "h-8 border border-white/50 px-3 text-[13px] text-white hover:bg-white/10 focus-visible:ring-white/40"
        : "h-8 bg-white px-3 text-[13px] text-[#111B21] hover:bg-white/90 focus-visible:ring-white/40"
      : following
        ? "h-11 border border-[#111B21]/20 bg-white px-5 text-sm text-[#111B21] hover:bg-[#111B21]/5 focus-visible:ring-[#25D366]/40"
        : "h-11 bg-[#25D366] px-5 text-sm text-[#111B21] hover:bg-[#1ebe5d] focus-visible:ring-[#25D366]/40"

  return (
    <button
      type="button"
      data-testid="follow-button"
      aria-pressed={following}
      aria-label={following ? `Deixar de seguir @${handle}` : `Seguir @${handle}`}
      onClick={() => void toggle()}
      className={`${base} ${style}`}
    >
      {following ? "Seguindo" : "Seguir"}
    </button>
  )
}
