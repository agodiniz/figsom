import assert from "node:assert/strict"
import test from "node:test"
import { readyStickerPath, withoutResumeSend, withResumeSend } from "../lib/resume-send.ts"
import { safeReturnPath } from "../lib/return-path.ts"
import { sessionEntryPath } from "../lib/session-entry.ts"

const id = "0b6f3c1e-2d4a-4b5c-9e8f-1a2b3c4d5e6f"

test("volta do feed pede para continuar o envio na mesma figurinha", () => {
  assert.equal(withResumeSend(`/feed/${id}`), `/feed/${id}?receber=1`)
})

test("volta do editor vai para a figurinha pronta, com o envio", () => {
  assert.equal(withResumeSend(readyStickerPath(id)), `/criar?pronta=${id}&receber=1`)
})

test("mantém a query e o # e não repete o pedido", () => {
  assert.equal(withResumeSend("/feed?q=gato#x"), "/feed?q=gato&receber=1#x")
  assert.equal(withResumeSend("/feed/a?receber=1"), "/feed/a?receber=1")
})

test("o caminho sobrevive ao login sem mudar", () => {
  const path = withResumeSend(readyStickerPath(id))
  assert.equal(sessionEntryPath(safeReturnPath(path)), path)
})

test("sem o pedido, o caminho volta a ser o de antes", () => {
  assert.equal(withoutResumeSend(`/feed/${id}?receber=1`), `/feed/${id}`)
  assert.equal(withoutResumeSend(`/criar?pronta=${id}&receber=1#x`), `/criar?pronta=${id}#x`)
  assert.equal(withoutResumeSend("/criar"), "/criar")
})
