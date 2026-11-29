import type {
  Cartao, Conta, ContaMes, Fatura, Gasto, MembroInfo, MinhaFamilia, NovaConta, NovaContaAvulsa,
  NovoCartao, NovoGasto, Papel, Perfil, Sessao,
} from '../types';

/**
 * Tudo o que as telas pedem aos dados. Há duas implementações:
 * - supabase.ts: o app de verdade (banco, login e regras de acesso no Supabase)
 * - demo.ts: dados de exemplo no próprio aparelho, para testar sem configurar nada
 */
export interface Api {
  modo: 'supabase' | 'demo';

  // sessão
  sessao(): Promise<Sessao | null>;
  aoMudarSessao(cb: (s: Sessao | null) => void): () => void;
  entrar(email: string, senha: string): Promise<void>;
  cadastrar(nome: string, email: string, senha: string): Promise<{ precisaConfirmar: boolean }>;
  sair(): Promise<void>;
  /** login com o botão oficial do Google (ID token + nonce original) */
  entrarComGoogle(credencial: string, nonce: string): Promise<void>;
  /** envia o e-mail com o link para criar uma senha nova */
  recuperarSenha(email: string): Promise<void>;
  /** grava a senha nova depois que a pessoa abriu o link do e-mail */
  definirNovaSenha(senha: string): Promise<void>;
  /** avisa quando a pessoa chega pelo link de recuperação de senha */
  aoRecuperarSenha(cb: () => void): () => void;

  // família
  perfil(userId: string): Promise<Perfil | null>;
  salvarPerfil(userId: string, dados: { nome: string; cor: string }): Promise<void>;
  /** famílias em que a pessoa é a única administradora (impedem excluir a conta) */
  familiasSoEuAdmin(): Promise<string[]>;
  excluirMinhaConta(): Promise<void>;
  minhasFamilias(userId: string): Promise<MinhaFamilia[]>;
  criarFamilia(nome: string): Promise<string>;
  entrarFamilia(codigo: string): Promise<string>;
  novoCodigo(familiaId: string): Promise<string>;
  renomearFamilia(familiaId: string, nome: string): Promise<void>;
  excluirFamilia(familiaId: string): Promise<void>;
  membros(familiaId: string): Promise<MembroInfo[]>;
  mudarPapel(familiaId: string, userId: string, papel: Papel): Promise<void>;
  removerMembro(familiaId: string, userId: string): Promise<void>;

  // contas do mês
  gerarMes(familiaId: string, comp: string): Promise<void>;
  contasMes(familiaId: string, compDe: string, compAte: string): Promise<ContaMes[]>;
  atualizarContaMes(id: string, mudancas: Partial<ContaMes>): Promise<ContaMes>;
  criarAvulsa(dados: NovaContaAvulsa): Promise<ContaMes>;
  excluirContaMes(id: string): Promise<void>;

  // contas fixas e parceladas
  contas(familiaId: string): Promise<Conta[]>;
  salvarConta(dados: NovaConta, id?: string): Promise<Conta>;
  excluirConta(id: string): Promise<void>;

  // cartões e faturas
  cartoes(familiaId: string): Promise<Cartao[]>;
  salvarCartao(dados: NovoCartao & { ativo?: boolean }, id?: string): Promise<Cartao>;
  excluirCartao(id: string): Promise<void>;
  faturas(familiaId: string, compDe: string, compAte: string): Promise<Fatura[]>;
  pagarFatura(cartaoId: string, comp: string, pagar: boolean): Promise<void>;

  // gastos do dia a dia
  gastos(familiaId: string, de: string, ate: string): Promise<Gasto[]>;
  gastosDeFatura(familiaId: string, compDe: string, compAte: string): Promise<Gasto[]>;
  adicionarGasto(dados: NovoGasto): Promise<Gasto>;
  removerGasto(id: string): Promise<void>;

  // só no modo demo
  restaurarDemo?(): void;
}
