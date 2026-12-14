"use client"

import Link from "next/link"
import { displayPhone } from "@/lib/phone-code"
import { DEFAULT_NAME, isPlaceholderEmail } from "@/lib/whatsapp-entry"
import { usePathname, useRouter } from "next/navigation"
import { DropdownMenu } from "radix-ui"
import { useEffect, useState, useSyncExternalStore } from "react"
import { toast } from "sonner"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { HeartIcon } from "@/components/icons/heart"
import { BookmarkIcon } from "@/components/icons/bookmark"
import { BellIcon, DollarSignIcon } from "@/components/icons/custom"
import { DownloadIcon } from "@/components/icons/download"
import { LogoutIcon } from "@/components/icons/logout"
import { SendIcon } from "@/components/icons/send"
import { UserIcon } from "@/components/icons/user"
import { WhatsappIcon } from "@/components/brand/whatsapp-icon"
import { useNeedsPhoneConfirm } from "@/hooks/use-phone-status"
import { useUnseenCounts } from "@/hooks/use-unseen-counts"
import { authClient } from "@/lib/auth-client"
import { useInviteOffer } from "@/lib/invite-link"
import { openConfirmPrompt } from "@/lib/phone-status"
import { openInstall, readInstallOffer, subscribeInstall, type InstallMode } from "@/lib/install"
import { disablePush, enablePush, readPushState, type PushState } from "@/lib/push-client"

/** Até duas iniciais do nome ("Ana Souza" → "AS"); sem nome, a primeira letra do e-mail. */
function initials(name: string | null | undefined, email: string) {
  // Entrou pelo WhatsApp e não tem nome nem e-mail para mostrar.
  if (name === DEFAULT_NAME) return "?"
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0]?.[0] ?? email[0] ?? "?")
  return letters.toUpperCase()
}

/**
 * No cabeçalho, o lugar da conta é um avatar. Visitante vê o avatar vazio (e "Entrar" no desktop);
 * quem entrou vê a foto ou as iniciais, que abrem o menu com o e-mail, os Pacotes, a Carteira e o "Sair". Sem o
 * WhatsApp confirmado (conta não ativada), um ponto no avatar e o primeiro item do menu lembram de ativar.
 */
