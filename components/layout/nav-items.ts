import { CompassIcon, StickerIcon, WalletIcon } from "@/components/icons/custom"
import { SearchIcon } from "@/components/icons/search"

/** Destinos principais: barra de baixo no celular e links do topo no desktop. Pacotes fica no menu do avatar. */
export const NAV_ITEMS = [
  { href: "/feed", label: "Feed", icon: CompassIcon, match: (path: string) => path.startsWith("/feed") },
  { href: "/explorar", label: "Explorar", icon: SearchIcon, match: (path: string) => path.startsWith("/explorar") },
  { href: "/figurinhas", label: "Figurinhas", icon: StickerIcon, match: (path: string) => path.startsWith("/figurinhas") },
  {
    href: "/carteira",
    label: "Carteira",
    icon: WalletIcon,
    match: (path: string) => path.startsWith("/carteira") || path.startsWith("/creditos"),
  },
] as const
