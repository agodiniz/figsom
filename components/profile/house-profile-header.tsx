"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { Logo } from "@/components/brand/logo"
import { ArrowLeftIcon } from "@/components/profile/icons"
import { ProfileBanner } from "@/components/profile/profile-avatar"
import { track } from "@/lib/analytics"
import { formatCount } from "@/lib/format"
import { HOUSE_HANDLE } from "@/lib/profiles"

/** Topo do perfil da casa (figurinhascomaudio.app), no mesmo desenho do perfil das pessoas, sem Seguir. */
export function HouseProfileHeader({ bio, stickerCount }: { bio: string | null; stickerCount: number }) {
  const router = useRouter()
  useEffect(() => {
    track("perfil_aberto", { perfil_tipo: "casa", eh_proprio: false, segue: false, qtd_figurinhas: stickerCount, qtd_seguidores: 0 })
    // Uma vez por visita.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div data-testid="house-profile-header">
      <div className="relative -mx-4 sm:mx-0">
        <ProfileBanner url={null} className="sm:rounded-3xl" />
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/feed"))}
          aria-label="Voltar"
          className="absolute top-3 left-3 grid size-10 place-items-center rounded-full bg-black/55 text-white outline-none backdrop-blur-sm transition-colors hover:bg-black/70 focus-visible:ring-4 focus-visible:ring-white/50"
        >
          <ArrowLeftIcon className="size-5" />
        </button>
      </div>
      <div className="relative px-1">
        <span className="-mt-10 grid size-20 place-items-center rounded-full bg-white ring-4 ring-[#FCF5EB] sm:-mt-12 sm:size-24">
          <Logo className="size-14 sm:size-16" />
        </span>
        <h1 className="mt-3 flex items-center gap-1.5 text-xl font-extrabold">
          {HOUSE_HANDLE}
          <svg viewBox="0 0 24 24" aria-label="Oficial" role="img" className="size-5 shrink-0 text-[#25D366]">
            <path
              fill="currentColor"
              d="M12 1.5 14.6 4l3.6-.4.9 3.5 3.2 1.8-1.5 3.3 1.5 3.3-3.2 1.8-.9 3.5-3.6-.4L12 22.5 9.4 20l-3.6.4-.9-3.5-3.2-1.8 1.5-3.3-1.5-3.3 3.2-1.8.9-3.5 3.6.4z"
            />
            <path d="m8 12.2 2.7 2.6L16.2 9" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </h1>
        <p className="text-sm text-[#111B21]/55">Perfil oficial</p>
        {bio ? <p className="mt-3 text-[15px] leading-relaxed">{bio}</p> : null}
        <p className="mt-3 text-sm text-[#111B21]/60">
          <span className="font-bold text-[#111B21]">{formatCount(stickerCount)}</span>{" "}
          {stickerCount === 1 ? "figurinha" : "figurinhas"}
        </p>
      </div>
    </div>
  )
}
