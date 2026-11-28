export function readSource(file: File) {
  return new Promise<{
    file: File
    url: string
    duration: number
    width: number
    height: number
  }>((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement("video")
    video.preload = "auto"
    video.muted = true
    video.playsInline = true
    video.setAttribute("playsinline", "")
    video.setAttribute("webkit-playsinline", "true")
    video.style.cssText = "position:fixed;width:8px;height:8px;left:-9999px;opacity:0"
    document.body.appendChild(video)
    let settled = false
    const cleanup = () => {
      video.removeAttribute("src")
      video.load()
      video.remove()
    }
    const fail = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      cleanup()
      URL.revokeObjectURL(url)
      reject(new Error("read"))
    }
    const finish = () => {
      if (settled) return
      if (!Number.isFinite(video.duration) || video.duration <= 0 || video.videoWidth === 0 || video.videoHeight === 0) {
        fail()
        return
      }
      settled = true
      window.clearTimeout(timer)
      const result = {
        file,
        url,
        duration: video.duration,
        width: video.videoWidth,
        height: video.videoHeight,
      }
      cleanup()
      resolve(result)
    }
    const timer = window.setTimeout(fail, 12000)
    window.setTimeout(() => {
      if (!settled && video.readyState < 1) void video.play().catch(() => undefined)
    }, 700)
    video.onerror = fail
    video.onloadedmetadata = () => {
      if (video.duration === Number.POSITIVE_INFINITY) {
        const onTime = () => {
          video.removeEventListener("timeupdate", onTime)
          video.currentTime = 0
          finish()
        }
        video.addEventListener("timeupdate", onTime)
        video.currentTime = 1e101
        return
      }
      finish()
    }
    video.src = url
  })
}

export function seekTo(video: HTMLVideoElement, time: number) {
  return new Promise<void>((resolve) => {
    const done = () => {
      video.removeEventListener("seeked", done)
      resolve()
    }
    video.addEventListener("seeked", done)
    video.currentTime = Math.max(0, time)
  })
}

export function captureThumbnail(video: HTMLVideoElement, crop: { x: number; y: number; size: number }) {
  const canvas = document.createElement("canvas")
  canvas.width = 512
  canvas.height = 512
  const context = canvas.getContext("2d")
  if (!context) return Promise.reject(new Error("canvas"))
  context.drawImage(video, crop.x, crop.y, crop.size, crop.size, 0, 0, 512, 512)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("thumb"))), "image/jpeg", 0.82)
  })
}
