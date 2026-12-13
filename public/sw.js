// Faz o app funcionar sem internet. Com internet, páginas e respostas vêm sempre da rede, então um deploy novo
// aparece na hora; as cópias guardadas aqui só entram quando a rede falha. Arquivos com hash no nome, o conversor de
// vídeo e as mídias das figurinhas não mudam e saem direto da cópia.
const PAGES = "figsom-pages-v1"
const STATIC = "figsom-static-v1"
const DATA = "figsom-data-v1"
const MEDIA = "figsom-media-v1"
const MINE = "figsom-mine-v1"
const FEED = "figsom-feed-v1"
// A versão é a de @ffmpeg/core (um teste confere): ao atualizar o pacote, mude aqui para baixar de novo.
const ENGINE = "figsom-ffmpeg-0.12.10"
const CACHES = [PAGES, STATIC, DATA, MEDIA, MINE, FEED, ENGINE]

const OFFLINE_URL = "/offline.html"
const SHELL = [OFFLINE_URL, "/chat-wallpaper.svg", "/icons/icon-192.png", "/manifest.webmanifest"]
const ENGINE_FILES = [
  "/ffmpeg/class/worker.js",
  "/ffmpeg/class/const.js",
  "/ffmpeg/class/errors.js",
  "/ffmpeg/st/ffmpeg-core.js",
  "/ffmpeg/st/ffmpeg-core.wasm",
]
const PUBLIC_PAGES = ["/", "/criar", "/feed", "/entrar", "/cadastro", "/termos", "/privacidade", "/cookies"]
// Mostram figurinhas numa ordem nova a cada carregamento.
const MIXED_PAGES = ["/", "/feed"]
const PRIVATE_PAGES = ["/figurinhas", "/pacotes", "/carteira", "/creditos", "/plano", "/inicio"]
const PACK_PAGE = /^\/pacotes\/[0-9a-f-]{36}$/
const DATA_PATHS = /^\/api\/(auth\/get-session|creditos|stickers|packs(\/[^/]+)?)$/
// Mesma regra de lib/media-url.ts: Vercel Blob (as antigas) ou a URL pública do bucket R2.
const MEDIA_HOST = /^(?:[a-z0-9-]+\.public\.blob\.vercel-storage\.com|pub-[a-f0-9]{32}\.r2\.dev)$/i
const R2_DEV_HOST = /^pub-[a-f0-9]{32}\.r2\.dev$/i

const SESSION_KEY = "/__sessao"
const STATE_KEY = "/__estado"
const WARM_EVERY_MS = 10 * 60 * 1000
const FEED_EVERY_MS = 24 * 60 * 60 * 1000
const MAX_MEDIA = 160
const MAX_MINE = 300

// Muda quando a conta troca ou sai: o que ainda estava sendo guardado para a conta anterior é descartado.
let epoch = 0
let warming = null
const downloads = new Map()

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith("figsom-") && !CACHES.includes(key)).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener("message", (event) => {
  const message = event.data ?? {}
  if (message.type === "sair") event.waitUntil(forgetAccount(null))
  if (message.type === "guardar") {
    warming ??= warm(message)
      .catch(() => undefined)
      .finally(() => {
        warming = null
      })
    event.waitUntil(warming)
  }
})

// Notificações (lib/notifications.ts): figurinha recebida, novo seguidor, reação e comentário. O servidor manda
// { title, body, url, tag }; tocar abre (ou foca) o app no endereço.
self.addEventListener("push", (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : "" }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Figurinhas com áudio", {
      body: data.body || "Você tem uma novidade.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag || undefined,
      data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/notificacoes" },
    }),
  )
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || "/notificacoes", self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin)
      if (open) return open.focus().then((client) => client.navigate(url))
      return self.clients.openWindow(url)
    }),
  )
})

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET") return
  const url = new URL(request.url)
  const local = url.origin === self.location.origin

  if (request.mode === "navigate") {
    if (local) event.respondWith(openPage(event, url))
    return
  }
  if (local && url.pathname.startsWith("/_next/static/")) event.respondWith(cacheFirst(event, STATIC))
  else if (local && url.pathname.startsWith("/ffmpeg/")) event.respondWith(cacheFirst(event, ENGINE))
  else if (local && SHELL.includes(url.pathname)) event.respondWith(networkFirst(event, STATIC, url.pathname))
  else if (local && url.pathname === "/api/auth/get-session") event.respondWith(session(event))
  else if (local && DATA_PATHS.test(url.pathname)) {
    event.respondWith(networkFirst(event, DATA, url.pathname + url.search))
  } else {
    const target = mediaTarget(url, local)
    if (target) event.respondWith(media(event, target, local))
  }
})

