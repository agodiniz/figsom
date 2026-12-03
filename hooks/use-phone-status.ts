import { useSyncExternalStore } from "react"
import { authClient } from "@/lib/auth-client"
import { readPhoneState, serverPhoneState, subscribePhoneState, type PhoneState } from "@/lib/phone-status"

export function usePhoneState(): PhoneState {
  return useSyncExternalStore(subscribePhoneState, readPhoneState, serverPhoneState)
}

/** true quando quem entrou ainda não confirmou o WhatsApp (false enquanto não sabe). */
export function useNeedsPhoneConfirm() {
  const { data } = authClient.useSession()
  const state = usePhoneState()
  return Boolean(data && state.userId === data.user.id && state.verified === false)
}
