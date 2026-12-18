/** As peças ilustradas da landing de Natal: o cartão do banner e os envelopes dos exemplos. */
import Image from "next/image"
import { Play, Snowflake } from "lucide-react"

const HERO_STICKERS = ["papai-noel", "arvore", "panetone", "presente", "rena", "ceia"]
const WAVE = [6, 12, 18, 10, 20, 14, 8, 16, 10, 6]

/** Medida do desenho do pen.dev na escala atual do bloco (ver --u em HeroArt). */
const u = (value: number) => `calc(var(--u) * ${value})`

export function HeroArt() {
  return (
    <div aria-hidden="true" className="@container mx-auto w-full max-w-[420px] lg:max-w-[636px]">
      <div className="relative h-[calc(var(--u)*600)] [--card-x:5] [--chip-x:35] [--env-x:0] [--u:calc(100cqw/388)] lg:[--card-x:100] lg:[--chip-x:110] lg:[--env-x:70] lg:[--u:calc(100cqw/636)]">
        <div
          className="absolute overflow-hidden bg-[#C42B24]"
          style={{ left: "calc(var(--u) * var(--env-x))", top: u(250), width: u(470), height: u(320), borderRadius: u(24) }}
        >
          <span className="absolute inset-x-0 top-0 bg-[#A8211B] [clip-path:polygon(0_0,100%_0,50%_100%)]" style={{ height: u(221) }} />
          <span
            className="figsom-pulse absolute grid place-items-center rounded-full bg-[#F2B84B] text-[#103928]"
            style={{ left: u(199.5), top: u(185.5), width: u(71), height: u(71) }}
          >
            <Snowflake style={{ width: u(36), height: u(36) }} />
          </span>
          <span className="absolute font-extrabold whitespace-nowrap text-white/85" style={{ left: u(28), top: u(275), fontSize: u(21) }}>
            Para a Camila, de Tiago
          </span>
        </div>
        <div
          className="figsom-float absolute -rotate-3 bg-[#FFFDF8] shadow-[0_16px_30px_rgba(0,0,0,0.2)]"
          style={{ left: "calc(var(--u) * var(--card-x))", top: u(8), width: u(410), padding: u(24), borderRadius: u(28) }}
        >
          <p className="font-extrabold tracking-wider text-[#D7332B]" style={{ fontSize: u(14) }}>
            PARA A CAMILA
          </p>
          <p className="font-extrabold text-[#111B21]" style={{ fontSize: u(24), lineHeight: 1.15, marginTop: u(14) }}>
            Feliz Natal, Camila! Cada figurinha aqui é um pedacinho do nosso ano.
          </p>
          <div className="grid grid-cols-3" style={{ gap: u(12), marginTop: u(18) }}>
            {HERO_STICKERS.map((name) => (
              <span key={name} className="aspect-square bg-[#F1EBDD]" style={{ borderRadius: u(14), padding: u(6) }}>
                <Image src={`/natal/${name}.webp`} alt="" width={360} height={360} unoptimized loading="eager" className="size-full object-contain" />
              </span>
            ))}
          </div>
        </div>
        <div
          className="figsom-float absolute flex items-center rounded-full bg-white font-extrabold text-[#111B21]"
          style={{ left: "calc(var(--u) * var(--chip-x))", top: u(442), gap: u(10), padding: `${u(7)} ${u(18)} ${u(7)} ${u(7)}`, fontSize: u(16), animationDelay: "-2.5s" }}
        >
          <span className="grid place-items-center rounded-full bg-[#25D366]" style={{ width: u(34), height: u(34) }}>
            <Play style={{ width: u(16), height: u(16) }} />
          </span>
          <span className="flex items-center" style={{ gap: u(2) }}>
            {WAVE.map((height, index) => (
              <span
                key={index}
                className="figsom-bar rounded-full bg-[#103928]"
                style={{ width: u(3), height: u(height), animationDelay: `-${(index % 5) * 0.23}s` }}
              />
            ))}
          </span>
          tocando 0:03
        </div>
      </div>
    </div>
  )
}

export function ExampleArt({
  paper,
  flap,
  seal,
  sealInk,
  label,
  stickers,
}: {
  paper: string
  flap: string
  seal: string
  sealInk: string
  label: string
  stickers: readonly [string, string]
}) {
  return (
    <div aria-hidden="true" className="@container">
      <div className="relative aspect-[328/220]">
        <div className="absolute inset-x-[4.5%] top-[11%] bottom-0 overflow-hidden rounded-2xl" style={{ background: paper }}>
          <span className="absolute inset-x-0 top-0 h-[70%] [clip-path:polygon(0_0,100%_0,50%_100%)]" style={{ background: flap }} />
          <span
            className="absolute top-[69%] left-1/2 grid size-[14cqw] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full"
            style={{ background: seal, color: sealInk }}
          >
            <Snowflake className="size-[45%]" />
          </span>
          <span className="absolute bottom-[6%] left-[6%] text-[4cqw] font-bold text-white">{label}</span>
        </div>
        {stickers.map((name, index) => (
          <span
            key={name}
            style={{ animationDelay: `-${index * 2.5}s` }}
            className={`figsom-float absolute top-0 aspect-square w-[36%] rounded-2xl bg-[#F1EBDD] p-[2%] ${index === 0 ? "left-[28%] rotate-6" : "left-[62%] -rotate-6"}`}
          >
            <Image src={`/natal/${name}.webp`} alt="" width={360} height={360} unoptimized className="size-full object-contain" />
          </span>
        ))}
      </div>
    </div>
  )
}
