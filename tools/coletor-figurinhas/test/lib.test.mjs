import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { join } from "node:path"
import {
  CATEGORIAS,
  REPO_DIR,
  alvoSegundos,
  montarConcat,
  parseWebpmuxInfo,
} from "../lib.mjs"

const INFO = `
Canvas size: 512 x 597
Features present: animation transparency
No.: width height alpha x_offset y_offset duration   dispose blend image_size  compression
  1:   512   597   yes        0        0       80       none    no      14414       lossy
  2:   464   434   yes       22       62      100       none   yes      15584       lossy
`

test("webpmux info lista canvas e duração de cada quadro", () => {
  const info = parseWebpmuxInfo(INFO)
  assert.equal(info.width, 512)
  assert.equal(info.height, 597)
  assert.equal(info.frames.length, 2)
  assert.equal(info.frames[0].durationMs, 80)
  assert.equal(info.frames[1].durationMs, 100)
})

test("webpmux de uma imagem parada vira um quadro", () => {
  const info = parseWebpmuxInfo("Canvas size: 512 x 597\nFeatures present: transparency\n")
  assert.equal(info.frames.length, 1)
  assert.equal(info.frames[0].durationMs, 100)
  assert.equal(info.frames[0].width, 512)
})

test("concat repete a animação até a duração do áudio", () => {
  const text = montarConcat(
    [
      { path: "/tmp/a.png", durationMs: 80 },
      { path: "/tmp/b.png", durationMs: 80 },
    ],
    0.2,
  )
  assert.match(text, /^ffconcat version 1\.0/)
  assert.equal(text.match(/duration /g).length, 3)
  assert.match(text, /duration 0\.040/)
})

test("a duração do MP4 fica entre 0,4 s e 8 s", () => {
  assert.equal(alvoSegundos(0.1), 0.4)
  assert.equal(alvoSegundos(3.2), 3.2)
  assert.equal(alvoSegundos(12), 8)
})

test("as categorias do coletor são as da galeria", () => {
  const source = readFileSync(join(REPO_DIR, "lib", "categories.ts"), "utf8")
  for (const slug of CATEGORIAS) {
    assert.match(source, new RegExp(`slug: "${slug}"`))
  }
  assert.equal(CATEGORIAS.length, 10)
})
