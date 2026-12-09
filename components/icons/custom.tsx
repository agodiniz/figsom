"use client"

import { motion, type Variants } from "motion/react"
import { createAnimatedIcon, origin } from "@/components/icons/create-animated-icon"

/* Ícones do lucide sem versão no lucide-animated, com paths idênticos aos do lucide-react. */

const SPEAKER =
  "M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"

const snip = (deg: number): Variants => ({
  normal: { rotate: 0 },
  animate: { rotate: [0, deg, 0, deg, 0], transition: { duration: 0.6, ease: "easeInOut" } },
})

/** Tesoura que dá dois cortes. */
export const ScissorsIcon = createAnimatedIcon("ScissorsIcon", (controls) => (
  <>
    <motion.g animate={controls} variants={snip(-14)} style={origin(12, 12)}>
      <circle cx="6" cy="6" r="3" />
      <path d="M8.12 8.12 12 12" />
      <path d="M14.8 14.8 20 20" />
    </motion.g>
    <motion.g animate={controls} variants={snip(14)} style={origin(12, 12)}>
      <circle cx="6" cy="18" r="3" />
      <path d="M20 4 8.12 15.88" />
    </motion.g>
  </>
))

const wave = (delay: number): Variants => ({
  normal: { opacity: 1 },
  animate: { opacity: [1, 0, 1], transition: { duration: 0.5, delay } },
})

/** Som ligado: as ondas saem do alto-falante. */
export const VolumeOnIcon = createAnimatedIcon("VolumeOnIcon", (controls) => (
  <>
    <path d={SPEAKER} />
    <motion.path animate={controls} variants={wave(0)} d="M16 9a5 5 0 0 1 0 6" />
    <motion.path animate={controls} variants={wave(0.12)} d="M19.364 18.364a9 9 0 0 0 0-12.728" />
  </>
))

const stroke = (delay: number): Variants => ({
  normal: { pathLength: 1, opacity: 1 },
  animate: { pathLength: [0, 1], opacity: [0, 1], transition: { duration: 0.3, delay } },
})

/** Som desligado: o X se redesenha. */
export const VolumeOffIcon = createAnimatedIcon("VolumeOffIcon", (controls) => (
  <>
    <path d={SPEAKER} />
    <motion.path animate={controls} variants={stroke(0)} d="m16.5 9.5 5 5" />
    <motion.path animate={controls} variants={stroke(0.12)} d="m16.5 14.5 5-5" />
  </>
))

const zoom = (to: number): Variants => ({
  normal: { scale: 1 },
  animate: { scale: [1, to, 1], transition: { duration: 0.45, ease: "easeInOut" } },
})

/** Lupa que cresce. */
export const ZoomInIcon = createAnimatedIcon("ZoomInIcon", (controls) => (
  <motion.g animate={controls} variants={zoom(1.12)} style={origin(11, 11)}>
    <circle cx="11" cy="11" r="8" />
    <path d="M21 21l-4.35-4.35" />
    <path d="M11 8v6" />
    <path d="M8 11h6" />
  </motion.g>
))

/** Lupa que encolhe. */
export const ZoomOutIcon = createAnimatedIcon("ZoomOutIcon", (controls) => (
  <motion.g animate={controls} variants={zoom(0.88)} style={origin(11, 11)}>
    <circle cx="11" cy="11" r="8" />
    <path d="M21 21l-4.35-4.35" />
    <path d="M8 11h6" />
  </motion.g>
))

/** Figurinha que balança, como quando chega no chat. */
export const StickerIcon = createAnimatedIcon("StickerIcon", (controls) => (
  <motion.g
    animate={controls}
    style={origin(12, 12)}
    variants={{
      normal: { rotate: 0, scale: 1 },
      animate: { rotate: [0, -10, 8, -4, 0], scale: [1, 1.08, 1], transition: { duration: 0.6 } },
    }}
  >
    <path d="M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z" />
    <path d="M15 3v5a1 1 0 0 0 1 1h5" />
    <path d="M8 13h.01" />
    <path d="M16 13h.01" />
    <path d="M10 16s.8 1 2 1c1.3 0 2-1 2-1" />
  </motion.g>
))

/** Prancheta com a seta entrando. */
export const ClipboardPasteIcon = createAnimatedIcon("ClipboardPasteIcon", (controls) => (
  <>
    <path d="M16 4h2a2 2 0 0 1 2 2v2.37" />
    <path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-.37" />
    <rect x="8" y="2" width="8" height="4" rx="1" />
    <motion.g
      animate={controls}
      variants={{
        normal: { x: 0 },
        animate: { x: [0, 3, 0], transition: { duration: 0.45, ease: "easeInOut" } },
      }}
    >
      <path d="M12 14h8" />
      <path d="m17 17 3-3-3-3" />
    </motion.g>
  </>
))

