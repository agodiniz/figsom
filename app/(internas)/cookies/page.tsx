import type { Metadata } from "next"
import Link from "next/link"
import { CookiePreferencesButton } from "@/components/consent/cookie-consent"
import { LegalDocument, LegalSection } from "@/components/legal/legal-document"

export const metadata: Metadata = {
  title: "Preferências de cookies · Figurinhas com áudio",
  description: "Quais cookies o Figurinhas com áudio usa e como mudar a sua escolha.",
}

const cell = "border-b border-black/10 px-3 py-2.5 align-top"

const COOKIES = [
  {
    name: "Sessão da conta (better-auth.*)",
    kind: "Essencial",
    use: "Mantém você conectado depois de entrar. Só existe se você tiver conta.",
    time: "Até sair da conta ou 30 dias sem entrar",
  },
  {
    name: "figsom_consent",
    kind: "Essencial",
    use: "Guarda a sua escolha neste aviso, para não perguntar de novo.",
    time: "1 ano",
  },
  {
    name: "figsom_convite",
    kind: "Essencial",
    use: "Só existe se você abriu o link de convite de alguém, ou o link de uma figurinha que alguém compartilhou: guarda o código até você criar a conta, para quem convidou ganhar os créditos do convite.",
    time: "30 dias",
  },
  {
    name: "figsom_aparelho",
    kind: "Essencial",
    use: "Só existe se você criou a partir de um link sem conta: um número aleatório para contar quantas criações por link este aparelho já fez hoje.",
    time: "1 ano",
  },
  {
    name: "figsom_measure",
    kind: "Medição (opcional)",
    use: "Marca que você aceitou a medição de uso.",
    time: "1 ano",
  },
  {
    name: "ph_<chave>_posthog",
    kind: "Medição (opcional)",
    use: "Do PostHog, nossa ferramenta de medição. Reconhece a mesma visita entre páginas e dias, para sabermos quais telas são usadas e onde as pessoas desistem. Só é gravado se você aceitar a medição.",
    time: "1 ano",
  },
  {
    name: "__gads, __gpi, __eoi e os do domínio do Google",
    kind: "Anúncios (opcional)",
    use: "Do Google AdSense, que mostra os anúncios do site. Limitam quantas vezes o mesmo anúncio aparece, evitam fraude e podem escolher anúncios pelo que você vê na internet. Só são gravados se você aceitar.",
    time: "Até 13 meses",
  },
]

export default function CookiesPage() {
  return (
    <LegalDocument
      title="Preferências de cookies"
      intro={
        <p>
          Cookies são pequenos arquivos que o site guarda no seu navegador. O Figurinhas com áudio usa o mínimo:
          só o necessário para funcionar e, se você aceitar, os de medição e os de anúncios.
        </p>
      }
    >
      <LegalSection title="Sua escolha">
        <p>
          Os essenciais ficam sempre ligados. A medição e os anúncios são opcionais, vão juntos no mesmo aceite e você
          pode mudar quando quiser.
        </p>
        <p>
          Medimos o uso do site com o PostHog, para saber quais telas são usadas, onde as pessoas desistem e quais
          erros aparecem. <strong>Sem aceitar</strong>, ele só conta as páginas e os toques de forma anônima, enquanto a
          aba está aberta: não grava cookie nem nada no seu navegador e não grava a tela. <strong>Aceitando</strong>,
          ele guarda um cookie para reconhecer a sua visita entre páginas e dias e pode gravar a sessão (o que aparece
          na tela, com o que você digita escondido), para acharmos problemas. Se você tem conta e está conectado, a
          medição fica ligada à sua conta. Recusar depois apaga o cookie e para a gravação.
        </p>
        <p>
          Os anúncios são do Google AdSense. <strong>Sem aceitar</strong>, o site não carrega nada do Google e não
          mostra anúncios. <strong>Aceitando</strong>, o Google mostra anúncios e grava os cookies dele, que podem ser
          usados para escolher anúncios do seu interesse. Você pode desligar os anúncios personalizados em{" "}
          <a
            href="https://adssettings.google.com"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[#008069] underline-offset-4 hover:underline"
          >
            Minha Central de Anúncios do Google
          </a>
          .
        </p>
        <div>
          <CookiePreferencesButton
            label="Mudar minha escolha"
            className="inline-flex h-11 items-center rounded-full bg-[#25D366] px-5 font-semibold text-[#111B21] no-underline hover:bg-[#1ebe5d] hover:no-underline"
          />
        </div>
      </LegalSection>

      <LegalSection title="Cookies que usamos">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[520px] border-collapse text-left text-sm">
            <thead>
              <tr className="text-[#111B21]">
                <th className={`${cell} font-semibold`}>Cookie</th>
                <th className={`${cell} font-semibold`}>Tipo</th>
                <th className={`${cell} font-semibold`}>Para quê</th>
                <th className={`${cell} font-semibold`}>Duração</th>
              </tr>
            </thead>
            <tbody>
              {COOKIES.map((cookie) => (
                <tr key={cookie.name}>
                  <td className={`${cell} font-mono text-xs`}>{cookie.name}</td>
                  <td className={cell}>{cookie.kind}</td>
                  <td className={cell}>{cookie.use}</td>
                  <td className={cell}>{cookie.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          A escolha também fica guardada no armazenamento local do navegador (figsom-consent), para o aviso não
          voltar a cada página. O mesmo armazenamento lembra quando você fechou o convite para instalar o site
          (figsom-install) e o aviso de saldo (figsom-saldo), quais novidades você já viu (figsom-novidades) e o Pix que
          está esperando pagamento (figsom-pix). Com a conta aberta, o armazenamento da sessão guarda o seu código de
          convite (figsom_convite:&lt;conta&gt;) até você fechar o navegador. Com a medição aceita, o PostHog também guarda a visita no armazenamento
          local (ph_&lt;chave&gt;_posthog). Para abrir sem internet, o navegador guarda cópias das páginas, das
          figurinhas vistas e, se você estiver conectado, da sua conta; as da conta são apagadas quando você sai. A
          figurinha criada sem internet fica no aparelho até ser publicada. Os únicos cookies de terceiros são os do PostHog e os do Google AdSense, e só com o aceite.
        </p>
      </LegalSection>

      <LegalSection title="Como apagar">
        <p>
          Você pode apagar os cookies nas configurações do navegador a qualquer momento. Se apagar o da sessão, você
          sai da conta; se apagar o figsom_consent, o aviso de cookies aparece de novo. Mudar a escolha para &ldquo;só o
          essencial&rdquo; também apaga o cookie do PostHog e os do Google gravados no domínio do site; os gravados no
          domínio do próprio Google se apagam nas configurações do navegador.
        </p>
      </LegalSection>

      <LegalSection title="Mais informações">
        <p>
          O uso dos seus dados está na{" "}
          <Link href="/privacidade" className="font-semibold text-[#008069] underline-offset-4 hover:underline">
            Política de Privacidade
          </Link>
          .
        </p>
      </LegalSection>
    </LegalDocument>
  )
}
