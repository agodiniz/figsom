"use client"

import Link from "next/link"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { CompassIcon } from "@/components/icons/custom"
import { Button } from "@/components/ui/button"
import { authClient } from "@/lib/auth-client"

/** "Ver todas no feed" é só para quem está logado; o visitante carrega mais na própria home. */
export function FeedLink() {
  const { data: session } = authClient.useSession()
  if (!session) return null
  return (
    <div className="mt-6 flex justify-center">
      <Button asChild variant="outline" className="h-12 px-6 text-base">
        <Link href="/feed">
          Ver todas no feed
          <AnimatedIcon icon={CompassIcon} />
        </Link>
      </Button>
    </div>
  )
}
