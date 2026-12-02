// Gera public/splash a partir de app/icon.svg: `npm run splash` depois de mudar o ícone ou a lista em lib/splash.ts.
import { mkdir, readFile, rm } from "node:fs/promises"
import { join } from "node:path"
import sharp from "sharp"
import { SPLASH_SCREENS, splashPath } from "../lib/splash.ts"

const root = join(import.meta.dirname, "..")
const icon = await readFile(join(root, "app", "icon.svg"))
const dest = join(root, "public", "splash")
await rm(dest, { recursive: true, force: true })
await mkdir(dest, { recursive: true })

for (const [width, height, ratio] of SPLASH_SCREENS) {
  const size = Math.round(width * ratio * 0.3)
  const logo = await sharp(icon, { density: 1200 }).resize(size, size).png().toBuffer()
  await sharp({ create: { width: width * ratio, height: height * ratio, channels: 3, background: "#FCF5EB" } })
    .composite([{ input: logo, gravity: "center" }])
    .png({ palette: true })
    .toFile(join(root, "public", splashPath(width, height, ratio)))
}
console.log(`${SPLASH_SCREENS.length} telas de abertura em public/splash`)
