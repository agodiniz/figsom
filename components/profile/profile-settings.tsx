"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react"
import { toast } from "sonner"
import { CameraPlusIcon, TrashIcon } from "@/components/profile/icons"
import { ImageCropper } from "@/components/profile/image-cropper"
import { ProfileAvatar, ProfileBanner } from "@/components/profile/profile-avatar"
import { loadImage } from "@/lib/profile-image"
import {
  BIO_MAX,
  DISPLAY_NAME_MAX,
  HANDLE_MAX,
  HANDLE_PROBLEM_MESSAGES,
  handleProblem,
  LOCATION_MAX,
  normalizeHandle,
  profilePath,
  WEBSITE_MAX,
  type ProfileImageKind,
} from "@/lib/profiles"

type Field = "handle" | "displayName" | "bio" | "location" | "website"

export type EditableProfile = {
  handle: string
  displayName: string | null
  bio: string | null
  location: string | null
  website: string | null
  avatarUrl: string | null
  bannerUrl: string | null
  imagesHidden: boolean
}

/**
 * Editar perfil, como no X: Cancelar e Salvar no topo, capa e foto com o botão de câmera (recorte antes de subir),
 * e os campos em linhas: Nome, @apelido, Bio, Localização e Site. Sem perfil, o mesmo formulário ativa o perfil
 * (o @apelido é obrigatório); foto e capa ficam liberadas depois de salvar a primeira vez.
 */
