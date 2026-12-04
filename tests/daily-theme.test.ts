import assert from "node:assert/strict"
import test from "node:test"
import { DAILY_THEMES, dailyTheme, themeDay } from "../lib/daily-theme.ts"

test("the day of the theme follows Brazil's clock, not UTC", () => {
  // 02:00 UTC do dia 5 ainda é 23:00 do dia 4 em Brasília.
  assert.equal(themeDay(new Date("2026-12-05T02:00:00Z")), "2026-12-04")
  assert.equal(themeDay(new Date("2026-12-05T03:30:00Z")), "2026-12-05")
})

test("one theme per day, the next one the day after, back to the start after the list", () => {
  assert.equal(dailyTheme("2026-12-04"), dailyTheme("2026-12-04"))
  assert.notEqual(dailyTheme("2026-12-04"), dailyTheme("2026-12-05"))
  const start = DAILY_THEMES.indexOf(dailyTheme("2026-01-01"))
  const later = new Date(Date.UTC(2026, 0, 1 + DAILY_THEMES.length)).toISOString().slice(0, 10)
  assert.equal(DAILY_THEMES.indexOf(dailyTheme(later)), start)
  assert.ok(DAILY_THEMES.includes(dailyTheme("data ruim")))
})
