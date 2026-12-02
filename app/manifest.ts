import type { MetadataRoute } from "next"
import { BRAND_NAME } from "@/lib/brand"

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: BRAND_NAME,
    short_name: "Figurinhas",
    description: "Vídeo do celular ou link do TikTok, Instagram e YouTube vira figurinha com som, entregue no seu WhatsApp.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FCF5EB",
    theme_color: "#FCF5EB",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
