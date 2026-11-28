const CONTAINERS = new Set(["moov", "trak"])

export type Mp4Info = {
  duration: number | null
  width: number | null
  height: number | null
}

export function isMp4(data: Uint8Array) {
  return data.byteLength >= 12 && boxType(data, 4) === "ftyp"
}

export function isJpeg(data: Uint8Array) {
  return data.byteLength >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
}

export function readMp4Info(data: Uint8Array): Mp4Info {
  if (data.byteLength < 8) return { duration: null, width: null, height: null }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  return walk(data, view, 0, data.byteLength)
}

function walk(data: Uint8Array, view: DataView, start: number, end: number): Mp4Info {
  let offset = start
  let duration: number | null = null
  let width: number | null = null
  let height: number | null = null
  let largestArea = 0

  while (offset + 8 <= end) {
    let size = view.getUint32(offset)
    const type = boxType(data, offset + 4)
    let header = 8
    if (size === 1) {
      if (offset + 16 > end) break
      const large = view.getBigUint64(offset + 8)
      if (large > BigInt(Number.MAX_SAFE_INTEGER)) break
      size = Number(large)
      header = 16
    } else if (size === 0) {
      size = end - offset
    }
    if (size < header || offset + size > end) break

    const payloadStart = offset + header
    const payloadEnd = offset + size
    if (type === "mvhd" && duration == null) {
      duration = readMvhd(view, payloadStart, payloadEnd)
    } else if (type === "tkhd") {
      const track = readTkhd(view, payloadStart, payloadEnd)
      if (track) {
        const area = track.w * track.h
        if (area > largestArea) {
          largestArea = area
          width = track.w
          height = track.h
        }
      }
    } else if (CONTAINERS.has(type)) {
      const nested = walk(data, view, payloadStart, payloadEnd)
      if (duration == null && nested.duration != null) duration = nested.duration
      if (nested.width != null && nested.height != null) {
        const area = nested.width * nested.height
        if (area > largestArea) {
          largestArea = area
          width = nested.width
          height = nested.height
        }
      }
    }
    offset += size
  }

  return { duration, width, height }
}

function readMvhd(view: DataView, start: number, end: number) {
  if (start >= end) return null
  const version = view.getUint8(start)
  if (version === 0) {
    if (start + 20 > end) return null
    const timescale = view.getUint32(start + 12)
    const duration = view.getUint32(start + 16)
    if (timescale === 0) return null
    return duration / timescale
  }
  if (version === 1) {
    if (start + 32 > end) return null
    const timescale = view.getUint32(start + 20)
    const duration = view.getBigUint64(start + 24)
    if (timescale === 0 || duration > BigInt(Number.MAX_SAFE_INTEGER)) return null
    return Number(duration) / timescale
  }
  return null
}

function readTkhd(view: DataView, start: number, end: number) {
  if (start >= end) return null
  const version = view.getUint8(start)
  const widthOffset = version === 0 ? 76 : version === 1 ? 88 : -1
  if (widthOffset < 0 || start + widthOffset + 8 > end) return null
  const w = view.getUint32(start + widthOffset) / 65536
  const h = view.getUint32(start + widthOffset + 4) / 65536
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 32 || h < 32) return null
  return { w, h }
}

function boxType(data: Uint8Array, offset: number) {
  return String.fromCharCode(data[offset], data[offset + 1], data[offset + 2], data[offset + 3])
}
