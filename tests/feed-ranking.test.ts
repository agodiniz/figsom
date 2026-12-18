import assert from "node:assert/strict"
import test from "node:test"
import {
  decodeRankedCursor,
  diversify,
  encodeRankedCursor,
  isExplorable,
  newSessionId,
  parseSignals,
  personalScore,
  rankFeed,
  seededRandom,
  signalFromEvent,
  tasteFor,
  type Candidate,
} from "../lib/feed-ranking.ts"

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

function candidate(n: number, extra: Partial<Candidate> = {}): Candidate {
  return {
    id: ID(n),
    category: "memes",
    creator: null,
    house: true,
    createdAt: 0,
    quality: 0.1,
    exposure: 0,
    trend: 0,
    followed: false,
    seen: false,
    categoryTaste: 0,
    ...extra,
  }
}

test("seededRandom é estável e fica entre 0 e 1", () => {
  assert.equal(seededRandom("a", "b"), seededRandom("a", "b"))
  assert.notEqual(seededRandom("a", "b"), seededRandom("c", "b"))
  for (let n = 0; n < 50; n += 1) {
    const value = seededRandom("seed", ID(n))
    assert.ok(value >= 0 && value < 1)
  }
})

test("a nota manda: a figurinha muito melhor vem antes, qualquer que seja a sorte", () => {
  const list = [candidate(1, { quality: 0.05 }), candidate(2, { quality: 0.5 })]
  for (const seed of ["a", "b", "c", "d"]) assert.equal(rankFeed(list, seed, 10, { exploreEvery: 0, diversify: false })[0], ID(2))
})

test("já vista vai para o fim; de quem segue e da categoria preferida sobem", () => {
  const seen = candidate(1, { quality: 0.3, seen: true })
  const plain = candidate(2, { quality: 0.1 })
  assert.ok(personalScore(plain, "s") > personalScore(seen, "s"))
  const followed = candidate(3, { followed: true })
  const taste = candidate(4, { categoryTaste: 1 })
  const base = candidate(5)
  assert.ok(personalScore({ ...followed, id: base.id }, "s") > personalScore(base, "s"))
  assert.ok(personalScore({ ...taste, id: base.id }, "s") > personalScore(base, "s"))
})

test("rankFeed corta no limite e não repete", () => {
  const list = Array.from({ length: 30 }, (_, n) => candidate(n))
  const ids = rankFeed(list, "x", 10)
  assert.equal(ids.length, 10)
  assert.equal(new Set(ids).size, 10)
})

test("sinais do pedido: confere id e tipo e soma uma vez por tipo", () => {
  const counts = parseSignals({
    sinais: [
      { id: ID(1), tipo: "impressao" },
      { id: ID(1), tipo: "impressao" },
      { id: ID(1), tipo: "completo" },
      { id: "x", tipo: "play" },
      { id: ID(2), tipo: "hack" },
      { id: ID(2), tipo: "pulo" },
    ],
  })
  assert.deepEqual(counts?.get(ID(1)), { impressions: 1, plays: 0, completes: 1, skips: 0 })
  assert.deepEqual(counts?.get(ID(2)), { impressions: 0, plays: 0, completes: 0, skips: 1 })
  assert.equal(counts?.size, 2)
  assert.equal(parseSignals({ sinais: [] }), null)
  assert.equal(parseSignals(null), null)
  assert.equal(parseSignals({ sinais: Array.from({ length: 51 }, () => ({ id: ID(1), tipo: "play" })) }), null)
})

test("eventos do feed viram sinais", () => {
  assert.equal(signalFromEvent("feed_figurinha_vista", undefined), "impressao")
  assert.equal(signalFromEvent("feed_audio_tocado", {}), "play")
  assert.equal(signalFromEvent("feed_figurinha_tempo", { audio_completo: true, segundos_visivel: 1 }), "completo")
  assert.equal(signalFromEvent("feed_figurinha_tempo", { audio_completo: false, segundos_visivel: 1.5, segundos_audio: 0 }), "pulo")
  assert.equal(signalFromEvent("feed_figurinha_tempo", { audio_completo: false, segundos_visivel: 2, segundos_audio: 1.5 }), null)
  assert.equal(signalFromEvent("feed_figurinha_tempo", { audio_completo: false, segundos_visivel: 8, segundos_audio: 0 }), null)
  assert.equal(signalFromEvent("feed_reagiu", {}), null)
})

test("cursor do feed ranqueado", () => {
  const session = newSessionId()
  assert.deepEqual(decodeRankedCursor(encodeRankedCursor(session, 24)), { session, offset: 24, mode: "feed" })
  assert.deepEqual(decodeRankedCursor(encodeRankedCursor(session, 48, "explorar")), { session, offset: 48, mode: "explorar" })
  assert.equal(decodeRankedCursor(encodeRankedCursor("curta", 24)), null)
  assert.equal(decodeRankedCursor(encodeRankedCursor(session, -1)), null)
  assert.equal(decodeRankedCursor("lixo"), null)
  assert.equal(decodeRankedCursor(null), null)
})

test("gosto: categoria relativa à preferida, criador, tag e vizinha saturam", () => {
  const taste = {
    categories: new Map([["memes", 10], ["animais", 5]]),
    creators: new Map([["c1", 12]]),
    tags: new Map([["goku", 2]]),
    neighbors: new Map([[ID(9), 3]]),
  }
  assert.deepEqual(tasteFor(taste, { id: ID(9), category: "animais", creator: "c1", tags: ["goku", "x"] }), {
    categoryTaste: 0.5,
    creatorTaste: 1,
    tagTaste: 0.5,
    neighbor: 1,
  })
  assert.deepEqual(tasteFor(taste, { id: ID(1), category: null, creator: null }), {
    categoryTaste: 0,
    creatorTaste: 0,
    tagTaste: 0,
    neighbor: 0,
  })
})