export function AccountButton() {
  const { data, isPending } = authClient.useSession()
  const pathname = usePathname()
  if (isPending) return <span className="size-11 shrink-0" aria-hidden="true" />
  if (!data) {
    if (pathname === "/entrar" || pathname === "/cadastro") return null
    return (
      <Link
        href="/entrar"
        aria-label="Entrar"
        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full p-1 text-sm font-semibold text-[#111B21] transition-colors hover:bg-[#111B21]/5 sm:pr-4"
      >
        <Avatar className="size-9">
          <AvatarFallback className="bg-white text-[#111B21]/70">
            <AnimatedIcon icon={UserIcon} size={18} />
          </AvatarFallback>
        </Avatar>
        <span className="hidden sm:inline">Entrar</span>
      </Link>
    )
  }
  return <AccountMenu user={data.user} />
}

function AccountMenu({ user }: { user: { name: string; email: string; image?: string | null; phone?: string | null } }) {
  const viaWhatsapp = isPlaceholderEmail(user.email)
  const name = user.name === DEFAULT_NAME ? "" : user.name
  const contact = viaWhatsapp ? (displayPhone(user.phone ?? null) ?? "WhatsApp") : user.email
  const router = useRouter()
  const installOffer = useSyncExternalStore<InstallMode>(subscribeInstall, readInstallOffer, () => "none")
  const needsConfirm = useNeedsPhoneConfirm()
  // Notificações e figurinhas recebidas que a conta ainda não viu (/notificacoes e /recebidas).
  const counts = useUnseenCounts(true)
  const unseen = counts.notifications
  const [push, setPush] = useState<PushState>("unsupported")
  useEffect(() => {
    void readPushState().then(setPush).catch(() => undefined)
  }, [])
  async function togglePush() {
    try {
      if (push === "on") {
        setPush(await disablePush())
        toast.success("Notificações no celular desligadas.")
        return
      }
      const next = await enablePush()
      setPush(next)
      if (next === "on") toast.success("Pronto. Você vai receber as notificações aqui.")
      else if (next === "denied") toast.error("As notificações estão bloqueadas. Libere nos ajustes do aparelho para este app.")
    } catch {
      toast.error("Não deu para ligar as notificações agora.")
    }
  }
  // Só com o convite ligado (INVITE_EXTRA > 0): components/invite/invite-links.tsx busca o código da conta.
  const inviteOn = useInviteOffer() !== null
  async function signOut() {
    // O aparelho deixa de receber as notificações da conta que saiu.
    await disablePush().catch(() => undefined)
    await authClient.signOut().catch(() => undefined)
    // Apaga as páginas e figurinhas da conta guardadas para uso sem internet.
    navigator.serviceWorker?.controller?.postMessage({ type: "sair" })
    router.replace("/")
    router.refresh()
  }
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`Minha conta (${name || contact})${needsConfirm ? ". Conta não ativada no WhatsApp" : ""}${
            unseen > 0 ? `. ${unseen} ${unseen === 1 ? "notificação nova" : "notificações novas"}` : ""
          }`}
          title="Minha conta"
          className="group/account relative grid size-11 shrink-0 place-items-center rounded-full outline-none transition-colors hover:bg-[#111B21]/5 focus-visible:ring-3 focus-visible:ring-[#25D366]/50"
        >
          <Avatar className="size-9 group-data-[state=open]/account:ring-2 group-data-[state=open]/account:ring-[#25D366] group-data-[state=open]/account:ring-offset-2 group-data-[state=open]/account:ring-offset-[#FCF5EB]">
            {user.image ? <AvatarImage src={user.image} alt="" /> : null}
            <AvatarFallback className="bg-[#103928] text-sm font-semibold text-white">
              {initials(user.name, user.email)}
            </AvatarFallback>
          </Avatar>
          {needsConfirm ? (
            <span
              data-testid="account-confirm-dot"
              aria-hidden="true"
              className="absolute top-1 right-1 size-3 rounded-full bg-[#F5A000] ring-2 ring-[#FCF5EB]"
            />
          ) : unseen > 0 ? (
            <span
              data-testid="account-notifications-dot"
              aria-hidden="true"
              className="absolute top-0.5 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#25D366] px-1 text-[10px] leading-none font-bold text-[#103928] ring-2 ring-[#FCF5EB]"
            >
              {unseen > 9 ? "9+" : unseen}
            </span>
          ) : null}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 w-64 rounded-3xl bg-white p-2 text-[#111B21] shadow-[0_18px_40px_-18px_rgba(17,27,33,0.5)] ring-1 ring-[#111B21]/8"
        >
          <DropdownMenu.Label className="px-3 py-2">
            {name ? <span className="block truncate font-semibold">{name}</span> : null}
            <span className="block truncate text-sm font-normal text-[#111B21]/60">{contact}</span>
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="my-1 h-px bg-[#111B21]/8" />
          <DropdownMenu.Item asChild>
            <Link
              href="/inicio"
              data-testid="account-for-you"
              className="flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold outline-none data-[highlighted]:bg-[#111B21]/5"
            >
              <AnimatedIcon icon={HeartIcon} size={18} trigger="[role='menuitem']" />
              Para você
            </Link>
          </DropdownMenu.Item>
          {needsConfirm ? (
            <DropdownMenu.Item
              data-testid="account-confirm-whatsapp"
              onSelect={openConfirmPrompt}
              className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-2xl bg-[#FFF3D6] px-3 py-2 text-sm font-semibold text-[#5c3d00] outline-none data-[highlighted]:bg-[#FFE9B3]"
            >
              <WhatsappIcon className="size-[18px] shrink-0 text-[#1DAA61]" />
              <span className="grid">
                Ativar conta
                <span className="text-xs font-normal">Falta confirmar seu WhatsApp</span>
              </span>
            </DropdownMenu.Item>
          ) : null}
          <DropdownMenu.Item asChild>
            <Link
              href="/perfil"
              data-testid="account-profile"
              className="flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold outline-none data-[highlighted]:bg-[#111B21]/5"
            >
              <AnimatedIcon icon={UserIcon} size={18} trigger="[role='menuitem']" />
              Meu perfil
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link
              href="/notificacoes"
              data-testid="account-notifications"
              className="flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold outline-none data-[highlighted]:bg-[#111B21]/5"
            >
              <AnimatedIcon icon={BellIcon} size={18} trigger="[role='menuitem']" />
              Notificações
              {unseen > 0 ? (
                <span className="ml-auto rounded-full bg-[#25D366] px-2 py-0.5 text-xs font-bold text-[#103928] tabular-nums">
                  {unseen > 99 ? "99+" : unseen}
                </span>
              ) : null}
            </Link>
          </DropdownMenu.Item>
          {push === "unsupported" ? null : (
            <DropdownMenu.Item
              data-testid="account-push"
              // No iPhone fora da tela de início não dá: explica como adicionar o app.
              onSelect={push === "ios-install" ? openInstall : () => void togglePush()}
              className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2 text-sm font-semibold outline-none data-[highlighted]:bg-[#111B21]/5"
            >
              <span aria-hidden="true" className="grid size-[18px] place-items-center">
                <span className={`size-2.5 rounded-full ${push === "on" ? "bg-[#25D366]" : "bg-[#111B21]/25"}`} />
              </span>
              <span className="grid">
                {push === "on" ? "Desligar avisos no celular" : "Ativar avisos no celular"}
                {push === "ios-install" ? (
                  <span className="text-xs font-normal text-[#111B21]/60">Adicione o app à tela de início primeiro</span>
                ) : push === "denied" ? (
                  <span className="text-xs font-normal text-[#111B21]/60">Bloqueados nos ajustes do aparelho</span>
                ) : null}
              </span>
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item asChild>
            <Link
              href="/recebidas"
              data-testid="account-received"
              className="flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold outline-none data-[highlighted]:bg-[#111B21]/5"
            >
              <AnimatedIcon icon={SendIcon} size={18} trigger="[role='menuitem']" />
              Recebidas
              {counts.shares > 0 ? (
                <span className="ml-auto rounded-full bg-[#25D366] px-2 py-0.5 text-xs font-bold text-[#103928] tabular-nums">
                  {counts.shares > 99 ? "99+" : counts.shares}
                </span>
              ) : null}
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link
              href="/pacotes"
              data-testid="account-packs"
              className="flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold outline-none data-[highlighted]:bg-[#111B21]/5"
            >
              <AnimatedIcon icon={BookmarkIcon} size={18} trigger="[role='menuitem']" />
              Pacotes
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link
              href="/carteira"
              className="flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold outline-none data-[highlighted]:bg-[#111B21]/5"
            >
              <AnimatedIcon icon={DollarSignIcon} size={18} trigger="[role='menuitem']" />
              Carteira
            </Link>
          </DropdownMenu.Item>
          {inviteOn ? (
            <DropdownMenu.Item asChild>
              <Link
                href="/convidar"
                data-testid="account-invite"
                className="flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold outline-none data-[highlighted]:bg-[#111B21]/5"
              >
                <AnimatedIcon icon={SendIcon} size={18} trigger="[role='menuitem']" />
                Convidar amigos
              </Link>
            </DropdownMenu.Item>
          ) : null}
          {installOffer === "none" ? null : (
            <DropdownMenu.Item
              data-testid="account-install"
              onSelect={openInstall}
              className="flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold outline-none data-[highlighted]:bg-[#111B21]/5"
            >
              <AnimatedIcon icon={DownloadIcon} size={18} trigger="[role='menuitem']" />
              {installOffer === "ios" ? "Adicionar à tela de início" : "Instalar o app"}
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item
            onSelect={() => void signOut()}
            className="flex h-11 cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-sm font-semibold outline-none data-[highlighted]:bg-[#111B21]/5"
          >
            <AnimatedIcon icon={LogoutIcon} size={18} trigger="[role='menuitem']" />
            Sair
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
