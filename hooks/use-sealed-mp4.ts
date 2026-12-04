"use client"

import { useSyncExternalStore } from "react"
import { authClient } from "@/lib/auth-client"
import { readCreditStatus, subscribeCreditStatus } from "@/lib/credit-status"
import { MP4_SEAL, wantsSealedMp4 } from "@/lib/mp4-seal"

/** Se esta pessoa leva a cópia com selo do MP4 (lib/mp4-seal.ts). Sempre false com a chave desligada. */
export function useSealedMp4() {
  const { data } = authClient.useSession()
  const status = useSyncExternalStore(subscribeCreditStatus, readCreditStatus, () => null)
  return MP4_SEAL && wantsSealedMp4(status, data?.user.id ?? null)
}
