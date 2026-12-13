/**
 * Selo no MP4 do site (sql/030_sealed_stickers.sql): o editor grava ao publicar uma cópia do MP4 do WhatsApp com o
 * selo do bot, e "Baixar", "Enviar como vídeo", "Criar figurinha no WhatsApp" e a tela de resultado entregam essa
 * cópia a quem não tem conta. Ligado por padrão; NEXT_PUBLIC_MP4_COM_SELO=0 desliga (pede um novo deploy).
 *
 * É um freio, não uma tranca: a prévia do feed continua sendo o vídeo limpo. O que muda é o caminho fácil.
 */
export const MP4_SEAL = process.env.NEXT_PUBLIC_MP4_COM_SELO !== "0"

/** Imagem 512×512 transparente, a mesma do bot (bot/assets/selo.png). */
export const SEAL_IMAGE_PATH = "/selo.png"

/** Só quem não tem conta recebe a cópia com selo. Com a sessão ainda carregando, conta como sem conta. */
export function wantsSealedMp4(userId: string | null) {
  return MP4_SEAL && !userId
}

/** O arquivo que a pessoa leva: a cópia com selo, quando existe e ela não tem conta; senão, o limpo. */
export function pickMp4<T>(clean: T, sealed: T | null | undefined, sealedForThisPerson: boolean): T {
  return sealedForThisPerson && sealed ? sealed : clean
}