function find(cacheName, key, options) {
  return caches.open(cacheName).then((cache) => cache.match(key, { ignoreVary: true, ...options }))
}

async function save(cacheName, key, response, started = epoch) {
  try {
    const body = await response.blob()
    if (started !== epoch) return
    const cache = await caches.open(cacheName)
    const headers = new Headers(response.headers)
    // O corpo já chega descompactado.
    headers.delete("content-encoding")
    headers.delete("content-length")
    await cache.put(key, new Response(body, { status: 200, headers }))
    // A conta pode ter saído durante a gravação.
    if (started !== epoch) await cache.delete(key)
  } catch {
    // Sem espaço ou download interrompido: fica sem a cópia.
  }
}

async function reportNoNetwork() {
  for (const client of await self.clients.matchAll({ type: "window" })) client.postMessage({ type: "sem-rede" })
}

function isPrivate(pathname) {
  return PRIVATE_PAGES.includes(pathname) || PACK_PAGE.test(pathname)
}

function isKnownPage(pathname) {
  return PUBLIC_PAGES.includes(pathname) || isPrivate(pathname)
}

function isPage(response) {
  return response.ok && !response.redirected && (response.headers.get("content-type") ?? "").includes("text/html")
}

async function openPage(event, url) {
  const started = epoch
  const plain = !url.searchParams.has("q") && !url.searchParams.has("categoria")
  try {
    const response = await fetch(event.request)
    // A cópia das páginas que mudam de ordem vem só de warm(), junto com as mídias delas.
    if (url.search === "" && !MIXED_PAGES.includes(url.pathname) && isKnownPage(url.pathname) && isPage(response)) {
      event.waitUntil(save(PAGES, url.pathname, response.clone(), started))
    }
    return response
  } catch {
    event.waitUntil(reportNoNetwork())
    const copy = plain ? await find(PAGES, url.pathname) : null
    return copy ?? (await find(STATIC, OFFLINE_URL)) ?? Response.error()
  }
}

async function cacheFirst(event, cacheName) {
  const key = event.request.url
  const copy = (await find(cacheName, key)) ?? (await find(cacheName, key, { ignoreSearch: true }))
  if (copy) return copy
  const response = await fetch(event.request)
  if (response.status === 200) event.waitUntil(save(cacheName, key, response.clone(), epoch))
  return response
}

async function networkFirst(event, cacheName, key) {
  const started = epoch
  try {
    const response = await fetch(event.request)
    if (response.status === 200) event.waitUntil(save(cacheName, key, response.clone(), started))
    return response
  } catch (error) {
    event.waitUntil(reportNoNetwork())
    const copy = await find(cacheName, key)
    if (copy) return copy
    throw error
  }
}

/** Guarda quem está conectado, sem o token. Se a conta mudou, apaga as cópias da anterior. */
async function session(event) {
  try {
    const response = await fetch(event.request)
    if (response.status === 200) {
      const copy = response.clone()
      event.waitUntil(
        copy
          .json()
          .then(async (body) => {
            const userId = body?.user?.id ?? null
            const known = await find(DATA, SESSION_KEY).then((item) => item?.json())
            if (known && known.userId !== userId) await forgetAccount(userId)
            const safe = body?.session ? { ...body, session: { ...body.session, token: "" } } : body
            const cache = await caches.open(DATA)
            await cache.put(SESSION_KEY, Response.json({ userId, body: safe }))
          })
          .catch(() => undefined),
      )
    }
    return response
  } catch (error) {
    event.waitUntil(reportNoNetwork())
    const known = await find(DATA, SESSION_KEY).then((item) => item?.json())
    if (known) return Response.json(known.body ?? null)
    throw error
  }
}

async function forgetAccount(userId) {
  epoch += 1
  const pages = await caches.open(PAGES)
  const keys = await pages.keys()
  await Promise.all([
    ...keys.filter((key) => isPrivate(new URL(key.url).pathname)).map((key) => pages.delete(key)),
    caches.delete(DATA),
    caches.delete(MEDIA),
    caches.delete(MINE),
    caches.open(STATIC).then((cache) => cache.delete(STATE_KEY)),
  ])
  const data = await caches.open(DATA)
  await data.put(SESSION_KEY, Response.json({ userId, body: null }))
}

