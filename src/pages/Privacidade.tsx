import { useNavigate } from 'react-router-dom';
import { LogoApp } from '../components/Icone';

/** Política de Privacidade (página pública, sem login) — texto aprovado em 29/11/2026 */
const CONTATO = 'jorgevieirah.contato@gmail.com';

const SECOES: { titulo: string; corpo: React.ReactNode }[] = [
  {
    titulo: 'Quem somos',
    corpo: (
      <>
        <p>O Home Finance Family é um app <b>gratuito e de uso familiar</b> para organizar as contas da casa. É mantido por <b>Jorge Vieira</b>.</p>
        <p>Contato para qualquer assunto de privacidade: <a href={`mailto:${CONTATO}`}><b>{CONTATO}</b></a></p>
      </>
    ),
  },
  {
    titulo: 'Quais dados coletamos',
    corpo: (
      <>
        <p><b>Da sua conta:</b> nome e e-mail. Se você entrar com o Google, recebemos do Google seu nome e e-mail (a foto do perfil não é guardada).</p>
        <p><b>O que você cadastra:</b> contas, valores, vencimentos, forma de pagamento, parcelas, gastos, observações e cartões. Do cartão, guardamos <b>só o nome do banco, de quem é e os 4 últimos dígitos</b> — nunca o número completo, a validade ou o código de segurança.</p>
        <p><b>Dados técnicos:</b> os provedores que usamos registram acessos (como endereço IP e data) para segurança e funcionamento.</p>
      </>
    ),
  },
  {
    titulo: 'Para que usamos',
    corpo: (
      <>
        <ul>
          <li>Fazer seu login e manter você conectado.</li>
          <li>Mostrar as contas e os gastos para os membros da sua família.</li>
          <li>Calcular totais, faturas, parcelas e gráficos dentro do app.</li>
        </ul>
        <p><b>Não</b> usamos seus dados para publicidade, <b>não</b> vendemos e <b>não</b> compartilhamos com ninguém além dos provedores abaixo.</p>
      </>
    ),
  },
  {
    titulo: 'Quem pode ver',
    corpo: <p>Só as pessoas que estão na <b>mesma família</b> que você no app. Cada um tem um papel (Administrador, Membro ou Só visualiza), e o banco de dados bloqueia o acesso de qualquer pessoa de fora da família.</p>,
  },
  {
    titulo: 'Onde os dados ficam',
    corpo: (
      <>
        <ul>
          <li><b>Supabase</b> — banco de dados e login.</li>
          <li><b>Vercel</b> — hospedagem do site.</li>
          <li><b>Google</b> — só quando você usa “Continuar com o Google”.</li>
        </ul>
        <p>Esses serviços podem guardar dados em servidores fora do Brasil, seguindo as próprias regras de segurança e privacidade.</p>
      </>
    ),
  },
  {
    titulo: 'Por quanto tempo',
    corpo: (
      <p>
        Enquanto sua conta e sua família existirem no app. Um administrador pode <b>excluir a família</b>, o que apaga todas as contas, cartões e gastos dela.
        Você pode <b>excluir sua conta</b> a qualquer momento em <b>Família → Conta → Excluir minha conta</b>: seu login, nome e e-mail são apagados, e as contas e
        gastos que você registrou continuam na família sem o seu nome.
      </p>
    ),
  },
  {
    titulo: 'Seus direitos (LGPD)',
    corpo: <p>Você pode pedir a qualquer momento para <b>confirmar, acessar, corrigir, levar (portabilidade) ou apagar</b> seus dados, e revogar seu consentimento. Basta escrever para o e-mail de contato; respondemos dentro dos prazos da Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>,
  },
  {
    titulo: 'Segurança',
    corpo: <p>A conexão é sempre criptografada (HTTPS), as senhas são guardadas de forma protegida pelo Supabase e cada tabela tem regras que só liberam os dados da sua família. Nenhum sistema é 100% invulnerável, mas cuidamos para que só quem deve veja seus dados.</p>,
  },
  {
    titulo: 'Público do app',
    corpo: <p>O app é feito para <b>adultos</b> que cuidam das finanças da casa. Não coletamos de propósito dados de menores de 18 anos.</p>,
  },
  {
    titulo: 'Mudanças nesta política',
    corpo: <p>Se algo mudar, atualizamos esta página e a data no topo. Mudanças importantes também serão avisadas dentro do app.</p>,
  },
];

export default function Privacidade() {
  const navigate = useNavigate();
  return (
    <main className="privacidade fade">
      <button className="voltar" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}>‹ Voltar</button>
      <header className="priv-topo">
        <LogoApp tamanho={46} />
        <div>
          <h1>Política de Privacidade</h1>
          <p className="pequeno-t suave">Atualizada em 29 de novembro de 2026</p>
        </div>
      </header>

      <section className="priv-resumo">
        <div style={{ fontSize: 19 }}>Em resumo</div>
        <ul>
          <li>Seus dados são vistos <b>só pela sua família</b> no app.</li>
          <li><b>Não vendemos</b> dados e <b>não há anúncios</b>.</li>
          <li>Do cartão, guardamos <b>só os 4 últimos dígitos</b>.</li>
          <li>Você pode pedir para <b>ver, corrigir ou apagar</b> seus dados.</li>
        </ul>
      </section>

      {SECOES.map((s, i) => (
        <details key={s.titulo} className="priv-secao" open={i === 1}>
          <summary>
            <span className="n">{i + 1}</span>
            <h2>{s.titulo}</h2>
            <span className="chev" aria-hidden>▾</span>
          </summary>
          <div className="corpo">{s.corpo}</div>
        </details>
      ))}

      <p className="pequeno-t suave" style={{ textAlign: 'center', margin: '18px 0 8px' }}>Home Finance Family · uso familiar e gratuito</p>
    </main>
  );
}
