import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-3xl font-bold tracking-tight">Essa página não existe.</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-[#111B21]/70">
        Volta para a galeria ou cria uma figurinha nova.
      </p>
      <Button asChild className="mt-6 h-11">
        <Link href="/">Ir para a galeria</Link>
      </Button>
    </div>
  )
}
