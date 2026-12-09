import assert from "node:assert/strict"
import test from "node:test"
import {
  depthMilestone,
  feedOpenOrigin,
  feedStickerProps,
  authorKind,
  tagOrigin,
  firstView,
  parseFeedContext,
  sharedFrom,
  WatchClock,
  type ViewStore,
} from "../lib/feed-analytics.ts"
import { authorKey } from "../lib/analytics-server.ts"
import { hoursSince } from "../lib/analytics-feed-server.ts"

function memoryStore(): ViewStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) }
}

test("propriedades comuns do feed: id, criador, categoria, superfície e posição", () => {
  const sticker = { id: "bd9f850d-0000-4000-8000-000000000001", category: "memes", author: "a_123", isMine: false }
  assert.deepEqual(feedStickerProps(sticker, { superficie: "assistir", posicao: 3 }), {
    figurinha_id: sticker.id,
    autor_id: "a_123",
    categoria: "memes",
    eh_autor: false,
    autor_tipo: "anonimo",
    segue_autor: false,
    superficie: "assistir",
    posicao: 3,
  })
  const props = feedStickerProps({ id: "x", category: null }, null)
  assert.equal(props.superficie, "outra")
  assert.equal(props.autor_id, null)
  assert.equal(props.posicao, null)
})

test("o contexto do pedido só aceita valores conhecidos", () => {
  assert.deepEqual(parseFeedContext({ superficie: "mosaico", posicao: 4, via: "duplo_toque", ph: "0193abc-def" }), {
    superficie: "mosaico",
    posicao: 4,
    via: "duplo_toque",
    ph: "0193abc-def",
  })
  assert.deepEqual(parseFeedContext({ superficie: "inventada", posicao: 2.5, via: "grito", ph: "tem espaço" }), {
    superficie: "outra",
    posicao: null,
    via: null,
    ph: null,
  })
  assert.deepEqual(parseFeedContext(undefined), { superficie: "outra", posicao: null, via: null, ph: null })
  assert.equal(parseFeedContext({ posicao: 0 }).posicao, null)
  assert.equal(parseFeedContext({ ph: "x".repeat(201) }).ph, null)
})

test("figurinha vista duas vezes na mesma sessão gera uma vista por superfície", () => {
  const store = memoryStore()
  const memory = new Set<string>()
  assert.equal(firstView(store, "a", "mosaico", memory), true)
  assert.equal(firstView(store, "a", "mosaico", memory), false)
  assert.equal(firstView(store, "a", "assistir", memory), true)
  // Outra aba da mesma sessão (memória vazia) lê do armazenamento.
  assert.equal(firstView(store, "a", "mosaico", new Set()), false)
  // Sem armazenamento, vale a memória.
  const only = new Set<string>()
  assert.equal(firstView(null, "b", "mosaico", only), true)
  assert.equal(firstView(null, "b", "mosaico", only), false)
})

test("profundidade sai a cada 10 posições novas", () => {
  assert.equal(depthMilestone(0, 9), null)
  assert.equal(depthMilestone(0, 10), 10)
  assert.equal(depthMilestone(10, 15), null)
  assert.equal(depthMilestone(10, 23), 20)
  assert.equal(depthMilestone(20, 12), null)
})

test("relógio do modo Assistir: tempo na tela, tempo com som, voltas e ouvido até o fim", () => {
  const clock = new WatchClock()
  clock.show(0)
  clock.audio(true, 1000)
  clock.loop(false)
  clock.loop(true)
  clock.audio(false, 4000)
  // Som sem a figurinha na tela não conta.
  clock.hide(6000)
  clock.audio(true, 6500)
  clock.show(7000)
  assert.deepEqual(clock.finish(8000), {
    segundos_visivel: 7,
    segundos_audio: 3,
    audio_completo: true,
    repeticoes: 2,
  })
  // Zera depois de mandar.
  assert.deepEqual(clock.finish(9000), { segundos_visivel: 0, segundos_audio: 0, audio_completo: false, repeticoes: 0 })
})

test("origem de quem abre o feed", () => {
  const host = "figurinhascomaudio.com.br"
  assert.equal(feedOpenOrigin("?ref=abc12345&canal=nativo", "", host), "compartilhamento")
  assert.equal(feedOpenOrigin("?utm_medium=bot", "", host), "bot")
  assert.equal(feedOpenOrigin("", "", host, "/"), "home")
  assert.equal(feedOpenOrigin("", "", host, "/criar"), "site")
  assert.equal(feedOpenOrigin("", `https://${host}/`, host), "home")
  assert.equal(feedOpenOrigin("", "https://www.google.com/", host), "externo")
  assert.equal(feedOpenOrigin("", "", host), "direto")
})

test("link compartilhado: ref válido e canal conhecido", () => {
  assert.deepEqual(sharedFrom("?ref=bd9f850d-1111&canal=copiar_link"), { ref: "bd9f850d-1111", canal: "copiar_link" })
  assert.deepEqual(sharedFrom("?ref=bd9f850d-1111&canal=sms"), { ref: "bd9f850d-1111", canal: null })
  assert.equal(sharedFrom("?ref=<script>"), null)
  assert.equal(sharedFrom(""), null)
})

test("chave do criador é estável e não mostra o id da conta", () => {
  const key = authorKey("conta-123")
  assert.match(key ?? "", /^a_[0-9a-f]{16}$/)
  assert.equal(authorKey("conta-123"), key)
  assert.notEqual(authorKey("conta-124"), key)
  assert.ok(!key?.includes("conta"))
  assert.equal(authorKey(null), null)
})

test("horas desde a primeira denúncia", () => {
  const now = Date.parse("2026-12-08T12:00:00Z")
  assert.equal(hoursSince("2026-12-08T09:30:00Z", now), 2.5)
  assert.equal(hoursSince(null, now), null)
  assert.equal(hoursSince("não é data", now), null)
})

test("tipo de autor: casa, perfil ou anônimo, e segue_autor só para perfil seguido", () => {
  assert.equal(authorKind(null), "anonimo")
  assert.equal(authorKind(undefined), "anonimo")
  assert.equal(authorKind({ house: true }), "casa")
  assert.equal(authorKind({ following: false }), "perfil")
  const followed = feedStickerProps({ id: "x", category: null, creator: { following: true } }, { superficie: "para_voce", posicao: 1 })
  assert.equal(followed.autor_tipo, "perfil")
  assert.equal(followed.segue_autor, true)
  const house = feedStickerProps({ id: "y", category: null, creator: { house: true, following: true } }, null)
  assert.equal(house.autor_tipo, "casa")
  assert.equal(house.segue_autor, false)
})

test("origem da #tag aberta: só valores conhecidos, o resto é link", () => {
  assert.equal(tagOrigin("busca"), "busca")
  assert.equal(tagOrigin("cartao"), "cartao")
  assert.equal(tagOrigin("figurinha"), "figurinha")
  assert.equal(tagOrigin("inventado"), "link")
  assert.equal(tagOrigin(null), "link")
})
