import { ImageResponse } from "next/og"
import { BUBBLE_PATH, WAVE_BARS } from "@/lib/brand"

export const alt = "Figurinhas com áudio: seu vídeo vira figurinha com áudio"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 64,
          padding: "0 96px",
          background: "#FCF5EB",
          color: "#111B21",
        }}
      >
        <svg width="300" height="300" viewBox="0 0 48 48">
          <path d={BUBBLE_PATH} fill="#25D366" />
          {WAVE_BARS.map((bar) => (
            <rect key={bar.x} x={bar.x} y={bar.y} width="3.5" height={bar.height} rx="1.75" fill="#103928" />
          ))}
        </svg>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 84, fontWeight: 700, letterSpacing: -2, lineHeight: 1 }}>
            Figurinhas
          </div>
          <div style={{ display: "flex", fontSize: 84, fontWeight: 700, letterSpacing: -2, color: "#008069" }}>
            com áudio
          </div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 36, lineHeight: 1.3, color: "#111B21", opacity: 0.75 }}>
            Seu vídeo vira figurinha com som para mandar no WhatsApp.
          </div>
        </div>
      </div>
    ),
    size,
  )
}
