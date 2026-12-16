/** Os enfeites da landing de Natal (pen.dev, "Proposta D"): luzinhas, neve, brilhos, pinheiros e azevinho. */
import { Fragment } from "react"
import { cn } from "@/lib/utils"

const BULB_COLORS = ["#25D366", "#F2B84B", "#D7332B", "#5BB8FF", "#FFFFFF"]
const BULB_TOPS = [10, 16, 20, 21, 20, 16, 10]
const SEGMENTS = 12

export function Lights() {
  const segments = Array.from({ length: SEGMENTS }, (_, index) => index)
  return (
    <svg
      aria-hidden="true"
      width={SEGMENTS * 160}
      height="56"
      className="pointer-events-none absolute top-0 left-0 max-w-none"
    >
      <path d={`M0 0${segments.map(() => "q80 40 160 0").join("")}`} fill="none" stroke="#06180F" strokeWidth="2" />
      {segments.flatMap((segment) =>
        BULB_TOPS.map((top, index) => {
          const color = BULB_COLORS[(segment * BULB_TOPS.length + index) % BULB_COLORS.length]!
          return (
            <ellipse
              key={`${segment}-${index}`}
              cx={segment * 160 + 20 + index * 20}
              cy={top + 7}
              rx="5"
              ry="7"
              fill={color}
              className="figsom-bulb"
              style={{ filter: `drop-shadow(0 0 6px ${color}aa)`, animationDelay: `-${((segment + index) % 3) * 0.6}s` }}
            />
          )
        }),
      )}
    </svg>
  )
}

/** Posições fixas, calculadas do índice: o HTML do servidor e o do navegador saem iguais. */
const scatter = (index: number, salt: number) => {
  const mixed = Math.imul((index * 2654435761) ^ (salt * 374761393), 2246822519)
  return (((mixed ^ (mixed >>> 15)) >>> 0) % 1000) / 10
}

/** Segundos que cada camada leva para descer a seção inteira: as três velocidades dão profundidade. */
const SNOW_LAYERS = [16, 23, 32]

/** Os flocos de uma camada vêm em dobro, um bloco acima do outro, para a queda recomeçar sem emenda. */
export function Snow({ flakes = 90, bokeh = 14 }: { flakes?: number; bokeh?: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {SNOW_LAYERS.map((duration, layer) => (
        <div key={duration} className="figsom-snow absolute inset-0" style={{ animationDuration: `${duration}s` }}>
          {[0, 100].map((above) => (
            <Fragment key={above}>
              {Array.from({ length: flakes }, (_, index) =>
                index % SNOW_LAYERS.length === layer ? (
                  <span
                    key={index}
                    className="absolute rounded-full bg-white"
                    style={{
                      left: `${scatter(index, 1)}%`,
                      top: `${scatter(index, 2) - above}%`,
                      width: 2 + (index % 6),
                      height: 2 + (index % 6),
                      opacity: 0.3 + (index % 5) * 0.12,
                    }}
                  />
                ) : null,
              )}
              {Array.from({ length: bokeh }, (_, index) =>
                index % SNOW_LAYERS.length === layer ? (
                  <span
                    key={`bokeh-${index}`}
                    className="absolute rounded-full bg-white/12 blur-[2px]"
                    style={{
                      left: `${scatter(index, 3)}%`,
                      top: `${scatter(index, 4) - above}%`,
                      width: 20 + ((index * 7) % 16),
                      height: 20 + ((index * 7) % 16),
                    }}
                  />
                ) : null,
              )}
            </Fragment>
          ))}
        </div>
      ))}
    </div>
  )
}

export function Sparkle({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={cn("figsom-sparkle pointer-events-none absolute", className)}
      style={{ animationDelay: `-${(className.length % 8) * 0.3}s` }}
    >
      <path d="M12 0c0 8 4 12 12 12-8 0-12 4-12 12 0-8-4-12-12-12 8 0 12-4 12-12z" fill="currentColor" />
    </svg>
  )
}

export function Fir({ className, color }: { className: string; color: string }) {
  return (
    <svg aria-hidden="true" viewBox="-15 0 130 150" className={cn("figsom-sway pointer-events-none absolute", className)}>
      <path d="M50 0l35 45-17 0 32 50-22 0 37 55-130 0 37-55-22 0 32-50-17 0z" fill={color} />
    </svg>
  )
}

export function Holly({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 150 68" className={cn("figsom-sway", className)}>
      <path d="M0 24Q14 8 36 8T72 30Q58 52 34 54T0 46Q12 35 0 24Z" fill="#2E8B5A" />
      <path d="M78 24Q92 4 114 2t36 14q-12 12 0 26-16 12-36 9T78 24Z" fill="#1B6B47" />
      <circle cx="88" cy="53" r="10.5" fill="#B3261E" />
      <circle cx="62" cy="51" r="10.5" fill="#D7332B" />
      <circle cx="78" cy="43" r="10.5" fill="#D7332B" />
    </svg>
  )
}

/** Luzinhas claras do montador (pen.dev, "Enfeite · Luzinhas"): quem posiciona é o pai. */
export function StringLights({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-x-0 block h-8 bg-[url(/natal/luzinhas.svg)] bg-repeat-x", className)}
    />
  )
}

/**
 * Pinheiros claros no rodapé do montador. Vem antes do conteúdo, que precisa ser `relative` para ficar por cima.
 * Sem z-index de propósito: um contexto de empilhamento no pai prenderia o editor em tela cheia atrás do cabeçalho.
 */
export function PaleTrees({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute bottom-0 left-1/2 block h-43 w-screen -translate-x-1/2 bg-[url(/natal/pinheiros.svg)] bg-bottom bg-no-repeat",
        className,
      )}
    />
  )
}

/** Gorro sobre a marca: o pai é `relative`, do tamanho do logo. */
export function SantaHat() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
      <g transform="translate(1 -7)">
        <g className="figsom-hat">
        <path d="M3 19c-1-10 5-16 13-16 5 0 9 3 11 8-4-3-8-2-10 1-2 4-3 6-4 8z" fill="#D7332B" />
        <path d="M1.5 17.5l14.5-5 2 6.5-14.5 5z" fill="#FFF" />
        </g>
      </g>
    </svg>
  )
}
