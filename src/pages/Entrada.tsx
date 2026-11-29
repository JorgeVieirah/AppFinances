import { useCallback, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, googleClientId, mensagemErro, modoDemo } from '../lib/api';
import { useApp } from '../lib/AppContext';
import { LogoApp } from '../components/Icone';
import { Segmentado } from '../components/ui';
import BotaoGoogle from '../components/BotaoGoogle';

const emailOk = (e: string) => /\S+@\S+\.\S+/.test(e.trim());

/** Topo animado: o ícone com mini-cartões das contas flutuando */
function TopoAnimado() {
  return (
    <div className="topo-animado" aria-hidden>
      <div className="logo-central"><LogoApp tamanho={64} /></div>
      <div className="mini-flutua f1" style={{ left: 0, top: 6 }}><span className="ok-bola">✓</span><span>Aluguel<br /><b>pago</b></span></div>
      <div className="mini-flutua f2" style={{ right: 0, top: 22 }}><span className="bola" style={{ background: 'var(--pendente)' }} /><span>Água<br /><b>vence dia 15</b></span></div>
      <div className="mini-flutua f3" style={{ left: 16, bottom: 0 }}><span className="bola" style={{ background: 'var(--destaque)' }} /><span>Fatura do cartão</span></div>
      <div className="mini-flutua f1" style={{ right: 10, bottom: 6 }}><span className="ok-bola">✓</span><span>Energia</span></div>
    </div>
  );
}

function CampoSenha({ id, valor, aoMudar, ruim, autoComplete, placeholder }: {
  id: string; valor: string; aoMudar: (v: string) => void; ruim?: boolean; autoComplete: string; placeholder?: string;
}) {
  const [ver, setVer] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <input id={id} className={`input ${ruim ? 'ruim' : ''}`} type={ver ? 'text' : 'password'} value={valor}
        onChange={(e) => aoMudar(e.target.value)} autoComplete={autoComplete} placeholder={placeholder} style={{ paddingRight: 64 }} />
      <button type="button" className="ver-senha" onClick={() => setVer(!ver)} aria-label={ver ? 'Ocultar senha' : 'Mostrar senha'}>
        {ver ? 'ocultar' : 'ver'}
      </button>
    </div>
  );
}

