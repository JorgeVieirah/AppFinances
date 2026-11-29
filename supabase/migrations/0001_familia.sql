-- =====================================================================
-- AppFinances v2 — controle financeiro familiar
-- Rode este arquivo inteiro no Supabase: Dashboard > SQL Editor > New query
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
do $$ begin
  create type public.papel_membro as enum ('admin', 'membro', 'leitor');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------

-- Perfil público de cada usuário (nome exibido para a família)
create table if not exists public.perfis (
  id         uuid primary key references auth.users (id) on delete cascade,
  nome       text not null check (length(trim(nome)) between 1 and 60),
  criado_em  timestamptz not null default now()
);

create table if not exists public.familias (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null check (length(trim(nome)) between 1 and 80),
  codigo_convite  text not null unique
                  default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  criado_por      uuid not null references auth.users (id),
  criado_em       timestamptz not null default now()
);

create table if not exists public.membros (
  familia_id  uuid not null references public.familias (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  papel       public.papel_membro not null default 'membro',
  entrou_em   timestamptz not null default now(),
  primary key (familia_id, user_id)
);
create index if not exists membros_user_idx on public.membros (user_id);

-- Contas fixas/recorrentes (energia, água, aluguel...): o "modelo" de cada mês
create table if not exists public.contas (
  id              uuid primary key default gen_random_uuid(),
  familia_id      uuid not null references public.familias (id) on delete cascade,
  nome            text not null check (length(trim(nome)) between 1 and 80),
  categoria       text not null default 'Moradia',
  valor_previsto  numeric(12, 2) not null check (valor_previsto >= 0),
  dia_vencimento  smallint not null check (dia_vencimento between 1 and 31),
  ativa           boolean not null default true,
  criado_por      uuid references auth.users (id) default auth.uid(),
  criado_em       timestamptz not null default now()
);
create index if not exists contas_familia_idx on public.contas (familia_id);

-- Ocorrência de uma conta em um mês (o que de fato vence e é pago)
-- conta_id nulo = conta avulsa (ex.: IPVA, conserto)
create table if not exists public.contas_mes (
  id           uuid primary key default gen_random_uuid(),
  familia_id   uuid not null references public.familias (id) on delete cascade,
  conta_id     uuid references public.contas (id) on delete set null,
  nome         text not null check (length(trim(nome)) between 1 and 80),
  categoria    text not null default 'Outros',
  competencia  date not null check (extract(day from competencia) = 1),
  vencimento   date not null,
  valor        numeric(12, 2) not null check (valor >= 0),
  status       text not null default 'pendente' check (status in ('pendente', 'paga')),
  pago_em      timestamptz,
  pago_por     uuid references auth.users (id),
  observacao   text,
  criado_em    timestamptz not null default now(),
  unique (conta_id, competencia)
);
create index if not exists contas_mes_familia_comp_idx on public.contas_mes (familia_id, competencia);

-- Gastos do dia a dia (mercado, farmácia...)
create table if not exists public.gastos (
  id          uuid primary key default gen_random_uuid(),
  familia_id  uuid not null references public.familias (id) on delete cascade,
  user_id     uuid not null references auth.users (id) default auth.uid(),
  categoria   text not null,
  valor       numeric(12, 2) not null check (valor > 0),
  data        date not null default current_date,
  descricao   text,
  criado_em   timestamptz not null default now()
);
create index if not exists gastos_familia_data_idx on public.gastos (familia_id, data);

-- ---------------------------------------------------------------------
-- Funções auxiliares de permissão (security definer evita recursão no RLS)
-- ---------------------------------------------------------------------
create or replace function public.meu_papel(fid uuid)
returns public.papel_membro
language sql stable security definer set search_path = public as $$
  select papel from public.membros where familia_id = fid and user_id = auth.uid();
$$;

create or replace function public.eh_membro(fid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros where familia_id = fid and user_id = auth.uid());
$$;

create or replace function public.pode_editar(fid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel(fid) in ('admin', 'membro'), false);
$$;

create or replace function public.eh_admin(fid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel(fid) = 'admin', false);
$$;

-- ---------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------

-- Cria o perfil automaticamente quando alguém se cadastra
create or replace function public.criar_perfil_novo_usuario()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, nome)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.criar_perfil_novo_usuario();

