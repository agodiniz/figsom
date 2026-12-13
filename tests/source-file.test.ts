import assert from "node:assert/strict"
import test from "node:test"
import { planForFile } from "../lib/export-plan"
import { copySourceToMemory, errorCause } from "../lib/source-file"

/** Como o File do seletor no Android: dá para ler até o sistema negar o acesso. */
function revocableFile(bytes: string) {
  const file = new File([bytes], "video.mp4", { type: "video/mp4", lastModified: 1000 })
  let revoked = false
  const denied = () => Promise.reject(new DOMException("The requested file could not be read", "NotReadableError"))
  const read = file.arrayBuffer.bind(file)
  const slice = file.slice.bind(file)
  file.arrayBuffer = () => (revoked ? denied() : read())
  file.slice = (...args) => {
    const part = slice(...args)
    if (revoked) part.arrayBuffer = denied
    return part
  }
  return { file, revoke: () => (revoked = true) }
}

const phone = { ios: false, width: 640, height: 640 }

test("a cópia na memória continua legível depois que o aparelho nega o arquivo", async () => {
  const original = revocableFile("....avc1....")
  const local = await copySourceToMemory(original.file)
  original.revoke()

  assert.equal(local.problem, null)
  assert.equal(local.file.name, "video.mp4")
  assert.equal(local.file.type, "video/mp4")
  assert.equal(await local.file.text(), "....avc1....")
  assert.deepEqual(await planForFile(local.file, phone), { route: "ffmpeg", unreadable: null })
})

test("arquivo que já não abre segue com o original e informa o nome do erro", async () => {
  const original = revocableFile("x")
  original.revoke()
  const local = await copySourceToMemory(original.file)

  assert.equal(local.file, original.file)
  assert.equal(local.problem, "NotReadableError")
})

test("sem conseguir ler o arquivo, a rota é gravar a prévia em vez de falhar", async () => {
  const original = revocableFile("....avc1....")
  original.revoke()
  const plan = await planForFile(original.file, phone)

  assert.equal(plan.route, "capture")
  assert.equal(errorCause(plan.unreadable), "NotReadableError")
})

test("a causa enviada ao PostHog é só o nome do erro", () => {
  assert.equal(errorCause("RuntimeError: Aborted(OOM)"), "RuntimeError")
  assert.equal(errorCause("failed to import https://exemplo.com/video.mp4"), "desconhecido")
  assert.equal(errorCause(new Error("meu video.mp4", { cause: new TypeError("x") })), "TypeError")
  assert.equal(errorCause({ name: "nome com espaço 11999999999" }), "desconhecido")
  assert.equal(errorCause(undefined), "desconhecido")
})