test("o que a pessoa já mandou, pulou ou fez desce", () => {
  const base = candidate(1)
  for (const flag of ["sent", "skipped", "mine"] as const) {
    assert.ok(personalScore({ ...base, [flag]: true }, "s") < personalScore(base, "s"))
  }
})

test("lote de teste: nova e pouco vista entra a cada 5 posições, sem repetir", () => {
  const now = Date.UTC(2026, 11, 9)
  const old = Array.from({ length: 20 }, (_, n) => candidate(n, { quality: 0.5, exposure: 500, createdAt: now - 90 * 86_400_000 }))
  const fresh = Array.from({ length: 5 }, (_, n) => candidate(100 + n, { quality: 0.05, exposure: 0, createdAt: now - 86_400_000 }))
  const ids = rankFeed([...old, ...fresh], "s", 25, { now, diversify: false })
  assert.equal(new Set(ids).size, 25)
  const freshIds = new Set(fresh.map((item) => item.id))
  assert.ok(freshIds.has(ids[2]))
  assert.ok(freshIds.has(ids[7]))
  assert.ok(!freshIds.has(ids[0]) && !freshIds.has(ids[1]))
  // Sem o teste, as novas (nota baixa) ficam no fim.
  const plain = rankFeed([...old, ...fresh], "s", 25, { now, exploreEvery: 0, diversify: false })
  assert.ok(plain.slice(0, 20).every((id) => !freshIds.has(id)))
})

test("já vista, já enviada ou velha não entra no lote de teste", () => {
  const now = Date.UTC(2026, 11, 9)
  const recent = now - 86_400_000
  assert.ok(isExplorable(candidate(1, { createdAt: recent }), now))
  assert.ok(!isExplorable(candidate(1, { createdAt: recent, seen: true }), now))
  assert.ok(!isExplorable(candidate(1, { createdAt: recent, sent: true }), now))
  assert.ok(!isExplorable(candidate(1, { createdAt: recent, exposure: 40 }), now))
  assert.ok(!isExplorable(candidate(1, { createdAt: now - 60 * 86_400_000 }), now))
})

test("variedade: sem o mesmo criador perto, sem 3 da mesma categoria nem 4 da casa seguidas", () => {
  const list: Candidate[] = [
    candidate(1, { creator: "a", house: false, category: "memes" }),
    candidate(2, { creator: "a", house: false, category: "memes" }),
    candidate(3, { category: "memes" }),
    candidate(4, { category: "memes" }),
    candidate(5, { category: "memes" }),
    candidate(6, { category: "animais" }),
    candidate(7, { category: "futebol" }),
    candidate(8, { creator: "b", house: false, category: "animais" }),
  ]
  const out = diversify(list)
  assert.equal(out.length, list.length)
  assert.equal(new Set(out.map((item) => item.id)).size, list.length)
  for (let index = 1; index < out.length; index += 1) {
    const recent = out.slice(Math.max(0, index - 3), index)
    if (out[index].creator) assert.ok(!recent.some((item) => item.creator === out[index].creator), `criador repetido em ${index}`)
  }
  for (let index = 2; index < out.length; index += 1) {
    const run = out.slice(index - 2, index + 1)
    assert.ok(!run.every((item) => item.category === run[0].category), `3 de ${run[0].category} seguidas em ${index}`)
  }
  // Sem outra saída, a fila anda do mesmo jeito.
  const same = [candidate(1), candidate(2), candidate(3), candidate(4)]
  assert.deepEqual(diversify(same).map((item) => item.id), same.map((item) => item.id))
})

test("no Explorar, o que está em alta pesa mais que no feed", () => {
  const hot = candidate(1, { trend: 6 })
  const cold = candidate(1)
  const gainFeed = personalScore(hot, "s", "feed") / personalScore(cold, "s", "feed")
  const gainExplore = personalScore(hot, "s", "explorar") / personalScore(cold, "s", "explorar")
  assert.ok(gainFeed > 1)
  assert.ok(gainExplore > gainFeed)
})

test("applyViewer marca o que é de quem vê e tira as excluídas", async () => {
  const { applyViewer } = await import("../lib/feed-ranking.ts")
  const base = [1, 2, 3, 4].map((n) => ({
    id: ID(n),
    category: "memes",
    creator: n === 4 ? "eu" : `c${n}`,
    house: false,
    createdAt: 0,
    quality: 1,
    exposure: 0,
    trend: 0,
    tags: [],
  }))
  const out = applyViewer(
    base,
    { userId: "eu", seen: [ID(1).slice(0, 8)] },
    { followed: ["c2"], viewed: [], skipped: [ID(2)], sent: [ID(3)] },
    [ID(3)],
  )
  assert.deepEqual(out.map((item) => item.id), [ID(1), ID(2), ID(4)])
  // O cookie guarda os 8 primeiros caracteres: todas as ID(n) daqui começam iguais, então todas contam como vistas.
  assert.equal(out[0].seen, true)
  assert.equal(out[1].followed, true)
  assert.equal(out[1].skipped, true)
  assert.equal(out[2].mine, true)
  assert.equal(out[0].followed, false)
})