/** Alerta que treme. */
export const CircleAlertIcon = createAnimatedIcon("CircleAlertIcon", (controls) => (
  <motion.g
    animate={controls}
    style={origin(12, 12)}
    variants={{
      normal: { rotate: 0 },
      animate: { rotate: [0, -12, 10, -6, 4, 0], transition: { duration: 0.5 } },
    }}
  >
    <circle cx="12" cy="12" r="10" />
    <path d="M12 8v4" />
    <path d="M12 16h.01" />
  </motion.g>
))

/** Informação: o "i" dá um pulo. */
export const InfoIcon = createAnimatedIcon("InfoIcon", (controls) => (
  <>
    <circle cx="12" cy="12" r="10" />
    <motion.g
      animate={controls}
      variants={{
        normal: { y: 0 },
        animate: { y: [0, -2, 0], transition: { duration: 0.4, ease: "easeOut" } },
      }}
    >
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </motion.g>
  </>
))

/** Cifrão que se redesenha: marca tudo que é crédito. */
export const DollarSignIcon = createAnimatedIcon("DollarSignIcon", (controls) => (
  <>
    <path d="M12 2v20" />
    <motion.path
      animate={controls}
      variants={{
        normal: { pathLength: 1, opacity: 1 },
        animate: { pathLength: [0, 1], opacity: [0, 1], transition: { duration: 0.5, ease: "easeInOut" } },
      }}
      d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"
    />
  </>
))

/** Carteira com a aba que abre. */
export const WalletIcon = createAnimatedIcon("WalletIcon", (controls) => (
  <>
    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4" />
    <motion.path
      animate={controls}
      variants={{
        normal: { x: 0 },
        animate: { x: [0, 2, 0], transition: { duration: 0.45, ease: "easeInOut" } },
      }}
      d="M21 12h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"
    />
  </>
))

/** Raio que pisca: o Pix cai na hora. */
export const ZapIcon = createAnimatedIcon("ZapIcon", (controls) => (
  <motion.path
    animate={controls}
    variants={{
      normal: { opacity: 1, scale: 1 },
      animate: { opacity: [1, 0.3, 1, 0.3, 1], scale: [1, 1.08, 1], transition: { duration: 0.6 } },
    }}
    style={origin(12, 12)}
    d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"
  />
))

/** Infinito que se redesenha: créditos que não vencem. */
export const InfinityIcon = createAnimatedIcon("InfinityIcon", (controls) => (
  <motion.path
    animate={controls}
    variants={{
      normal: { pathLength: 1 },
      animate: { pathLength: [0, 1], transition: { duration: 0.7, ease: "easeInOut" } },
    }}
    d="M6 16c5 0 7-8 12-8a4 4 0 0 1 0 8c-5 0-7-8-12-8a4 4 0 1 0 0 8"
  />
))

/** Calendário com o X: nada de cobrança todo mês. */
export const CalendarXIcon = createAnimatedIcon("CalendarXIcon", (controls) => (
  <>
    <path d="M8 2v4" />
    <path d="M16 2v4" />
    <rect width="18" height="18" x="3" y="4" rx="2" />
    <path d="M3 10h18" />
    <motion.path animate={controls} variants={stroke(0)} d="m14 14-4 4" />
    <motion.path animate={controls} variants={stroke(0.12)} d="m10 14 4 4" />
  </>
))

const needle: Variants = {
  normal: { rotate: 0 },
  animate: { rotate: [0, 35, -20, 10, 0], transition: { duration: 0.8, ease: "easeInOut" } },
}

/** Bússola do feed ("explorar"): a agulha procura o norte. */
export const CompassIcon = createAnimatedIcon("CompassIcon", (controls) => (
  <>
    <circle cx="12" cy="12" r="10" />
    <motion.path
      animate={controls}
      variants={needle}
      style={origin(12, 12)}
      d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"
    />
  </>
))

const ring: Variants = {
  normal: { rotate: 0 },
  animate: { rotate: [0, -14, 12, -8, 5, 0], transition: { duration: 0.7, ease: "easeInOut" } },
}

/** Sino que balança (bell do lucide). */
export const BellIcon = createAnimatedIcon("BellIcon", (controls) => (
  <motion.g animate={controls} variants={ring} style={origin(12, 3)}>
    <path d="M10.268 21a2 2 0 0 0 3.464 0" />
    <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
  </motion.g>
))
