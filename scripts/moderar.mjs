// Decide uma denúncia e avisa o PostHog (feed_denuncia_resolvida e, quando sai do ar, feed_conteudo_removido).
// Faz o mesmo que o SQL da seção Moderação do README, numa transação.
//
//   npm run moderar -- figurinha <id> manter     volta ao ar e zera as denúncias
//   npm run moderar -- figurinha <id> remover    apaga do banco (os arquivos no R2 continuam: apague à mão)
//   npm run moderar -- comentario <id> manter    volta ao ar (menos o apagado pelo autor) e zera as denúncias
//   npm run moderar -- comentario <id> remover   apaga o comentário e as respostas
//
// Pede DATABASE_URL e, para o evento, NEXT_PUBLIC_POSTHOG_KEY (lidos do .env). Sem a chave, decide sem o evento.
// Nenhum texto de comentário nem de denúncia vai para o PostHog: só ids, motivo e horas.
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { createInterface } from "node:readline/promises"
import { fileURLToPath } from "node:url"
import pg from "pg"

loadEnv(join(dirname(fileURLToPath(import.meta.url)), "..", ".env"))

const [target, id, decision] = process.argv.slice(2)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
if (!["figurinha", "comentario"].includes(target) || !UUID.test(id ?? "") || !["manter", "remover"].includes(decision)) {
  console.error("Uso: npm run moderar -- <figurinha|comentario> <id> <manter|remover>")
  process.exit(1)
}

const url = process.env.DATABASE_URL?.trim()
if (!url) {
  console.error("Defina DATABASE_URL antes de moderar.")
  process.exit(1)
}

const client = new pg.Client({ connectionString: url })

