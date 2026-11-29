import { useState, type FormEvent } from 'react';
import { api, mensagemErro } from '../lib/api';
import { useApp } from '../lib/AppContext';
import { LogoApp } from '../components/Icone';
import { Segmentado } from '../components/ui';

export function Login() {
  const [modo, setModo] = useState<'entrar' | 'cadastrar'>('entrar');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(''); setAviso(''); setEnviando(true);
    try {
      if (modo === 'entrar') await api.entrar(email.trim(), senha);
      else {
        if (!nome.trim()) throw new Error('Informe seu nome.');
        const r = await api.cadastrar(nome.trim(), email.trim(), senha);
        if (r.precisaConfirmar) { setAviso('Conta criada. Enviamos um link de confirmação para o seu e-mail.'); setModo('entrar'); }
      }
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="centro">
      <form className="entrada fade" onSubmit={enviar}>
        <div style={{ display: 'flex', justifyContent: 'center' }}><LogoApp tamanho={72} /></div>
        <h1>Home Finance Family</h1>
        <p className="sub">As contas da casa, juntas e em dia.</p>
        <Segmentado opcoes={[['entrar', 'Entrar'], ['cadastrar', 'Criar conta']]} valor={modo} aoMudar={setModo} rotulo="Entrar ou criar conta" />
        {modo === 'cadastrar' && (
          <>
            <label className="campo" htmlFor="nome">Seu nome</label>
            <input id="nome" className="input" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" maxLength={60} required />
          </>
        )}
        <label className="campo" htmlFor="email">E-mail</label>
        <input id="email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="voce@email.com" required />
        <label className="campo" htmlFor="senha">Senha</label>
        <input id="senha" className="input" type="password" value={senha} onChange={(e) => setSenha(e.target.value)}
          autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} minLength={6} required />
        {erro && <p className="erro">{erro}</p>}
        {aviso && <p className="info">{aviso}</p>}
        <button className="btn primario largo" style={{ marginTop: 16 }} disabled={enviando}>
          {enviando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
        </button>
      </form>
    </main>
  );
}

/** Criar família ou entrar com código (onboarding e página Família) */
export function CriarOuEntrar({ aoConcluir }: { aoConcluir?: () => void }) {
  const { recarregarFamilias, selecionarFamilia } = useApp();
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function executar(acao: () => Promise<string>) {
    setErro(''); setEnviando(true);
    try {
      selecionarFamilia(await acao());
      await recarregarFamilias();
      aoConcluir?.();
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <form className="cartao-branco" onSubmit={(e) => { e.preventDefault(); executar(() => api.criarFamilia(nome.trim())); }}>
        <div style={{ fontSize: 20 }}>Criar uma família</div>
        <p className="pequeno-t suave">Você será o administrador e poderá convidar os outros.</p>
        <label className="campo" htmlFor="nf">Nome da família</label>
        <input id="nf" className="input" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Família LMGV" maxLength={80} required />
        <button className="btn primario largo" style={{ marginTop: 12 }} disabled={enviando}>Criar família</button>
      </form>
      <form className="cartao-branco" onSubmit={(e) => { e.preventDefault(); executar(() => api.entrarFamilia(codigo)); }}>
        <div style={{ fontSize: 20 }}>Entrar com convite</div>
        <p className="pequeno-t suave">Peça o código de 8 caracteres a quem criou a família.</p>
        <label className="campo" htmlFor="cod">Código</label>
        <input id="cod" className="input" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())}
          placeholder="AB12CD34" maxLength={8} style={{ letterSpacing: 4, fontFamily: 'ui-monospace, monospace' }} required />
        <button className="btn largo" style={{ marginTop: 12 }} disabled={enviando}>Entrar na família</button>
      </form>
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}

export function Onboarding() {
  const { perfil, sair } = useApp();
  return (
    <main className="centro">
      <div className="entrada fade">
        <div style={{ display: 'flex', justifyContent: 'center' }}><LogoApp tamanho={60} /></div>
        <h1>Bem-vindo{perfil ? `, ${perfil.nome}` : ''}!</h1>
        <p className="sub">Para começar, crie a família ou entre em uma que já existe.</p>
        <CriarOuEntrar />
        <button className="btn pequeno" style={{ marginTop: 16, alignSelf: 'center', background: 'none' }} onClick={sair}>Sair</button>
      </div>
    </main>
  );
}
