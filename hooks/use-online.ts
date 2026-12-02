import { useSyncExternalStore } from "react"
import { isOnline, subscribeConnection } from "@/lib/connection"

export function useOnline() {
  return useSyncExternalStore(subscribeConnection, isOnline, () => true)
}
