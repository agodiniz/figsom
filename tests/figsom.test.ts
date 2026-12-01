import assert from "node:assert/strict"
import test from "node:test"
import { computeCrop } from "../lib/crop.ts"
import { sniffCodecBytes, exportPlan } from "../lib/export-plan.ts"
import { readMp4Info } from "../lib/mp4.ts"
import { buildPixPayload, crc16 } from "../lib/pix.ts"
import { isPublicBlobUrl } from "../lib/media-url.ts"
import { clientKey, rateLimit, resetRateLimits } from "../lib/rate-limit.ts"
import { validateSourceFile } from "../lib/source-file.ts"
import { needsSeparateWhatsappFile, whatsappClipSeconds } from "../lib/sticker-versions.ts"
import { validateSticker } from "../lib/validate-sticker.ts"
import { whatsappVideoFlags } from "../lib/whatsapp-encode.ts"
import { SOUND_STICKER_NOTE, SOUND_STICKER_STEPS, whatsappFallbackText, whatsappFile } from "../lib/whatsapp-share.ts"

test("crc16 matches the CCITT-FALSE vector", () => {
  assert.equal(crc16("123456789"), "29B1")
})

test("pix payload is a static BR Code and omits the amount when it is open", () => {
  const open = buildPixPayload({ key: "figsom@example.com", name: "FigSom", city: "São Paulo" })
  assert.equal(open.slice(-4), crc16(open.slice(0, -4)))
  assert.ok(open.includes("br.gov.bcb.pix"))
  assert.ok(open.includes("FIGSOM"))
  assert.ok(open.includes("SAO PAULO"))
  assert.equal(open.includes("5404"), false)

  const priced = buildPixPayload({ key: "figsom@example.com", amount: 5 })
  assert.ok(priced.includes("54045.00"))
  assert.equal(priced.slice(-4), crc16(priced.slice(0, -4)))
})

test("whatsapp encode flags stay baseline, yuv420p, aac and faststart", () => {
  const flags = whatsappVideoFlags("baseline")
  assert.ok(flags.includes("baseline"))
  assert.ok(flags.includes("yuv420p"))
  assert.ok(flags.includes("aac"))
  assert.ok(flags.includes("+faststart"))
  assert.equal(flags[flags.indexOf("-bf") + 1], "0")
  assert.equal(whatsappVideoFlags("main").includes("-bf"), false)
})

test("export plan uses capture on iOS, HEVC and large frames", () => {
  assert.equal(exportPlan({ ios: true, codec: "avc", width: 640, height: 360 }), "capture")
  assert.equal(exportPlan({ ios: false, codec: "hevc", width: 640, height: 360 }), "capture")
  assert.equal(exportPlan({ ios: false, codec: "avc", width: 1920, height: 1080 }), "capture")
  assert.equal(exportPlan({ ios: false, codec: "avc", width: 640, height: 360 }), "ffmpeg")
  assert.equal(sniffCodecBytes(new TextEncoder().encode("xxhvc1yy")), "hevc")
  assert.equal(sniffCodecBytes(new TextEncoder().encode("xxavc1yy")), "avc")
})

test("selections longer than 5s need a separate WhatsApp file", () => {
  assert.equal(needsSeparateWhatsappFile(5), false)
  assert.equal(needsSeparateWhatsappFile(5.01), true)
  assert.equal(whatsappClipSeconds(8), 5)
  assert.equal(whatsappClipSeconds(3.2), 3.2)
})

test("crop stays on even pixels", () => {
  const wide = computeCrop(1920, 1080, 1, 960, 540)
  assert.equal(wide.size % 2, 0)
  assert.equal(wide.x % 2, 0)
  assert.equal(wide.y % 2, 0)
  const odd = computeCrop(100, 80, 1, 51, 41)
  assert.equal(odd.x % 2, 0)
  assert.equal(odd.y % 2, 0)
  assert.equal(odd.size % 2, 0)
})

test("source files from an iPhone camera are accepted", () => {
  assert.equal(validateSourceFile({ name: "", type: "video/quicktime", size: 1200 }), null)
  assert.equal(validateSourceFile({ name: "clip.mov", type: "", size: 1200 }), null)
  assert.match(validateSourceFile({ name: "clip.mov", type: "video/quicktime", size: 0 }) ?? "", /Fotos/)
  assert.equal(validateSourceFile({ name: "notes.txt", type: "text/plain", size: 20 }), "Usa um vídeo MP4, MOV ou WebM.")
})

