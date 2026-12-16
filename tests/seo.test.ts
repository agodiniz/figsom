import assert from "node:assert/strict"
import test from "node:test"
import { isValidTitle, sanitizeTitle } from "../lib/sanitize"
import { escapeXml, jsonLdScript, stickerDescription, stickerJsonLd, stickerName } from "../lib/seo"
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

test("figurinha sem nome ganha um nome próprio, com o tema e o começo do id", () => {
  assert.equal(stickerName({ id: "abc12345-x", title: " Risada da tia ", category: "memes" }), "Risada da tia")
  assert.equal(stickerName({ id: "abc12345-x", title: null, category: "memes" }), "Memes #abc12345")
  assert.equal(stickerName({ id: "def67890-x", title: "  ", category: "outros" }), "Figurinha #def67890")
})

test("descrição da figurinha leva o nome e o tema", () => {
  const id = "abc12345"
  assert.match(stickerDescription({ id, title: "Gol do Brasil", category: "futebol" }), /“Gol do Brasil” de futebol para WhatsApp/)
  assert.doesNotMatch(stickerDescription({ id, title: "Qualquer", category: "outros" }), / de outros/)
  assert.match(stickerDescription({ id, title: null, category: null }), /“Figurinha #abc12345”/)
})

test("textos do sitemap saem escapados para XML", () => {
  assert.equal(escapeXml(`Tom & Jerry "<3"`), "Tom &amp; Jerry &quot;&lt;3&quot;")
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