try {
  await client.connect()
  const facts = target === "figurinha" ? await stickerFacts(id) : await commentFacts(id)
  if (!facts) {
    console.error(target === "figurinha" ? "Figurinha não encontrada." : "Comentário não encontrado.")
    process.exitCode = 1
  } else {
    console.log(describe(facts))
    if (target === "comentario" && decision === "manter" && facts.deletedAt) {
      console.error("O autor apagou esse comentário: ele não volta. Use remover.")
      process.exitCode = 1
    } else if (await confirm(`${decision === "remover" ? "Remover" : "Manter"} ${target} ${id}? Digite sim: `)) {
      await client.query("BEGIN")
      await apply()
      await client.query("COMMIT")
      console.log("Feito.")
      if (target === "figurinha" && decision === "remover") {
        console.log(`Apague também no R2: stickers/${id}.mp4, stickers/${id}-wa.mp4, stickers/${id}-wa-selo.mp4 e stickers/${id}.jpg.`)
      }
      await sendEvents(facts)
    } else {
      console.log("Nada mudou.")
    }
  }
} catch (error) {
  await client.query("ROLLBACK").catch(() => undefined)
  const message = error instanceof Error ? error.message : "falha desconhecida"
  console.error(message.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://redacted"))
  process.exitCode = 1
} finally {
  await client.end().catch(() => undefined)
}

async function stickerFacts(stickerId) {
  const { rows } = await client.query(
    `SELECT s.id, s.category, s."userId", s."hiddenAt",
       (SELECT min(r."createdAt") FROM sticker_reports r WHERE r."stickerId" = s.id) AS "firstReportAt",
       (SELECT r.reason FROM sticker_reports r WHERE r."stickerId" = s.id
         GROUP BY r.reason ORDER BY count(*) DESC, r.reason LIMIT 1) AS reason,
       (SELECT count(*) FROM sticker_reports r WHERE r."stickerId" = s.id)::int AS reports
     FROM stickers s WHERE s.id = $1`,
    [stickerId],
  )
  return rows[0] ? { ...rows[0], stickerId: rows[0].id, commentId: null } : null
}

async function commentFacts(commentId) {
  const { rows } = await client.query(
    `SELECT c.id, c."stickerId", c."hiddenAt", c."deletedAt", s.category, s."userId",
       (SELECT min(r."createdAt") FROM comment_reports r WHERE r."commentId" = c.id) AS "firstReportAt",
       (SELECT r.reason FROM comment_reports r WHERE r."commentId" = c.id
         GROUP BY r.reason ORDER BY count(*) DESC, r.reason LIMIT 1) AS reason,
       (SELECT count(*) FROM comment_reports r WHERE r."commentId" = c.id)::int AS reports
     FROM sticker_comments c JOIN stickers s ON s.id = c."stickerId" WHERE c.id = $1`,
    [commentId],
  )
  return rows[0] ? { ...rows[0], commentId: rows[0].id } : null
}

function describe(facts) {
  const state = facts.hiddenAt ? "fora do ar" : "no ar"
  const reason = facts.reason ? `, motivo mais dado: ${facts.reason}` : ""
  return `${target === "figurinha" ? "Figurinha" : "Comentário"} ${state}, ${facts.reports} denúncia(s)${reason}.`
}

async function apply() {
  if (target === "figurinha") {
    if (decision === "manter") {
      await client.query(`UPDATE stickers SET "hiddenAt" = NULL WHERE id = $1`, [id])
      await client.query(`DELETE FROM sticker_reports WHERE "stickerId" = $1`, [id])
    } else {
      await client.query(`DELETE FROM stickers WHERE id = $1`, [id])
    }
    return
  }
  if (decision === "manter") {
    await client.query(`UPDATE sticker_comments SET "hiddenAt" = NULL WHERE id = $1 AND "deletedAt" IS NULL`, [id])
    await client.query(`DELETE FROM comment_reports WHERE "commentId" = $1`, [id])
  } else {
    await client.query(`DELETE FROM sticker_comments WHERE id = $1`, [id])
  }
}

/** O mesmo hash de authorKey em lib/analytics-server.ts: o autor_id bate com o dos outros eventos. */
function authorKey(userId) {
  if (!userId) return null
  return `a_${createHash("sha256").update(`figsom-autor:${userId}`).digest("hex").slice(0, 16)}`
}

function hoursSince(date) {
  if (!date) return null
  return Math.round(((Date.now() - new Date(date).getTime()) / 3_600_000) * 10) / 10
}

async function sendEvents(facts) {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim()
  if (!key) {
    console.log("Sem NEXT_PUBLIC_POSTHOG_KEY: o PostHog não ficou sabendo.")
    return
  }
  const region = process.env.NEXT_PUBLIC_POSTHOG_REGION === "eu" ? "eu" : "us"
  const hours = hoursSince(facts.firstReportAt)
  const common = {
    figurinha_id: facts.stickerId,
    autor_id: authorKey(facts.userId),
    categoria: facts.category ?? null,
    alvo: target,
    comentario_id: facts.commentId,
    motivo: facts.reason ?? null,
  }
  const events = []
  if (facts.reports > 0) {
    events.push([
      "feed_denuncia_resolvida",
      { ...common, decisao: decision === "remover" ? "removido" : "mantido", horas_ate_decisao: hours, qtd_denuncias: facts.reports },
    ])
  }
  // Já fora do ar pela regra automática: a remoção foi contada na hora (removido_por automatico).
  if (decision === "remover" && !facts.hiddenAt) {
    events.push(["feed_conteudo_removido", { ...common, removido_por: "moderador", horas_ate_remocao: hours }])
  }
  for (const [event, properties] of events) {
    try {
      const response = await fetch(`https://${region}.i.posthog.com/i/v0/e/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: key,
          event,
          // O mesmo FEED_SYSTEM_ID de lib/analytics-server.ts.
          distinct_id: "figsom-moderacao",
          timestamp: new Date().toISOString(),
          properties: { ...properties, $lib: "figsom-moderacao", $process_person_profile: false },
        }),
        signal: AbortSignal.timeout(5000),
      })
      console.log(response.ok ? `${event} enviado.` : `PostHog recusou ${event}: ${response.status}`)
    } catch (error) {
      console.log(`Não consegui mandar ${event}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}

async function confirm(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return (await rl.question(question)).trim().toLowerCase() === "sim"
  } finally {
    rl.close()
  }
}

function loadEnv(path) {
  let text = ""
  try {
    text = readFileSync(path, "utf8")
  } catch {
    return
  }
  for (const line of text.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (!process.env[key]) process.env[key] = value
  }
}