test("mp4 duration and square size are validated, including the 5s WhatsApp cap", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff])
  const short = sampleMp4(2.5)
  const info = readMp4Info(short)
  assert.equal(info.duration, 2.5)
  assert.equal(info.width, 512)
  assert.equal(info.height, 512)
  assert.equal(validateSticker(short, jpeg).ok, true)

  const six = sampleMp4(6)
  assert.equal(validateSticker(six, jpeg).ok, true)
  const clipped = validateSticker(six, jpeg, { maxDuration: 5 })
  assert.equal(clipped.ok, false)
  if (!clipped.ok) assert.match(clipped.error, /5 segundos/)
})

test("rate limit blocks the next call inside the window", () => {
  resetRateLimits()
  assert.equal(rateLimit("publish-test", 1, 60_000).ok, true)
  assert.equal(rateLimit("publish-test", 1, 60_000).ok, false)
})

test("rate limit key trusts the platform IP, not a spoofed first hop", () => {
  const spoofed = new Request("https://figsom.local/api/stickers", {
    headers: { "x-forwarded-for": "1.2.3.4, 203.0.113.8", "x-real-ip": "198.51.100.10" },
  })
  const direct = new Request("https://figsom.local/api/stickers", {
    headers: { "x-real-ip": "198.51.100.10" },
  })
  assert.equal(clientKey(spoofed, "publish"), clientKey(direct, "publish"))

  const firstHop = new Request("https://figsom.local/api/stickers", {
    headers: { "x-forwarded-for": "1.2.3.4, 203.0.113.8" },
  })
  const lastHop = new Request("https://figsom.local/api/stickers", {
    headers: { "x-forwarded-for": "203.0.113.8" },
  })
  assert.equal(clientKey(firstHop, "publish"), clientKey(lastHop, "publish"))
  assert.notEqual(clientKey(firstHop, "publish"), clientKey(direct, "publish"))
})

test("whatsapp share file is an mp4 named figurinha-com-audio.mp4 and the fallback text stays short", () => {
  const file = whatsappFile(new Blob(["x"], { type: "video/mp4" }))
  assert.equal(file.name, "figurinha-com-audio.mp4")
  assert.equal(file.type, "video/mp4")
  const plain = whatsappFallbackText(null)
  assert.match(plain, /Figurinhas com áudio/)
  assert.equal(plain.includes("http"), false)
  const linked = whatsappFallbackText("https://figsom.example/#figurinha-1")
  assert.ok(linked.startsWith(plain))
  assert.ok(linked.endsWith("https://figsom.example/#figurinha-1"))
  assert.equal(SOUND_STICKER_STEPS.length, 5)
  assert.match(SOUND_STICKER_STEPS[3], /botão de som/)
  assert.match(SOUND_STICKER_NOTE, /aos poucos/)
})

test("media proxy only accepts a public Vercel Blob host", () => {
  assert.ok(isPublicBlobUrl("https://store.public.blob.vercel-storage.com/stickers/a.mp4"))
  assert.equal(isPublicBlobUrl("http://store.public.blob.vercel-storage.com/a.mp4"), null)
  assert.equal(isPublicBlobUrl("https://store.public.blob.vercel-storage.com.evil.test/a.mp4"), null)
  assert.equal(isPublicBlobUrl("https://user:pass@store.public.blob.vercel-storage.com/a.mp4"), null)
})

function sampleMp4(seconds: number) {
  const ftyp = box("ftyp", new Uint8Array([0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]))
  const mvhd = new Uint8Array(100)
  new DataView(mvhd.buffer).setUint32(12, 1000)
  new DataView(mvhd.buffer).setUint32(16, Math.round(seconds * 1000))
  const video = track(512)
  const audio = track(8)
  const moov = box(
    "moov",
    concat([box("mvhd", mvhd), box("trak", box("tkhd", audio)), box("trak", box("tkhd", video))]),
  )
  return concat([ftyp, moov])
}

function track(size: number) {
  const payload = new Uint8Array(92)
  const view = new DataView(payload.buffer)
  view.setUint32(76, size * 65536)
  view.setUint32(80, size * 65536)
  return payload
}

function box(type: string, payload: Uint8Array) {
  const out = new Uint8Array(8 + payload.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, out.length)
  out[4] = type.charCodeAt(0)
  out[5] = type.charCodeAt(1)
  out[6] = type.charCodeAt(2)
  out[7] = type.charCodeAt(3)
  out.set(payload, 8)
  return out
}

