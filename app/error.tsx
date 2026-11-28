"use client"

import { useEffect } from "react"
import { Button } from "@/components/ui/button"

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-semibold">Algo quebrou por aqui.</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-[#111B21]/70">
        Atualiza a página. Se estiver exportando, o vídeo original continua só no seu aparelho.
      </p>
      <Button type="button" className="mt-6 h-11 bg-[#25D366] text-[#111B21] hover:bg-[#1ebe5d]" onClick={reset}>
        Tentar de novo
      </Button>
    </div>
  )
}
