import assert from "node:assert/strict"
import test from "node:test"
import { displayName } from "../lib/comments.ts"
import {
  handleProblem,
  joinedLabel,
  jpegSize,
  normalizeHandle,
  normalizeWebsite,
  parseCreator,
  parseProfileFields,
  profileImageProblem,
  profilePath,
  websiteLabel,
} from "../lib/profiles.ts"

test("handles are trimmed, lowercased and lose the leading @", () => {
  assert.equal(normalizeHandle("  @Tiago.Diniz "), "tiago.diniz")
  assert.equal(normalizeHandle("@@ana_"), "ana_")
  assert.equal(normalizeHandle(""), null)
  assert.equal(normalizeHandle(42), null)
})

test("handle rules match the database check", () => {
  assert.equal(handleProblem("ana"), null)
  assert.equal(handleProblem("tiago.diniz_10"), null)
  assert.equal(handleProblem("ab"), "length")
  assert.equal(handleProblem("a".repeat(21)), "length")
  assert.equal(handleProblem(null), "length")
  assert.equal(handleProblem(".ana"), "chars")
  assert.equal(handleProblem("ana."), "chars")
  assert.equal(handleProblem("joão"), "chars")
  assert.equal(handleProblem("ana-maria"), "chars")
  assert.equal(handleProblem("x' or 1=1"), "chars")
})

test("reserved and offensive handles are refused", () => {
  assert.equal(handleProblem("admin"), "reserved")
  assert.equal(handleProblem("fig.som"), "reserved")
  assert.equal(handleProblem("suporte_"), "reserved")
  assert.equal(handleProblem("porra"), "words")
  assert.equal(handleProblem("vai.se.foder"), "words")
  assert.equal(handleProblem("p0rr4_123"), "words")
  assert.equal(handleProblem("piranha_do_mar"), null)
})

test("creator comes only with a valid handle and prefers the profile name", () => {
  assert.deepEqual(
    parseCreator({ handle: "ana", name: "Ana Maria Souza", following: true, mine: false, avatarUrl: "https://pub-x.r2.dev/a.jpg" }, displayName),
    { handle: "ana", name: "Ana S.", avatarUrl: "https://pub-x.r2.dev/a.jpg", following: true, mine: false },
  )
  assert.deepEqual(parseCreator('{"handle":"bia_","name":null,"displayName":"Bia ⚡"}', displayName), {
    handle: "bia_",
    name: "Bia ⚡",
    avatarUrl: null,
    following: false,
    mine: false,
  })
  assert.equal(parseCreator({ handle: "ana", avatarUrl: "javascript:alert(1)" }, displayName)?.avatarUrl, null)
  assert.equal(parseCreator(null, displayName), null)
  assert.equal(parseCreator({ handle: "<script>" }, displayName), null)
  assert.equal(profilePath("ana.b"), "/perfil/ana.b")
})

test("website accepts a bare domain and refuses what is not a web address", () => {
  assert.equal(normalizeWebsite("figurinhascomaudio.app"), "https://figurinhascomaudio.app")
  assert.equal(normalizeWebsite(" https://www.exemplo.com.br/loja/ "), "https://www.exemplo.com.br/loja")
  assert.equal(normalizeWebsite(""), null)
  assert.equal(normalizeWebsite("javascript:alert(1)"), undefined)
  assert.equal(normalizeWebsite("https://user:senha@exemplo.com"), undefined)
  assert.equal(normalizeWebsite("localhost:3000"), undefined)
  assert.equal(normalizeWebsite("não é site"), undefined)
  assert.equal(websiteLabel("https://www.exemplo.com.br/loja"), "exemplo.com.br/loja")
})

