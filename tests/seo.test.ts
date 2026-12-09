import assert from "node:assert/strict"
import test from "node:test"
import { isValidTitle, sanitizeTitle } from "../lib/sanitize"
import { isIndexableSticker, jsonLdScript, stickerDescription, stickerJsonLd } from "../lib/seo"
import type { Sticker } from "../lib/types"

test("nome da figurinha: obrigatório, com pelo menos 3 letras depois de limpo", () => {
  assert.equal(isValidTitle(sanitizeTitle("")), false)
  assert.equal(isValidTitle(sanitizeTitle("   ")), false)
  assert.equal(isValidTitle(sanitizeTitle("ok")), false)
  assert.equal(isValidTitle(sanitizeTitle("<<>>")), false)
  assert.equal(isValidTitle(sanitizeTitle(" Gol ")), true)
  assert.equal(isValidTitle(sanitizeTitle("😂😂😂")), true)
  assert.equal(sanitizeTitle("a".repeat(200))?.length, 80)
})

test("só figurinha com nome vai para o índice do Google", () => {
  assert.equal(isIndexableSticker({ title: null }), false)
  assert.equal(isIndexableSticker({ title: "  " }), false)
  assert.equal(isIndexableSticker({ title: "Risada da tia" }), true)
})

test("descrição da figurinha leva o nome e o tema", () => {
  assert.match(stickerDescription({ title: "Gol do Brasil", category: "futebol" }), /“Gol do Brasil” de futebol para WhatsApp/)
  assert.doesNotMatch(stickerDescription({ title: "Qualquer", category: "outros" }), / de outros/)
  assert.match(stickerDescription({ title: null, category: null }), /^Figurinha com som/)
})

test("JSON-LD da figurinha: VideoObject sem fechar a tag script", () => {
  const sticker: Sticker = {
    id: "abc12345",
    title: "</script><b>oi",
    thumbnailUrl: "https://pub-x.r2.dev/a.jpg",
    videoUrl: "https://pub-x.r2.dev/a.mp4",
    whatsappUrl: "https://pub-x.r2.dev/a.mp4",
    duration: 4.4,
    createdAt: "2026-12-01T00:00:00.000Z",
    category: "memes",
    isPrivate: false,
  }
  const data = stickerJsonLd(sticker, "https://exemplo.com/feed/abc12345")
  assert.equal(data["@type"], "VideoObject")
  assert.equal(data.duration, "PT4S")
  assert.equal(data.genre, "Memes")
  const script = jsonLdScript(data)
  assert.equal(script.includes("<"), false)
  assert.deepEqual(JSON.parse(script), data)
})
