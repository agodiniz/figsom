/**
 * Cartão de Natal: regras, código do link e (com um Postgres local, ver tests/plan.test.ts) o Pix do cartão e o
 * estorno.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { parseCardCode, parsePackCode } from "../bot/src/request.ts"
import { CARD_CODE, cardRequestText, newCardCode, publishProblem } from "../lib/card-rules.ts"

test("o bot reconhece o código do cartão e não o confunde com o de um pacote", () => {
  const code = newCardCode()
  assert.match(code, CARD_CODE)
  assert.equal(parseCardCode(cardRequestText(code)), code)
  assert.equal(parsePackCode(cardRequestText(code)), undefined)
  assert.equal(parseCardCode(`PACOTE-${crypto.randomUUID()}`), undefined)
})

test("o link só sai com o cartão completo e dentro do que o cartão comprado permite", () => {
  const card = { recipient: "Marina", sender: "Tiago", message: "Feliz Natal!", envelope: "vermelho" as const, count: 3 }
  assert.equal(publishProblem(card, "lembranca"), null)
  assert.match(publishProblem({ ...card, count: 2 }, "presente")!, /pelo menos 3/)
  assert.match(publishProblem({ ...card, count: 7 }, "lembranca")!, /até 6/)
  assert.equal(publishProblem({ ...card, count: 7 }, "presente"), null)
  assert.match(publishProblem({ ...card, envelope: "verde" }, "lembranca")!, /vermelho/)
  assert.match(publishProblem({ ...card, message: "  " }, "presente")!, /dedicatória/)
})

const url = process.env.DATABASE_URL ?? ""
const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url)

test("banco: o Pix do cartão ativa uma vez e o estorno desfaz", { skip: !local }, async () => {
  const { default: pg } = await import("pg")
  const db = new pg.Client({ connectionString: url })
  await db.connect()
  const user = `card-test-${crypto.randomUUID()}`
  const [card, pix] = [crypto.randomUUID(), `pix-${crypto.randomUUID()}`]
  const one = async (sql: string, values: unknown[]) => (await db.query(sql, values)).rows[0]
  try {
    await db.query(
      `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
       VALUES ($1, 'Teste', $2, false, NOW(), NOW())`,
      [user, `${user}@exemplo.test`],
    )
    await db.query(`INSERT INTO cards (id, code, "userId") VALUES ($1, $2, $3)`, [card, newCardCode(), user])
    await db.query(
      `INSERT INTO card_orders (id, "cardId", "userId", tier, "amountCents", "bonusDays", "pixId")
       VALUES ($1, $2, $3, 'presente', 2990, 30, $4)`,
      [crypto.randomUUID(), card, user, pix],
    )
    const paid = async (amount: number) => (await db.query(`SELECT * FROM figsom_card_paid($1, $2)`, [pix, amount])).rowCount
    assert.equal(await paid(100), 0)
    assert.equal(await paid(2990), 1)
    assert.equal(await paid(2990), 0)
    const days = () => one(`SELECT EXTRACT(EPOCH FROM plano_ativo_ate - NOW()) / 86400 AS d FROM "user" WHERE id = $1`, [user])
    assert.equal(Math.round(Number((await days()).d)), 30)
    assert.equal((await one(`SELECT tier FROM cards WHERE id = $1`, [card])).tier, "presente")
    assert.equal((await one(`SELECT figsom_card_refund($1) AS done`, [pix])).done, true)
    assert.equal((await one(`SELECT "paidAt" FROM cards WHERE id = $1`, [card])).paidAt, null)
    assert.ok(Number((await days()).d) < 1)
  } finally {
    await db.query(`DELETE FROM "user" WHERE id = $1`, [user])
    await db.end()
  }
})
