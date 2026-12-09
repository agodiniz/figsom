"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react"
import { toast } from "sonner"
import { useFeedSpot } from "@/components/feed/feed-spot"
import { ReactionBadge, ReactionPicker, useAskLogin } from "@/components/feed/reactions"
import { AnimatedIcon } from "@/components/icons/animated-icon"
import { ArrowUpIcon } from "@/components/icons/arrow-up"
import { MessageCircleIcon } from "@/components/icons/message-circle"
import { Spinner } from "@/components/icons/spinner"
import { XIcon } from "@/components/icons/x"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { ResponsiveSheet, sheetToast } from "@/components/ui/responsive-sheet"
import {
  COMMENT_MAX_LENGTH,
  COMMENT_PROBLEM_MESSAGES,
  commentAge,
  commentProblem,
  normalizeCommentBody,
  type CommentPage,
  type StickerComment,
} from "@/lib/comments"
import { onOpenStickerComments, openStickerComments, setStickerCommentCount, useStickerCommentCount } from "@/lib/comment-store"
import { feedRequestContext, trackFeed } from "@/lib/analytics"
import { formatCount } from "@/lib/format"
import { predictReaction, type ReactionState } from "@/lib/reaction-store"
import { reactionInfo, type Reaction } from "@/lib/reactions"
import { REPORT_REASONS, type ReportReason } from "@/lib/report-reasons"
import { isSocialSticker, type Sticker } from "@/lib/types"

const LOGIN_TO_COMMENT = "Entre na sua conta para comentar."
const LOGIN_TO_REACT = "Entre na sua conta para reagir aos comentários."

/**
 * Botão "Comentar" das ações da figurinha, com o total. Abre a folha de comentários (no celular, folha que arrasta
 * para fechar; em tela larga, diálogo). A lista só carrega na primeira abertura.
 */
export function CommentsButton({
  sticker,
  poster,
  className,
  bubbleClassName,
  iconSize,
  listen = false,
  hideEmptyLabel = false,
}: {
  sticker: Sticker
  poster: string
  className: string
  bubbleClassName: string
  iconSize: number
  /**
   * Abre também pelo pedido da CommentPreview. Só um botão por figurinha deve escutar: o do modo Assistir ou o da
   * prévia do toque longo, que nunca ficam abertos juntos.
   */
  listen?: boolean
  /** Sem comentários, só o ícone (a barra do cartão do feed, como no X). */
  hideEmptyLabel?: boolean
}) {
  const [open, setOpen] = useState(false)
  const spot = useFeedSpot()
  const count = useStickerCommentCount(sticker)
  const changeOpen = useCallback(
    (next: boolean) => {
      if (next) trackFeed("feed_comentario_aberto", sticker, spot, { qtd_comentarios: count })
      setOpen(next)
    },
    [count, spot, sticker],
  )
  useEffect(() => {
    if (!listen) return
    return onOpenStickerComments((id) => {
      if (id === sticker.id) changeOpen(true)
    })
  }, [listen, sticker.id, changeOpen])
  const [opened, setOpened] = useState(false)
  if (open && !opened) setOpened(true)
  const title = sticker.title || "Figurinha"

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={changeOpen}
      title={count > 0 ? `${formatCount(count)} ${count === 1 ? "comentário" : "comentários"}` : "Comentários"}
      description={title}
      media={
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="" className="size-12 shrink-0 rounded-2xl bg-[#111B21] object-cover" />
      }
      trigger={
        <button
          type="button"
          data-testid="comment-sticker"
          aria-label={count > 0 ? `${count} ${count === 1 ? "comentário" : "comentários"} em ${title}. Abrir` : `Comentar ${title}`}
          className={`group/comment ${className}`}
        >
          <span className={bubbleClassName}>
            <AnimatedIcon icon={MessageCircleIcon} size={iconSize} />
          </span>
          <span className="text-[11px] leading-none font-semibold whitespace-nowrap tabular-nums">
            {count > 0 ? formatCount(count) : hideEmptyLabel ? "" : "Comentar"}
          </span>
        </button>
      }
    >
      {opened ? <CommentsPanel sticker={sticker} /> : null}
    </ResponsiveSheet>
  )
}