export function ProfileSettings({ profile, name }: { profile: EditableProfile | null; name: string }) {
  const router = useRouter()
  const [values, setValues] = useState<Record<Field, string>>({
    handle: profile?.handle ?? "",
    displayName: profile?.displayName ?? "",
    bio: profile?.bio ?? "",
    location: profile?.location ?? "",
    website: profile?.website?.replace(/^https?:\/\//, "") ?? "",
  })
  const [images, setImages] = useState({ avatar: profile?.avatarUrl ?? null, banner: profile?.bannerUrl ?? null })
  const [error, setError] = useState<{ field: Field | null; message: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirmOff, setConfirmOff] = useState(false)
  const [cropping, setCropping] = useState<{ kind: ProfileImageKind; image: HTMLImageElement } | null>(null)
  const avatarInput = useRef<HTMLInputElement>(null)
  const bannerInput = useRef<HTMLInputElement>(null)
  const active = profile !== null
  const shownHandle = normalizeHandle(values.handle) ?? "?"

  function set(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    if (error?.field === field) setError(null)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const handle = normalizeHandle(values.handle)
    const problem = handleProblem(handle)
    if (problem) return setError({ field: "handle", message: HANDLE_PROBLEM_MESSAGES[problem] })
    setSaving(true)
    setError(null)
    try {
      const response = await fetch("/api/perfil", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, handle }),
      })
      const body = (await response.json().catch(() => ({}))) as { error?: string; field?: Field; path?: string }
      if (!response.ok) {
        setError({ field: body.field ?? null, message: body.error || "Não deu certo agora. Tenta de novo." })
        return
      }
      toast.success(active ? "Perfil salvo." : "Perfil ativado. Agora dá para pôr foto e capa.")
      if (active && body.path) router.push(body.path)
      router.refresh()
    } catch {
      setError({ field: null, message: "Não deu certo agora. Confere a internet e tenta de novo." })
    } finally {
      setSaving(false)
    }
  }

  function pick(kind: ProfileImageKind) {
    if (!active) {
      toast("Salve o perfil primeiro. Depois dá para pôr foto e capa.")
      return
    }
    if (profile?.imagesHidden) {
      toast.error("Sua foto e sua capa estão em revisão por denúncia. Espera a revisão para trocar.")
      return
    }
    ;(kind === "avatar" ? avatarInput : bannerInput).current?.click()
  }

  async function onFile(kind: ProfileImageKind, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    try {
      setCropping({ kind, image: await loadImage(file) })
    } catch (problem) {
      toast.error(problem instanceof Error ? problem.message : "Não consegui abrir essa imagem.")
    }
  }

  async function upload(kind: ProfileImageKind, blob: Blob) {
    const form = new FormData()
    form.set("tipo", kind)
    form.set("arquivo", new File([blob], `${kind}.jpg`, { type: "image/jpeg" }))
    const response = await fetch("/api/perfil/imagem", { method: "PUT", body: form })
    const body = (await response.json().catch(() => ({}))) as { error?: string; url?: string }
    if (!response.ok || !body.url) throw new Error(body.error || "Não deu para salvar a imagem agora.")
    setImages((current) => ({ ...current, [kind]: body.url ?? null }))
    URL.revokeObjectURL(cropping?.image.src ?? "")
    setCropping(null)
    toast.success(kind === "avatar" ? "Foto salva." : "Capa salva.")
    router.refresh()
  }

  async function removeImage(kind: ProfileImageKind) {
    const response = await fetch(`/api/perfil/imagem?tipo=${kind}`, { method: "DELETE" }).catch(() => null)
    if (!response?.ok) return toast.error("Não deu para tirar agora. Tenta de novo.")
    setImages((current) => ({ ...current, [kind]: null }))
    router.refresh()
  }

  async function turnOff() {
    setSaving(true)
    try {
      const response = await fetch("/api/perfil", { method: "DELETE" })
      if (!response.ok) throw new Error(String(response.status))
      toast.success("Perfil desativado. Suas figurinhas voltaram a ser anônimas.")
      router.replace("/feed")
      router.refresh()
    } catch {
      toast.error("Não deu para desativar agora. Tenta de novo.")
      setSaving(false)
    }
  }

  const fieldError = (field: Field) =>
    error?.field === field ? (
      <p id={`${field}-error`} role="alert" className="mt-1 text-sm text-[#B3261E]">
        {error.message}
      </p>
    ) : null

  return (
    <form onSubmit={save} noValidate className="pb-10">
      <div className="sticky top-[calc(4rem+var(--notice-height,0px))] z-20 -mx-4 flex h-14 items-center justify-between gap-2 bg-[#FCF5EB]/95 px-2 backdrop-blur-md sm:mx-0">
        <Link
          href={profile ? profilePath(profile.handle) : "/feed"}
          className="inline-flex h-10 items-center rounded-full px-3 text-[15px] font-semibold outline-none hover:bg-[#111B21]/5 focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
        >
          Cancelar
        </Link>
        <h1 className="text-lg font-extrabold">{active ? "Editar perfil" : "Ativar perfil"}</h1>
        <button
          type="submit"
          disabled={saving || !values.handle.trim()}
          data-testid="handle-save"
          className="inline-flex h-10 items-center rounded-full bg-[#25D366] px-4 text-[15px] font-bold text-[#103928] outline-none transition-colors hover:bg-[#1ebe5d] focus-visible:ring-4 focus-visible:ring-[#25D366]/50 disabled:opacity-40"
        >
          {saving ? "Salvando…" : active ? "Salvar" : "Ativar"}
        </button>
      </div>

      <div className="relative -mx-4 sm:mx-0">
        <ProfileBanner url={images.banner} className="sm:rounded-3xl" />
        <div className="absolute inset-0 flex items-center justify-center gap-3 bg-black/25 sm:rounded-3xl">
          <ImageButton label={images.banner ? "Trocar capa" : "Pôr capa"} onClick={() => pick("banner")}>
            <CameraPlusIcon className="size-5" />
          </ImageButton>
          {images.banner ? (
            <ImageButton label="Tirar capa" onClick={() => void removeImage("banner")}>
              <TrashIcon className="size-5" />
            </ImageButton>
          ) : null}
        </div>
      </div>

      <div className="flex items-end gap-3">
        <div className="relative -mt-10 rounded-full bg-[#FCF5EB] p-1 sm:-mt-14">
          <ProfileAvatar handle={shownHandle} url={images.avatar} className="size-20 text-3xl sm:size-28 sm:text-4xl" />
          <button
            type="button"
            onClick={() => pick("avatar")}
            aria-label={images.avatar ? "Trocar foto" : "Pôr foto"}
            data-testid="avatar-pick"
            className="absolute inset-1 grid place-items-center rounded-full bg-black/35 text-white outline-none hover:bg-black/50 focus-visible:ring-4 focus-visible:ring-white/60"
          >
            <CameraPlusIcon className="size-6" />
          </button>
        </div>
        {images.avatar ? (
          <button
            type="button"
            onClick={() => void removeImage("avatar")}
            className="mb-1 h-9 rounded-full border border-[#111B21]/20 px-3 text-sm font-semibold hover:bg-[#111B21]/5"
          >
            Tirar foto
          </button>
        ) : null}
      </div>
      {profile?.imagesHidden ? (
        <p className="mt-3 rounded-2xl bg-[#FFF3D6] p-3 text-sm text-[#5c3d00]">
          Sua foto e sua capa saíram do ar por denúncia e estão em revisão. Até lá, o perfil mostra a inicial e a capa padrão.
        </p>
      ) : !active ? (
        <p className="mt-3 text-sm text-[#111B21]/60">Foto e capa ficam liberadas depois de ativar o perfil.</p>
      ) : null}

      <div className="mt-4 divide-y divide-[#111B21]/10 border-y border-[#111B21]/10">
        <Row label="Nome" htmlFor="displayName" count={values.displayName.length} max={DISPLAY_NAME_MAX}>
          <input
            id="displayName"
            value={values.displayName}
            onChange={(event) => set("displayName", event.target.value.slice(0, DISPLAY_NAME_MAX))}
            placeholder={name}
            maxLength={DISPLAY_NAME_MAX}
            aria-invalid={error?.field === "displayName"}
            className={inputClass}
          />
          {fieldError("displayName")}
        </Row>
        <Row label="@apelido" htmlFor="handle" count={values.handle.length} max={HANDLE_MAX}>
          <div className="flex items-center">
            <span className="text-[#111B21]/50" aria-hidden="true">
              @
            </span>
            <input
              id="handle"
              value={values.handle}
              onChange={(event) => set("handle", event.target.value.replace(/\s/g, "").slice(0, HANDLE_MAX + 1))}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={HANDLE_MAX + 1}
              placeholder="seu.apelido"
              aria-invalid={error?.field === "handle"}
              aria-describedby={error?.field === "handle" ? "handle-error" : undefined}
              data-testid="handle-input"
              className={inputClass}
            />
          </div>
          {fieldError("handle")}
        </Row>
        <Row label="Bio" htmlFor="bio" count={Array.from(values.bio).length} max={BIO_MAX}>
          <textarea
            id="bio"
            value={values.bio}
            onChange={(event) => set("bio", Array.from(event.target.value).slice(0, BIO_MAX).join(""))}
            rows={3}
            placeholder="Conta um pouco sobre você e suas figurinhas"
            aria-invalid={error?.field === "bio"}
            className={`${inputClass} resize-none`}
          />
          {fieldError("bio")}
        </Row>
        <Row label="Localização" htmlFor="location" count={values.location.length} max={LOCATION_MAX}>
          <input
            id="location"
            value={values.location}
            onChange={(event) => set("location", event.target.value.slice(0, LOCATION_MAX))}
            placeholder="Adicione sua localização"
            aria-invalid={error?.field === "location"}
            className={inputClass}
          />
          {fieldError("location")}
        </Row>
        <Row label="Site" htmlFor="website" count={values.website.length} max={WEBSITE_MAX}>
          <input
            id="website"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            value={values.website}
            onChange={(event) => set("website", event.target.value.slice(0, WEBSITE_MAX))}
            placeholder="Adicione seu site"
            aria-invalid={error?.field === "website"}
            className={inputClass}
          />
          {fieldError("website")}
        </Row>
      </div>
      {error && error.field === null ? (
        <p role="alert" className="mt-3 text-sm text-[#B3261E]">
          {error.message}
        </p>
      ) : null}

      {active ? (
        <div className="mt-8">
          {confirmOff ? (
            <div className="grid gap-2 rounded-2xl bg-white p-4 text-sm ring-1 ring-[#111B21]/8">
              <p>
                Suas figurinhas voltam a ser anônimas, o @{profile?.handle} fica livre, quem te seguia deixa de seguir e a
                foto e a capa são apagadas. Quer desativar?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void turnOff()}
                  className="h-10 rounded-full bg-[#B3261E] px-4 font-semibold text-white disabled:opacity-50"
                >
                  Desativar
                </button>
                <button type="button" onClick={() => setConfirmOff(false)} className="h-10 rounded-full px-4 font-semibold hover:bg-[#111B21]/5">
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmOff(true)}
              data-testid="profile-off"
              className="h-10 rounded-full px-2 text-sm font-semibold text-[#B3261E] hover:underline"
            >
              Desativar perfil
            </button>
          )}
        </div>
      ) : null}

      <input ref={avatarInput} type="file" accept="image/*" hidden onChange={(event) => void onFile("avatar", event)} />
      <input ref={bannerInput} type="file" accept="image/*" hidden onChange={(event) => void onFile("banner", event)} />
      {cropping ? (
        <ImageCropper
          kind={cropping.kind}
          image={cropping.image}
          onCancel={() => {
            URL.revokeObjectURL(cropping.image.src)
            setCropping(null)
          }}
          onDone={(blob) => upload(cropping.kind, blob)}
        />
      ) : null}
    </form>
  )
}

const inputClass =
  "w-full min-w-0 bg-transparent text-base text-[#111B21] outline-none placeholder:text-[#111B21]/40 aria-[invalid=true]:text-[#B3261E]"

function Row({ label, htmlFor, count, max, children }: { label: string; htmlFor: string; count: number; max: number; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[9rem_1fr] sm:gap-4">
      <div className="flex items-baseline justify-between sm:block">
        <label htmlFor={htmlFor} className="text-[15px] font-bold">
          {label}
        </label>
        <span className="text-xs text-[#111B21]/45 tabular-nums sm:hidden">
          {count}/{max}
        </span>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function ImageButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      data-testid={`banner-${label.split(" ")[0].toLowerCase()}`}
      className="grid size-11 place-items-center rounded-full bg-black/60 text-white outline-none hover:bg-black/75 focus-visible:ring-4 focus-visible:ring-white/60"
    >
      {children}
    </button>
  )
}