-- Quem marcou como paga e quando: preenchido pelo banco, não pelo app
create or replace function public.registrar_pagamento()
returns trigger
language plpgsql as $$
begin
  if new.status = 'paga' and (tg_op = 'INSERT' or old.status is distinct from 'paga') then
    new.pago_em  := coalesce(new.pago_em, now());
    new.pago_por := auth.uid();
  elsif new.status = 'pendente' then
    new.pago_em  := null;
    new.pago_por := null;
  end if;
  return new;
end $$;

drop trigger if exists contas_mes_pagamento on public.contas_mes;
create trigger contas_mes_pagamento
  before insert or update on public.contas_mes
  for each row execute function public.registrar_pagamento();

-- A família nunca fica sem administrador
create or replace function public.garantir_admin()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- exclusão em cascata da própria família: liberar
  if not exists (select 1 from public.familias where id = old.familia_id) then
    return coalesce(new, old);
  end if;

  if old.papel = 'admin'
     and (tg_op = 'DELETE' or new.papel <> 'admin')
     and not exists (
       select 1 from public.membros
       where familia_id = old.familia_id and papel = 'admin' and user_id <> old.user_id
     ) then
    raise exception 'A família precisa de pelo menos um administrador.';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists membros_garantir_admin on public.membros;
create trigger membros_garantir_admin
  before update or delete on public.membros
  for each row execute function public.garantir_admin();

-- ---------------------------------------------------------------------
-- RPCs (chamadas pelo app com supabase.rpc)
-- ---------------------------------------------------------------------

create or replace function public.criar_familia(p_nome text)
returns public.familias
language plpgsql security definer set search_path = public as $$
declare
  f public.familias;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro.';
  end if;
  insert into public.familias (nome, criado_por) values (trim(p_nome), auth.uid()) returning * into f;
  insert into public.membros (familia_id, user_id, papel) values (f.id, auth.uid(), 'admin');
  return f;
end $$;

create or replace function public.entrar_familia(p_codigo text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  fid uuid;
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro.';
  end if;
  select id into fid from public.familias where codigo_convite = upper(trim(p_codigo));
  if fid is null then
    raise exception 'Código de convite inválido.';
  end if;
  insert into public.membros (familia_id, user_id, papel)
  values (fid, auth.uid(), 'membro')
  on conflict (familia_id, user_id) do nothing;
  return fid;
end $$;

create or replace function public.novo_codigo_convite(fid uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  novo text;
begin
  if not public.eh_admin(fid) then
    raise exception 'Apenas administradores podem trocar o código.';
  end if;
  novo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  update public.familias set codigo_convite = novo where id = fid;
  return novo;
end $$;

-- Gera as contas do mês a partir das contas fixas ativas (idempotente)
create or replace function public.gerar_contas_mes(fid uuid, p_competencia date)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  comp date := date_trunc('month', p_competencia)::date;
  ultimo_dia int := extract(day from (comp + interval '1 month' - interval '1 day'))::int;
  qtd int;
begin
  if not public.eh_membro(fid) then
    raise exception 'Sem acesso a esta família.';
  end if;

  insert into public.contas_mes (familia_id, conta_id, nome, categoria, competencia, vencimento, valor)
  select c.familia_id, c.id, c.nome, c.categoria, comp,
         comp + (least(c.dia_vencimento, ultimo_dia) - 1),
         c.valor_previsto
  from public.contas c
  where c.familia_id = fid
    and c.ativa
    and date_trunc('month', c.criado_em)::date <= comp
  on conflict (conta_id, competencia) do nothing;

  get diagnostics qtd = row_count;
  return qtd;
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.perfis     enable row level security;
alter table public.familias   enable row level security;
alter table public.membros    enable row level security;
alter table public.contas     enable row level security;
alter table public.contas_mes enable row level security;
alter table public.gastos     enable row level security;

-- perfis: eu mesmo + quem está em alguma família comigo
drop policy if exists perfis_select on public.perfis;
create policy perfis_select on public.perfis for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.membros eu
      join public.membros outro on outro.familia_id = eu.familia_id
      where eu.user_id = auth.uid() and outro.user_id = perfis.id
    )
  );