/**
 * Embaixo do vídeo, como no Instagram: o comentário com mais reações e "Ver os N comentários". Sem comentário,
 * um convite para comentar. Tocar abre a folha (pelo botão de comentar das ações da mesma figurinha).
 */
export function CommentPreview({
  sticker,
  tone = "dark",
  className = "",
}: {
  sticker: Sticker
  /** "dark": texto branco sobre o vídeo (modo Assistir). "light": texto escuro no cartão da prévia do toque longo. */
  tone?: "dark" | "light"
  className?: string
}) {
  const dark = tone === "dark"
  const count = useStickerCommentCount(sticker)
  const preview = count > 0 ? sticker.commentPreview : null
  const title = sticker.title || "Figurinha"
  // Privada ou fora do ar não recebe comentários.
  if (!isSocialSticker(sticker)) return null
  const label =
    count === 0 ? "Adicionar um comentário..." : count === 1 ? "Ver 1 comentário" : `Ver os ${formatCount(count)} comentários`

  return (
    <button
      type="button"
      onClick={() => openStickerComments(sticker.id)}
      aria-label={count === 0 ? `Comentar ${title}` : `${label} de ${title}`}
      data-testid="comment-preview"
      className={`grid w-full touch-manipulation justify-items-start gap-0.5 rounded-lg text-left text-[13px] leading-snug outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] ${
        dark ? "[text-shadow:0_1px_2px_rgb(0_0_0/0.6)]" : ""
      } ${className}`}
    >
      {preview ? (
        <span className={`line-clamp-1 w-full break-all ${dark ? "text-white/95" : "text-[#111B21]/85"}`}>
          <strong className={`font-semibold ${dark ? "text-white" : "text-[#111B21]"}`}>{preview.author}</strong>{" "}
          {preview.body.replace(/\s+/g, " ")}
        </span>
      ) : null}
      <span className={`font-medium ${dark ? "text-white/65" : "text-[#111B21]/55"}`}>{label}</span>
    </button>
  )
}

type Status = "loading" | "ready" | "error"
/** `mention`: respondendo uma resposta, o texto começa com "@Nome". */
type ReplyTarget = { id: string; name: string; mention: boolean }

