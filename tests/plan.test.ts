/**
 * Plano Ilimitado: a configuração é a mesma no site e no bot, e (com um Postgres local) o Pix do plano ativa uma vez,
 * soma sobre o período atual e o estorno devolve só o que não passou. Para os testes de banco:
 *   DATABASE_URL=postgres://…@127.0.0.1:…/…  NODE_OPTIONS="--import ./tests/support/neon-local.mjs"  npm test
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { DEFAULT_CONFIG as botDefaults, parseConfig as botParse } from "../bot/src/app-config.ts"
import { invitePhoneHash as botPhoneHash } from "../bot/src/credits.ts"
import { createLinkQuota, linkKeyHash as botLinkKey } from "../bot/src/shared-limits.ts"
import { DEFAULT_CONFIG, parseConfig } from "../lib/app-config.ts"
import { invitePhoneHash } from "../lib/invites.ts"
import { linkKeyHash, newDevice, readDevice, takeLink } from "../lib/link-quota.ts"
import { findPlanOption } from "../lib/plan.ts"
import { findOfferPoint, monthlyCents, PLAN_OPTIONS } from "../lib/plan-options.ts"

// Só um banco local: os testes criam e apagam contas.
const url = process.env.DATABASE_URL ?? ""
const local = /@(127\.0\.0\.1|localhost)[:/]/.test(url)

test("site e bot leem a mesma configuração, com os mesmos padrões da migração", () => {
  assert.deepEqual(DEFAULT_CONFIG, botDefaults)
  const sql = readFileSync(new URL("../sql/040_plano_ilimitado.sql", import.meta.url), "utf8")
  const rows = [...sql.matchAll(/\('([a-z_]+)',\s*'([^']*)'(?:::jsonb)?\)/g)].map(([, key, value]) => ({
    key: key!,
    value: JSON.parse(value!),
  }))
  assert.ok(rows.length === 11, `linhas lidas: ${rows.length}`)
  // A volta aos créditos (sql/043) troca os envios por dia uma vez; o resto fica como a 040 deixou.
  const volta = readFileSync(new URL("../sql/043_volta_creditos.sql", import.meta.url), "utf8")
  for (const [, value, key] of volta.matchAll(/SET value = '([^']*)'\s+WHERE key = '([a-z_]+)'/g)) {
    rows.find((row) => row.key === key)!.value = JSON.parse(value!)
  }
  assert.deepEqual(parseConfig(rows), DEFAULT_CONFIG)
  assert.deepEqual(botParse(rows), DEFAULT_CONFIG)
})

test("valor estragado na configuração cai no padrão, dos dois lados", () => {
  const bad = [
    { key: "envios_dia_com_conta", value: -5 },
    { key: "links_dia_plano", value: "muitos" },
    { key: "planos", value: { mensal: { valor: 0, dias: 30 } } },
  ]
  assert.deepEqual(parseConfig(bad), DEFAULT_CONFIG)
  assert.deepEqual(botParse(bad), DEFAULT_CONFIG)
})

test("os hashes de link e de telefone batem entre o site e o bot", () => {
  assert.equal(linkKeyHash("user:abc"), botLinkKey("user:abc"))
  assert.equal(invitePhoneHash("551187654321"), botPhoneHash("5511987654321"))
})

test("opção e ponto vindos de fora são filtrados; o mensal custa o preço cheio por mês", () => {
  assert.equal(findPlanOption("anual"), "anual")
  assert.equal(findPlanOption("vitalicio"), null)
  assert.equal(findOfferPoint("limite_link"), "limite_link")
  assert.equal(findOfferPoint("<script>"), "perfil")
  assert.equal(monthlyCents(DEFAULT_CONFIG.planos.mensal), 990)
  for (const option of PLAN_OPTIONS.slice(1)) assert.ok(monthlyCents(DEFAULT_CONFIG.planos[option]) < 990)
})

test("o cookie do aparelho só vale com a assinatura", () => {
  const device = newDevice()
  assert.equal(readDevice(`a=1; figsom_aparelho=${device.cookie}`), device.id)
  assert.equal(readDevice(`figsom_aparelho=${device.id}.falso`), null)
  assert.equal(readDevice(`figsom_aparelho=${crypto.randomUUID()}.${device.cookie.split(".")[1]}`), null)
  assert.equal(readDevice(null), null)
})

test("banco: Pix do plano, estorno, convite e cota de link", { skip: !local }, async (t) => {
  const { default: pg } = await import("pg")
  const db = new pg.Client({ connectionString: url })
  await db.connect()
  const ids: string[] = []
  const one = async (sql: string, values: unknown[] = []) => (await db.query(sql, values)).rows[0]
  const user = async (phone: string | null = null, verified = false) => {
    const id = `plan-test-${crypto.randomUUID()}`
    ids.push(id)
    await db.query(
      `INSERT INTO "user" (id, name, email, "emailVerified", phone, "phoneVerified", "createdAt", "updatedAt")
       VALUES ($1, 'Teste', $2, false, $3, $4, NOW(), NOW())`,
      [id, `${id}@exemplo.test`, phone, verified],
    )
    return id
  }
  const order = async (userId: string, days: number, amount: number) => {
    const pix = `pix-${crypto.randomUUID()}`
    await db.query(
      `INSERT INTO plan_orders (id, "userId", opcao, dias, "amountCents", "pixId") VALUES ($1, $2, 'mensal', $3, $4, $5)`,
      [crypto.randomUUID(), userId, days, amount, pix],
    )
    return pix
  }
  const daysLeft = async (id: string) =>
    Number(
      (await one(`SELECT COALESCE(EXTRACT(EPOCH FROM plano_ativo_ate - NOW()) / 86400, 0) AS d FROM "user" WHERE id = $1`, [id])).d,
    )
  const paid = async (pix: string, amount: number) =>
    (await db.query("SELECT * FROM figsom_plan_paid($1, $2)", [pix, amount])).rows.length

  try {
    await t.test("valor errado não ativa; o aviso repetido vale uma vez; renovar soma", async (renew) => {
      const id = await user()
      const first = await order(id, 30, 990)
      assert.equal(await paid(first, 1), 0)
      assert.equal(await daysLeft(id), 0)
      assert.equal(await paid(first, 990), 1)
      assert.equal(await paid(first, 990), 0)
      assert.ok(Math.abs((await daysLeft(id)) - 30) < 0.1)
      const second = await order(id, 90, 1990)
      assert.equal(await paid(second, 1990), 1)
      assert.ok(Math.abs((await daysLeft(id)) - 120) < 0.1)

      await renew.test("estorno tira o período do pedido, uma vez", async () => {
        const refund = async (pix: string) => (await one("SELECT figsom_plan_refund($1) AS done", [pix])).done
        assert.equal(await refund(second), true)
        assert.equal(await refund(second), false)
        assert.ok(Math.abs((await daysLeft(id)) - 30) < 0.1)
      })
    })

    await t.test("avisos ao mesmo tempo somam cada pedido uma vez", async () => {
      const id = await user()
      const pix = await Promise.all([order(id, 30, 990), order(id, 30, 990)])
      const clients = await Promise.all(
        [0, 1, 2, 3].map(async () => {
          const client = new pg.Client({ connectionString: url })
          await client.connect()
          return client
        }),
      )
      try {
        await Promise.all(clients.map((client, i) => client.query("SELECT * FROM figsom_plan_paid($1, 990)", [pix[i % 2]])))
      } finally {
        await Promise.all(clients.map((client) => client.end()))
      }
      assert.ok(Math.abs((await daysLeft(id)) - 60) < 0.1)
    })

    await t.test("convite: só número novo dá créditos, até o teto", async () => {
      const inviter = await user()
      const balance = async () =>
        Number((await one(`SELECT COALESCE(SUM(delta), 0) AS b FROM credit_ledger WHERE "userId" = $1`, [inviter])).b)
      const phone = () => `55119${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`
      const invite = async (number: string) => {
        const id = await user(number, true)
        await db.query(`INSERT INTO invites ("inviterId", "inviteeId") VALUES ($1, $2)`, [inviter, id])
        return (await one("SELECT figsom_phone_confirmed($1, 15, 2) AS inviter", [id])).inviter
      }
      const first = phone()
      assert.equal(await invite(first), inviter)
      assert.equal(await balance(), 15)
      // O mesmo número, sem o 9, em outra conta: nada.
      await db.query(`UPDATE "user" SET phone = NULL WHERE phone = $1`, [first])
      assert.equal(await invite(first.slice(0, 4) + first.slice(5)), null)
      assert.equal(await invite(phone()), inviter)
      assert.equal(await invite(phone()), null, "teto de 2")
      assert.equal(await balance(), 30)
    })

    await t.test("cota de link: conta e bot dividem o contador, e a vaga volta quando falha", async () => {
      const subject = `user:${await user()}`
      const bot = createLinkQuota(url, () => undefined)
      const site = await takeLink(subject, 2)
      assert.ok(site.ok)
      assert.ok((await bot.take(subject, 2)).ok)
      assert.equal((await takeLink(subject, 2)).ok, false)
      if (site.ok) await site.release()
      assert.ok((await takeLink(subject, 2)).ok)
      await db.query(`DELETE FROM bot_hits WHERE "keyHash" = $1`, [linkKeyHash(subject)])
    })

    await t.test("cota de link: pedidos ao mesmo tempo não passam do limite", async () => {
      const subject = `aparelho:${crypto.randomUUID()}`
      const slots = await Promise.all(Array.from({ length: 12 }, () => takeLink(subject, 3)))
      assert.equal(slots.filter((slot) => slot.ok).length, 3)
      await db.query(`DELETE FROM bot_hits WHERE "keyHash" = $1`, [linkKeyHash(subject)])
    })
  } finally {
    await db.query(`DELETE FROM "user" WHERE id = ANY($1)`, [ids])
    await db.end()
  }
})
