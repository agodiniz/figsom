import assert from "node:assert/strict"
import test from "node:test"
import {
  changeSpeed,
  clampCover,
  initialTrim,
  maxSpan,
  moveHandle,
  pixelsPerSecond,
  rangeLabel,
  rubberBand,
  scrollTrim,
  stripFrameCount,
  stripFrameTimes,
} from "../lib/trim.ts"

const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`)

test("trim starts at 0 with 5 s, or the whole video when shorter", () => {
  assert.deepEqual(initialTrim(12.4), { view: 0, start: 0, end: 5 })
  assert.deepEqual(initialTrim(3), { view: 0, start: 0, end: 3 })
})

test("the frame always holds 5 s of sticker", () => {
  close(maxSpan(1, 12.4), 5)
  close(maxSpan(2, 12.4), 10)
  close(maxSpan(3, 12.4), 12.4)
  close(pixelsPerSecond(350, 1), 70)
  close(pixelsPerSecond(350, 2), 35)
})

test("scrolling moves the trim and stops at the ends with overflow for the elastic", () => {
  const moved = scrollTrim(initialTrim(12.4), 1.4, 12.4)
  close(moved.state.start, 1.4)
  close(moved.state.end, 6.4)
  close(moved.overflow, 0)
  const past = scrollTrim(moved.state, 10, 12.4)
  close(past.state.end, 12.4)
  close(past.overflow, 10 - 6)
  const back = scrollTrim(initialTrim(12.4), -1, 12.4)
  close(back.state.start, 0)
  close(back.overflow, -1)
})

test("handles shrink inside the frame, never stretch past 5 s, keep 0.4 s", () => {
  const trim = initialTrim(12.4)
  close(moveHandle(trim, "end", 3, 1, 12.4).end, 3)
  close(moveHandle(trim, "end", 9, 1, 12.4).end, 5)
  close(moveHandle(trim, "start", 4.9, 1, 12.4).start, 4.6)
  close(moveHandle(trim, "start", -2, 1, 12.4).start, 0)
  const shrunk = moveHandle(trim, "start", 2, 1, 12.4)
  close(moveHandle(shrunk, "end", 9, 1, 12.4).end, 5)
})

test("speed keeps the sticker length and fits more of the video", () => {
  const doubled = changeSpeed({ view: 0, start: 2, end: 7 }, 1, 2, 30)
  assert.deepEqual(doubled, { view: 2, start: 2, end: 12 })
  const back = changeSpeed(doubled, 2, 1, 30)
  close(back.start, 2)
  close(back.end, 7)
  const short = changeSpeed({ view: 0, start: 1, end: 3 }, 1, 1.5, 30)
  close(short.end - short.start, 3)
  const nearEnd = changeSpeed({ view: 8, start: 8, end: 12.4 }, 1, 3, 12.4)
  close(nearEnd.end, 12.4)
  close(nearEnd.start, 0)
  const whole = changeSpeed({ view: 0, start: 0, end: 5 }, 1, 3, 12.4)
  close(whole.start, 0)
  close(whole.end, 12.4)
})

test("cover, labels, elastic and frame times", () => {
  close(clampCover(9, { start: 1, end: 6 }), 5.95)
  close(clampCover(0, { start: 1, end: 6 }), 1)
  assert.equal(rangeLabel(1.4, 6.4), "1,4s a 6,4s")
  assert.equal(rubberBand(0), 0)
  assert.ok(rubberBand(1000) < 48)
  assert.ok(rubberBand(-10) < 0)
  assert.equal(stripFrameCount(1), 6)
  assert.equal(stripFrameCount(120), 40)
  const times = stripFrameTimes(12)
  assert.equal(times.length, 20)
  assert.ok(times.every((time) => time >= 0 && time < 12))
})
