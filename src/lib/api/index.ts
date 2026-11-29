import type { Api } from './tipos';
import { criarApiSupabase, supabaseConfigurado } from './supabase';
import { criarApiDemo } from './demo';

/** VITE_DEMO=1 (ou Supabase não configurado em desenvolvimento) liga o modo demonstração */
export const modoDemo = import.meta.env.VITE_DEMO === '1' || (!supabaseConfigurado && import.meta.env.DEV);

export const api: Api = modoDemo ? criarApiDemo() : criarApiSupabase();
export { supabaseConfigurado };

/** ID do cliente OAuth do Google (público). Sem ele, o botão do Google não aparece. */
export const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';

/** Converte erros do Supabase/Postgres em mensagens amigáveis */
export function mensagemErro(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (msg.includes('Invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (msg.includes('User already registered')) return 'Este e-mail já está cadastrado.';
  if (msg.includes('Email not confirmed')) return 'Confirme seu e-mail antes de entrar (veja sua caixa de entrada).';
  if (msg.includes('Password should be')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (msg.includes('permission denied for table')) return 'O banco recusou o acesso. Confira se todas as migrations (0001 a 0004) foram rodadas no Supabase.';
  if (msg.includes('row-level security') || msg.includes('permissão')) return 'Você não tem permissão para fazer isso.';
  if (msg.includes('RESTRICT') || msg.includes('foreign key')) return 'Esse cartão tem lançamentos. Você pode arquivá-lo em vez de excluir.';
  if (msg.includes('UNICO_ADMIN')) return `Você é o único administrador de: ${msg.split('UNICO_ADMIN:')[1]?.trim()}.`;
  if (msg.includes('Failed to fetch')) return 'Sem conexão com o servidor.';
  if (msg.includes('rate limit') || msg.includes('only request this after')) return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.';
  if (msg.includes('Unacceptable audience') || msg.includes('provider is not enabled')) return 'O login com Google ainda não está ligado no Supabase.';
  if (msg.includes('New password should be different')) return 'A senha nova precisa ser diferente da antiga.';
  return msg;
}