function mediaTarget(url, local) {
  if (!local) return url.protocol === "https:" && MEDIA_HOST.test(url.hostname) ? canonical(url.href) : null
  if (url.pathname.startsWith("/m/")) return url.origin + url.pathname
  if (url.pathname !== "/api/media" || url.searchParams.has("download")) return null
  const target = url.searchParams.get("url")
  return target ? canonical(target) : null
}

/**
 * Chave de cada arquivo: as capas do R2 viram /m/<caminho> no próprio site (como mediaSrc em lib/media-url.ts), que a
 * Vercel guarda em cache. Uma cópia só, venha o pedido do /m, do r2.dev ou do /api/media; e o download sai pelo /m.
 * Vídeo continua no r2.dev: o cache da Vercel não respeita Range.
 */
function canonical(address) {
  try {
    const url = new URL(address, self.location.origin)
    if (url.protocol === "https:" && R2_DEV_HOST.test(url.hostname) && /\.jpe?g$/i.test(url.pathname)) {
      return self.location.origin + "/m" + url.pathname
    }
    return url.href
  } catch {
    return address
  }
}

/**
 * Vídeo e capa: baixa inteiro uma vez e responde os pedaços que o player pede a partir da cópia.
 * Se não der para guardar, o pedido segue normal para a rede.
 */
async function media(event, target, local) {
  const copy = (await find(MINE, target)) ?? (await find(FEED, target)) ?? (await find(MEDIA, target))
  if (copy) return slice(event.request, await copy.blob(), copy.headers.get("content-type"))
  try {
    let pending = downloads.get(target)
    if (!pending) {
      // Arquivo do R2 sai do /m (cache da Vercel) mesmo quando o pedido veio do /api/media.
      const address = target.startsWith(self.location.origin + "/m/") ? target : local ? event.request.url : target
      pending = download(address).finally(() => downloads.delete(target))
      downloads.set(target, pending)
    }
    const started = epoch
    const { blob, type } = await pending
    event.waitUntil(
      save(MEDIA, target, new Response(blob, { headers: { "Content-Type": type } }), started).then(() =>
        trim(MEDIA, MAX_MEDIA),
      ),
    )
    return slice(event.request, blob, type)
  } catch {
    return fetch(event.request)
  }
}

async function download(address) {
  const response = await fetch(address, { mode: "cors", credentials: "same-origin" })
  if (response.status !== 200) throw new Error(String(response.status))
  return { blob: await response.blob(), type: response.headers.get("content-type") ?? "application/octet-stream" }
}

