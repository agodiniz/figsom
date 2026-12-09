import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { NotificationList } from "@/components/notifications/notification-list"
import { getCurrentUser } from "@/lib/auth"
import { listNotifications, markNotificationsSeen } from "@/lib/notifications"
import { safeErrorMessage } from "@/lib/sanitize"

// Lê a sessão e as notificações na hora do pedido.
export const instant = false

export const metadata: Metadata = { title: "Notificações · Figurinhas com áudio", robots: { index: false, follow: false } }

/** Notificações da conta (lib/notifications.ts), das mais novas. Abrir marca como vistas. Chega pelo menu do avatar. */
export default function NotificacoesPage() {
  return (
    <section className="mx-auto max-w-xl pt-2 pb-6" aria-labelledby="notificacoes">
      <h1 id="notificacoes" className="text-2xl font-extrabold tracking-tight">
        Notificações
      </h1>
      <Suspense fallback={<NotificationsSkeleton />}>
        <Notifications />
      </Suspense>
    </section>
  )
}

async function Notifications() {
  const user = await getCurrentUser()
  if (!user) redirect("/entrar?volta=%2Fnotificacoes")
  const page = await listNotifications(user.id, null).catch((error) => {
    console.error("notifications page failed", safeErrorMessage(error))
    return null
  })
  if (!page) return <p className="mt-8 text-center text-sm text-[#111B21]/60">Não deu para carregar agora. Tenta atualizar a página.</p>
  // Depois de ler: as novas ainda aparecem marcadas nesta visita.
  await markNotificationsSeen(user.id).catch(() => undefined)
  if (page.notifications.length === 0) {
    return (
      <div className="mt-6 rounded-3xl border border-dashed border-[#008069]/30 bg-white px-5 py-10 text-center" data-testid="notifications-empty">
        <h2 className="text-lg font-semibold">Nenhuma notificação ainda.</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#111B21]/70">
          Quando alguém te seguir, reagir ou comentar numa figurinha sua, ou um amigo te enviar uma figurinha, aparece aqui.
        </p>
      </div>
    )
  }
  return <NotificationList notifications={page.notifications} nextCursor={page.nextCursor} />
}

function NotificationsSkeleton() {
  return (
    <ul className="mt-4 grid gap-1" aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => (
        <li key={index} className="flex items-center gap-3 py-2">
          <div className="size-11 shrink-0 animate-pulse rounded-full bg-black/8" />
          <div className="grid flex-1 gap-1.5">
            <div className="h-3.5 w-3/4 animate-pulse rounded-full bg-black/8" />
            <div className="h-3 w-16 animate-pulse rounded-full bg-black/5" />
          </div>
          <div className="size-12 shrink-0 animate-pulse rounded-xl bg-black/6" />
        </li>
      ))}
    </ul>
  )
}
