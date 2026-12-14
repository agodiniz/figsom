"use client"

import { Sheet } from "glisse"
import { useCallback, useId, useState, type CSSProperties, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { XIcon } from "@/components/icons/x"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Toaster } from "@/components/ui/sonner"
import { useMediaQuery } from "@/hooks/use-media-query"
import { cn } from "@/lib/utils"

const SHEET_TOASTER = "sheet"

/**
 * Opções do toast para quem está dentro da folha: ela abre na camada superior do navegador, acima dos avisos da
 * página, e por isso tem os seus. Sem folha aberta, o aviso vai para o lugar de sempre.
 */
export function sheetToast() {
  return document.querySelector("dialog.lg-sheet[open]") ? { toasterId: SHEET_TOASTER } : undefined
}

/** No celular, folha de vidro que arrasta para fechar; em tela larga, diálogo no centro. */
export function ResponsiveSheet({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  media,
  aboveWatch = false,
  wrap = false,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Sem gatilho, quem chama abre a folha pelo `open`. */
  trigger?: ReactNode
  title: string
  description: string
  media?: ReactNode
  /**
   * Em tela larga, o diálogo abre por cima do modo Assistir (components/feed/feed-watch.tsx, z-[70]). Sem isso, ele
   * abre por baixo e some. No celular, a folha já vai para a camada superior do navegador.
   */
  aboveWatch?: boolean
  /** Título e descrição quebram a linha. Sem isso, o que não cabe é cortado (nomes de figurinha e de pessoa). */
  wrap?: boolean
  children: ReactNode
}) {
  const wide = useMediaQuery("(min-width: 640px)")
  const titleId = useId()
  // Há um por card do feed: a folha só entra na página depois da primeira abertura.
  const [mounted, setMounted] = useState(false)
  if (open && !wide && !mounted) setMounted(true)
  const [root, setRoot] = useState<HTMLDialogElement | null>(null)
  // O foco começa no título: no primeiro campo, o teclado subiria cobrindo a folha.
  const focusFirst = useCallback((node: HTMLElement | null) => node?.setAttribute("autofocus", ""), [])

  return (
    <>
      <Dialog open={open && wide} onOpenChange={onOpenChange}>
        {trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
        <DialogContent
          className={cn("max-h-[85dvh] gap-5 rounded-[2rem] [--dialog-pad:--spacing(6)] sm:max-w-md", aboveWatch && "z-[80]")}
          overlayClassName={aboveWatch ? "z-[80]" : undefined}
        >
          <DialogHeader className="flex-row items-center gap-3 pr-8 text-left">
            {media}
            <div className="grid min-w-0 gap-1">
              <DialogTitle className={cn("text-lg leading-tight font-bold", !wrap && "truncate")}>{title}</DialogTitle>
              <DialogDescription className={cn(!wrap && "truncate")}>{description}</DialogDescription>
            </div>
          </DialogHeader>
          {children}
        </DialogContent>
      </Dialog>
      {mounted ? (
        <Sheet
          ref={setRoot}
          open={open && !wide}
          onOpenChange={onOpenChange}
          aria-labelledby={titleId}
          style={{ "--lg-glass": "rgb(252 245 235 / 0.82)" } as CSSProperties}
        >
          <div className="grid gap-5 text-sm">
            <div className="flex items-center gap-3">
              {media}
              <div className="grid min-w-0 flex-1 gap-1">
                <h2 ref={focusFirst} id={titleId} tabIndex={-1} className={cn("text-lg leading-tight font-bold outline-none", !wrap && "truncate")}>
                  {title}
                </h2>
                <p className={cn("text-muted-foreground", !wrap && "truncate")}>{description}</p>
              </div>
              <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Fechar" onClick={() => onOpenChange(false)}>
                <AnimatedIcon icon={XIcon} />
              </Button>
            </div>
            {children}
          </div>
        </Sheet>
      ) : null}
      {root && open && !wide ? createPortal(<Toaster id={SHEET_TOASTER} position="top-center" />, root) : null}
    </>
  )
}
