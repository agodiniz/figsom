import assert from "node:assert/strict"
import test from "node:test"
import { computeCrop } from "../lib/crop.ts"
import { sniffCodecBytes, exportPlan } from "../lib/export-plan.ts"
import { readMp4Info } from "../lib/mp4.ts"
import { isPublicMediaUrl, mediaSrc } from "../lib/media-url.ts"
import { clientKey, rateLimit, resetRateLimits } from "../lib/rate-limit.ts"
import { validateSourceFile } from "../lib/source-file.ts"
import { atempoChain, formatSpeed, maxSelectionSeconds, outputSeconds } from "../lib/speed.ts"
import { needsSeparateWhatsappFile, whatsappClipSeconds } from "../lib/sticker-versions.ts"
import { validateSticker } from "../lib/validate-sticker.ts"
import { whatsappVideoFlags } from "../lib/whatsapp-encode.ts"
import { SOUND_STICKER_NOTE, SOUND_STICKER_STEPS, whatsappFallbackText, whatsappFile } from "../lib/whatsapp-share.ts"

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

test("selections past 4.9s need a separate WhatsApp file", () => {
  assert.equal(needsSeparateWhatsappFile(4.9), false)
  assert.equal(needsSeparateWhatsappFile(5), true)
  assert.equal(whatsappClipSeconds(8), 4.9)
  assert.equal(whatsappClipSeconds(3.2), 3.2)
})

test("speed lets the selection grow but keeps the sticker within WhatsApp's 5s", () => {
  assert.equal(maxSelectionSeconds(1, 30), 5)
  assert.equal(maxSelectionSeconds(2, 30), 10)
  assert.equal(maxSelectionSeconds(3, 6), 6)
  assert.ok(outputSeconds(maxSelectionSeconds(3, 30), 3) <= 5 + 1e-9)
  // Um trecho de 5s ainda leva um arquivo separado de 4,9s para o WhatsApp.
  assert.equal(needsSeparateWhatsappFile(outputSeconds(10, 2)), true)
  assert.equal(needsSeparateWhatsappFile(outputSeconds(9.8, 2)), false)
  assert.equal(formatSpeed(1.25), "1,25x")
})

