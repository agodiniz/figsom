/** Figurinha pronta para enviar. O id do envio não muda nas tentativas: o servidor não publica a mesma duas vezes. */
export type StickerDraft = {
  id: string
  userId: string | null
  video: Blob
  whatsapp: Blob | null
  /** Cópia com selo do MP4 do WhatsApp (lib/mp4-seal.ts). Só existe com a chave ligada; fila antiga não tem. */
  sealed?: Blob | null
  thumb: Blob
  title: string
  category: string
  visibility: string
  /** Link do vídeo de origem (TikTok, Instagram), quando veio de um link. Fila antiga não tem. */
  origin?: string | null
  /** Cartão de Natal onde foi criada. */
  card?: string
}

export function publishForm(draft: StickerDraft) {
  const form = new FormData()
  form.append("video", new File([draft.video], "figurinha.mp4", { type: "video/mp4" }))
  if (draft.whatsapp) {
    form.append("whatsapp", new File([draft.whatsapp], "figurinha-whatsapp.mp4", { type: "video/mp4" }))
  }
  if (draft.sealed) {
    form.append("selo", new File([draft.sealed], "figurinha-whatsapp-selo.mp4", { type: "video/mp4" }))
  }
  form.append("thumbnail", new File([draft.thumb], "capa.jpg", { type: "image/jpeg" }))
  if (draft.title) form.append("title", draft.title)
  form.append("category", draft.category)
  form.append("visibility", draft.visibility)
  form.append("envio", draft.id)
  if (draft.origin) form.append("origem", draft.origin)
  if (draft.card) form.append("cartao", draft.card)
  return form
}

/** Avisa o editor aberto que a figurinha da fila foi publicada. */
export const PUBLISHED_EVENT = "figsom:published"
/** Avisa a fila que entrou uma figurinha. */
export const QUEUED_EVENT = "figsom:queued"

const DB = "figsom"
const STORE = "fila"

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = action(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

export async function queueSticker(draft: StickerDraft) {
  await run("readwrite", (store) => store.put(draft))
  window.dispatchEvent(new Event(QUEUED_EVENT))
}

export function queuedStickers(): Promise<StickerDraft[]> {
  return run("readonly", (store) => store.getAll() as IDBRequest<StickerDraft[]>)
}

export function unqueueSticker(id: string) {
  return run("readwrite", (store) => store.delete(id))
}
