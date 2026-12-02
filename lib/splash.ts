/** Telas de iPhone (largura e altura em pontos, densidade). O iOS só usa a imagem do tamanho exato. */
export const SPLASH_SCREENS = [
  [320, 568, 2],
  [375, 667, 2],
  [375, 812, 3],
  [390, 844, 3],
  [393, 852, 3],
  [402, 874, 3],
  [414, 736, 3],
  [414, 896, 2],
  [414, 896, 3],
  [420, 912, 3],
  [428, 926, 3],
  [430, 932, 3],
  [440, 956, 3],
] as const

export function splashPath(width: number, height: number, ratio: number) {
  return `/splash/${width * ratio}x${height * ratio}.png`
}

export const STARTUP_IMAGES = SPLASH_SCREENS.map(([width, height, ratio]) => ({
  url: splashPath(width, height, ratio),
  media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
}))
