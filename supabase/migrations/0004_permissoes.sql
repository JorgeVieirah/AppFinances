-- =====================================================================
-- Home Finance Family — 0004: permissões das tabelas
-- Projetos novos do Supabase não liberam mais as tabelas automaticamente
-- para os usuários logados. Aqui cada tabela recebe SÓ o que o app usa;
-- quem decide quais LINHAS cada pessoa vê continua sendo o RLS.
-- Rode DEPOIS da 0003, no SQL Editor do Supabase.
-- =====================================================================

grant usage on schema public to authenticated;

-- quem não fez login não acessa nada
revoke all on public.perfis, public.familias, public.membros, public.contas,
              public.contas_mes, public.gastos, public.cartoes, public.faturas from anon;

grant select, update                 on public.perfis     to authenticated;
grant select, update, delete         on public.familias   to authenticated;  -- criar: RPC criar_familia
grant select, update, delete         on public.membros    to authenticated;  -- entrar: RPC entrar_familia
grant select, insert, update, delete on public.contas     to authenticated;
grant select, insert, update, delete on public.contas_mes to authenticated;
grant select, insert, update, delete on public.gastos     to authenticated;
grant select, insert, update, delete on public.cartoes    to authenticated;
grant select                         on public.faturas    to authenticated;  -- pagar: RPC pagar_fatura

-- funções usadas pelas regras de acesso (RLS) e pelas telas
grant execute on function public.meu_papel(uuid)   to authenticated;
grant execute on function public.eh_membro(uuid)   to authenticated;
grant execute on function public.pode_editar(uuid) to authenticated;
grant execute on function public.eh_admin(uuid)    to authenticated;
grant execute on function public.dia_no_mes(date, int)              to authenticated;
grant execute on function public.competencia_fatura(int, int, date) to authenticated;
grant execute on function public.meses_entre(date, date)            to authenticated;