function slice(request, blob, type) {
  const headers = { "Content-Type": type ?? blob.type, "Accept-Ranges": "bytes" }
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "")
  if (!range || (!range[1] && !range[2])) {
    return new Response(blob, { headers: { ...headers, "Content-Length": String(blob.size) } })
  }
  const start = range[1] ? Number(range[1]) : Math.max(0, blob.size - Number(range[2]))
  const end = range[1] && range[2] ? Math.min(Number(range[2]), blob.size - 1) : blob.size - 1
  if (start > end) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${blob.size}` } })
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      ...headers,
      "Content-Range": `bytes ${start}-${end}/${blob.size}`,
      "Content-Length": String(end - start + 1),
    },
  })
}

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((key) => cache.delete(key)))
}

/** Capas e vídeos citados numa página, sem a versão do WhatsApp, que não toca no site. */
function mediaIn(html) {
  const text = html.replaceAll("%3A", ":").replaceAll("%2F", "/")
  const found = [
    ...(text.match(/https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/[^"'\\\s<>&]+/gi) ?? []),
    ...(text.match(/https:\/\/pub-[a-f0-9]{32}\.r2\.dev\/[^"'\\\s<>&]+/gi) ?? []),
    ...(text.match(/\/m\/stickers\/[^"'\\\s<>&]+/g) ?? []),
  ].map(canonical)
  return [...new Set(found)].filter((address) => !address.endsWith("-wa.mp4"))
}

async function storeMedia(cacheName, files, started) {
  const cache = await caches.open(cacheName)
  for (const address of files) {
    if (started !== epoch) return
    if (await cache.match(address)) continue
    try {
      const { blob, type } = await download(address)
      await save(cacheName, address, new Response(blob, { headers: { "Content-Type": type } }), started)
    } catch {
      // Fica sem esta; a próxima passada tenta de novo.
    }
  }
}

/**
 * Guarda as páginas e os arquivos delas para abrir sem internet. `full` (app instalado) guarda também o conversor de
 * vídeo e as figurinhas da conta. Numa versão nova, apaga os arquivos que nenhuma página usa mais.
 */
async function warm({ build, signedIn, full, resources }) {
  const started = epoch
  const state = (await find(STATIC, STATE_KEY).then((item) => item?.json())) ?? {}
  const changed = state.build !== build
  const fresh = Date.now() - (state.at ?? 0) < WARM_EVERY_MS
  if (!changed && fresh && state.signedIn === signedIn && (state.full || !full)) return

  const html = []
  let complete = true
  async function keep(path) {
    try {
      const response = await fetch(path, { credentials: "same-origin" })
      if (!isPage(response)) {
        // Página que manda para outro lugar (login de quem já entrou) ou que sumiu não tem o que guardar.
        if (!response.redirected && response.status !== 404) complete = false
        return ""
      }
      const text = await response.clone().text()
      await save(PAGES, path, response, started)
      html.push(text)
      return text
    } catch {
      complete = false
      return ""
    }
  }

  // Um dia depois, as cópias da home e do feed e as mídias delas são trocadas por outras.
  const oldFeed = changed || Boolean(full && !state.full) || Date.now() - (state.feedAt ?? 0) > FEED_EVERY_MS
  for (const path of PUBLIC_PAGES) if (!MIXED_PAGES.includes(path)) await keep(path)
  let feedAt = state.feedAt
  let feedFiles = null
  if (oldFeed) {
    const mixed = []
    for (const path of MIXED_PAGES) mixed.push(await keep(path))
    if (mixed.every(Boolean)) {
      // Sem o app instalado, só as capas: os vídeos tocam quando a pessoa ouvir com internet.
      feedFiles = mediaIn(mixed.join("")).filter((address) => full || !address.endsWith(".mp4"))
    }
  } else {
    // As páginas guardadas continuam valendo, e os arquivos delas também.
    for (const path of MIXED_PAGES) html.push((await find(PAGES, path).then((item) => item?.text())) ?? "")
  }
  const mine = []
  if (signedIn) {
    for (const path of PRIVATE_PAGES) mine.push(await keep(path))
    const packs = new Set(mine.join("").match(/\/pacotes\/[0-9a-f]{8}-[0-9a-f-]{27}/g))
    for (const path of packs) mine.push(await keep(path))
  }

  const assets = new Set([...resources, ...(html.join("").match(/\/_next\/static\/[^"'\\\s)<>]+/g) ?? [])])
  const statics = await caches.open(STATIC)
  for (const path of assets) {
    if (await statics.match(path, { ignoreVary: true })) continue
    try {
      const response = await fetch(path)
      if (response.status === 200) await save(STATIC, path, response)
      else complete = false
    } catch {
      complete = false
    }
  }

  // Daqui para baixo são downloads grandes: as páginas já abrem sem eles.
  if (feedFiles) {
    await storeMedia(FEED, feedFiles, started)
    const cache = await caches.open(FEED)
    for (const key of await cache.keys()) if (!feedFiles.includes(key.url)) await cache.delete(key)
    feedAt = Date.now()
  }
  if (full) {
    for (const path of ENGINE_FILES) {
      if (await find(ENGINE, path)) continue
      try {
        const response = await fetch(path)
        if (response.status === 200) await save(ENGINE, path, response, epoch)
        else complete = false
      } catch {
        complete = false
      }
    }
    await storeMedia(MINE, mediaIn(mine.join("")).slice(0, MAX_MINE), started)
    await trim(MINE, MAX_MINE)
  }

  if (started !== epoch) return
  if (changed && complete) {
    const used = new Set([...assets].map((path) => new URL(path, self.location.origin).href))
    for (const key of await statics.keys()) {
      if (key.url.includes("/_next/static/") && !used.has(key.url)) await statics.delete(key)
    }
  }
  if (complete) await statics.put(STATE_KEY, Response.json({ build, signedIn, full, feedAt, at: Date.now() }))
}