export function Login() {
  const [modo, setModo] = useState<'entrar' | 'cadastrar'>('entrar');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);
  const aoErroGoogle = useCallback((m: string) => setErro(m), []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(''); setAviso('');
    const er: Record<string, string> = {};
    if (modo === 'cadastrar' && !nome.trim()) er.nome = 'Diga como a família te chama';
    if (!emailOk(email)) er.email = 'Digite um e-mail válido';
    if (senha.length < 6) er.senha = 'A senha precisa ter pelo menos 6 caracteres';
    setErros(er);
    if (Object.keys(er).length) return;
    setEnviando(true);
    try {
      if (modo === 'entrar') await api.entrar(email.trim(), senha);
      else {
        const r = await api.cadastrar(nome.trim(), email.trim(), senha);
        if (r.precisaConfirmar) { setAviso('Conta criada. Enviamos um link de confirmação para o seu e-mail.'); setModo('entrar'); }
      }
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setEnviando(false);
    }
  }

  async function esqueci() {
    setErro(''); setAviso('');
    if (!emailOk(email)) { setErros({ email: 'Digite seu e-mail para receber o link' }); return; }
    try {
      await api.recuperarSenha(email.trim());
      setAviso(`Enviamos um link para ${email.trim()} criar uma senha nova.`);
    } catch (err) { setErro(mensagemErro(err)); }
  }

  const limpa = (k: string) => setErros((e) => ({ ...e, [k]: '' }));

  return (
    <main className="centro">
      <form className="entrada fade" onSubmit={enviar} noValidate>
        <TopoAnimado />
        <h1>Home Finance Family</h1>
        <p className="sub">As contas da casa, juntas e em dia.</p>

        {(modoDemo || googleClientId) && (
          <>
            <BotaoGoogle aoErro={aoErroGoogle} />
            <div className="divisor"><span />ou com e-mail<span /></div>
          </>
        )}

        <Segmentado opcoes={[['entrar', 'Entrar'], ['cadastrar', 'Criar conta']]} valor={modo}
          aoMudar={(m) => { setModo(m); setErros({}); setAviso(''); setErro(''); }} rotulo="Entrar ou criar conta" />

        <div key={modo} className="fade">
          {modo === 'cadastrar' && (
            <>
              <label className="campo" htmlFor="nome">Seu nome</label>
              <input id="nome" className={`input ${erros.nome ? 'ruim' : ''}`} value={nome} placeholder="Como a família te chama"
                onChange={(e) => { setNome(e.target.value); limpa('nome'); }} autoComplete="name" maxLength={60} />
              {erros.nome && <div className="erro-campo">{erros.nome}</div>}
            </>
          )}
          <label className="campo" htmlFor="email">E-mail</label>
          <input id="email" className={`input ${erros.email ? 'ruim' : ''}`} type="email" value={email} placeholder="voce@email.com"
            onChange={(e) => { setEmail(e.target.value); limpa('email'); }} autoComplete="email" />
          {erros.email && <div className="erro-campo">{erros.email}</div>}
          <label className="campo" htmlFor="senha">Senha</label>
          <CampoSenha id="senha" valor={senha} aoMudar={(v) => { setSenha(v); limpa('senha'); }} ruim={Boolean(erros.senha)}
            autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} placeholder={modo === 'cadastrar' ? 'Mínimo 6 caracteres' : undefined} />
          {erros.senha && <div className="erro-campo">{erros.senha}</div>}
          {modo === 'entrar' && (
            <div style={{ textAlign: 'right', marginTop: 6 }}>
              <button type="button" className="link-btn" onClick={esqueci}>Esqueci minha senha</button>
            </div>
          )}
        </div>

        {erro && <p className="erro">{erro}</p>}
        {aviso && <p className="info">{aviso}</p>}
        <button className="btn primario largo" style={{ marginTop: 14 }} disabled={enviando}>
          {enviando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
        </button>
        <p className="pequeno-t" style={{ textAlign: 'center', color: 'var(--traseiro)', marginTop: 14, lineHeight: 1.5 }}>
          Ao continuar, você concorda com a<br />
          <Link to="/privacidade" style={{ color: 'var(--escuro)', fontWeight: 600 }}>Política de Privacidade</Link>
        </p>
      </form>
    </main>
  );
}

/** Tela mostrada quando a pessoa abre o link de "Esqueci minha senha" */
export function NovaSenha({ aoConcluir }: { aoConcluir: () => void }) {
  const [senha, setSenha] = useState('');
  const [conf, setConf] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (senha.length < 6) { setErro('A senha precisa ter pelo menos 6 caracteres'); return; }
    if (senha !== conf) { setErro('As duas senhas não são iguais'); return; }
    setEnviando(true); setErro('');
    try { await api.definirNovaSenha(senha); aoConcluir(); }
    catch (err) { setErro(mensagemErro(err)); } finally { setEnviando(false); }
  }
  return (
    <main className="centro">
      <form className="entrada fade" onSubmit={salvar} noValidate>
        <div style={{ display: 'flex', justifyContent: 'center' }}><LogoApp tamanho={60} /></div>
        <h1 style={{ fontSize: 30 }}>Criar senha nova</h1>
        <p className="sub">Escolha uma senha para entrar no Home Finance Family.</p>
        <label className="campo" htmlFor="ns">Senha nova</label>
        <CampoSenha id="ns" valor={senha} aoMudar={setSenha} autoComplete="new-password" placeholder="Mínimo 6 caracteres" />
        <label className="campo" htmlFor="nc">Repita a senha</label>
        <CampoSenha id="nc" valor={conf} aoMudar={setConf} autoComplete="new-password" />
        {erro && <p className="erro">{erro}</p>}
        <button className="btn primario largo" style={{ marginTop: 14 }} disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar senha'}</button>
      </form>
    </main>
  );
}

