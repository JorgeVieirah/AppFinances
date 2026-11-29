import { createClient, type Session } from '@supabase/supabase-js';
import type { Api } from './tipos';
import type { Cartao, Conta, ContaMes, Fatura, Gasto, MinhaFamilia, Papel } from '../types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const supabaseConfigurado = Boolean(url && anonKey);

function ok<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}

// o Postgres devolve numeric como texto em alguns casos: garante número
const nConta = (c: Conta): Conta => ({ ...c, valor_previsto: Number(c.valor_previsto) });
const nMes = (c: ContaMes): ContaMes => ({ ...c, valor: Number(c.valor) });
const nGasto = (g: Gasto): Gasto => ({ ...g, valor: Number(g.valor) });

export function criarApiSupabase(): Api {
  const sb = createClient(url ?? 'http://localhost', anonKey ?? 'x');
  const sessao = (s: Session | null) => (s ? { userId: s.user.id, email: s.user.email ?? '' } : null);

  return {
    modo: 'supabase',

    async sessao() {
      const { data } = await sb.auth.getSession();
      return sessao(data.session);
    },
    aoMudarSessao(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, s) => cb(sessao(s)));
      return () => data.subscription.unsubscribe();
    },
    async entrar(email, senha) {
      const r = await sb.auth.signInWithPassword({ email, password: senha });
      if (r.error) throw r.error;
    },
    async cadastrar(nome, email, senha) {
      const r = await sb.auth.signUp({
        email, password: senha, options: { data: { nome }, emailRedirectTo: window.location.origin },
      });
      if (r.error) throw r.error;
      return { precisaConfirmar: !r.data.session };
    },
    async sair() {
      await sb.auth.signOut();
    },
    async entrarComGoogle(credencial, nonce) {
      const r = await sb.auth.signInWithIdToken({ provider: 'google', token: credencial, nonce });
      if (r.error) throw r.error;
    },
    async recuperarSenha(email) {
      const r = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (r.error) throw r.error;
    },
    async definirNovaSenha(senha) {
      const r = await sb.auth.updateUser({ password: senha });
      if (r.error) throw r.error;
    },
    aoRecuperarSenha(cb) {
      const { data } = sb.auth.onAuthStateChange((evento) => { if (evento === 'PASSWORD_RECOVERY') cb(); });
      return () => data.subscription.unsubscribe();
    },

    async perfil(userId) {
      return ok(await sb.from('perfis').select('id, nome, cor, configurado').eq('id', userId).maybeSingle());
    },
    async salvarPerfil(userId, dados) {
      ok(await sb.from('perfis').update({ nome: dados.nome, cor: dados.cor, configurado: true }).eq('id', userId));
    },
    async familiasSoEuAdmin() {
      const r = ok(await sb.rpc('familias_so_eu_admin')) as unknown;
      return Array.isArray(r) ? r.map((x) => (typeof x === 'string' ? x : Object.values(x as object)[0] as string)) : [];
    },
    async excluirMinhaConta() {
      ok(await sb.rpc('excluir_minha_conta'));
      await sb.auth.signOut().catch(() => {});
    },
    async minhasFamilias(userId) {
      const rows = ok(await sb.from('membros')
        .select('papel, familias ( id, nome, codigo_convite, criado_por )').eq('user_id', userId));
      return (rows ?? [])
        .map((r) => {
          const f = r.familias as unknown as MinhaFamilia | null;
          return f ? { ...f, papel: r.papel as Papel } : null;
        })
        .filter((f): f is MinhaFamilia => f !== null)
        .sort((a, b) => a.nome.localeCompare(b.nome));
    },
    async criarFamilia(nome) {
      return (ok(await sb.rpc('criar_familia', { p_nome: nome })) as { id: string }).id;
    },
    async entrarFamilia(codigo) {
      return ok(await sb.rpc('entrar_familia', { p_codigo: codigo })) as string;
    },
    async novoCodigo(fid) {
      return ok(await sb.rpc('novo_codigo_convite', { fid })) as string;
    },
    async renomearFamilia(fid, nome) {
      ok(await sb.from('familias').update({ nome }).eq('id', fid));
    },
    async excluirFamilia(fid) {
      ok(await sb.from('familias').delete().eq('id', fid));
    },
    async membros(fid) {
      const m = ok(await sb.from('membros').select('user_id, papel, entrou_em').eq('familia_id', fid).order('entrou_em'));
      const ids = (m ?? []).map((x) => x.user_id);
      const p = ids.length ? ok(await sb.from('perfis').select('id, nome, cor').in('id', ids)) : [];
      const por = Object.fromEntries((p ?? []).map((x) => [x.id, x]));
      return (m ?? []).map((x) => ({
        user_id: x.user_id, papel: x.papel as Papel, entrou_em: x.entrou_em,
        nome: por[x.user_id]?.nome ?? '—', cor: por[x.user_id]?.cor ?? null,
      }));
    },
    async mudarPapel(fid, uid, papel) {
      ok(await sb.from('membros').update({ papel }).eq('familia_id', fid).eq('user_id', uid));
    },
    async removerMembro(fid, uid) {
      ok(await sb.from('membros').delete().eq('familia_id', fid).eq('user_id', uid));
    },

    async gerarMes(fid, comp) {
      ok(await sb.rpc('gerar_contas_mes', { fid, p_competencia: comp }));
    },
    async contasMes(fid, de, ate) {
      const r = ok(await sb.from('contas_mes').select('*').eq('familia_id', fid).gte('competencia', de).lte('competencia', ate));
      return (r ?? []).map((c) => nMes(c as ContaMes));
    },
    async atualizarContaMes(id, mudancas) {
      return nMes(ok(await sb.from('contas_mes').update(mudancas).eq('id', id).select().single()) as ContaMes);
    },
    async criarAvulsa(dados) {
      const comp = `${dados.vencimento.slice(0, 7)}-01`;
      return nMes(ok(await sb.from('contas_mes').insert({ ...dados, competencia: comp }).select().single()) as ContaMes);
    },
    async excluirContaMes(id) {
      ok(await sb.from('contas_mes').delete().eq('id', id));
    },

    async contas(fid) {
      const r = ok(await sb.from('contas').select('*').eq('familia_id', fid).order('nome'));
      return (r ?? []).map((c) => nConta(c as Conta));
    },
    async salvarConta(dados, id) {
      const q = id ? sb.from('contas').update(dados).eq('id', id) : sb.from('contas').insert(dados);
      return nConta(ok(await q.select().single()) as Conta);
    },
    async excluirConta(id) {
      ok(await sb.from('contas').delete().eq('id', id));
    },

    async cartoes(fid) {
      return (ok(await sb.from('cartoes').select('*').eq('familia_id', fid).order('criado_em')) ?? []) as Cartao[];
    },
    async salvarCartao(dados, id) {
      const q = id ? sb.from('cartoes').update(dados).eq('id', id) : sb.from('cartoes').insert(dados);
      return ok(await q.select().single()) as Cartao;
    },
    async excluirCartao(id) {
      ok(await sb.from('cartoes').delete().eq('id', id));
    },
    async faturas(fid, de, ate) {
      return (ok(await sb.from('faturas').select('cartao_id, competencia, status, pago_em, pago_por')
        .eq('familia_id', fid).gte('competencia', de).lte('competencia', ate)) ?? []) as Fatura[];
    },
    async pagarFatura(cartaoId, comp, pagar) {
      ok(await sb.rpc('pagar_fatura', { p_cartao: cartaoId, p_competencia: comp, p_pagar: pagar }));
    },

    async gastos(fid, de, ate) {
      const r = ok(await sb.from('gastos').select('*').eq('familia_id', fid).gte('data', de).lte('data', ate)
        .order('data', { ascending: false }).order('criado_em', { ascending: false }));
      return (r ?? []).map((g) => nGasto(g as Gasto));
    },
    async gastosDeFatura(fid, de, ate) {
      const r = ok(await sb.from('gastos').select('*').eq('familia_id', fid).not('cartao_id', 'is', null)
        .gte('fatura_competencia', de).lte('fatura_competencia', ate));
      return (r ?? []).map((g) => nGasto(g as Gasto));
    },
    async adicionarGasto(dados) {
      return nGasto(ok(await sb.from('gastos').insert(dados).select().single()) as Gasto);
    },
    async removerGasto(id) {
      ok(await sb.from('gastos').delete().eq('id', id));
    },
  };
}
