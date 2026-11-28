import Link from "next/link"
import { Button } from "@/components/ui/button"

export function GallerySkeleton() {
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
    <div className="rounded-3xl border border-dashed border-[#128C7E]/30 bg-white px-5 py-10 text-center sm:px-10">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#111B21]/70">{body}</p>
      {action ? (
        <Button asChild className="mt-5 h-11 bg-[#25D366] px-4 text-[#111B21] hover:bg-[#1ebe5d]">
          <Link href="/criar">Criar figurinha</Link>
        </Button>
      ) : null}
    </div>
  )
}