function concat(parts: Uint8Array[]) {
  const size = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

test("bot link opens wa.me with the sticker code only when the number is valid", async () => {
  const { normalizeBotNumber, soundStickerChatHref, stickerRequestText } = await import("../lib/whatsapp-bot.ts")
  const id = "3f2b8c1e-9a4d-4e2f-8b7c-1d2e3f4a5b6c"
  assert.equal(normalizeBotNumber("+55 (11) 91234-5678"), "5511912345678")
  assert.equal(normalizeBotNumber("1234"), null)
  assert.equal(normalizeBotNumber(undefined), null)
  assert.equal(soundStickerChatHref(id, null), null)
  const href = soundStickerChatHref(id, "5511912345678")
  assert.ok(href?.startsWith("https://wa.me/5511912345678?text="))
  assert.equal(new URL(href!).searchParams.get("text"), stickerRequestText(id))
  assert.ok(stickerRequestText(id).includes(`FIG-${id}`))
})

test("video links from TikTok, Instagram and YouTube open the bot chat", async () => {
  const { isValidStartTime, linkStickerChatHref, parseVideoLink } = await import("../lib/whatsapp-bot.ts")
  assert.equal(parseVideoLink("https://vm.tiktok.com/ZMabc123/")?.platform, "tiktok")
  assert.equal(parseVideoLink("instagram.com/reel/C1a2b3/")?.url, "https://instagram.com/reel/C1a2b3/")
  assert.equal(parseVideoLink("https://youtu.be/dQw4w9WgXcQ")?.platform, "youtube")
  assert.equal(parseVideoLink("https://exemplo.com/video.mp4"), null)
  assert.equal(parseVideoLink("https://tiktok.com.golpe.net/x"), null)
  assert.equal(isValidStartTime(""), true)
  assert.equal(isValidStartTime("0:42"), true)
  assert.equal(isValidStartTime("abc"), false)
  const href = linkStickerChatHref("https://youtu.be/dQw4w9WgXcQ", "0:42", "5588999999999")
  assert.ok(href?.startsWith("https://wa.me/5588999999999?text="))
  assert.ok(decodeURIComponent(href!.split("text=")[1]).endsWith("0:42 https://youtu.be/dQw4w9WgXcQ"))
  assert.equal(linkStickerChatHref("https://youtu.be/dQw4w9WgXcQ", "", null), null)
})

test("search ignores accents, case and extra spaces, and escapes LIKE wildcards", async () => {
  const { normalizeSearch, likePattern, isCategory, categoryLabel, SQL_ACCENTS_FROM, SQL_ACCENTS_TO } =
    await import("../lib/categories.ts")
  assert.equal(normalizeSearch("  Risada   da TIA  "), "risada da tia")
  assert.equal(normalizeSearch("Ação Câmera"), "acao camera")
  assert.equal(normalizeSearch("   "), null)
  assert.equal(normalizeSearch(42), null)
  assert.equal(normalizeSearch("a".repeat(200))?.length, 60)
  assert.equal(likePattern("100%_ok"), "%100\\%\\_ok%")
  assert.equal(isCategory("memes"), true)
  assert.equal(isCategory("drop table"), false)
  assert.equal(categoryLabel("bom-dia"), "Bom dia")
  assert.equal(SQL_ACCENTS_FROM.length, SQL_ACCENTS_TO.length)
})

test("the SQL constraint lists the same categories as the app", async () => {
  const { CATEGORIES } = await import("../lib/categories.ts")
  const { readFileSync } = await import("node:fs")
  const sql = readFileSync(new URL("../sql/002_categories.sql", import.meta.url), "utf8")
  const inSql = [...sql.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]).filter((s) => s !== "stickers_category_check")
  assert.deepEqual(inSql.sort(), CATEGORIES.map((c) => c.slug).sort())
})

test("pack link opens the bot with a PACOTE- code the bot understands", async () => {
  const { packChatHref, packRequestText, PACK_CODE_PREFIX } = await import("../lib/whatsapp-bot.ts")
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e"
  assert.equal(PACK_CODE_PREFIX, "PACOTE-")
  assert.ok(packRequestText(id, "Memes").endsWith(`PACOTE-${id}`))
  assert.equal(packChatHref(id, "Memes", null), null)
  const href = packChatHref(id, "Memes", "5511912345678")
  assert.ok(href?.startsWith("https://wa.me/5511912345678?text="))
  assert.ok(decodeURIComponent(href!.split("text=")[1]).includes(`PACOTE-${id}`))
})

test("pack names are cleaned and capped, return paths stay on the site", async () => {
  const { isUuid, MAX_PACK_NAME, sanitizePackName } = await import("../lib/pack-rules.ts")
  const { safeReturnPath } = await import("../lib/return-path.ts")
  assert.equal(sanitizePackName("  Bom   dia <b>\n"), "Bom dia b")
  assert.equal(sanitizePackName("   "), null)
  assert.equal(sanitizePackName(42), null)
  assert.equal(Array.from(sanitizePackName("x".repeat(100))!).length, MAX_PACK_NAME)
  assert.equal(isUuid("0f8fad5b-d9cb-469f-a165-70867728950e"), true)
  assert.equal(isUuid("../etc"), false)
  assert.equal(safeReturnPath("/pacotes"), "/pacotes")
  assert.equal(safeReturnPath("//evil.com"), null)
  assert.equal(safeReturnPath("https://evil.com"), null)
  assert.equal(safeReturnPath("/\\evil.com"), null)
})

