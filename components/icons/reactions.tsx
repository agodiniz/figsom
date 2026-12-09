"use client"

import { motion, type Variants } from "motion/react"
import { createAnimatedIcon, origin } from "@/components/icons/create-animated-icon"
import type { Reaction } from "@/lib/reactions"
import { AnimatedIcon, type IconComponent } from "@/components/icons/animated-icon"

/* Ícones das reações às figurinhas (lib/reactions.ts), com os paths do lucide (heart, laugh, flame, frown, angry). */

const FACE = <circle cx="12" cy="12" r="10" />

/** Amei: coração que bate duas vezes. */
export const LoveIcon = createAnimatedIcon("LoveIcon", (controls) => (
  <motion.path
    animate={controls}
    style={origin(12, 13)}
    variants={{
      normal: { scale: 1 },
      animate: { scale: [1, 1.22, 0.94, 1.16, 1], transition: { duration: 0.7, ease: "easeInOut" } },
    }}
    d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
  />
))

/** Kkkk: rosto que chacoalha de rir. */
export const LaughIcon = createAnimatedIcon("LaughIcon", (controls) => (
  <motion.g
    animate={controls}
    style={origin(12, 12)}
    variants={{
      normal: { rotate: 0, y: 0 },
      animate: { rotate: [0, -10, 10, -8, 6, 0], y: [0, -1, 0, -1, 0, 0], transition: { duration: 0.7 } },
    }}
  >
    {FACE}
    <path d="M18 13a6 6 0 0 1-6 5 6 6 0 0 1-6-5h12Z" />
    <path d="M9 9h.01" />
    <path d="M15 9h.01" />
  </motion.g>
))

/** Brabo: chama que tremula. */
export const FireIcon = createAnimatedIcon("FireIcon", (controls) => (
  <motion.path
    animate={controls}
    style={origin(12, 22)}
    variants={{
      normal: { scaleY: 1, scaleX: 1, skewX: 0 },
      animate: {
        scaleY: [1, 1.14, 0.94, 1.1, 1],
        scaleX: [1, 0.94, 1.04, 0.96, 1],
        skewX: [0, -4, 4, -2, 0],
        transition: { duration: 0.7, ease: "easeInOut" },
      },
    }}
    d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"
  />
))

const surprise = (to: number, delay = 0): Variants => ({
  normal: { scale: 1 },
  animate: { scale: [1, to, 1], transition: { duration: 0.5, delay, ease: "easeOut" } },
})

/** Uau: a boca abre e os olhos arregalam. */
export const WowIcon = createAnimatedIcon("WowIcon", (controls) => (
  <>
    {FACE}
    <motion.circle animate={controls} variants={surprise(1.5, 0.05)} style={origin(12, 15.5)} cx="12" cy="15.5" r="2" />
    <motion.g animate={controls} variants={surprise(1.6)} style={origin(12, 9)}>
      <path d="M9 9h.01" />
      <path d="M15 9h.01" />
    </motion.g>
  </>
))

/** Triste: o rosto abaixa e escorre uma lágrima. */
export const SadIcon = createAnimatedIcon("SadIcon", (controls) => (
  <>
    <motion.g
      animate={controls}
      variants={{ normal: { y: 0 }, animate: { y: [0, 1, 1, 0], transition: { duration: 0.8 } } }}
    >
      {FACE}
      <path d="M16 16s-1.5-2-4-2-4 2-4 2" />
      <path d="M9 9h.01" />
      <path d="M15 9h.01" />
    </motion.g>
    <motion.path
      animate={controls}
      variants={{
        normal: { opacity: 0, y: 0 },
        animate: { opacity: [0, 1, 1, 0], y: [0, 0, 3, 4], transition: { duration: 0.8, times: [0, 0.2, 0.8, 1] } },
      }}
      initial={{ opacity: 0 }}
      d="M15 11.2v.8"
    />
  </>
))

/** Raiva: rosto que treme de nervoso. */
export const AngryIcon = createAnimatedIcon("AngryIcon", (controls) => (
  <motion.g
    animate={controls}
    variants={{
      normal: { x: 0 },
      animate: { x: [0, -1.5, 1.5, -1.5, 1.5, -1, 0], transition: { duration: 0.5 } },
    }}
  >
    {FACE}
    <path d="M16 16s-1.5-2-4-2-4 2-4 2" />
    <path d="M7.5 8 10 9" />
    <path d="m14 9 2.5-1" />
    <path d="M9 10h.01" />
    <path d="M15 10h.01" />
  </motion.g>
))

export const REACTION_ICONS: Record<Reaction, IconComponent> = {
  amei: LoveIcon,
  kkkk: LaughIcon,
  brabo: FireIcon,
  uau: WowIcon,
  triste: SadIcon,
  raiva: AngryIcon,
}

/**
 * O ícone de uma reação pelo id. Componentes de servidor usam este: lá REACTION_ICONS é só uma referência de cliente,
 * e REACTION_ICONS[id] chega undefined no navegador (React #130).
 */
export function ReactionIcon({ reaction, size }: { reaction: Reaction; size?: number }) {
  return <AnimatedIcon icon={REACTION_ICONS[reaction]} size={size} />
}
