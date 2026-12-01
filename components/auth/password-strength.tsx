import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CheckIcon } from "@/components/icons/check"
import { CircleDashedIcon } from "@/components/icons/circle-dashed"
import { passwordStrength } from "@/lib/signup-rules"

const BAR_COLORS = ["bg-[#E5484D]", "bg-[#E5484D]", "bg-[#F5A623]", "bg-[#E5C100]", "bg-[#25D366]", "bg-[#008069]"]
const TEXT_COLORS = ["text-[#B42318]", "text-[#B42318]", "text-[#9A5B00]", "text-[#7A6500]", "text-[#008069]", "text-[#008069]"]

/** Barra de força (a régua de 5 pontos do Comandas Digitais) e a lista de dicas, marcadas conforme digita. */
export function PasswordStrength({ password, id }: { password: string; id: string }) {
  const strength = passwordStrength(password)
  const empty = password.length === 0
  return (
    <div id={id} className="grid gap-2.5" aria-live="polite">
      <div className="flex items-center gap-3">
        <div className="grid flex-1 grid-cols-5 gap-1" aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => (
            <span
              key={index}
              className={`h-1.5 rounded-full transition-colors ${
                !empty && index < strength.score ? BAR_COLORS[strength.score] : "bg-[#111B21]/10"
              }`}
            />
          ))}
        </div>
        <span className={`w-24 text-right text-xs font-semibold ${empty ? "text-[#111B21]/45" : TEXT_COLORS[strength.score]}`}>
          {empty ? "Força da senha" : strength.label}
        </span>
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm" aria-label="Dicas para uma senha forte">
        {strength.checks.map((check) => (
          <li key={check.id} className={`flex items-center gap-2 ${check.ok ? "text-[#008069]" : "text-[#111B21]/60"}`}>
            {check.ok ? (
              <AnimatedIcon icon={CheckIcon} size={16} autoplay />
            ) : (
              <AnimatedIcon icon={CircleDashedIcon} size={16} className="opacity-40" />
            )}
            <span>
              {check.label}
              <span className="sr-only">{check.ok ? ": feito" : ": falta"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
