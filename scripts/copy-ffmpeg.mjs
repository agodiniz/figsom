import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const dest = join(root, "public", "ffmpeg")
const modules = join(root, "node_modules")

await rm(dest, { recursive: true, force: true })
await mkdir(join(dest, "class"), { recursive: true })
await mkdir(join(dest, "st"), { recursive: true })

const classDir = join(modules, "@ffmpeg", "ffmpeg", "dist", "esm")
for (const file of ["worker.js", "const.js", "errors.js"]) {
  await copyFile(join(classDir, file), join(dest, "class", file))
}

const single = join(modules, "@ffmpeg", "core", "dist", "esm")
await copyFile(join(single, "ffmpeg-core.js"), join(dest, "st", "ffmpeg-core.js"))
await copyFile(join(single, "ffmpeg-core.wasm"), join(dest, "st", "ffmpeg-core.wasm"))

const classesPath = join(classDir, "classes.js")
const classes = await readFile(classesPath, "utf8")
if (!classes.includes("FIGSOM_WORKER_PATCH")) {
  const patched = classes.replace(
    /this\.#worker = classWorkerURL \?[\s\S]*?new Worker\(new URL\("\.\/worker\.js", import\.meta\.url\), \{\s*type: "module",\s*\}\);/,
    `// FIGSOM_WORKER_PATCH: a dynamic new URL() makes Turbopack fail the build.
            this.#worker = new Worker(classWorkerURL, {
                type: "module",
            });`,
  )
  if (patched === classes) {
    throw new Error("Não consegui ajustar o worker do ffmpeg.wasm para o Turbopack.")
  }
  await writeFile(classesPath, patched)
}

console.log("ffmpeg.wasm de uma thread copiado para public/ffmpeg")
