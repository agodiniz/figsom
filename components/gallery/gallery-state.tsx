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
