import type { CreditStatus } from "@/lib/credit-status"

/**
 * Selo no MP4 do site (item 7 do plano de monetização, sql/030_sealed_stickers.sql). Desligado por padrão: com
 * NEXT_PUBLIC_MP4_COM_SELO=1, o editor grava ao publicar uma cópia do MP4 do WhatsApp com o selo do bot, e "Baixar",
 * "Enviar como vídeo" e "Criar figurinha no WhatsApp" entregam essa cópia a quem está sem crédito. Como a variável é
 * NEXT_PUBLIC, ligar ou desligar pede um novo deploy.
 *
 * É um freio, não uma tranca: a prévia do feed continua sendo o vídeo limpo. O que muda é o caminho fácil.
 */
export const MP4_SEAL = process.env.NEXT_PUBLIC_MP4_COM_SELO === "1"

/** Imagem 512×512 transparente, a mesma do bot (bot/assets/selo.png). */
export const SEAL_IMAGE_PATH = "/selo.png"

/**
 * Quem está sem crédito recebe a cópia com selo, como no bot. Sem conta, ou com o saldo ainda não lido, conta como
 * sem crédito. O saldo só vale se for da conta que está aberta agora (depois de sair, o último saldo fica na memória).
 */
export function wantsSealedMp4(status: CreditStatus | null, userId: string | null) {
  if (!MP4_SEAL) return false
  return !(status && userId && status.userId === userId && status.balance > 0)
}

/** O arquivo que a pessoa leva: a cópia com selo, quando existe e ela está sem crédito; senão, o limpo. */
export function pickMp4<T>(clean: T, sealed: T | null | undefined, sealedForThisPerson: boolean): T {
  return sealedForThisPerson && sealed ? sealed : clean
}
