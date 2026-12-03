// Gera bot/assets/selo.png a partir de bot/assets/selo.svg (o bot não tem sharp; o site tem).
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"

const sharp = createRequire(import.meta.url)("sharp")
const svg = fileURLToPath(new URL("../bot/assets/selo.svg", import.meta.url))
const png = fileURLToPath(new URL("../bot/assets/selo.png", import.meta.url))
await sharp(svg).png({ compressionLevel: 9 }).toFile(png)
console.log(`selo gerado: ${png}`)
