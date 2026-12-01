/**
 * Abre https://lovecell.com.br/com-som no Firefox, rola até o fim e visita
 * cada página /figurinhas/<id>. Guarda o WebP animado e o áudio em saida/.
 *
 * O áudio da página vem de /api/sticker-audio?id=<id>&h=<hash>. O parâmetro h
 * é opcional dentro da mesma sessão: se a página não pedir o arquivo, o coletor
 * lê id e h do HTML e, se h não aparecer, busca só com o id.
 *
 * Uso:
 *   node coletar.mjs [--limite N] [--pausa ms] [--headless] [--conectar ws://...]
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { firefox } from "playwright"
import {
  LIST_URL,
  SITE,
  carregarManifest,
  dormir,
  gravarManifest,
  limiteDe,
  pausaDe,
  saidaDir,
  sha256,
  sourceUrlDe,
  temFlag,
  tituloLimpo,
} from "./lib.mjs"

const argv = process.argv
const dir = saidaDir(argv)
const limite = limiteDe(argv)
const pausa = pausaDe(argv)
const headless = temFlag(argv, "--headless")
const conectar = process.env.COLETOR_CONNECT || opcional(argv, "--conectar")

function opcional(args, nome) {
  const i = args.indexOf(nome)
  if (i === -1) return null
  return args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : null
}

const manifest = carregarManifest(dir)
const porId = new Map(manifest.itens.map((item) => [String(item.id), item]))

const browser = conectar
  ? await firefox.connect(conectar)
  : await firefox.launch({
      headless,
      firefoxUserPrefs: {
        // O iframe do Turnstile só recebe clique com COOP desligado.
        "browser.tabs.remote.useCrossOriginOpenerPolicy": false,
      },
    })

const context = await browser.newContext({
  locale: "pt-BR",
  viewport: { width: 1280, height: 900 },
})
const page = await context.newPage()
page.setDefaultTimeout(45_000)

try {
  const relistar = temFlag(argv, "--relistar")
  let ids = (manifest.ids ?? []).map(String)
  if (relistar || ids.length === 0) {
    console.log(`Abrindo ${LIST_URL}`)
    await page.goto(LIST_URL, { waitUntil: "domcontentloaded" })
    await passarDesafio(page)
    await page.waitForSelector('a[href*="/figurinhas/"]', { timeout: 30_000 })
    ids = await rolarLista(page)
    manifest.origem = LIST_URL
    manifest.ids = ids
    manifest.total = ids.length
    gravarManifest(dir, manifest)
    console.log(`Lista: ${ids.length} figurinhas com página própria.`)
  } else {
    manifest.total = ids.length
    console.log(`Retomando ${ids.length} páginas já listadas. Use --relistar para rolar de novo.`)
  }

  const fila = ids.filter((id) => !pronto(id))
  const lote = limite == null ? fila : fila.slice(0, limite)
  console.log(
    limite == null
      ? `Baixando ${lote.length} pendentes.`
      : `Limite ${limite}: baixando ${lote.length}.`,
  )

  let ok = 0
  let falhas = 0
  for (const id of lote) {
    try {
      const item = await comTentativas(() => baixarUm(page, dir, id), 4)
      porId.set(id, item)
      salvar()
      ok += 1
      console.log(
        `ok ${id} ${item.title ?? ""} webp=${item.webpBytes} áudio=${item.audioBytes} h=${item.audioHash ?? "não"}`,
      )
    } catch (error) {
      falhas += 1
      const message = error instanceof Error ? error.message : String(error)
      porId.set(id, {
        id,
        sourceUrl: sourceUrlDe(id),
        erro: message.slice(0, 300),
      })
      salvar()
      console.error(`falha ${id}: ${message}`)
    }
    await dormir(pausa)
  }
  console.log(`Coleta encerrada. novas=${ok} falhas=${falhas} totalNaLista=${ids.length}`)
  if (ok === 0 && lote.length > 0) process.exitCode = 1
} finally {
  await page.close().catch(() => undefined)
  await context.close().catch(() => undefined)
  // browser.close() num Firefox conectado derruba o servidor remoto.
  if (!conectar) await browser.close().catch(() => undefined)
}

function salvar() {
  const vistos = new Set()
  const itens = []
  for (const id of manifest.ids) {
    const item = porId.get(id)
    if (!item) continue
    itens.push(item)
    vistos.add(id)
  }
  for (const [id, item] of porId) {
    if (!vistos.has(id)) itens.push(item)
  }
  manifest.itens = itens
  gravarManifest(dir, manifest)
}

function pronto(id) {
  const item = porId.get(id)
  return Boolean(item && item.webp && item.audio && !item.erro)
}

async function rolarLista(page) {
  const ids = []
  const vistos = new Set()
  let estavel = 0
  let anterior = 0
  for (let volta = 0; volta < 400 && estavel < 8; volta += 1) {
    const estado = await page.evaluate(() => {
      const root = document.scrollingElement || document.documentElement
      return {
        hrefs: [...document.querySelectorAll('a[href*="/figurinhas/"]')].map((a) => a.getAttribute("href") || ""),
        top: root.scrollTop,
        height: root.scrollHeight,
        view: window.innerHeight,
      }
    })
    for (const href of estado.hrefs) {
      const match = href.match(/\/figurinhas\/(\d+)/)
      if (!match || vistos.has(match[1])) continue
      vistos.add(match[1])
      ids.push(match[1])
    }
    const noFundo = estado.top + estado.view >= estado.height - 80
    if (volta > 2 && ids.length === anterior && noFundo) estavel += 1
    else if (ids.length !== anterior) estavel = 0
    anterior = ids.length
    await page.mouse.wheel(0, 1800)
    await dormir(800)
    if (volta % 6 === 0) {
      console.log(`rolando… ${ids.length} links, fundo=${noFundo ? "sim" : "não"}, estável ${estavel}/8`)
    }
  }
  return ids
}

async function baixarUm(page, dir, id) {
  const sourceUrl = sourceUrlDe(id)
  const vistos = []
  const onResponse = (response) => {
    const url = response.url()
    if (url.includes("/api/sticker-audio") && url.includes(`id=${id}`)) vistos.push(response)
  }
  page.on("response", onResponse)
  try {
    await page.goto(sourceUrl, { waitUntil: "domcontentloaded" })
    await passarDesafio(page)
    await page.waitForSelector("h1", { timeout: 20_000 })
    const meta = await page.evaluate((stickerId) => {
      const h1 = document.querySelector("h1")?.textContent || ""
      const og = document.querySelector('meta[property="og:image"]')?.getAttribute("content") || ""
      const propria = document.querySelector(`a[href="/figurinhas/${stickerId}"] img`)
      const src = propria?.getAttribute("src") || propria?.getAttribute("data-src") || ""
      const tags = [
        ...document.querySelectorAll('a[href*="/busca?q="]'),
      ].map((a) => (a.textContent || "").trim()).filter(Boolean)
      const hashNoHtml = document.documentElement.innerHTML.match(
        new RegExp(`/api/sticker-audio\\?id=${stickerId}&h=([A-Za-z0-9_-]+)`),
      )
      return {
        title: h1,
        webp: src || og,
        tags: [...new Set(tags)].slice(0, 12),
        audioHash: hashNoHtml ? hashNoHtml[1] : null,
      }
    }, id)

    let audioHash = meta.audioHash
    const audioUrl = audioHash
      ? `${SITE}/api/sticker-audio?id=${id}&h=${encodeURIComponent(audioHash)}`
      : `${SITE}/api/sticker-audio?id=${id}`
    const casaAudio = (url) => url.includes("/api/sticker-audio") && url.includes(`id=${id}`)
    const audioResponse = vistos.find((response) => response.ok()) || null
    let baixado = audioResponse
      ? {
          url: audioResponse.url(),
          type: audioResponse.headers()["content-type"] || "",
          body: await audioResponse.body(),
        }
      : null
    if (!baixado) {
      try {
        baixado = await baixarPelaRede(page, audioUrl, casaAudio)
      } catch (error) {
        if (!audioHash) throw error
        baixado = await baixarPelaRede(page, `${SITE}/api/sticker-audio?id=${id}`, casaAudio)
        audioHash = null
      }
    }
    const found = new URL(baixado.url).searchParams.get("h")
    if (found) audioHash = found
    const audioType = baixado.type
    const audio = baixado.body
    if (!pareceAudio(audio, audioType)) {
      throw new Error(`resposta de áudio inesperada (${audioType || "sem tipo"}, ${audio.length} bytes)`)
    }

    const webpUrl = absoluto(meta.webp)
    if (!webpUrl || !/\.webp($|\?)/i.test(webpUrl)) {
      throw new Error("não achei o WebP animado na página")
    }
    const webpBaixado = await baixarPelaRede(page, webpUrl, (url) => url.split("?")[0] === webpUrl.split("?")[0])
    const webp = webpBaixado.body
    if (webp.length < 32 || webp.subarray(0, 4).toString("ascii") !== "RIFF") {
      throw new Error("o arquivo da imagem não é um WebP")
    }

    const pasta = join(dir, "itens", id)
    mkdirSync(pasta, { recursive: true })
    const ext = extensaoAudio(audioType, audio)
    writeFileSync(join(pasta, "anim.webp"), webp)
    writeFileSync(join(pasta, `audio.${ext}`), audio)

    return {
      id,
      sourceUrl,
      title: tituloLimpo(meta.title),
      tags: meta.tags,
      category: null,
      webp: `itens/${id}/anim.webp`,
      audio: `itens/${id}/audio.${ext}`,
      webpUrl,
      audioUrl: baixado.url,
      audioHash,
      webpBytes: webp.length,
      audioBytes: audio.length,
      sourceHash: sha256(Buffer.concat([webp, audio])),
      erro: null,
    }
  } finally {
    page.off("response", onResponse)
  }
}

async function baixarPelaRede(page, url, combina) {
  // O corpo é lido pelo Playwright, não pelo JS da página. Neste Firefox,
  // ler um Uint8Array dentro de page.evaluate atravessa um Xray e é recusado.
  const visto = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      page.off("response", onResponse)
      reject(new Error(`sem resposta de rede para ${url}`))
    }, 20_000)
    function onResponse(response) {
      if (!combina(response.url())) return
      clearTimeout(timer)
      page.off("response", onResponse)
      resolve(response)
    }
    page.on("response", onResponse)
  })
  await page.evaluate((alvo) => {
    fetch(alvo, { credentials: "include" }).catch(() => undefined)
  }, url)
  const response = await visto
  if (!response.ok()) throw new Error(`HTTP ${response.status()} em ${response.url()}`)
  return {
    url: response.url(),
    type: response.headers()["content-type"] || "",
    body: await response.body(),
  }
}

function absoluto(url) {
  if (!url) return null
  if (url.startsWith("http")) return url
  if (url.startsWith("//")) return `https:${url}`
  if (url.startsWith("/")) return `${SITE}${url}`
  return url
}

function pareceAudio(buffer, contentType) {
  if (!buffer || buffer.length < 64) return false
  if (contentType.includes("json") || contentType.includes("text/html")) return false
  const head = buffer.subarray(0, 12).toString("ascii")
  return head.startsWith("RIFF") || head.startsWith("OggS") || head.startsWith("ID3") || head.includes("ftyp") || contentType.startsWith("audio/")
}

function extensaoAudio(contentType, buffer) {
  if (contentType.includes("wav") || buffer.subarray(0, 4).toString("ascii") === "RIFF") return "wav"
  if (contentType.includes("ogg") || buffer.subarray(0, 4).toString("ascii") === "OggS") return "ogg"
  if (contentType.includes("mpeg")) return "mp3"
  return "bin"
}

function textoDeDesafio(title, body) {
  const texto = `${title}\n${body}`
  const bloqueioDuro = /sorry, you have been blocked|unable to access|você foi bloqueado|acesso bloqueado/i.test(texto)
  const desafio = /just a moment|um momento|security verification|verificação de segurança|attention required|verify you are human|confirme que é humano|confirme que voce e humano/i.test(
    texto,
  )
  return { bloqueioDuro, desafio }
}

async function passarDesafio(page) {
  const inicio = Date.now()
  while (Date.now() - inicio < 35_000) {
    const title = await page.title()
    const body = await page.locator("body").innerText().catch(() => "")
    const { bloqueioDuro, desafio } = textoDeDesafio(title, body)
    if (!desafio && !bloqueioDuro) return
    if (bloqueioDuro && !/momento|moment/i.test(title)) {
      throw new Error(
        "A Cloudflare bloqueou este navegador antes do desafio. No Firefox comum, na máquina do dono, a lista abre. Aqui use um Firefox que chegue no Turnstile e conecte com --conectar.",
      )
    }
    for (const frame of page.frames()) {
      if (!(frame.url() || "").includes("challenges.cloudflare.com")) continue
      await frame.locator("body").click({ timeout: 3000 }).catch(() => undefined)
    }
    await dormir(1500)
  }
  throw new Error("O desafio da Cloudflare não liberou a página.")
}

async function comTentativas(fn, vezes) {
  let ultimo
  for (let i = 0; i < vezes; i += 1) {
    try {
      return await fn()
    } catch (error) {
      ultimo = error
      const message = error instanceof Error ? error.message : String(error)
      console.error(`tentativa ${i + 1}/${vezes}: ${message}`)
      await dormir(1500 * (i + 1))
    }
  }
  throw ultimo
}
