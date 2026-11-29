/**
 * Regras de negócio puras, iguais às do banco (supabase/migrations/0002).
 * Usadas para as prévias dos formulários, as projeções de fatura e o modo demo.
 */
import type { Cartao, Conta, ContaMes, Fatura, Gasto, Situacao, Status } from './types';
import { competenciaDe, fimDoMes, hojeISO, somarMeses } from './format';

/** Mês (competência) da fatura em que cai uma compra feita em `data` */
export function competenciaFatura(fechamento: number, vencimento: number, data: string): string {
  const dia = Number(data.slice(8, 10));
  let comp = competenciaDe(data);
  if (dia > fechamento) comp = somarMeses(comp, 1);
  if (vencimento <= fechamento) comp = somarMeses(comp, 1);
  return comp;
}

/** Dia `dia` dentro do mês `comp`, limitado ao último dia */
export function diaNoMes(comp: string, dia: number): string {
  const ultimo = Number(fimDoMes(comp).slice(8, 10));
  return `${comp.slice(0, 8)}${String(Math.min(dia, ultimo)).padStart(2, '0')}`;
}

export function mesesEntre(de: string, ate: string): number {
  const [a1, m1] = de.split('-').map(Number);
  const [a2, m2] = ate.split('-').map(Number);
  return (a2 - a1) * 12 + (m2 - m1);
}

/** Primeira competência de uma parcelada (mesma regra do trigger preparar_conta) */
export function primeiraCompetencia(
  conta: Pick<Conta, 'forma_pagamento' | 'data_compra' | 'dia_vencimento'>,
  cartao: Cartao | undefined,
  hoje = hojeISO(),
): string {
  if (conta.forma_pagamento === 'cartao' && cartao) {
    return competenciaFatura(cartao.dia_fechamento, cartao.dia_vencimento, conta.data_compra ?? hoje);
  }
  const comp = competenciaDe(hoje);
  return (conta.dia_vencimento ?? 1) >= Number(hoje.slice(8, 10)) ? comp : somarMeses(comp, 1);
}

/** Número da parcela de uma conta parcelada num mês, ou null se não houver parcela nesse mês */
export function parcelaNoMes(conta: Conta, comp: string): number | null {
  if (conta.tipo !== 'parcelada' || !conta.primeira_competencia || !conta.parcelas_total) return null;
  if (comp < conta.primeira_competencia) return null;
  const n = conta.parcela_inicial + mesesEntre(conta.primeira_competencia, comp);
  return n <= conta.parcelas_total ? n : null;
}

/** A conta gera lançamento nesse mês? (mesma regra de gerar_contas_mes) */
export function contaNoMes(conta: Conta, comp: string): { parcela: number | null } | null {
  if (!conta.ativa) return null;
  if (conta.tipo === 'fixa') return competenciaDe(conta.criado_em.slice(0, 10)) <= comp ? { parcela: null } : null;
  const p = parcelaNoMes(conta, comp);
  return p === null ? null : { parcela: p };
}

export function vencimentoNoMes(conta: Conta, comp: string, cartoes: Cartao[]): string {
  const k = cartoes.find((c) => c.id === conta.cartao_id);
  return diaNoMes(comp, k?.dia_vencimento ?? conta.dia_vencimento ?? 1);
}

export function situacao(status: Status, vencimento: string, hoje = hojeISO()): Situacao {
  if (status === 'paga') return 'paga';
  return vencimento < hoje ? 'atrasada' : 'pendente';
}

// ---------------------------------------------------------------------
// Itens do Painel: contas comuns + uma "fatura" por cartão
// ---------------------------------------------------------------------

export interface ItemFatura { nome: string; valor: number; detalhe: string; origem: 'conta' | 'gasto' }

export type ItemPainel =
  | { tipo: 'conta'; id: string; conta: ContaMes; nome: string; categoria: string; valor: number; vencimento: string; status: Status; situacao: Situacao }
  | { tipo: 'fatura'; id: string; cartao: Cartao; competencia: string; nome: string; categoria: string; valor: number; vencimento: string; status: Status; situacao: Situacao; itens: ItemFatura[]; pago_por: string | null };

