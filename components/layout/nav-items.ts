import { BookmarkIcon } from "@/components/icons/bookmark"
import { ClapIcon } from "@/components/icons/clap"
import { StickerIcon, WalletIcon } from "@/components/icons/custom"

/** Destinos principais: barra de baixo no celular e links do topo no desktop. */
export const NAV_ITEMS = [
  { href: "/feed", label: "Feed", icon: ClapIcon, match: (path: string) => path.startsWith("/feed") },
  { href: "/figurinhas", label: "Figurinhas", icon: StickerIcon, match: (path: string) => path.startsWith("/figurinhas") },
  { href: "/pacotes", label: "Pacotes", icon: BookmarkIcon, match: (path: string) => path.startsWith("/pacotes") },
  {
    href: "/carteira",
    label: "Carteira",
    icon: WalletIcon,
    match: (path: string) => path.startsWith("/carteira") || path.startsWith("/creditos"),
  },
] as const
