import type { Api } from './tipos';
import { criarApiSupabase, supabaseConfigurado } from './supabase';
import { criarApiDemo } from './demo';

/** VITE_DEMO=1 (ou Supabase não configurado em desenvolvimento) liga o modo demonstração */
export const modoDemo = import.meta.env.VITE_DEMO === '1' || (!supabaseConfigurado && import.meta.env.DEV);

export const api: Api = modoDemo ? criarApiDemo() : criarApiSupabase();
export { supabaseConfigurado };

/** Converte erros do Supabase/Postgres em mensagens amigáveis */
export function mensagemErro(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (msg.includes('Invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (msg.includes('User already registered')) return 'Este e-mail já está cadastrado.';
  if (msg.includes('Email not confirmed')) return 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).';
  if (msg.includes('Password should be')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (msg.includes('row-level security') || msg.includes('permissão')) return 'Você não tem permissão para fazer isso.';
  if (msg.includes('RESTRICT') || msg.includes('foreign key')) return 'Esse cartão tem lançamentos. Você pode arquivá-lo em vez de excluir.';
  if (msg.includes('Failed to fetch')) return 'Sem conexão com o servidor.';
  return msg;
}