export function detalheParcela(c: Pick<ContaMes, 'tipo' | 'parcela_num' | 'parcelas_total'>): string {
  if (c.tipo === 'parcelada' && c.parcela_num && c.parcelas_total) return `Parcela ${c.parcela_num} de ${c.parcelas_total}`;
  if (c.tipo === 'fixa') return 'Fixa';
  return 'À vista';
}

export function itensDaFatura(cartaoId: string, comp: string, contasMes: ContaMes[], gastosFatura: Gasto[]): ItemFatura[] {
  return [
    ...contasMes.filter((c) => c.cartao_id === cartaoId && c.competencia === comp)
      .map((c) => ({ nome: c.nome, valor: Number(c.valor), detalhe: detalheParcela(c), origem: 'conta' as const })),
    ...gastosFatura.filter((g) => g.cartao_id === cartaoId && g.fatura_competencia === comp)
      .map((g) => ({ nome: g.descricao || g.categoria, valor: Number(g.valor), detalhe: 'Gasto do dia a dia', origem: 'gasto' as const })),
  ];
}

export function montarItensPainel(
  comp: string,
  contasMes: ContaMes[],
  gastosFatura: Gasto[],
  cartoes: Cartao[],
  faturas: Fatura[],
  hoje = hojeISO(),
): ItemPainel[] {
  const itens: ItemPainel[] = contasMes
    .filter((c) => c.competencia === comp && !c.cartao_id)
    .map((c) => ({
      tipo: 'conta', id: c.id, conta: c, nome: c.nome, categoria: c.categoria, valor: Number(c.valor),
      vencimento: c.vencimento, status: c.status, situacao: situacao(c.status, c.vencimento, hoje),
    }));

  for (const k of cartoes) {
    const lista = itensDaFatura(k.id, comp, contasMes, gastosFatura);
    if (!lista.length) continue;
    const f = faturas.find((x) => x.cartao_id === k.id && x.competencia === comp);
    const status: Status = f?.status ?? 'pendente';
    const vencimento = diaNoMes(comp, k.dia_vencimento);
    itens.push({
      tipo: 'fatura', id: `fatura-${k.id}`, cartao: k, competencia: comp, nome: `Fatura ${k.dono}`,
      categoria: 'Cartão', valor: lista.reduce((s, i) => s + i.valor, 0), vencimento, status,
      situacao: situacao(status, vencimento, hoje), itens: lista, pago_por: f?.pago_por ?? null,
    });
  }

  const ordem: Record<Situacao, number> = { atrasada: 0, pendente: 1, paga: 2 };
  return itens.sort((a, b) => ordem[a.situacao] - ordem[b.situacao] || a.vencimento.localeCompare(b.vencimento));
}

/** Status de uma conta do mês considerando a fatura (contas no cartão seguem a fatura) */
export function statusEfetivo(c: ContaMes, faturas: Fatura[]): Status {
  if (!c.cartao_id) return c.status;
  return faturas.find((f) => f.cartao_id === c.cartao_id && f.competencia === c.competencia)?.status ?? 'pendente';
}

// ---------------------------------------------------------------------
// Projeção das próximas faturas de um cartão
// ---------------------------------------------------------------------
export function projetarFatura(
  cartao: Cartao,
  comp: string,
  contas: Conta[],
  avulsasEGastos: ItemFatura[],
): ItemFatura[] {
  const daConta = contas
    .filter((c) => c.cartao_id === cartao.id)
    .map((c) => ({ c, no: contaNoMes(c, comp) }))
    .filter((x) => x.no)
    .map(({ c, no }) => ({
      nome: c.nome,
      valor: Number(c.valor_previsto),
      detalhe: no!.parcela ? `Parcela ${no!.parcela} de ${c.parcelas_total}` : 'Fixa',
      origem: 'conta' as const,
    }));
  return [...daConta, ...avulsasEGastos];
}

/** Datas de início e fim para buscar dados de um mês */
export function intervaloMes(comp: string): [string, string] {
  return [comp, fimDoMes(comp)];
}
