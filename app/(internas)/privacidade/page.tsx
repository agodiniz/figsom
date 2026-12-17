import { whatsappEntryEnabled } from "@/lib/whatsapp-entry"
import type { Metadata } from "next"
import Link from "next/link"
import { LegalDocument, LegalList, LegalSection } from "@/components/legal/legal-document"
import { MIN_AGE } from "@/lib/signup-rules"
import { MP4_SEAL } from "@/lib/mp4-seal"

export const metadata: Metadata = {
  title: "Política de Privacidade · Figurinhas com áudio",
  description: "Quais dados o Figurinhas com áudio guarda, por quê, por quanto tempo e como pedir para apagar.",
}

const link = "font-semibold text-[#008069] underline-offset-4 hover:underline"

export default function PrivacidadePage() {
  return (
    <LegalDocument
      title="Política de Privacidade"
      intro={
        <p>
          Esta Política explica quais dados o Figurinhas com áudio trata, para quê e quais são os seus direitos,
          conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018). A regra é guardar o mínimo: criar figurinhas
          e usar o feed não pede conta.
        </p>
      }
    >
      <LegalSection title="1. Vídeos e links">
        <p>
          Não guardamos o vídeo original: ele é lido e cortado no seu navegador. Se você usar um link do TikTok,
          Instagram ou YouTube, o nosso servidor busca o vídeo nessa plataforma e repassa ao seu navegador, sem
          guardar o vídeo nem o link. A plataforma vê o pedido vindo do nosso servidor, não de você.
        </p>
      </LegalSection>

      <LegalSection title="2. Figurinhas criadas no site">
        <p>
          Ao exportar, guardamos a figurinha final (a versão de até 8 segundos e, quando o trecho passa de 5
          segundos, a versão cortada para o WhatsApp), a capa, a duração, a categoria, um título opcional, a data e se
          ela é pública ou privada. A pública aparece no feed. A privada fica fora do feed e da busca, mas não é
          protegida por senha: quem tiver o código ou o endereço do arquivo, ou o código de um pacote com ela,
          consegue abrir. Trocar de pública para privada não apaga cópias que já foram recebidas.
        </p>
        <p>
          Se você estiver conectado ao criar, a figurinha fica ligada à sua conta, para aparecer em Minhas
          figurinhas. O seu nome não aparece nela. Sem conta, ela não fica ligada a ninguém. Se a conta for
          apagada, essa ligação some.
        </p>
        <p>
          Com ou sem conta, cada publicação guarda o endereço IP de onde ela foi enviada, junto com a data e a hora.
          É o registro que o Marco Civil da Internet (Lei 12.965/2014, art. 15) obriga o site a manter por 6 meses,
          e só é entregue a autoridades com ordem judicial. Depois desse prazo, apagamos o IP.
        </p>
      </LegalSection>

      <LegalSection title="3. Conta">
        <p>
          A conta é opcional e serve para enviar figurinhas pelo WhatsApp, comprar créditos, montar pacotes e guardar as figurinhas que você criou. No cadastro, guardamos nome, e-mail,
          celular, idade e a senha (só em forma de hash, nunca em texto aberto). Cada sessão registra o endereço IP
          e o navegador usados para entrar, para proteger a conta. Suas figurinhas, seus pacotes, pedidos do plano (e de créditos
          antigos) e o extrato ficam ligados à conta.
        </p>
        {whatsappEntryEnabled() ? (
          <p>
            Quando a conta é criada pelo WhatsApp, guardamos só o celular e a data em que você declarou ter 18 anos ou
            mais, sem nome, e-mail, idade ou senha. Para entrar, o site gera um código que vale 30 minutos; guardamos o
            resumo (hash) dele com o celular digitado, o convite e o identificador da medição, quando houver, e apagamos
            em até 1 dia.
          </p>
        ) : null}
      </LegalSection>

      <LegalSection title="4. WhatsApp">
        <p>
          Quando você fala com o nosso número no WhatsApp, o WhatsApp mostra o seu número para nós. Ele é usado para
          mandar a figurinha pedida, para um limite de pedidos e para os limites diários. Para esses dois, guardamos
          só um resumo (hash) do número, sem o número em texto aberto, e apagamos depois de 2 dias.
          Também procuramos uma conta com esse celular, para usar o plano ou os créditos dela. Quando o plano está perto
          de vencer, o nosso número manda um aviso.
        </p>
        <p>
          Se o número não é de nenhuma conta, não gravamos o número além desse resumo, com uma exceção: quando o bot
          manda o link de um toque para criar a conta, o número fica guardado junto com o link, para preencher o
          cadastro e confirmar o WhatsApp sem código. O link vale 30 minutos e uma vez só, e o registro é apagado em
          até 1 dia. Se é, cada figurinha recebida, grátis ou paga
          com crédito, entra no extrato da conta, com a figurinha do feed e de onde veio o pedido (o nome do pacote
          ou a rede do link). Não gravamos o conteúdo da conversa nem o link enviado. A conversa fica no WhatsApp,
          sob as regras dele, e você pode apagá-la quando quiser.
        </p>
        <p>
          Cada figurinha enviada leva dentro do arquivo um código de rastreio aleatório, que não revela nada sobre
          você. Guardamos, ligado a esse código, qual figurinha foi enviada, a data, a conta (se houver) e um
          resumo (hash) do número que pediu, sem o número em texto aberto. Serve para descobrir de onde saiu uma
          figurinha que esteja circulando com conteúdo ilegal ou que viole direitos, e para atender ordem
          judicial. Esse registro é apagado depois de 6 meses.
        </p>
        <p>
          Convite: quem cria a conta pelo link de convite de outra pessoa, ou pelo link de uma figurinha que ela
          compartilhou, fica ligado a ela, e ela vê em Convidar amigos quantos convites valeram, sem o seu nome nem o seu
          número. Os links de figurinha que você compartilha com a conta aberta levam o seu código de convite, e quem
          abre um convite seu vê o seu nome curto (como &ldquo;Tiago D.&rdquo;) ao criar a conta. Para o mesmo
          número não valer como convite duas vezes, guardamos um resumo (hash) de cada número já confirmado em uma conta.
        </p>
        <p>
          O envio grátis, com ou sem conta, leva a marca d&apos;água &ldquo;Figurinhas com áudio&rdquo; no canto. Com
          créditos, a figurinha vai sem marca.
          {MP4_SEAL ? " O mesmo vale para o vídeo que você baixa ou envia pela galeria do site." : null}
        </p>
      </LegalSection>

      <LegalSection title="5. Pagamentos">
        <p>
          O pagamento do plano é processado por um provedor de Pix (Asaas). Guardamos o pedido, o valor e o status do pagamento,
          mas não recebemos os dados do seu banco. O pagamento acontece no aplicativo que você usar para ler o
          código Pix.
        </p>
      </LegalSection>

      <LegalSection title="6. Para que usamos e com qual base legal">
        <LegalList>
          <li>
            <strong>Executar o serviço que você pediu</strong> (conta, plano, pacotes, envio da figurinha no
            WhatsApp): execução de contrato.
          </li>
          <li>
            <strong>Segurança e prevenção de abuso</strong> (registro de sessões, limite de pedidos, verificação
            de robôs, código de rastreio das figurinhas enviadas): legítimo interesse.
          </li>
          <li>
            <strong>Registro de quem publicou</strong> (IP, data e hora): cumprimento de obrigação legal (Marco
            Civil da Internet, art. 15).
          </li>
          <li>
            <strong>Registros de compra</strong> (pedido, valor e status do Pix): cumprimento de obrigação legal.
          </li>
          <li>
            <strong>Medição de uso sem cookie</strong> (páginas e toques, de forma anônima, enquanto a aba está aberta,
            e as etapas de cadastro, confirmação do WhatsApp e Pix): legítimo interesse, para melhorar o serviço.
          </li>
          <li>
            <strong>Cookie de medição e gravação da sessão</strong>: consentimento, que você pode retirar a qualquer
            momento.
          </li>
        </LegalList>
        <p>Não vendemos dados pessoais e não usamos os seus dados para publicidade.</p>
      </LegalSection>

      <LegalSection title="7. Com quem compartilhamos">
        <p>Só com quem precisa deles para o serviço funcionar:</p>
        <LegalList>
          <li>
            Vercel, que hospeda o site, guarda os arquivos das figurinhas e confere, no cadastro, no login e ao
            publicar ou denunciar, se quem usa é uma pessoa ou um robô (Vercel BotID);
          </li>
          <li>Neon, que hospeda o banco de dados;</li>
          <li>Asaas, que processa o Pix;</li>
          <li>
            PostHog, que mede o uso do site e do bot (páginas, toques, erros e as etapas do cadastro e do Pix). Do bot,
            recebe só o resultado de cada pedido, ligado à conta ou a um resumo (hash) do número, nunca o número;
          </li>
          <li>
            Google AdSense, que mostra anúncios no site, só se você aceitar os cookies. O Google recebe o endereço da
            página, o IP e os dados do navegador, e grava os cookies dele;
          </li>
          <li>o servidor que mantém o nosso número de WhatsApp ligado, e o próprio WhatsApp, por onde a figurinha é entregue.</li>
        </LegalList>
        <p>
          Alguns desses fornecedores guardam dados fora do Brasil, com as garantias previstas na LGPD. Também
          podemos entregar dados a autoridades quando a lei ou uma ordem judicial exigir.
        </p>
      </LegalSection>

      <LegalSection title="8. Por quanto tempo">
        <LegalList>
          <li>Figurinhas públicas: enquanto estiverem no feed. Privadas: até você pedir a remoção.</li>
          <li>Dados da conta, pacotes e extrato: enquanto a conta existir.</li>
          <li>Registros de compra: pelo prazo que a lei fiscal e o Código de Defesa do Consumidor pedem.</li>
          <li>Limites diários e de pedidos, com o hash do número, da conta ou do aparelho: 2 dias, depois apagado.</li>
          <li>Hash dos números de WhatsApp já confirmados (para o convite): enquanto o serviço existir.</li>
          <li>Código de rastreio de cada figurinha enviada, com o hash do número que pediu: 6 meses, depois apagado.</li>
          <li>IP de quem publicou uma figurinha: 6 meses, depois apagado.</li>
          <li>Pedidos de remoção de conteúdo: pelo tempo de resolver o pedido e de responder a eventual processo.</li>
        </LegalList>
      </LegalSection>

      <LegalSection title="9. Cookies">
        <p>
          Cookies essenciais mantêm você conectado, registram a sua escolha sobre cookies e, sem conta, contam as criações
          por link do dia neste aparelho. Os de medição
          (figsom_measure e o do PostHog), a gravação da sessão e os anúncios do Google AdSense, com os cookies
          dele, só entram se você aceitar; sem isso, a medição é anônima, não há anúncios e nada é gravado no seu
          navegador. Os detalhes e o lugar para mudar a escolha estão em{" "}
          <Link href="/cookies" className={link}>
            Preferências de cookies
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="10. Segurança">
        <p>
          O site só funciona por conexão segura (HTTPS), senhas são guardadas em hash e o limite de pedidos usa um
          resumo do endereço IP, sem guardar o endereço em texto aberto (a exceção é o registro de publicação, no prazo
          do item 8). Nenhum sistema é infalível; se houver um
          incidente que afete você, avisamos pelos dados de contato da conta.
        </p>
      </LegalSection>

      <LegalSection title="11. Seus direitos">
        <p>
          A LGPD garante a você: confirmação de que tratamos seus dados, acesso, correção, exclusão da
          conta e dos dados ligados a ela, portabilidade, informação sobre com quem compartilhamos e a retirada do
          consentimento. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).
        </p>
      </LegalSection>

      <LegalSection title="12. Crianças e adolescentes">
        <p>
          A conta é só para maiores de idade ({MIN_AGE} anos ou mais). Não tratamos de propósito dados de crianças
          e adolescentes; se soubermos que uma conta foi criada por alguém com menos de {MIN_AGE} anos, ela é apagada.
        </p>
      </LegalSection>

      <LegalSection title="13. Mudanças nesta Política">
        <p>Quando esta Política mudar, a data no topo da página muda junto.
        </p>
      </LegalSection>
    </LegalDocument>
  )
}