drop policy if exists perfis_update on public.perfis;
create policy perfis_update on public.perfis for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- familias (criação só pela RPC criar_familia)
drop policy if exists familias_select on public.familias;
create policy familias_select on public.familias for select to authenticated
  using (public.eh_membro(id));
drop policy if exists familias_update on public.familias;
create policy familias_update on public.familias for update to authenticated
  using (public.eh_admin(id)) with check (public.eh_admin(id));
drop policy if exists familias_delete on public.familias;
create policy familias_delete on public.familias for delete to authenticated
  using (public.eh_admin(id));

-- membros (entrada só pela RPC entrar_familia)
drop policy if exists membros_select on public.membros;
create policy membros_select on public.membros for select to authenticated
  using (public.eh_membro(familia_id));
drop policy if exists membros_update on public.membros;
create policy membros_update on public.membros for update to authenticated
  using (public.eh_admin(familia_id)) with check (public.eh_admin(familia_id));
drop policy if exists membros_delete on public.membros;
create policy membros_delete on public.membros for delete to authenticated
  using (public.eh_admin(familia_id) or user_id = auth.uid());

-- contas fixas
drop policy if exists contas_select on public.contas;
create policy contas_select on public.contas for select to authenticated
  using (public.eh_membro(familia_id));
drop policy if exists contas_insert on public.contas;
create policy contas_insert on public.contas for insert to authenticated
  with check (public.pode_editar(familia_id));
drop policy if exists contas_update on public.contas;
create policy contas_update on public.contas for update to authenticated
  using (public.pode_editar(familia_id)) with check (public.pode_editar(familia_id));
drop policy if exists contas_delete on public.contas;
create policy contas_delete on public.contas for delete to authenticated
  using (public.pode_editar(familia_id));

-- contas do mês
drop policy if exists contas_mes_select on public.contas_mes;
create policy contas_mes_select on public.contas_mes for select to authenticated
  using (public.eh_membro(familia_id));
drop policy if exists contas_mes_insert on public.contas_mes;
create policy contas_mes_insert on public.contas_mes for insert to authenticated
  with check (public.pode_editar(familia_id));
drop policy if exists contas_mes_update on public.contas_mes;
create policy contas_mes_update on public.contas_mes for update to authenticated
  using (public.pode_editar(familia_id)) with check (public.pode_editar(familia_id));
drop policy if exists contas_mes_delete on public.contas_mes;
create policy contas_mes_delete on public.contas_mes for delete to authenticated
  using (public.pode_editar(familia_id));

-- gastos: todos veem; cada um edita os seus (admin edita qualquer um)
drop policy if exists gastos_select on public.gastos;
create policy gastos_select on public.gastos for select to authenticated
  using (public.eh_membro(familia_id));
drop policy if exists gastos_insert on public.gastos;
create policy gastos_insert on public.gastos for insert to authenticated
  with check (public.pode_editar(familia_id) and user_id = auth.uid());
drop policy if exists gastos_update on public.gastos;
create policy gastos_update on public.gastos for update to authenticated
  using (public.pode_editar(familia_id) and (user_id = auth.uid() or public.eh_admin(familia_id)))
  with check (public.pode_editar(familia_id));
drop policy if exists gastos_delete on public.gastos;
create policy gastos_delete on public.gastos for delete to authenticated
  using (public.pode_editar(familia_id) and (user_id = auth.uid() or public.eh_admin(familia_id)));

-- ---------------------------------------------------------------------
-- Permissões de execução das funções
-- ---------------------------------------------------------------------
revoke execute on function public.criar_familia(text)             from public, anon;
revoke execute on function public.entrar_familia(text)            from public, anon;
revoke execute on function public.novo_codigo_convite(uuid)       from public, anon;
revoke execute on function public.gerar_contas_mes(uuid, date)    from public, anon;
grant  execute on function public.criar_familia(text)             to authenticated;
grant  execute on function public.entrar_familia(text)            to authenticated;
grant  execute on function public.novo_codigo_convite(uuid)       to authenticated;
grant  execute on function public.gerar_contas_mes(uuid, date)    to authenticated;
