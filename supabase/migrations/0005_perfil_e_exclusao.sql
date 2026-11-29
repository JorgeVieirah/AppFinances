-- =====================================================================
-- Home Finance Family — 0005: perfil (nome/apelido e cor) e excluir conta
-- Rode DEPOIS da 0004, no SQL Editor do Supabase.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Perfil: cor da bolinha e se a pessoa já passou pelo primeiro acesso
-- ---------------------------------------------------------------------
alter table public.perfis
  add column if not exists cor         text,
  add column if not exists configurado boolean not null default false;

alter table public.perfis drop constraint if exists perfis_cor_ck;
alter table public.perfis add constraint perfis_cor_ck check (cor is null or cor ~ '^#[0-9A-Fa-f]{6}$');

-- O nome vindo do Google passa a ser só o primeiro nome (a pessoa confirma no primeiro acesso)
create or replace function public.criar_perfil_novo_usuario()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, nome)
  values (
    new.id,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'nome'), ''),
      nullif(split_part(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), ' ', 1), ''),
      split_part(new.email, '@', 1)
    ), 60)
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Excluir conta (opção A): os registros ficam na família como "Ex-membro"
-- ---------------------------------------------------------------------
alter table public.gastos alter column user_id drop not null;
alter table public.gastos drop constraint if exists gastos_user_id_fkey;
alter table public.gastos add constraint gastos_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete set null;

alter table public.contas_mes drop constraint if exists contas_mes_pago_por_fkey;
alter table public.contas_mes add constraint contas_mes_pago_por_fkey
  foreign key (pago_por) references auth.users (id) on delete set null;

alter table public.faturas drop constraint if exists faturas_pago_por_fkey;
alter table public.faturas add constraint faturas_pago_por_fkey
  foreign key (pago_por) references auth.users (id) on delete set null;

alter table public.familias alter column criado_por drop not null;
alter table public.familias drop constraint if exists familias_criado_por_fkey;
alter table public.familias add constraint familias_criado_por_fkey
  foreign key (criado_por) references auth.users (id) on delete set null;

alter table public.contas drop constraint if exists contas_criado_por_fkey;
alter table public.contas add constraint contas_criado_por_fkey
  foreign key (criado_por) references auth.users (id) on delete set null;

-- Famílias em que eu sou o ÚNICO administrador (impedem excluir a conta)
create or replace function public.familias_so_eu_admin()
returns setof text
language sql stable security definer set search_path = public as $$
  select f.nome
  from public.familias f
  join public.membros m on m.familia_id = f.id and m.user_id = auth.uid() and m.papel = 'admin'
  where not exists (
    select 1 from public.membros o
    where o.familia_id = f.id and o.papel = 'admin' and o.user_id <> auth.uid()
  )
  order by f.nome;
$$;

create or replace function public.excluir_minha_conta()
returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  uid uuid := auth.uid();
  bloqueio text;
begin
  if uid is null then
    raise exception 'Faça login primeiro.';
  end if;
  select string_agg(n, ', ') into bloqueio from public.familias_so_eu_admin() n;
  if bloqueio is not null then
    raise exception 'UNICO_ADMIN: %', bloqueio;
  end if;
  -- apaga o login; perfil e participações vão em cascata;
  -- contas, gastos e pagamentos ficam na família sem o nome (set null)
  delete from auth.users where id = uid;
end $$;

revoke execute on function public.familias_so_eu_admin() from public, anon;
revoke execute on function public.excluir_minha_conta()  from public, anon;
grant  execute on function public.familias_so_eu_admin() to authenticated;
grant  execute on function public.excluir_minha_conta()  to authenticated;
