import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { join } from "node:path"
import {
  CATEGORIAS,
  REPO_DIR,
  alvoSegundos,
  categoriaPorAssunto,
  montarConcat,
  prepararSeo,
  tituloSeo,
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

test("o nome perde o 🔊 do começo e a palavra cortada no fim", () => {
  assert.equal(tituloSeo("🔊 Eles estão deixando a gente sonhar"), "Eles estão deixando a gente sonhar")
  assert.equal(
    tituloSeo("🔊 Um genjutsu desse nível não funciona em mim. você não tem ódio suficiente. voc", [
      "um genjutsu desse nível não funciona em mim. você não tem ódio suficiente. você",
    ]),
    "Um genjutsu desse nível não funciona em mim. você não tem ódio suficiente.",
  )
  // A etiqueta continua com espaço depois do título: o corte caiu entre palavras, nada sai.
  assert.equal(tituloSeo("🔊 Vai admite", ["vai admite ainda"]), "Vai admite")
})

test("nome genérico ou curto cai para a etiqueta, ou fica sem nome", () => {
  assert.equal(tituloSeo("🔊 Figurinha", ["Gemidão do zap"]), "Gemidão do zap")
  assert.equal(tituloSeo("🔊 Figurinha", []), null)
  assert.equal(tituloSeo("🔊 Oh", ["oh"]), null)
  assert.equal(tituloSeo(null, undefined), null)
})

test("nome longo é cortado em 80 caracteres sem partir palavra", () => {
  const titulo = tituloSeo(`🔊 ${"palavra ".repeat(20)}`)
  assert.ok(Array.from(titulo).length <= 80)
  assert.ok(titulo.endsWith("palavra"))
})

test("a categoria sai do assunto, das etiquetas antes do título", () => {
  assert.equal(categoriaPorAssunto("Um genjutsu desse nível", ["Itachi Uchiha", "Naruto"]), "desenhos")
  assert.equal(categoriaPorAssunto("Gol do Mengão", ["futebol"]), "futebol")
  assert.equal(categoriaPorAssunto("Bom dia, grupo!", []), "bom-dia")
  assert.equal(categoriaPorAssunto("Olha o gato", ["cachorro"]), "animais")
  assert.equal(categoriaPorAssunto("Que susto", ["meme"]), "memes")
  // "gol" não casa dentro de "golpe".
  assert.equal(categoriaPorAssunto("Foi golpe", []), "outros")
  assert.equal(categoriaPorAssunto("Foi golpe", [], "memes"), "memes")
})

test("prepararSeo guarda o título original e pode rodar de novo", () => {
  const item = { id: "1", title: "🔊 Figurinha", tags: ["Gemidão do zap", "meme"] }
  prepararSeo(item)
  prepararSeo(item)
  assert.equal(item.tituloOriginal, "🔊 Figurinha")
  assert.equal(item.title, "Gemidão do zap")
  assert.equal(item.category, "memes")
})
