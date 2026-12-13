export type VideoCodec = "hevc" | "avc" | "other"
export type ExportRoute = "capture" | "ffmpeg"

const HEVC = ["hvc1", "hev1"]
const AVC = ["avc1", "avc3"]

export function sniffCodecBytes(data: Uint8Array): VideoCodec {
  if (hasToken(data, HEVC)) return "hevc"
  if (hasToken(data, AVC)) return "avc"
  return "other"
}

export async function sniffVideoCodec(file: Blob): Promise<VideoCodec> {
  const head = await readSlice(file, 0, Math.min(file.size, 1_500_000))
  const headCodec = sniffCodecBytes(head)
  if (headCodec !== "other") return headCodec
  if (file.size <= 1_500_000) return "other"
  const tail = await readSlice(file, Math.max(0, file.size - 1_500_000), file.size)
  return sniffCodecBytes(tail)
}

export function exportPlan(input: {
  ios: boolean
  codec: VideoCodec
  width: number
  height: number
}): ExportRoute {
  if (input.ios || input.codec === "hevc") return "capture"
  if (input.width * input.height > 1280 * 720) return "capture"
  return "ffmpeg"
}

/**
 * Rota para este arquivo. Se o navegador não deixa ler o arquivo, a saída é gravar a prévia: o player lê o vídeo por
 * conta própria, e o ffmpeg precisaria justamente dos bytes que não vieram.
 */
export async function planForFile(
  file: Blob,
  device: { ios: boolean; width: number; height: number },
): Promise<{ route: ExportRoute; unreadable: unknown }> {
  try {
    const codec = await sniffVideoCodec(file)
    return { route: exportPlan({ ...device, codec }), unreadable: null }
  } catch (error) {
    return { route: "capture", unreadable: error }
  }
}

export function isIOSDevice() {
  if (typeof navigator === "undefined") return false
  const ua = navigator.userAgent
  const classic = /iPad|iPhone|iPod/.test(ua)
  const iPadOs = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1
  return classic || iPadOs
}

function hasToken(data: Uint8Array, tokens: string[]) {
  return tokens.some((token) => indexOfAscii(data, token) !== -1)
}

function indexOfAscii(data: Uint8Array, token: string) {
  const needle = token.split("").map((char) => char.charCodeAt(0))
  outer: for (let index = 0; index <= data.length - needle.length; index += 1) {
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (data[index + offset] !== needle[offset]) continue outer
    }
    return index
  }
  return -1
}

async function readSlice(file: Blob, start: number, end: number) {
  return new Uint8Array(await file.slice(start, end).arrayBuffer())
}
