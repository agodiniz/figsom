import Link from "next/link"
import { Button } from "@/components/ui/button"

export function GallerySkeleton({ dense = false }: { dense?: boolean }) {
  if (dense) {
    return (
      <div aria-hidden="true">
        <div className="mb-2 py-2">
          <div className="h-10 animate-pulse rounded-full bg-black/5 sm:max-w-sm" />
        </div>
        <ul className="-mx-4 grid grid-flow-row-dense grid-cols-3 gap-0.5 sm:mx-0 sm:gap-1 lg:grid-cols-6">
          {Array.from({ length: 18 }, (_, index) => (
            <li
              key={index}
              className={`aspect-square animate-pulse bg-black/5 ${index === 0 ? "col-span-2 row-span-2" : index === 6 ? "col-span-2 col-start-2 row-span-2 lg:col-span-1 lg:col-start-auto lg:row-span-1" : index === 9 ? "lg:col-span-2 lg:col-start-5 lg:row-span-2" : ""}`}
            />
          ))}
        </ul>
      </div>
    )
  }
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4" aria-hidden="true">
      {Array.from({ length: 8 }, (_, index) => (
        <li key={index} className="aspect-square animate-pulse rounded-2xl bg-black/5" />
      ))}
    </ul>
  )
}

export function GalleryMessage({
  title,
  body,
  action = false,
}: {
  title: string
  body: string
  action?: boolean
}) {
  return (
    <div className="rounded-3xl border border-dashed border-[#008069]/30 bg-white px-5 py-10 text-center sm:px-10">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#111B21]/70">{body}</p>
      {action ? (
        <Button asChild className="mt-5 h-11 px-4">
          <Link href="/criar">Criar figurinha</Link>
        </Button>
      ) : null}
    </div>
  )
}

/**
 * Carregando o /feed: a barra das abas e cartões no mesmo formato dos de verdade (quem fez, a figurinha quadrada, o
 * título, a #tag e a barra de ações), para a página não pular quando eles chegam.
 */
export function FeedSkeleton() {
  return (
    <div aria-hidden="true" data-testid="feed-skeleton">
      <div className="-mx-4 mb-4 flex h-11 items-center justify-center gap-6 border-b border-[#111B21]/8 px-4">
        <div className="h-4 w-20 animate-pulse rounded-full bg-black/8" />
        <div className="h-4 w-20 animate-pulse rounded-full bg-black/5" />
      </div>
      <ul className="mx-auto grid max-w-xl divide-y divide-[#111B21]/10">
        {Array.from({ length: 2 }, (_, index) => (
          <li key={index} className="grid gap-3 py-5 first:pt-0">
            <div className="flex items-center gap-2.5 px-1">
              <div className="size-9 shrink-0 animate-pulse rounded-full bg-black/8" />
              <div className="grid gap-1.5">
                <div className="h-3.5 w-36 animate-pulse rounded-full bg-black/8" />
                <div className="h-3 w-20 animate-pulse rounded-full bg-black/5" />
              </div>
            </div>
            <div className="-mx-4 aspect-square animate-pulse bg-black/5 sm:mx-0 sm:rounded-3xl" />
            <div className="grid gap-2 px-1">
              <div className="h-4 w-4/5 animate-pulse rounded-full bg-black/8" />
              <div className="h-3 w-16 animate-pulse rounded-full bg-black/5" />
              <div className="mt-2 flex justify-between pr-1">
                {Array.from({ length: 5 }, (_, action) => (
                  <div key={action} className="size-6 animate-pulse rounded-full bg-black/6" />
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Carregando um perfil (/perfil/[apelido]): a capa, a foto sobre ela, o nome, o @, a bio, as contagens, as abas e a
 * grade de figurinhas, nas medidas do ProfileHeader, do ProfileTabs e do StickerWall.
 */
export function ProfileSkeleton() {
  const line = "animate-pulse rounded-full bg-black/8"
  return (
    <div aria-hidden="true" data-testid="profile-skeleton">
      <div className="-mx-4 aspect-[3/1] animate-pulse bg-black/6 sm:mx-0 sm:rounded-3xl" />
      <div className="flex items-end justify-between gap-3">
        <div className="relative -mt-10 rounded-full bg-[#FCF5EB] p-1 sm:-mt-14">
          <div className="size-20 animate-pulse rounded-full bg-black/10 sm:size-28" />
        </div>
        <div className="h-10 w-24 animate-pulse rounded-full bg-black/8" />
      </div>
      <div className="mt-3 grid gap-2">
        <div className={`h-6 w-44 ${line}`} />
        <div className="h-4 w-28 animate-pulse rounded-full bg-black/5" />
        <div className={`mt-2 h-4 w-full max-w-sm ${line}`} />
        <div className={`h-4 w-2/3 max-w-xs ${line}`} />
        <div className="mt-2 flex gap-5">
          <div className="h-4 w-24 animate-pulse rounded-full bg-black/5" />
          <div className="h-4 w-24 animate-pulse rounded-full bg-black/5" />
        </div>
      </div>
      <div className="-mx-4 mt-4 flex h-12 border-b border-[#111B21]/10 sm:mx-0">
        <div className="flex flex-1 items-center justify-center">
          <div className={`h-4 w-24 ${line}`} />
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="h-4 w-20 animate-pulse rounded-full bg-black/5" />
        </div>
      </div>
      <ul className="-mx-4 mt-1 grid grid-cols-3 gap-0.5 sm:mx-0 sm:gap-1 lg:grid-cols-6">
        {Array.from({ length: 12 }, (_, index) => (
          <li key={index} className="aspect-square animate-pulse bg-black/5" />
        ))}
      </ul>
    </div>
  )
}