/** Código de convite em 8 quadradinhos (aceita colar o código inteiro) */
function CodigoConvite({ aoEnviar, enviando }: { aoEnviar: (c: string) => void; enviando: boolean }) {
  const [letras, setLetras] = useState<string[]>(Array(8).fill(''));
  const [erro, setErro] = useState('');
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const muda = (i: number, v: string) => {
    const limpo = v.replace(/[^a-z0-9]/gi, '').toUpperCase();
    setErro('');
    if (limpo.length > 1) { // colou o código
      const novo = [...letras];
      limpo.slice(0, 8 - i).split('').forEach((c, j) => { novo[i + j] = c; });
      setLetras(novo);
      refs.current[Math.min(i + limpo.length, 7)]?.focus();
      return;
    }
    const novo = [...letras]; novo[i] = limpo; setLetras(novo);
    if (limpo && i < 7) refs.current[i + 1]?.focus();
  };
  const enviar = () => {
    const c = letras.join('');
    if (c.length < 8) { setErro('O código tem 8 letras e números'); return; }
    aoEnviar(c);
  };
  return (
    <>
      <div className="codigo-caixas">
        {letras.map((l, i) => (
          <input key={i} ref={(el) => { refs.current[i] = el; }} value={l} aria-label={`Letra ${i + 1} do código`}
            inputMode="text" autoCapitalize="characters" autoComplete="off"
            onChange={(e) => muda(i, e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Backspace' && !l && i > 0) refs.current[i - 1]?.focus(); if (e.key === 'Enter') enviar(); }}
            onPaste={(e) => { e.preventDefault(); muda(i, e.clipboardData.getData('text')); }} />
        ))}
      </div>
      <div className="erro-campo" style={{ color: '#FFE3D8', minHeight: 16 }}>{erro}</div>
      <button type="button" className="btn destaque largo" style={{ marginTop: 2 }} onClick={enviar} disabled={enviando}>
        {enviando ? 'Entrando…' : 'Entrar na família'}
      </button>
    </>
  );
}

/** Entrar com convite (em destaque) ou começar uma família */
export function CriarOuEntrar({ aoConcluir }: { aoConcluir?: () => void }) {
  const { recarregarFamilias, selecionarFamilia } = useApp();
  const [nome, setNome] = useState('');
  const [erroNome, setErroNome] = useState('');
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
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <section className="convite">
        <div style={{ fontSize: 20, position: 'relative' }}>Recebi um convite</div>
        <div className="pequeno-t" style={{ opacity: 0.92, margin: '2px 0 10px', position: 'relative' }}>Digite o código de 8 letras que te mandaram.</div>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <CodigoConvite enviando={enviando} aoEnviar={(c) => executar(() => api.entrarFamilia(c))} />
        </div>
      </section>
      <div className="divisor"><span />ou<span /></div>
      <form className="cartao-branco" noValidate onSubmit={(e) => {
        e.preventDefault();
        if (!nome.trim()) { setErroNome('Dê um nome para a família'); return; }
        executar(() => api.criarFamilia(nome.trim()));
      }}>
        <div style={{ fontSize: 20 }}>Começar uma família</div>
        <p className="pequeno-t suave" style={{ margin: '2px 0 8px' }}>Você vira o administrador e convida os outros.</p>
        <input className={`input ${erroNome ? 'ruim' : ''}`} value={nome} onChange={(e) => { setNome(e.target.value); setErroNome(''); }}
          placeholder="Família LMGV" maxLength={80} aria-label="Nome da família" />
        {erroNome && <div className="erro-campo">{erroNome}</div>}
        <button className="btn primario largo" style={{ marginTop: 10 }} disabled={enviando}>Criar família</button>
      </form>
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}

export function Onboarding() {
  const { perfil, sair } = useApp();
  const primeiro = perfil?.nome?.split(' ')[0];
  return (
    <main className="centro">
      <div className="entrada fade">
        <div style={{ display: 'flex', justifyContent: 'center' }}><LogoApp tamanho={64} /></div>
        <h1 style={{ fontSize: 31 }}>Bem-vindo{primeiro ? `, ${primeiro}` : ''}!</h1>
        <p className="sub">Falta só uma coisa: juntar a família.</p>
        <CriarOuEntrar />
        <button className="link-btn" style={{ marginTop: 16, alignSelf: 'center' }} onClick={sair}>Sair</button>
      </div>
    </main>
  );
}