test("sign-up asks for full name, a Brazilian mobile and an age of at least 13", async () => {
  const { formatPhone, normalizeAge, normalizeFullName, normalizePhone, signUpProblem } = await import("../lib/signup-rules.ts")
  assert.equal(normalizeFullName("  Maria   da Silva "), "Maria da Silva")
  assert.equal(normalizeFullName("Maria"), null)
  assert.equal(normalizeFullName("Ana Lú"), "Ana Lú")
  assert.equal(normalizeFullName("João D'Ávila-Souza"), "João D'Ávila-Souza")
  assert.equal(normalizeFullName("Maria <script>"), null)
  assert.equal(formatPhone("11912345678"), "(11) 91234-5678")
  assert.equal(formatPhone("1191"), "(11) 91")
  assert.equal(formatPhone("+55 (11) 91234-5678"), "(11) 91234-5678")
  assert.equal(normalizePhone("(11) 91234-5678"), "5511912345678")
  assert.equal(normalizePhone("(11) 1234-5678"), null)
  assert.equal(normalizePhone("(01) 91234-5678"), null)
  assert.equal(normalizeAge("13"), 13)
  assert.equal(normalizeAge(12), null)
  assert.equal(normalizeAge("14.5"), null)
  const ok = { name: "Maria Silva", email: "maria@gmail.com", phone: "(11) 91234-5678", age: "20", password: "Senha-forte1" }
  assert.equal(signUpProblem(ok), null)
  assert.equal(signUpProblem({ ...ok, age: "12" }), "age")
  assert.equal(signUpProblem({ ...ok, password: "senhafraca" }), "password")
})

test("password strength uses the five-point scale and lists what is missing", async () => {
  const { passwordStrength } = await import("../lib/signup-rules.ts")
  assert.equal(passwordStrength("").score, 0)
  assert.equal(passwordStrength("abcdefgh").label, "Fraca")
  assert.equal(passwordStrength("abcdefgh").acceptable, false)
  assert.equal(passwordStrength("abcdefg1").acceptable, true)
  assert.equal(passwordStrength("Abc1!").acceptable, false)
  const strong = passwordStrength("Ábcdefg1!")
  assert.equal(strong.score, 5)
  assert.equal(strong.label, "Muito forte")
  assert.deepEqual(passwordStrength("abcdefgh").checks.filter((check) => !check.ok).map((check) => check.id), ["upper", "number", "symbol"])
})

test("email field completes common providers after the @", async () => {
  const { emailCompletion, emailSuggestions } = await import("../lib/signup-rules.ts")
  assert.deepEqual(emailSuggestions("maria"), ["maria@gmail.com", "maria@hotmail.com", "maria@outlook.com", "maria@icloud.com"])
  assert.deepEqual(emailSuggestions("maria@ya"), ["maria@yahoo.com.br", "maria@yahoo.com"])
  assert.equal(emailCompletion("maria@g"), "mail.com")
  assert.equal(emailCompletion("maria"), "")
  assert.equal(emailCompletion("maria@gmail.com"), "")
  assert.deepEqual(emailSuggestions("maria@empresa.com"), [])
  assert.deepEqual(emailSuggestions("@gmail"), [])
})

test("parseRange lê intervalos de bytes para o Safari tocar vídeo", async () => {
  const { parseRange } = await import("../lib/http-range")
  assert.deepEqual(parseRange("bytes=0-1", 100), [0, 1])
  assert.deepEqual(parseRange("bytes=10-", 100), [10, 99])
  assert.deepEqual(parseRange("bytes=-10", 100), [90, 99])
  assert.deepEqual(parseRange("bytes=50-500", 100), [50, 99])
  assert.equal(parseRange("bytes=100-", 100), null)
  assert.equal(parseRange("bytes=5-2", 100), null)
  assert.equal(parseRange("bytes=0-1,5-6", 100), null)
  assert.equal(parseRange("items=0-1", 100), null)
})

test("cursor da galeria volta igual e recusa lixo", async () => {
  const { encodeCursor, decodeCursor } = await import("../lib/stickers")
  const cursor = encodeCursor("2026-12-01 10:52:35.123456+00", "abc")
  assert.deepEqual(decodeCursor(cursor), { at: "2026-12-01 10:52:35.123456+00", id: "abc" })
  assert.equal(decodeCursor("lixo"), null)
  assert.equal(decodeCursor(null), null)
  assert.equal(decodeCursor(Buffer.from(JSON.stringify(["ontem", "x"])).toString("base64url")), null)
})