test("profile fields are cleaned and refuse bad words and links outside the site field", () => {
  const ok = parseProfileFields({
    displayName: "  Tiago   Diniz → figurinhas ",
    bio: "Designer, dev ou PM.\n\n\n\nMas bebo muito café.",
    location: "São Paulo",
    website: "figurinhascomaudio.app",
  })
  assert.ok("fields" in ok)
  if ("fields" in ok) {
    assert.equal(ok.fields.displayName, "Tiago Diniz → figurinhas")
    assert.equal(ok.fields.bio, "Designer, dev ou PM.\n\nMas bebo muito café.")
    assert.equal(ok.fields.website, "https://figurinhascomaudio.app")
  }
  assert.deepEqual(parseProfileFields({}), { fields: { displayName: null, bio: null, location: null, website: null } })
  const bio = parseProfileFields({ bio: "a".repeat(400) })
  assert.ok("fields" in bio && bio.fields.bio?.length === 160)
  assert.deepEqual(parseProfileFields({ bio: "segue lá: wa.me/5511999999999" }), {
    problem: { field: "bio", message: "A bio não pode ter link. Use o campo Site." },
  })
  assert.ok("problem" in parseProfileFields({ displayName: "porra" }))
  assert.ok("problem" in parseProfileFields({ website: "ftp://exemplo.com" }))
})

/** JPEG mínimo: SOI, um SOF0 com o tamanho e EOI. */
function fakeJpeg(width: number, height: number, padding = 0) {
  const sof = [0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, ...sof, ...new Array(padding).fill(0), 0xff, 0xd9])
}

test("profile images must be whole JPEGs of the exact size", () => {
  assert.deepEqual(jpegSize(fakeJpeg(400, 400)), { width: 400, height: 400 })
  assert.equal(profileImageProblem("avatar", fakeJpeg(400, 400)), null)
  assert.equal(profileImageProblem("banner", fakeJpeg(1500, 500)), null)
  assert.equal(profileImageProblem("avatar", fakeJpeg(1500, 500)), "A imagem veio no tamanho errado. Tenta de novo.")
  assert.equal(profileImageProblem("avatar", new TextEncoder().encode("<svg onload=alert(1)>")), "A imagem precisa ser um JPEG.")
  const cut = fakeJpeg(400, 400).slice(0, -2)
  assert.equal(jpegSize(cut), null)
  assert.equal(profileImageProblem("avatar", fakeJpeg(400, 400, 400_000)), "A imagem ficou pesada demais. Tenta outra.")
})

test("joined date reads like X", () => {
  assert.equal(joinedLabel("2015-03-10T12:00:00Z"), "Entrou em março de 2015")
  assert.equal(joinedLabel("lixo"), null)
})

test("figurinha do coletor vira o perfil da casa, que ninguém consegue pegar como apelido", async () => {
  const { parseCreator, HOUSE_HANDLE, handleProblem, normalizeHandle } = await import("../lib/profiles")
  const short = (name: string | null) => name ?? "Alguém"
  const house = parseCreator({ house: true }, short)
  assert.equal(house?.handle, HOUSE_HANDLE)
  assert.equal(house?.house, true)
  assert.equal(house?.mine, false)
  assert.equal(handleProblem(normalizeHandle(HOUSE_HANDLE)), "length")
  assert.equal(handleProblem("figurinhascomaudio"), "reserved")
  assert.equal(handleProblem("figurinhas.com_audio"), "reserved")
  assert.equal(handleProblem("explorar"), "reserved")
})

test("hashtags: só [a-z0-9_], categorias viram tag sem hífen e a busca acha pelo nome", async () => {
  const { normalizeTag, tagCategory, categoryTag, matchingCategoryTags, tagPath } = await import("../lib/tags")
  assert.equal(normalizeTag("#Bom Dia!"), "bomdia")
  assert.equal(normalizeTag("##Açaí'; DROP"), "acaidrop")
  assert.equal(normalizeTag("#"), null)
  assert.equal(normalizeTag("a"), null)
  assert.equal(categoryTag("filmes-series"), "filmesseries")
  assert.equal(tagCategory("bomdia"), "bom-dia")
  assert.equal(tagCategory("qualquer"), null)
  assert.deepEqual(
    matchingCategoryTags("bom").map((item) => item.tag),
    ["bomdia"],
  )
  assert.ok(matchingCategoryTags("Música").some((item) => item.category === "musica"))
  assert.equal(tagPath("memes"), "/explorar?tag=memes")
})
