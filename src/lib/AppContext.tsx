import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, mensagemErro } from './api';
import type { MembroInfo, MinhaFamilia, Perfil, Sessao } from './types';
import { CORES_PESSOA } from './types';

interface AppState {
  carregando: boolean;
  sessao: Sessao | null;
  /** a pessoa chegou pelo link de "Esqueci minha senha" */
  recuperandoSenha: boolean;
  concluirRecuperacao: () => void;
  /** erro ao carregar perfil/famílias (mostra tela de erro em vez de carregar para sempre) */
  erroCarga: string;
  /** a conta acabou de ser excluída: mostra a tela de despedida */
  contaExcluida: boolean;
  setContaExcluida: (v: boolean) => void;
  perfil: Perfil | null;
  familias: MinhaFamilia[];
  familia: MinhaFamilia | null;
  membros: MembroInfo[];
  podeEditar: boolean;
  ehAdmin: boolean;
  /** nome e cor de cada pessoa da família (para bolinhas e legendas) */
  pessoa: (userId: string | null | undefined) => { nome: string; cor: string; inicial: string };
  selecionarFamilia: (id: string) => void;
  recarregarFamilias: () => Promise<void>;
  recarregarMembros: () => Promise<void>;
  sair: () => Promise<void>;
  /** muda a cada alteração de dados, para as telas recarregarem */
  versao: number;
  mudou: () => void;
  toast: (msg: string) => void;
  /** janela própria do app (substitui window.prompt) */
  pedir: (o: PedidoTexto) => Promise<string | null>;
}

export interface PedidoTexto {
  titulo: string;
  mensagem?: string;
  valor?: string;
  rotulo?: string;
  confirmar?: string;
  perigo?: boolean;
  teclado?: 'decimal' | 'text';
}

const Ctx = createContext<AppState | null>(null);
const CHAVE_FAMILIA = 'home-finance-family:familia';

function lerSalvo(): string | null {
  try { return localStorage.getItem(CHAVE_FAMILIA); } catch { return null; }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [authPronto, setAuthPronto] = useState(false);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [familias, setFamilias] = useState<MinhaFamilia[]>([]);
  const [familiaId, setFamiliaId] = useState<string | null>(lerSalvo);
  const [prontas, setProntas] = useState(false);
  const [membros, setMembros] = useState<MembroInfo[]>([]);
  const [versao, setVersao] = useState(0);
  const [msg, setMsg] = useState<{ texto: string; id: number } | null>(null);
  const [pedido, setPedido] = useState<(PedidoTexto & { resolver: (v: string | null) => void }) | null>(null);
  const [texto, setTexto] = useState('');
  const pedir = useCallback((o: PedidoTexto) => new Promise<string | null>((resolver) => {
    setTexto(o.valor ?? '');
    setPedido({ ...o, resolver });
  }), []);
  const fechar = (v: string | null) => { pedido?.resolver(v); setPedido(null); };

  const [recuperandoSenha, setRecuperando] = useState(false);
  useEffect(() => {
    api.sessao().then((s) => { setSessao(s); setAuthPronto(true); });
    const a = api.aoMudarSessao(setSessao);
    const b = api.aoRecuperarSenha(() => setRecuperando(true));
    return () => { a(); b(); };
  }, []);

  const userId = sessao?.userId;

  const [erroCarga, setErroCarga] = useState('');
  const recarregarFamilias = useCallback(async () => {
    if (!userId) return;
    try {
      const [p, f] = await Promise.all([api.perfil(userId), api.minhasFamilias(userId)]);
      setPerfil(p);
      setFamilias(f);
      setErroCarga('');
    } catch (e) {
      setErroCarga(mensagemErro(e));
    } finally {
      setProntas(true);
    }
  }, [userId]);

  useEffect(() => {
    if (userId) { setProntas(false); recarregarFamilias(); }
    else { setPerfil(null); setFamilias([]); setProntas(false); }
  }, [userId, recarregarFamilias]);

  const familia = useMemo(
    () => familias.find((f) => f.id === familiaId) ?? familias[0] ?? null,
    [familias, familiaId],
  );

  const recarregarMembros = useCallback(async () => {
    if (!familia) return;
    try { setMembros(await api.membros(familia.id)); } catch { /* a tela mostra o erro ao carregar os dados */ }
  }, [familia]);
  useEffect(() => { setMembros([]); recarregarMembros(); }, [recarregarMembros]);

  const pessoa = useCallback((id: string | null | undefined) => {
    const i = id ? membros.findIndex((m) => m.user_id === id) : -1;
    const nome = i >= 0 ? membros[i].nome : 'Ex-membro';
    const cor = i >= 0 ? membros[i].cor ?? CORES_PESSOA[i % CORES_PESSOA.length] : '#9AA39C';
    return { nome, cor, inicial: nome[0]?.toUpperCase() ?? '?' };
  }, [membros]);
  const [contaExcluida, setContaExcluida] = useState(false);

  const selecionarFamilia = useCallback((id: string) => {
    setFamiliaId(id);
    try { localStorage.setItem(CHAVE_FAMILIA, id); } catch { /* ignore */ }
  }, []);

  const toast = useCallback((texto: string) => setMsg({ texto, id: Date.now() }), []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2600);
    return () => clearTimeout(t);
  }, [msg]);

  const valor: AppState = {
    carregando: !authPronto || (Boolean(userId) && !prontas),
    sessao, perfil, familias, familia, membros,
    contaExcluida, setContaExcluida,
    erroCarga, recuperandoSenha, concluirRecuperacao: () => { setRecuperando(false); setMsg({ texto: 'Senha nova salva', id: Date.now() }); },
    podeEditar: familia?.papel === 'admin' || familia?.papel === 'membro',
    ehAdmin: familia?.papel === 'admin',
    pessoa, selecionarFamilia, recarregarFamilias, recarregarMembros,
    sair: api.sair,
    versao, mudou: () => setVersao((v) => v + 1),
    toast, pedir,
  };

  return (
    <Ctx.Provider value={valor}>
      {children}
      <div className={`toast ${msg ? 'visivel' : ''}`} role="status" aria-live="polite">{msg?.texto}</div>
      {pedido && (
        <div className="fundo-dialogo" onClick={() => fechar(null)}>
          <form className="dialogo pop" role="dialog" aria-modal="true" aria-labelledby="dlg-titulo"
            onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); fechar(texto); }}>
            <div id="dlg-titulo" style={{ fontSize: 21 }}>{pedido.titulo}</div>
            {pedido.mensagem && <p className="pequeno-t" style={{ marginTop: 6, lineHeight: 1.45 }}>{pedido.mensagem}</p>}
            {pedido.rotulo && <label className="campo" htmlFor="dlg-campo">{pedido.rotulo}</label>}
            <input id="dlg-campo" className="input" autoFocus value={texto} inputMode={pedido.teclado ?? 'text'}
              onChange={(e) => setTexto(e.target.value)} style={{ marginTop: pedido.rotulo ? 0 : 12 }} />
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" className="btn" style={{ flex: 1 }} onClick={() => fechar(null)}>Cancelar</button>
              <button className={`btn ${pedido.perigo ? 'armado' : 'primario'}`} style={{ flex: 1 }}>{pedido.confirmar ?? 'Salvar'}</button>
            </div>
          </form>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp fora do AppProvider');
  return v;
}
