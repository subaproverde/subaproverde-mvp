import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Política de Privacidade | Suba Pro Verde",
  description: "Como a Suba Pro Verde trata dados pessoais e recebe solicitações de privacidade e exclusão de dados.",
};

const contact = "contato@subaproverde.com.br";
const requestDeletion = "mailto:" + contact + "?subject=Exclus%C3%A3o%20de%20dados";
const heading = "text-xl font-semibold text-spv-ink";

export default function PoliticaDePrivacidadePage() {
  return (
    <main className="min-h-screen bg-spv-page px-5 py-10 text-spv-ink sm:px-6 sm:py-16">
      <article className="mx-auto max-w-3xl">
        <Link href="/" className="text-sm font-medium text-spv-accent-text underline underline-offset-4">Voltar ao site da Suba Pro Verde</Link>
        <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-5xl">Política de Privacidade</h1>
        <p className="mt-3 text-spv-muted">Suba Pro Verde</p>
        <div className="mt-8 space-y-8 rounded-xl border border-spv-line bg-spv-surface p-5 leading-relaxed text-spv-muted sm:p-8">
          <section className="space-y-2">
            <h2 className={heading}>1. Quem somos</h2>
            <p>A SUBA PRO VERDE SOLUÇÕES EMPRESARIAIS LTDA, CNPJ 37.597.522/0001-22, é responsável pelo tratamento de dados pessoais nas atividades descritas nesta política. Você pode falar com a empresa sobre privacidade pelo e-mail <a className="break-words text-spv-accent-text underline" href={"mailto:" + contact}>{contact}</a>.</p>
          </section>
          <section className="space-y-2">
            <h2 className={heading}>2. Dados que usamos e por quê</h2>
            <p>Podemos tratar nome, e-mail, telefone, dados de cadastro e informações que você fornece no atendimento. Se você conectar sua conta do Mercado Livre, usamos os dados autorizados pela integração e necessários ao serviço, como indicadores de reputação, pedidos e ocorrências relacionados à sua operação. Usamos esses dados para responder solicitações, administrar o acesso à plataforma, prestar os serviços contratados, acompanhar casos e proteger nossos sistemas.</p>
          </section>
          <section className="space-y-2">
            <h2 className={heading}>3. Atendimento pelo WhatsApp</h2>
            <p>Se o piloto da integração for ativado, mensagens do atendimento comercial poderão ser analisadas para identificar compromissos, prazos combinados e conversas que precisam de retorno. O piloto servirá para gerar alertas internos. Não enviará respostas automáticas a clientes nem importará conversas antigas.</p>
          </section>
          <section className="space-y-2">
            <h2 className={heading}>4. Bases legais</h2>
            <p>Conforme a finalidade, o tratamento pode se basear na execução de contrato ou de medidas pré-contratuais solicitadas por você, no cumprimento de obrigações legais, no interesse legítimo devidamente avaliado ou no consentimento, quando aplicável.</p>
          </section>
          <section className="space-y-2">
            <h2 className={heading}>5. Compartilhamento e retenção</h2>
            <p>Podemos compartilhar os dados necessários com fornecedores que viabilizam a operação, como serviços de hospedagem e plataformas de atendimento, incluindo a Meta quando o canal usado for o WhatsApp. Mantemos os dados pelo tempo necessário à finalidade informada e, quando aplicável, às obrigações legais ou ao exercício de direitos. Depois, eliminamos ou anonimizamos os dados quando cabível.</p>
          </section>
          <section className="scroll-mt-8 space-y-2" id="exclusao-de-dados">
            <h2 className={heading}>6. Seus direitos e como solicitar a exclusão de dados</h2>
            <p>Você pode pedir confirmação de tratamento, acesso, correção, exclusão e exercer os demais direitos previstos na LGPD. Para solicitar a exclusão, envie um e-mail a <a className="break-words text-spv-accent-text underline" href={requestDeletion}>{contact}</a> com o assunto <strong className="text-spv-ink">Exclusão de dados</strong> e informe o e-mail ou o telefone usado no atendimento. Não envie senhas ou códigos. Podemos pedir confirmação de identidade. Informaremos o resultado e, se algum dado precisar ser mantido, o motivo.</p>
          </section>
        </div>
      </article>
    </main>
  );
}