test("atempo chain never asks a single filter for more than 2x", () => {
  assert.equal(atempoChain(1.5), "atempo=1.5")
  assert.equal(atempoChain(2), "atempo=2")
  assert.equal(atempoChain(3), "atempo=2,atempo=1.5")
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

test("R2 covers go through /m on the site, videos and anything else stay as they are", () => {
  assert.equal(mediaSrc("https://pub-0123456789abcdef0123456789abcdef.r2.dev/stickers/a.jpg"), "/m/stickers/a.jpg")
  assert.equal(mediaSrc("https://pub-0123456789abcdef0123456789abcdef.r2.dev/stickers/a.mp4"), "https://pub-0123456789abcdef0123456789abcdef.r2.dev/stickers/a.mp4")
  assert.equal(mediaSrc("http://pub-0123456789abcdef0123456789abcdef.r2.dev/stickers/a.mp4"), "http://pub-0123456789abcdef0123456789abcdef.r2.dev/stickers/a.mp4")
  assert.equal(mediaSrc("https://store.public.blob.vercel-storage.com/stickers/a.mp4"), "https://store.public.blob.vercel-storage.com/stickers/a.mp4")
  assert.equal(mediaSrc("https://pub-0123456789abcdef0123456789abcdef.r2.dev.evil.test/a.mp4"), "https://pub-0123456789abcdef0123456789abcdef.r2.dev.evil.test/a.mp4")
  assert.equal(mediaSrc("nao é url"), "nao é url")
})

test("media proxy only accepts a public Vercel Blob or R2 host", () => {
  assert.ok(isPublicMediaUrl("https://store.public.blob.vercel-storage.com/stickers/a.mp4"))
  assert.equal(isPublicMediaUrl("http://store.public.blob.vercel-storage.com/a.mp4"), null)
  assert.equal(isPublicMediaUrl("https://store.public.blob.vercel-storage.com.evil.test/a.mp4"), null)
  assert.equal(isPublicMediaUrl("https://user:pass@store.public.blob.vercel-storage.com/a.mp4"), null)
  assert.ok(isPublicMediaUrl("https://pub-0123456789abcdef0123456789abcdef.r2.dev/stickers/a.mp4"))
  assert.equal(isPublicMediaUrl("https://pub-curto.r2.dev/a.mp4"), null)
  assert.equal(isPublicMediaUrl("https://pub-0123456789abcdef0123456789abcdef.r2.dev.evil.test/a.mp4"), null)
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
  const { isValidStartTime, linkSite, linkStickerChatHref, looksLikeUrl, parseVideoLink } = await import(
    "../lib/whatsapp-bot.ts"
  )
  // Para o PostHog, só a rede do link recusado, nunca o endereço.
  assert.equal(linkSite("https://www.kwai.com/@alguem/video/123"), "kwai")
  assert.equal(linkSite("fb.watch/abc/"), "facebook")
  assert.equal(linkSite("https://x.com/alguem/status/1"), "x")
  assert.equal(linkSite("https://intranet.empresa.com.br/arquivo"), "outro")
  assert.equal(linkSite("tiktok.com.golpe.net/x"), "outro")
  assert.equal(linkSite("bom dia"), null)
  // Colar com outra coisa copiada não é "link inválido": não há link nenhum.
  assert.equal(looksLikeUrl("ok"), false)
  assert.equal(looksLikeUrl("bom dia, tudo bem?"), false)
  assert.equal(looksLikeUrl("https://exemplo.com/video.mp4"), true)
  assert.equal(looksLikeUrl("kwai.com/@alguem/video/123"), true)
  assert.equal(looksLikeUrl("www.facebook.com"), true)
  assert.equal(parseVideoLink("https://vm.tiktok.com/ZMabc123/")?.platform, "tiktok")
  assert.equal(parseVideoLink("instagram.com/reel/C1a2b3/")?.url, "https://instagram.com/reel/C1a2b3/")
  assert.equal(parseVideoLink("https://youtu.be/dQw4w9WgXcQ")?.platform, "youtube")
  assert.equal(parseVideoLink("https://exemplo.com/video.mp4"), null)
  assert.equal(parseVideoLink("https://tiktok.com.golpe.net/x"), null)
  assert.equal(parseVideoLink("https://golpe.net/tiktok.com/x"), null)
  assert.equal(parseVideoLink("eviltiktok.com/x"), null)
  // O link no meio do texto que o app cola, como o bot já aceita.
  assert.deepEqual(parseVideoLink("Olha esse vídeo! https://vm.tiktok.com/ZMabc123/ #fy"), {
    url: "https://vm.tiktok.com/ZMabc123/",
    platform: "tiktok",
  })
  assert.equal(
    parseVideoLink("Veja este reel (https://www.instagram.com/reel/C1a2b3/?igsh=abc).")?.url,
    "https://www.instagram.com/reel/C1a2b3/?igsh=abc",
  )
  assert.equal(parseVideoLink("primeiro youtu.be/dQw4w9WgXcQ depois https://vm.tiktok.com/ZM1/")?.platform, "youtube")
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
  // A restrição que vale é a última: a do cartão de Natal recria a de 002.
  const sql = readFileSync(new URL("../sql/042_cartao_natal.sql", import.meta.url), "utf8")
  const list = /category IN \(([^)]*)\)/.exec(sql)![1]!
  const inSql = [...list.matchAll(/'([a-z-]+)'/g)].map((m) => m[1])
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

test("sign-up asks for full name, a Brazilian mobile and an age of at least 18", async () => {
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
  // Com +55, com o 0 de interurbano, colado de um contato, e o celular antigo sem o 9.
  assert.equal(normalizePhone("+55 11 91234-5678"), "5511912345678")
  assert.equal(normalizePhone("5511912345678"), "5511912345678")
  assert.equal(normalizePhone("011 91234 5678"), "5511912345678")
  assert.equal(normalizePhone("11 8123-4567"), "5511981234567")
  assert.equal(normalizePhone("+55 21 8123 4567"), "5521981234567")
  const { phoneProblem } = await import("../lib/signup-rules.ts")
  assert.equal(phoneProblem("91234-5678"), "sem_ddd")
  assert.equal(phoneProblem("(11) 9123"), "curto")
  assert.equal(phoneProblem("(11) 3123-4567"), "fixo")
  assert.equal(phoneProblem("(11) 91234-5678"), null)
  assert.equal(normalizeAge("18"), 18)
  assert.equal(normalizeAge(17), null)
  assert.equal(normalizeAge("14.5"), null)
  const ok = { name: "Maria Silva", email: "maria@gmail.com", phone: "(11) 91234-5678", age: "20", password: "Senha-forte1" }
  assert.equal(signUpProblem(ok), null)
  assert.equal(signUpProblem({ ...ok, age: "17" }), "age")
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

test("cursor do feed guarda a semente da mistura e recusa lixo", async () => {
  const { encodeCursor, decodeCursor, newFeedSeed } = await import("../lib/stickers")
  const seed = newFeedSeed()
  assert.match(seed, /^[a-z0-9]{12}$/)
  assert.notEqual(seed, newFeedSeed())
  const key = "9999999990123456789abcdef0123456789abcdef"
  assert.equal(decodeCursor(encodeCursor(seed, "0123456789abcdef0123456789abcdef", "abc")), null)
  const cursor = encodeCursor(seed, key, "abc")
  assert.deepEqual(decodeCursor(cursor), { seed, key, id: "abc", favorites: [] })
  assert.deepEqual(decodeCursor(encodeCursor(seed, key, "abc", ["memes"]))?.favorites, ["memes"])
  assert.equal(decodeCursor(encodeCursor(seed, key, "abc", ["x';--"])), null)
  assert.equal(decodeCursor("lixo"), null)
  assert.equal(decodeCursor(null), null)
  assert.equal(decodeCursor(Buffer.from(JSON.stringify([seed, "zz", "x", []])).toString("base64url")), null)
  assert.equal(decodeCursor(Buffer.from(JSON.stringify(["x';--", key, "x", []])).toString("base64url")), null)
})

test("figurinhas vistas: cookie curto, sem repetição, só as mais recentes", async () => {
  const { addSeen, parseSeen, seenPrefix, SEEN_LIMIT } = await import("../lib/seen-stickers")
  const id = "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0"
  assert.equal(seenPrefix(id), "0f1e2d3c")
  assert.deepEqual(parseSeen("0f1e2d3c.lixo.ABCDEF12.0f1e2d3c.aaaaaaaa"), ["0f1e2d3c", "aaaaaaaa"])
  assert.deepEqual(parseSeen(undefined), [])
  assert.deepEqual(addSeen(["0f1e2d3c", "aaaaaaaa"], id), ["aaaaaaaa", "0f1e2d3c"])
  let list: string[] = []
  for (let n = 0; n < SEEN_LIMIT + 10; n++) list = addSeen(list, n.toString(16).padStart(8, "0") + "-0000")
  assert.equal(list.length, SEEN_LIMIT)
  assert.equal(list.at(-1), (SEEN_LIMIT + 9).toString(16).padStart(8, "0"))
  assert.ok(list.join(".").length < 1400)
})

test("visibilidade: sem campo é pública, valor desconhecido é recusado", async () => {
  const { parseVisibility } = await import("../lib/visibility")
  assert.equal(parseVisibility(null), "publica")
  assert.equal(parseVisibility("publica"), "publica")
  assert.equal(parseVisibility("privada"), "privada")
  assert.equal(parseVisibility("secreta"), null)
})

test("service worker guarda a versão instalada do ffmpeg", async () => {
  const { readFile } = await import("node:fs/promises")
  const worker = await readFile(new URL("../public/sw.js", import.meta.url), "utf8")
  const core = JSON.parse(await readFile(new URL("../node_modules/@ffmpeg/core/package.json", import.meta.url), "utf8"))
  assert.ok(worker.includes(`"figsom-ffmpeg-${core.version}"`))
})

test("novidades não vistas e Pix vencido", async () => {
  const { unseenNotes } = await import("../lib/changelog.ts")
  const { isPixOver, PIX_GRACE_MS } = await import("../lib/pending-pix.ts")
  const notes = ["c", "b", "a"].map((id) => ({ id, title: id, items: [] }))
  assert.deepEqual(unseenNotes(notes, "a").map((note) => note.id), ["c", "b"])
  assert.deepEqual(unseenNotes(notes, "c"), [])
  assert.deepEqual(unseenNotes(notes, "antiga").map((note) => note.id), ["c"])
  const at = Date.parse("2026-12-02T12:00:00Z")
  assert.equal(isPixOver("2026-12-02T12:00:00Z", at + PIX_GRACE_MS - 1), false)
  assert.equal(isPixOver("2026-12-02T12:00:00Z", at + PIX_GRACE_MS + 1), true)
  assert.equal(isPixOver("inválido", at), true)
})

test("toda tela de abertura do iPhone existe", async () => {
  const { access } = await import("node:fs/promises")
  const { STARTUP_IMAGES } = await import("../lib/splash.ts")
  for (const image of STARTUP_IMAGES) await access(new URL(`../public${image.url}`, import.meta.url))
})

test("safe fetch refuses internal addresses", async () => {
  const { isPrivateAddress } = await import("../lib/safe-fetch.ts")
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) {
    assert.equal(isPrivateAddress(ip), true, ip)
  }
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.equal(isPrivateAddress(ip), false, ip)
})

test("report reasons match the database check", async () => {
  const { REPORT_REASONS, isReportReason } = await import("../lib/report-reasons.ts")
  const { readFileSync } = await import("node:fs")
  const sql = readFileSync(new URL("../sql/016_sticker_reports.sql", import.meta.url), "utf8")
  for (const reason of REPORT_REASONS) assert.match(sql, new RegExp(`'${reason.id}'`))
  assert.equal(isReportReason("ilegal"), true)
  assert.equal(isReportReason("nada"), false)
})

test("reações: a lista bate com o CHECK do banco e a tela prevê o total", async () => {
  const { REACTIONS, DEFAULT_REACTION, isReaction, parseReactionList, TASTE_REACTIONS } = await import("../lib/reactions.ts")
  const { predictReaction } = await import("../lib/reaction-store.ts")
  const { readFileSync } = await import("node:fs")
  const sql = readFileSync(new URL("../sql/025_sticker_reactions.sql", import.meta.url), "utf8")
  const check = sql.match(/reaction IN \(([^)]+)\)/)?.[1] ?? ""
  assert.deepEqual([...check.matchAll(/'([a-z]+)'/g)].map((m) => m[1]), REACTIONS.map((r) => r.id))
  assert.equal(isReaction(DEFAULT_REACTION), true)
  assert.equal(isReaction("curti"), false)
  assert.deepEqual(TASTE_REACTIONS.includes("raiva"), false)
  assert.deepEqual(parseReactionList(["kkkk", "lixo", "kkkk", "amei", "uau", "brabo"]), ["kkkk", "amei", "uau"])
  assert.deepEqual(parseReactionList(null), [])

  const none = { mine: null, count: 0, top: [] }
  assert.deepEqual(predictReaction(none, "amei"), { mine: "amei", count: 1, top: ["amei"] })
  const mine = { mine: "amei" as const, count: 5, top: ["amei" as const, "kkkk" as const] }
  // Trocar de reação não muda o total; tirar diminui; a última sozinha zera a pilha.
  assert.equal(predictReaction(mine, "uau").count, 5)
  assert.deepEqual(predictReaction(mine, "uau").top, ["amei", "kkkk", "uau"])
  assert.equal(predictReaction(mine, null).count, 4)
  assert.deepEqual(predictReaction({ mine: "amei", count: 1, top: ["amei"] }, null), none)
})

test("comentários: filtro, texto, nome curto e cursor", async () => {
  const lib = await import("../lib/comments.ts")
  const { REACTIONS } = await import("../lib/reactions.ts")
  const { readFileSync } = await import("node:fs")
  const sql = readFileSync(new URL("../sql/026_sticker_comments.sql", import.meta.url), "utf8")
  // As reações dos comentários são as mesmas das figurinhas, e o limite de texto é o mesmo do banco.
  const check = sql.match(/comment_reactions_reaction_check\s+CHECK \(reaction IN \(([^)]+)\)/)?.[1] ?? ""
  assert.deepEqual([...check.matchAll(/'([a-z]+)'/g)].map((m) => m[1]), REACTIONS.map((r) => r.id))
  assert.match(sql, new RegExp(`BETWEEN 1 AND ${lib.COMMENT_MAX_LENGTH}\\)`))

  assert.equal(lib.normalizeCommentBody("  oi\r\n\n\n\ntchau \u0000 "), "oi\n\ntchau")
  assert.equal(lib.normalizeCommentBody("   "), null)
  assert.equal(lib.normalizeCommentBody(42), null)
  assert.equal(Array.from(lib.normalizeCommentBody("😂".repeat(400)) ?? "").length, lib.COMMENT_MAX_LENGTH)

  const problem = (text: string) => lib.commentProblem(lib.normalizeCommentBody(text))
  assert.equal(problem("kkkkk que figurinha boa"), null)
  assert.equal(problem("muito foda essa, tô puto que não achei antes"), null)
  assert.equal(problem("vou morrer de rir, se mata de rir"), null)
  assert.equal(problem("computador"), null)
  assert.equal(problem("PÔRRAAA"), "words")
  assert.equal(problem("p0rr4 hein"), "words")
  assert.equal(problem("p o r r a"), "words")
  assert.equal(problem("seu arrombado"), "words")
  assert.equal(problem("filho da puta"), "words")
  assert.equal(problem("vai tomar no cu"), "words")
  assert.equal(problem("retardada"), "words")
  assert.equal(problem("olha meu site https://golpe.example"), "link")
  assert.equal(problem("chama no wa.me/5511999999999"), "link")
  assert.equal(problem("entra em golpe . com"), "link")
  assert.equal(problem(""), "empty")

  assert.equal(lib.displayName("Tiago Moraes Diniz"), "Tiago D.")
  assert.equal(lib.displayName("Ana"), "Ana")
  assert.equal(lib.displayName("  "), "Alguém")
  assert.equal(lib.displayName("joão   da silva"), "joão S.")

  const now = Date.parse("2026-12-04T12:00:00Z")
  assert.equal(lib.commentAge("2026-12-04T11:59:30Z", now), "agora")
  assert.equal(lib.commentAge("2026-12-04T11:55:00Z", now), "5 min")
  assert.equal(lib.commentAge("2026-12-04T09:00:00Z", now), "3 h")
  assert.equal(lib.commentAge("2026-11-20T12:00:00Z", now), "2 sem")

  const cursor = lib.encodeCommentCursor("2026-12-04 12:00:00.123456+00", "abc")
  assert.deepEqual(lib.decodeCommentCursor(cursor), { createdAt: "2026-12-04 12:00:00.123456+00", id: "abc" })
  assert.equal(lib.decodeCommentCursor("lixo"), null)
  assert.equal(lib.decodeCommentCursor(Buffer.from("'; DROP TABLE x|id").toString("base64url")), null)
  assert.equal(lib.decodeCommentCursor(null), null)
})

test("phone confirmation text and display", async () => {
  const { displayPhone, phoneConfirmText, PHONE_CODE_PREFIX } = await import("../lib/phone-code.ts")
  assert.match(phoneConfirmText("ABCDEFGHJK"), new RegExp(`${PHONE_CODE_PREFIX}ABCDEFGHJK$`))
  assert.equal(displayPhone("5511912345678"), "(11) 91234-5678")
  assert.equal(displayPhone(null), null)
})

test("write routes refuse other sites and non-JSON bodies", async () => {
  const { crossSite, readJson } = await import("../lib/pack-api.ts")
  const url = "https://figsom.vercel.app/api/packs"
  assert.equal(crossSite(new Request(url, { method: "POST", headers: { origin: "https://figsom.vercel.app" } })), null)
  assert.equal(crossSite(new Request(url, { method: "POST" })), null)
  assert.equal(crossSite(new Request(url, { method: "POST", headers: { origin: "https://evil.example" } }))?.status, 403)
  assert.equal(crossSite(new Request(url, { method: "POST", headers: { "sec-fetch-site": "cross-site" } }))?.status, 403)
  // `next dev -H 0.0.0.0`: request.url fica com 0.0.0.0, mas o Host é o que o navegador pediu.
  const dev = "http://0.0.0.0:43123/api/whatsapp/confirmar"
  const fromDev = (origin: string) => new Request(dev, { method: "POST", headers: { origin, host: "localhost:43123" } })
  assert.equal(crossSite(fromDev("http://localhost:43123")), null)
  assert.equal(crossSite(fromDev("https://evil.example"))?.status, 403)
  const form = new Request(url, { method: "POST", headers: { "content-type": "text/plain" }, body: '{"name":"x"}' })
  assert.deepEqual(await readJson(form), {})
  const json = new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: '{"name":"x"}' })
  assert.deepEqual(await readJson(json), { name: "x" })
})

test("busca do feed separa nome, link de figurinha nossa e link de origem", async () => {
  const { parseSearch, searchFilters, normalizeLink } = await import("../lib/search-link")
  const id = "8f0e1c2a-1111-2222-3333-444455556666"
  assert.deepEqual(parseSearch("gato bravo", "figsom.app"), { kind: "name", text: "gato bravo" })
  assert.deepEqual(parseSearch(`https://figsom.app/feed/${id}`, "figsom.app"), { kind: "sticker", id })
  assert.deepEqual(parseSearch(`https://www.figsom.app/feed#figurinha-${id}`, "figsom.app"), { kind: "sticker", id })
  // /feed/<id> de outro site não abre figurinha nossa: vira busca pelo vídeo de origem.
  assert.equal(parseSearch(`https://outro.site/feed/${id}`, "figsom.app").kind, "source")
  assert.deepEqual(parseSearch("https://www.tiktok.com/@x/video/123?is_from=abc"), {
    kind: "source",
    link: "tiktok.com/@x/video/123",
  })
  assert.equal(normalizeLink("HTTPS://m.Example.com/a/b/#x"), "example.com/a/b")
  assert.deepEqual(searchFilters("Bom  Dia"), { search: "bom dia", sourceLink: null, stickerId: null })
})

test("link failures become short codes, never the message that may carry the link", async () => {
  const { failureReason, LinkVideoError } = await import("../lib/link-video.ts")
  assert.equal(failureReason(new Error("yt-dlp: tempo esgotado")), "tempo")
  assert.equal(failureReason(new Error("ERROR: [Instagram] abc: Requested content is not available, rate-limit reached or login required")), "bloqueado")
  assert.equal(failureReason(new Error("HTTP Error 401: Unauthorized")), "bloqueado")
  assert.equal(failureReason(new Error("This video is private")), "indisponivel")
  assert.equal(failureReason(new Error("yt-dlp não está instalado")), "sem_ytdlp")
  assert.equal(failureReason(new Error("sem resultado")), "sem_video")
  assert.equal(failureReason(new LinkVideoError("Esse TikTok é um post de fotos, não um vídeo.")), "fotos")
  assert.equal(failureReason(new Error("algo https://instagram.com/p/x")), "erro")
})
