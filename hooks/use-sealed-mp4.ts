"use client"

import { authClient } from "@/lib/auth-client"
import { wantsSealedMp4 } from "@/lib/mp4-seal"

/** Se esta pessoa leva a cópia com selo do MP4 (lib/mp4-seal.ts): só quem não tem conta. */
export function useSealedMp4() {
  const { data } = authClient.useSession()
  return wantsSealedMp4(data?.user.id ?? null)
}
