export type ReleaseNote = { id: string; title: string; items: string[] }

/**
 * O que aparece no aviso de versão nova, da mais nova para a mais antiga. Ao publicar algo que a pessoa percebe,
 * acrescente uma entrada no topo com um id novo. Deploy sem entrada nova avisa só "Melhorias e correções".
 */
export const CHANGELOG: readonly ReleaseNote[] = [
  {
    id: "2026-12-02-offline",
    title: "Agora funciona sem internet",
    items: [
      "Um aviso no topo mostra quando você está offline e quando nosso WhatsApp está fora do ar.",
      "Crie figurinhas offline: elas são publicadas quando a conexão voltar.",
      "O Pix fica guardado se você sair para o banco e voltar.",
      "No Android, um som e uma vibração avisam que a figurinha ficou pronta.",
      "Aviso quando os créditos estão acabando, com um toque para recarregar.",
    ],
  },
]

/** Versão que esta página está rodando. Definida no build (next.config.ts). */
export const BUILD_ID = process.env.NEXT_PUBLIC_FIGSOM_BUILD ?? "dev"

/** Notas que a pessoa ainda não viu. Sem a última vista na lista (muito antiga), mostra só a mais nova. */
export function unseenNotes(notes: readonly ReleaseNote[], lastSeen: string): ReleaseNote[] {
  const index = notes.findIndex((note) => note.id === lastSeen)
  return index === -1 ? notes.slice(0, 1) : notes.slice(0, index)
}
