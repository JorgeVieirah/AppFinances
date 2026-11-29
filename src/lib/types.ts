export type Papel = 'admin' | 'membro' | 'leitor';
export type Forma = 'pix' | 'boleto' | 'cartao';
export type TipoConta = 'fixa' | 'parcelada';
export type TipoMes = TipoConta | 'avulsa';
export type Status = 'pendente' | 'paga';
export type Situacao = 'paga' | 'pendente' | 'atrasada';

export interface Sessao { userId: string; email: string }

export interface Familia { id: string; nome: string; codigo_convite: string; criado_por: string }
export interface MinhaFamilia extends Familia { papel: Papel }
export interface Perfil { id: string; nome: string; cor: string | null; configurado: boolean }
export interface MembroInfo { user_id: string; nome: string; cor: string | null; papel: Papel; entrou_em: string }

export interface Cartao {
  id: string;
  familia_id: string;
  dono: string;
  banco: string;
  final: string;
  dia_fechamento: number;
  dia_vencimento: number;
  cor: string;
  ativo: boolean;
}

/** Conta fixa ou parcelada (modelo que gera os meses) */
export interface Conta {
  id: string;
  familia_id: string;
  nome: string;
  categoria: string;
  valor_previsto: number;
  dia_vencimento: number | null;
  ativa: boolean;
  tipo: TipoConta;
  forma_pagamento: Forma;
  cartao_id: string | null;
  parcelas_total: number | null;
  parcela_inicial: number;
  primeira_competencia: string | null;
  data_compra: string | null;
  observacao: string | null;
  dono_id: string | null;
  criado_em: string;
}

/** O que vence em um mês */
export interface ContaMes {
  id: string;
  familia_id: string;
  conta_id: string | null;
  nome: string;
  categoria: string;
  competencia: string;
  vencimento: string;
  valor: number;
  status: Status;
  pago_em: string | null;
  pago_por: string | null;
  observacao: string | null;
  tipo: TipoMes;
  forma_pagamento: Forma;
  cartao_id: string | null;
  parcela_num: number | null;
  parcelas_total: number | null;
  data_compra: string | null;
  dono_id: string | null;
}

export interface Gasto {
  id: string;
  familia_id: string;
  user_id: string | null;
  categoria: string;
  valor: number;
  data: string;
  descricao: string | null;
  forma_pagamento: Forma;
  cartao_id: string | null;
  fatura_competencia: string | null;
  para_quem: string | null;
  criado_em: string;
}

export interface Fatura {
  cartao_id: string;
  competencia: string;
  status: Status;
  pago_em: string | null;
  pago_por: string | null;
}

export type NovaConta = Omit<Conta, 'id' | 'ativa' | 'primeira_competencia' | 'criado_em'> & { ativa?: boolean };
export type NovaContaAvulsa = Pick<ContaMes,
  'familia_id' | 'nome' | 'categoria' | 'valor' | 'vencimento' | 'forma_pagamento' | 'cartao_id' | 'data_compra' | 'observacao' | 'dono_id'>;
export type NovoGasto = Pick<Gasto,
  'familia_id' | 'categoria' | 'valor' | 'data' | 'descricao' | 'forma_pagamento' | 'cartao_id' | 'para_quem'>;
export type NovoCartao = Omit<Cartao, 'id' | 'ativo'>;

export const NOME_PAPEL: Record<Papel, string> = {
  admin: 'Administrador',
  membro: 'Membro',
  leitor: 'Só visualiza',
};

export const NOME_FORMA: Record<Forma, string> = { pix: 'Pix', boleto: 'Boleto', cartao: 'Cartão' };

/** Categorias e o ícone de cada uma */
export const CATEGORIAS: { nome: string; icone: string }[] = [
  { nome: 'Moradia', icone: 'casa' },
  { nome: 'Energia', icone: 'luz' },
  { nome: 'Água', icone: 'agua' },
  { nome: 'Internet', icone: 'wifi' },
  { nome: 'Celular', icone: 'cel' },
  { nome: 'Transporte', icone: 'carro' },
  { nome: 'Educação', icone: 'escola' },
  { nome: 'Saúde', icone: 'farm' },
  { nome: 'Mercado', icone: 'gastos' },
  { nome: 'Alimentação', icone: 'comida' },
  { nome: 'Lazer', icone: 'lazer' },
  { nome: 'Pets', icone: 'pet' },
  { nome: 'Outros', icone: 'contas' },
];

export const CATEGORIAS_CONTA = ['Moradia', 'Energia', 'Água', 'Internet', 'Celular', 'Transporte',
  'Educação', 'Saúde', 'Mercado', 'Lazer', 'Pets', 'Outros'];
export const CATEGORIAS_GASTO = ['Mercado', 'Alimentação', 'Transporte', 'Saúde', 'Lazer', 'Pets', 'Outros'];

const ALIAS: Record<string, string> = {
  'Internet/Telefone': 'wifi', Farmácia: 'farm', Casa: 'casa', Roupas: 'gastos', Presentes: 'lazer',
  Seguros: 'contas', Assinaturas: 'lazer', Impostos: 'carro',
};

export function iconeCategoria(nome: string): string {
  return CATEGORIAS.find((c) => c.nome === nome)?.icone ?? ALIAS[nome] ?? 'contas';
}

export const CORES_CARTAO = ['#5E7466', '#9A7B62', '#7895AD', '#8C7A9B', '#55595D'];
export const CORES_PESSOA = ['#5E7466', '#9A7B62', '#D9925B', '#7895AD', '#8C7A9B', '#7E9C8A'];
