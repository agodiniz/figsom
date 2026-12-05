export type ReleaseNote = { id: string; title: string; items: string[] }

/**
 * O que aparece no aviso de versão nova, da mais nova para a mais antiga. Ao publicar algo que a pessoa percebe,
 * acrescente uma entrada no topo com um id novo. Deploy sem entrada nova avisa só "Melhorias e correções".
 */
export const CHANGELOG: readonly ReleaseNote[] = [
  {
    id: "2026-12-05-criar-na-entrada",
    title: "Abrir já é criar",
    items: [
      "Quem está conectado cai direto em Criar figurinha.",
      "O que aconteceu com as suas, o tema do dia e os destaques ficam em Para você, no menu da conta.",
    ],
  },
  {
    id: "2026-12-04-comentarios",
    title: "Comente nas figurinhas",
    items: [
      "Toque no balão, logo abaixo do coração, para ver e escrever comentários.",
      "Responda um comentário e reaja a ele com as mesmas reações das figurinhas.",
      "Viu algo ofensivo? Toque em Denunciar embaixo do comentário.",
    ],
  },
  {
    id: "2026-12-04-reacoes",
    title: "Reaja às figurinhas",
    items: [
      "Toque no coração ou dê dois toques na figurinha para curtir.",
      "Segure o coração para escolher outra reação: divertido, top, uau, triste ou raiva.",
      "O feed traz mais das categorias que você curte.",
    ],
  },
  {
    id: "2026-12-04-feed-conta",
    title: "Feed do seu jeito",
    items: [
      "Com conta, as figurinhas que você já viu ficam para o fim no celular e no computador.",
      "O feed traz antes as categorias que você mais envia, salva e assiste até o fim.",
    ],
  },
  {
    id: "2026-12-04-feed-novidades",
    title: "Feed sempre com novidade",
    items: [
      "Ligou o som uma vez, todas as figurinhas tocam com som até você tirar.",
      "As figurinhas que você já viu vão para o fim: o feed mostra primeiro as que você ainda não viu.",
    ],
  },
  {
    id: "2026-12-03-feed-assistir",
    title: "Feed novo, para assistir com som",
    items: [
      "Toque numa figurinha e assista em tela cheia: deslize para cima para a próxima, já com som.",
      "Toque duas vezes para salvar no pacote. Segure uma capa para espiar sem sair do feed.",
      "Busque pelo nome ou cole um link: o de uma figurinha abre ela direto.",
      "Cada figurinha tem o próprio link para compartilhar.",
    ],
  },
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