/** Lista com as respostas, "Carregar mais" e o campo de escrever, preso embaixo. */
function CommentsPanel({ sticker }: { sticker: Sticker }) {
  const { signedIn, askLogin } = useAskLogin(sticker.id)
  const [comments, setComments] = useState<StickerComment[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>("loading")
  const [loadingMore, setLoadingMore] = useState(false)
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const base = `/api/stickers/${encodeURIComponent(sticker.id)}/comentarios`

  const apply = useCallback(
    (page: CommentPage, after: string | null) => {
      setComments((list) => {
        // Comentário que já está na tela (o que a pessoa acabou de mandar, por exemplo) não repete.
        const known = new Set(after ? list.map((item) => item.id) : [])
        const fresh = page.comments.filter((item) => !known.has(item.id))
        return after ? [...list, ...fresh] : fresh
      })
      setCursor(page.nextCursor)
      setStickerCommentCount(sticker.id, page.commentCount)
    },
    [sticker.id],
  )

  const load = useCallback(async (after: string | null) => apply(await fetchComments(base, after), after), [apply, base])

  const reload = useCallback(() => {
    setStatus("loading")
    load(null)
      .then(() => setStatus("ready"))
      .catch(() => setStatus("error"))
  }, [load])

  useEffect(() => {
    let alive = true
    fetchComments(base, null)
      .then((page) => {
        if (!alive) return
        apply(page, null)
        setStatus("ready")
      })
      .catch(() => alive && setStatus("error"))
    return () => {
      alive = false
    }
  }, [apply, base])

  async function loadMore() {
    if (!cursor || loadingMore) return
    setLoadingMore(true)
    try {
      await load(cursor)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não deu para carregar mais.", sheetToast())
    } finally {
      setLoadingMore(false)
    }
  }

  function startReply(comment: StickerComment) {
    if (!signedIn) {
      askLogin(LOGIN_TO_COMMENT)
      return
    }
    // Resposta de resposta vai para o mesmo comentário, marcando quem foi respondido.
    setReplyTo({ id: comment.parentId ?? comment.id, name: comment.author.name, mention: Boolean(comment.parentId) })
  }

  function added(comment: StickerComment, count: number) {
    setStickerCommentCount(sticker.id, count)
    setComments((list) =>
      comment.parentId
        ? list.map((item) => (item.id === comment.parentId ? { ...item, replies: [...(item.replies ?? []), comment] } : item))
        : [{ ...comment, replies: [] }, ...list],
    )
    setReplyTo(null)
  }

  /** Apagado ou fora do ar: sai da lista (com as respostas, se for comentário). */
  function removed(comment: StickerComment, count?: number) {
    if (typeof count === "number") setStickerCommentCount(sticker.id, count)
    setComments((list) =>
      comment.parentId
        ? list.map((item) =>
            item.id === comment.parentId ? { ...item, replies: (item.replies ?? []).filter((reply) => reply.id !== comment.id) } : item,
          )
        : list.filter((item) => item.id !== comment.id),
    )
    if (replyTo?.id === comment.id) setReplyTo(null)
  }

  function changed(comment: StickerComment) {
    setComments((list) =>
      list.map((item) => {
        if (item.id === comment.id) return { ...comment, replies: item.replies }
        if (item.id !== comment.parentId) return item
        return { ...item, replies: (item.replies ?? []).map((reply) => (reply.id === comment.id ? comment : reply)) }
      }),
    )
  }

  const itemProps = { stickerId: sticker.id, onReply: startReply, onRemoved: removed, onChanged: changed }

  return (
    <div className="grid gap-4" data-testid="comments-panel">
      <div className="grid min-h-40 content-start gap-5" aria-live="polite" aria-busy={status === "loading"}>
        {status === "loading" ? (
          <div className="grid place-items-center py-10 text-[#111B21]/55">
            <Spinner label="Carregando comentários" />
          </div>
        ) : status === "error" ? (
          <div className="grid justify-items-center gap-3 py-8 text-center text-[#111B21]/70">
            <p>Não deu para carregar os comentários.</p>
            <button type="button" onClick={reload} className="rounded-full bg-[#111B21]/8 px-4 py-2 font-semibold">
              Tentar de novo
            </button>
          </div>
        ) : comments.length === 0 ? (
          <div className="grid justify-items-center gap-1 py-8 text-center">
            <p className="text-base font-bold">Nenhum comentário ainda</p>
            <p className="text-[#111B21]/60">Comece a conversa.</p>
          </div>
        ) : (
          <ul className="grid gap-5">
            {comments.map((comment) => (
              <li key={comment.id} className="grid gap-3">
                <CommentItem comment={comment} {...itemProps} />
                {comment.replies?.length ? (
                  <ul className="grid gap-3 pl-11">
                    {comment.replies.map((reply) => (
                      <li key={reply.id}>
                        <CommentItem comment={reply} {...itemProps} />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {cursor && status === "ready" ? (
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="mx-auto inline-flex items-center gap-2 rounded-full bg-[#111B21]/6 px-4 py-2 font-semibold text-[#111B21]/80"
          >
            {loadingMore ? <Spinner size={16} /> : null}
            Carregar mais comentários
          </button>
        ) : null}
      </div>

      <CommentComposer
        stickerId={sticker.id}
        signedIn={signedIn}
        askLogin={() => askLogin(LOGIN_TO_COMMENT)}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        onAdded={added}
        inputRef={inputRef}
      />
    </div>
  )
}

async function fetchComments(base: string, after: string | null): Promise<CommentPage> {
  const response = await fetch(after ? `${base}?cursor=${encodeURIComponent(after)}` : base, { cache: "no-store" })
  const body = (await response.json().catch(() => ({}))) as Partial<CommentPage> & { error?: string }
  if (!response.ok || !Array.isArray(body.comments)) throw new Error(body.error || "Não deu para carregar os comentários.")
  return { comments: body.comments, nextCursor: body.nextCursor ?? null, commentCount: Number(body.commentCount) || 0 }
}

function CommentComposer({
  stickerId,
  signedIn,
  askLogin,
  replyTo,
  onCancelReply,
  onAdded,
  inputRef,
}: {
  stickerId: string
  signedIn: boolean
  askLogin: () => void
  replyTo: ReplyTarget | null
  onCancelReply: () => void
  onAdded: (comment: StickerComment, count: number) => void
  inputRef: React.RefObject<HTMLTextAreaElement | null>
}) {
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const spot = useFeedSpot()
  const length = Array.from(text).length
  const errorId = `comment-error-${stickerId}`

  // Tocou em "Responder" numa resposta: o texto começa com o "@Nome" dela.
  const [shownReply, setShownReply] = useState(replyTo)
  if (replyTo !== shownReply) {
    setShownReply(replyTo)
    const mention = replyTo?.mention ? `@${replyTo.name} ` : ""
    if (mention && !text.startsWith(mention)) setText(mention + text)
  }

  // E o campo ganha o foco.
  useEffect(() => {
    if (!replyTo) return
    requestAnimationFrame(() => {
      const input = inputRef.current
      if (!input) return
      input.focus()
      input.setSelectionRange(input.value.length, input.value.length)
    })
  }, [replyTo, inputRef])

  async function send(event?: FormEvent) {
    event?.preventDefault()
    if (sending) return
    if (!signedIn) {
      askLogin()
      return
    }
    const body = normalizeCommentBody(text)
    const problem = commentProblem(body)
    if (problem) {
      setError(COMMENT_PROBLEM_MESSAGES[problem])
      return
    }
    setSending(true)
    setError(null)
    try {
      const response = await fetch(`/api/stickers/${encodeURIComponent(stickerId)}/comentarios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, parentId: replyTo?.id ?? null, contexto: feedRequestContext(spot) }),
        cache: "no-store",
      })
      const result = (await response.json().catch(() => ({}))) as { comment?: StickerComment; commentCount?: number; error?: string }
      if (response.status === 401) {
        askLogin()
        return
      }
      if (!response.ok || !result.comment) {
        setError(result.error || "Não deu para comentar agora. Tenta de novo.")
        return
      }
      setText("")
      onAdded(result.comment, result.commentCount ?? 0)
    } catch {
      setError(navigator.onLine ? "Não deu para comentar agora. Tenta de novo." : "Você está sem internet.")
    } finally {
      setSending(false)
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter manda; Shift+Enter quebra a linha. No meio de um acento (composição), Enter é do teclado.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    void send()
  }

  return (
    <form
      onSubmit={send}
      // Mesmo respiro nos quatro lados; o canto da caixa acompanha o do campo (raio dele + o respiro).
      className="sticky bottom-0 grid gap-2 rounded-[2rem] bg-[#FCF5EB]/95 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-12px_rgb(17_27_33/0.18)] ring-1 ring-[#111B21]/6 backdrop-blur"
    >
      {replyTo ? (
        <div className="flex items-center justify-between gap-2 pt-1 pr-1 pl-3 text-xs text-[#111B21]/65">
          <span className="truncate">
            Respondendo a <strong className="text-[#111B21]">{replyTo.name}</strong>
          </span>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Cancelar resposta"
            className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-[#111B21]/8"
          >
            <AnimatedIcon icon={XIcon} size={14} />
          </button>
        </div>
      ) : null}
      <div className="flex items-end gap-2">
        <textarea
          ref={inputRef}
          name="comment"
          rows={1}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            if (error) setError(null)
          }}
          onFocus={() => {
            if (!signedIn) askLogin()
          }}
          onKeyDown={onKeyDown}
          maxLength={COMMENT_MAX_LENGTH}
          enterKeyHint="send"
          placeholder={replyTo ? `Responder ${replyTo.name}...` : "Escreva um comentário..."}
          aria-label={replyTo ? `Resposta para ${replyTo.name}` : "Comentário"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="max-h-32 min-h-12 flex-1 resize-none rounded-3xl bg-white px-4 py-3 text-base leading-6 ring-1 ring-[#111B21]/10 outline-none [field-sizing:content] placeholder:text-[#111B21]/45 focus-visible:ring-2 focus-visible:ring-[#25D366] sm:text-sm"
        />
        <button
          type="submit"
          disabled={sending || (signedIn && length === 0)}
          aria-label={replyTo ? "Mandar resposta" : "Mandar comentário"}
          aria-busy={sending}
          className="grid size-12 shrink-0 place-items-center rounded-full bg-[#1DAA61] text-white transition-transform outline-none active:scale-90 disabled:opacity-40 focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
        >
          {sending ? <Spinner size={18} /> : <AnimatedIcon icon={ArrowUpIcon} size={20} />}
        </button>
      </div>
      {/* Erro e contador só ocupam espaço quando aparecem. */}
      {error || length > COMMENT_MAX_LENGTH - 50 ? (
        <div className="flex items-start justify-between gap-3 px-3 pb-1 text-xs">
          <p id={errorId} role={error ? "alert" : undefined} className="text-[#C2410C]">
            {error}
          </p>
          {length > COMMENT_MAX_LENGTH - 50 ? (
            <span className="shrink-0 text-[#111B21]/50 tabular-nums">
              {length}/{COMMENT_MAX_LENGTH}
            </span>
          ) : null}
        </div>
      ) : null}
    </form>
  )
}

function CommentItem({
  comment,
  stickerId,
  onReply,
  onRemoved,
  onChanged,
}: {
  comment: StickerComment
  stickerId: string
  onReply: (comment: StickerComment) => void
  onRemoved: (comment: StickerComment, count?: number) => void
  onChanged: (comment: StickerComment) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reporting, setReporting] = useState(false)
  const spot = useFeedSpot()
  const reply = Boolean(comment.parentId)
  const url = `/api/stickers/${encodeURIComponent(stickerId)}/comentarios/${encodeURIComponent(comment.id)}`

  useEffect(() => {
    if (!confirming) return
    const timer = window.setTimeout(() => setConfirming(false), 4000)
    return () => window.clearTimeout(timer)
  }, [confirming])

  async function remove() {
    if (!confirming) {
      setConfirming(true)
      return
    }
    setDeleting(true)
    try {
      const response = await fetch(url, { method: "DELETE", cache: "no-store" })
      const body = (await response.json().catch(() => ({}))) as { commentCount?: number; error?: string }
      if (!response.ok && response.status !== 404) {
        toast.error(body.error || "Não deu para apagar agora. Tenta de novo.", sheetToast())
        return
      }
      onRemoved(comment, body.commentCount)
      toast.success(reply ? "Resposta apagada." : "Comentário apagado.", sheetToast())
    } catch {
      toast.error("Sem conexão. Confere a internet e tenta de novo.", sheetToast())
    } finally {
      setDeleting(false)
      setConfirming(false)
    }
  }

  return (
    <article className="flex gap-3" aria-label={`${reply ? "Resposta" : "Comentário"} de ${comment.author.name}`}>
      <Avatar size={reply ? "sm" : "default"} className="mt-0.5">
        <AvatarFallback className="bg-[#1DAA61]/15 text-xs font-bold text-[#0B6B3A]">
          {Array.from(comment.author.name)[0]?.toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="flex items-baseline gap-2 text-xs">
          <span className="truncate font-bold text-[#111B21]">{comment.author.name}</span>
          <time dateTime={comment.createdAt} className="shrink-0 text-[#111B21]/50">
            {commentAge(comment.createdAt)}
          </time>
        </p>
        <p className="text-sm leading-snug break-words whitespace-pre-wrap text-[#111B21]">
          <CommentBody body={comment.body} />
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#111B21]/60">
          <CommentReaction comment={comment} stickerId={stickerId} url={url} onChanged={onChanged} />
          <button type="button" onClick={() => onReply(comment)} className={textButton}>
            Responder
          </button>
          {comment.mine ? (
            <button
              type="button"
              onClick={remove}
              disabled={deleting}
              className={`${textButton} ${confirming ? "text-[#C2410C]" : ""}`}
            >
              {deleting ? "Apagando..." : confirming ? "Apagar mesmo?" : "Apagar"}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!reporting) {
                  trackFeed("feed_denuncia_aberta", { id: stickerId, category: null }, spot, {
                    alvo: "comentario",
                    comentario_id: comment.id,
                  })
                }
                setReporting(!reporting)
              }}
              aria-expanded={reporting}
              className={textButton}
            >
              Denunciar
            </button>
          )}
          <CommentReactionSummary comment={comment} />
        </div>
        {reporting ? (
          <ReportComment
            url={`${url}/denunciar`}
            onClose={() => setReporting(false)}
            onHidden={() => onRemoved(comment)}
          />
        ) : null}
      </div>
    </article>
  )
}

const textButton =
  "touch-manipulation rounded-full py-1 font-semibold outline-none hover:text-[#111B21] focus-visible:ring-2 focus-visible:ring-[#25D366] disabled:opacity-50"

/** "@Nome" no começo de uma resposta fica em destaque. */
function CommentBody({ body }: { body: string }): ReactNode {
  const mention = body.match(/^@(\S+(?: \S\.)?)\s/)
  if (!mention) return body
  return (
    <>
      <span className="font-semibold text-[#0B6B3A]">@{mention[1]}</span>
      {body.slice(mention[0].length - 1)}
    </>
  )
}

function CommentReaction({
  comment,
  stickerId,
  url,
  onChanged,
}: {
  comment: StickerComment
  stickerId: string
  url: string
  onChanged: (comment: StickerComment) => void
}) {
  const { signedIn, askLogin } = useAskLogin(stickerId)
  const spot = useFeedSpot()
  const latest = useRef(0)
  const state: ReactionState = useMemo(
    () => ({ mine: comment.myReaction, count: comment.reactionCount, top: comment.topReactions }),
    [comment.myReaction, comment.reactionCount, comment.topReactions],
  )

  const react = useCallback(
    (next: Reaction | null) => {
      if (!signedIn) {
        askLogin(LOGIN_TO_REACT)
        return false
      }
      navigator.vibrate?.(10)
      const request = ++latest.current
      const before = comment
      const predicted = predictReaction(state, next)
      onChanged({ ...comment, myReaction: predicted.mine, reactionCount: predicted.count, topReactions: predicted.top })
      void (async () => {
        try {
          const response = await fetch(`${url}/reagir`, {
            method: next ? "PUT" : "DELETE",
            headers: { "Content-Type": "application/json" },
            body: next ? JSON.stringify({ reaction: next, contexto: feedRequestContext(spot) }) : undefined,
            cache: "no-store",
          })
          const body = (await response.json().catch(() => ({}))) as {
            error?: string
            myReaction?: Reaction | null
            reactionCount?: number
            topReactions?: Reaction[]
          }
          if (request !== latest.current) return
          if (!response.ok) {
            onChanged(before)
            if (response.status === 401) askLogin(LOGIN_TO_REACT)
            else toast.error(body.error || "Não deu para reagir agora. Tenta de novo.", sheetToast())
            return
          }
          onChanged({
            ...before,
            myReaction: body.myReaction ?? null,
            reactionCount: body.reactionCount ?? 0,
            topReactions: body.topReactions ?? [],
          })
        } catch {
          if (request !== latest.current) return
          onChanged(before)
          toast.error("Sem conexão. Confere a internet e tenta de novo.", sheetToast())
        }
      })()
      return true
    },
    [askLogin, comment, onChanged, signedIn, spot, state, url],
  )

  return (
    <ReactionPicker
      state={state}
      react={react}
      title={`comentário de ${comment.author.name}`}
      layout="inline"
      className={textButton}
    />
  )
}

/** Pilha das reações do comentário e o total, à direita das ações. */
function CommentReactionSummary({ comment }: { comment: StickerComment }) {
  if (comment.reactionCount === 0 || comment.topReactions.length === 0) return null
  const names = comment.topReactions.map((id) => reactionInfo(id).label.toLowerCase()).join(", ")
  return (
    <span className="ml-auto inline-flex items-center gap-1 tabular-nums">
      <span className="flex -space-x-1" aria-hidden="true">
        {comment.topReactions.map((id) => (
          <ReactionBadge key={id} reaction={id} className="size-[18px] ring-2 ring-[#FCF5EB]" iconSize={11} />
        ))}
      </span>
      {formatCount(comment.reactionCount)}
      <span className="sr-only">
        {comment.reactionCount === 1 ? "reação" : "reações"} ({names})
      </span>
    </span>
  )
}

/** Motivos da denúncia ali mesmo, embaixo do comentário (uma folha dentro da outra atrapalharia no celular). */
function ReportComment({ url, onClose, onHidden }: { url: string; onClose: () => void; onHidden: () => void }) {
  const spot = useFeedSpot()
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [sending, setSending] = useState(false)

  async function send() {
    if (!reason || sending) return
    setSending(true)
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, contexto: feedRequestContext(spot) }),
      })
      const body = (await response.json().catch(() => ({}))) as { error?: string; hidden?: boolean }
      if (!response.ok) {
        toast.error(body.error ?? "Não deu para mandar agora. Tenta de novo.", sheetToast())
        return
      }
      onClose()
      if (body.hidden) onHidden()
      toast.success("Denúncia enviada. Obrigado por avisar.", sheetToast())
    } catch {
      toast.error("Sem conexão. Confere a internet e tenta de novo.", sheetToast())
    } finally {
      setSending(false)
    }
  }

  return (
    <fieldset className="mt-2 grid gap-2 rounded-2xl bg-white p-3 ring-1 ring-[#111B21]/10">
      <legend className="sr-only">Motivo da denúncia</legend>
      <p className="text-xs font-semibold text-[#111B21]/70">O que tem de errado nesse comentário?</p>
      <div className="flex flex-wrap gap-1.5">
        {REPORT_REASONS.filter((option) => option.id !== "direitos").map((option) => (
          <label
            key={option.id}
            className="cursor-pointer rounded-full bg-[#111B21]/6 px-3 py-1.5 text-xs font-medium has-[:checked]:bg-[#1DAA61] has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#25D366]"
          >
            <input
              type="radio"
              name={url}
              value={option.id}
              checked={reason === option.id}
              onChange={() => setReason(option.id)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-full px-3 py-1.5 text-xs font-semibold text-[#111B21]/70">
          Cancelar
        </button>
        <button
          type="button"
          onClick={send}
          disabled={!reason || sending}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#111B21] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
        >
          {sending ? <Spinner size={14} /> : null}
          Mandar denúncia
        </button>
      </div>
    </fieldset>
  )
}
