export type EncodeProfile = "baseline" | "main"

export function whatsappVideoFlags(profile: EncodeProfile = "baseline") {
  return [
    "-threads",
    "1",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-crf",
    "28",
    "-maxrate",
    "700k",
    "-bufsize",
    "1400k",
    "-pix_fmt",
    "yuv420p",
    "-profile:v",
    profile,
    "-level",
    "3.1",
    ...(profile === "baseline" ? ["-bf", "0"] : []),
    "-c:a",
    "aac",
    "-b:a",
    "96k",
    "-ac",
    "2",
    "-ar",
    "44100",
    "-movflags",
    "+faststart",
  ]
}

export function whatsappFilter(crop?: { size: number; x: number; y: number }) {
  const scale = "scale=512:512:flags=bilinear,setsar=1,format=yuv420p"
  if (!crop) return scale
  return `crop=${crop.size}:${crop.size}:${crop.x}:${crop.y},${scale}`
}
