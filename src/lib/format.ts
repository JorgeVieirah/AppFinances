const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const formatarBRL = (v: number | string) => brl.format(Number(v) || 0);

const pad = (n: number) => String(n).padStart(2, '0');

/** Data local no formato AAAA-MM-DD (sem converter para UTC) */
export function hojeISO(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dataISO(a: number, m0: number, d: number): string {
  return hojeISO(new Date(a, m0, d));
}

/** Primeiro dia do mês, AAAA-MM-01 */
export function competenciaDe(d: Date | string = new Date()): string {
  if (typeof d === 'string') return `${d.slice(0, 7)}-01`;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

export function somarMeses(competencia: string, n: number): string {
  const [a, m] = competencia.split('-').map(Number);
  return competenciaDe(new Date(a, m - 1 + n, 1));
}

export function somarDias(iso: string, n: number): string {
  const [a, m, d] = iso.split('-').map(Number);
  return hojeISO(new Date(a, m - 1, d + n));
}

/** Último dia do mês da competência, AAAA-MM-DD */
export function fimDoMes(competencia: string): string {
  const [a, m] = competencia.split('-').map(Number);
  return hojeISO(new Date(a, m, 0));
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function nomeMes(competencia: string): string {
  const [a, m] = competencia.split('-').map(Number);
  const s = MESES[m - 1];
  return `${s.charAt(0).toUpperCase()}${s.slice(1)} ${a}`;
}

/** "2026-12-01" -> "dez/2026" */
export function mesCurto(competencia: string, comAno = true): string {
  const [a, m] = competencia.split('-').map(Number);
  return comAno ? `${MESES_CURTOS[m - 1]}/${a}` : MESES_CURTOS[m - 1];
}

/** "2026-11-05" -> "05/11" */
export function diaMes(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export function diaSemana(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number);
  return DIAS_SEMANA[new Date(a, m - 1, d).getDay()];
}

/** Aceita "1.234,56", "1234,56" ou "1234.56" */
export function lerValor(txt: string): number {
  const limpo = txt.trim().replace(/\s|R\$/g, '');
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const n = Number(normalizado);
  return Number.isFinite(n) && limpo !== '' ? Math.round(n * 100) / 100 : NaN;
}

export const valorParaCampo = (v: number) => String(v).replace('.', ',');

export function iniciais(nome: string): string {
  return (nome.trim()[0] ?? '?').toUpperCase();
}
