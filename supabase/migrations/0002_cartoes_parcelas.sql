-- =====================================================================
-- Home Finance Family — 0002: cartões, faturas, parcelas, forma de
-- pagamento, dono da conta e "para quem foi" nos gastos.
-- Rode DEPOIS da 0001, no SQL Editor do Supabase.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Funções de data (sem acesso a tabelas)
-- ---------------------------------------------------------------------

-- Dia p_dia dentro do mês p_comp (31 vira 28/29/30 quando preciso)
create or replace function public.dia_no_mes(p_comp date, p_dia int)
returns date language sql immutable as $$
  select (date_trunc('month', p_comp)::date
          + (least(p_dia, extract(day from (date_trunc('month', p_comp) + interval '1 month' - interval '1 day'))::int) - 1))::date;
$$;

-- Mês (competência) da fatura em que cai uma compra feita em p_data.
-- Compras até o dia de fechamento entram na fatura que fecha no mesmo mês;
-- depois disso, na seguinte. Se o vencimento é antes do fechamento,
-- a fatura vence no mês seguinte ao fechamento.
create or replace function public.competencia_fatura(p_fechamento int, p_vencimento int, p_data date)
returns date language sql immutable as $$
  select (date_trunc('month', p_data)
          + make_interval(months =>
              (case when extract(day from p_data) > p_fechamento then 1 else 0 end)
            + (case when p_vencimento > p_fechamento then 0 else 1 end)))::date;
$$;

create or replace function public.meses_entre(p_de date, p_ate date)
returns int language sql immutable as $$
  select ((extract(year from p_ate) - extract(year from p_de)) * 12
        + (extract(month from p_ate) - extract(month from p_de)))::int;
$$;

-- ---------------------------------------------------------------------
-- Cartões
-- ---------------------------------------------------------------------
create table if not exists public.cartoes (
  id              uuid primary key default gen_random_uuid(),
  familia_id      uuid not null references public.familias (id) on delete cascade,
  dono            text not null check (length(trim(dono)) between 1 and 40),
  banco           text not null check (length(trim(banco)) between 1 and 40),
  final           text not null check (final ~ '^[0-9]{4}$'),
  dia_fechamento  smallint not null check (dia_fechamento between 1 and 31),
  dia_vencimento  smallint not null check (dia_vencimento between 1 and 31),
  cor             text not null default '#5E7466' check (cor ~ '^#[0-9A-Fa-f]{6}$'),
  ativo           boolean not null default true,
  criado_em       timestamptz not null default now()
);
create index if not exists cartoes_familia_idx on public.cartoes (familia_id);

-- Situação de cada fatura (cartão + mês). Escrita só pela RPC pagar_fatura.
create table if not exists public.faturas (
  cartao_id    uuid not null references public.cartoes (id) on delete cascade,
  competencia  date not null check (extract(day from competencia) = 1),
  familia_id   uuid not null references public.familias (id) on delete cascade,
  status       text not null default 'pendente' check (status in ('pendente', 'paga')),
  pago_em      timestamptz,
  pago_por     uuid references auth.users (id),
  primary key (cartao_id, competencia)
);

-- ---------------------------------------------------------------------
-- Contas fixas/parceladas (modelos)
-- ---------------------------------------------------------------------
alter table public.contas
  add column if not exists tipo                 text not null default 'fixa',
  add column if not exists forma_pagamento      text not null default 'pix',
  add column if not exists cartao_id            uuid references public.cartoes (id) on delete restrict,
  add column if not exists parcelas_total       smallint,
  add column if not exists parcela_inicial      smallint not null default 1,
  add column if not exists primeira_competencia date,
  add column if not exists data_compra          date,
  add column if not exists observacao           text,
  add column if not exists dono_id              uuid references auth.users (id) on delete set null;

alter table public.contas alter column dia_vencimento drop not null;

alter table public.contas drop constraint if exists contas_tipo_ck;
alter table public.contas add constraint contas_tipo_ck check (tipo in ('fixa', 'parcelada'));
alter table public.contas drop constraint if exists contas_forma_ck;
alter table public.contas add constraint contas_forma_ck check (forma_pagamento in ('pix', 'boleto', 'cartao'));
alter table public.contas drop constraint if exists contas_cartao_ck;
alter table public.contas add constraint contas_cartao_ck check ((forma_pagamento = 'cartao') = (cartao_id is not null));
alter table public.contas drop constraint if exists contas_vencimento_ck;
alter table public.contas add constraint contas_vencimento_ck check (forma_pagamento = 'cartao' or dia_vencimento is not null);
alter table public.contas drop constraint if exists contas_parcelas_ck;
alter table public.contas add constraint contas_parcelas_ck check (
  (tipo = 'fixa' and parcelas_total is null)
  or (tipo = 'parcelada' and parcelas_total between 2 and 120 and parcela_inicial between 1 and parcelas_total));
alter table public.contas drop constraint if exists contas_obs_ck;
alter table public.contas add constraint contas_obs_ck check (observacao is null or length(observacao) <= 120);

-- ---------------------------------------------------------------------
-- Contas do mês
-- ---------------------------------------------------------------------
alter table public.contas_mes
  add column if not exists tipo            text not null default 'fixa',
  add column if not exists forma_pagamento text not null default 'pix',
  add column if not exists cartao_id       uuid references public.cartoes (id) on delete restrict,
  add column if not exists parcela_num     smallint,
  add column if not exists parcelas_total  smallint,
  add column if not exists data_compra     date,
  add column if not exists dono_id         uuid references auth.users (id) on delete set null;

update public.contas_mes set tipo = 'avulsa' where conta_id is null and tipo = 'fixa';

alter table public.contas_mes drop constraint if exists contas_mes_tipo_ck;
alter table public.contas_mes add constraint contas_mes_tipo_ck check (tipo in ('fixa', 'parcelada', 'avulsa'));
alter table public.contas_mes drop constraint if exists contas_mes_forma_ck;
alter table public.contas_mes add constraint contas_mes_forma_ck check (forma_pagamento in ('pix', 'boleto', 'cartao'));
alter table public.contas_mes drop constraint if exists contas_mes_cartao_ck;
alter table public.contas_mes add constraint contas_mes_cartao_ck check ((forma_pagamento = 'cartao') = (cartao_id is not null));
create index if not exists contas_mes_cartao_idx on public.contas_mes (cartao_id, competencia);

-- ---------------------------------------------------------------------
-- Gastos do dia a dia
-- ---------------------------------------------------------------------
alter table public.gastos
  add column if not exists forma_pagamento    text not null default 'pix',
  add column if not exists cartao_id          uuid references public.cartoes (id) on delete restrict,
  add column if not exists fatura_competencia date,
  add column if not exists para_quem          uuid references auth.users (id) on delete set null;

alter table public.gastos drop constraint if exists gastos_forma_ck;
alter table public.gastos add constraint gastos_forma_ck check (forma_pagamento in ('pix', 'boleto', 'cartao'));
alter table public.gastos drop constraint if exists gastos_cartao_ck;
alter table public.gastos add constraint gastos_cartao_ck check ((forma_pagamento = 'cartao') = (cartao_id is not null));
create index if not exists gastos_cartao_idx on public.gastos (cartao_id, fatura_competencia);

-- ---------------------------------------------------------------------
-- Triggers de consistência
-- ---------------------------------------------------------------------

-- Cartão precisa ser da mesma família; dono/para quem precisa ser membro
create or replace function public.validar_relacoes()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  j jsonb := to_jsonb(new);
  pessoa uuid := coalesce(j ->> 'dono_id', j ->> 'para_quem')::uuid;
begin
  if new.cartao_id is not null and not exists (
    select 1 from public.cartoes where id = new.cartao_id and familia_id = new.familia_id
  ) then
    raise exception 'Cartão não pertence a esta família.';
  end if;
  if pessoa is not null and not exists (
    select 1 from public.membros where familia_id = new.familia_id and user_id = pessoa
  ) then
    raise exception 'A pessoa escolhida não é membro da família.';
  end if;
  return new;
end $$;

drop trigger if exists contas_validar on public.contas;
create trigger contas_validar before insert or update on public.contas
  for each row execute function public.validar_relacoes();
drop trigger if exists contas_mes_validar on public.contas_mes;
create trigger contas_mes_validar before insert or update on public.contas_mes
  for each row execute function public.validar_relacoes();
drop trigger if exists gastos_validar on public.gastos;
create trigger gastos_validar before insert or update on public.gastos
  for each row execute function public.validar_relacoes();

-- Contas: calcula a competência da 1ª parcela
create or replace function public.preparar_conta()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  k public.cartoes;
begin
  if new.forma_pagamento <> 'cartao' then
    new.cartao_id := null;
    new.data_compra := null;
  end if;
  if new.tipo = 'fixa' then
    new.parcelas_total := null;
    new.parcela_inicial := 1;
    new.primeira_competencia := null;
    return new;
  end if;

  if new.forma_pagamento = 'cartao' then
    select * into k from public.cartoes where id = new.cartao_id;
    if tg_op = 'INSERT' or new.primeira_competencia is null
       or new.data_compra is distinct from old.data_compra
       or new.cartao_id is distinct from old.cartao_id then
      new.primeira_competencia := public.competencia_fatura(k.dia_fechamento, k.dia_vencimento, coalesce(new.data_compra, current_date));
    end if;
  elsif new.primeira_competencia is null then
    new.primeira_competencia := (date_trunc('month', current_date)
      + case when new.dia_vencimento >= extract(day from current_date) then interval '0' else interval '1 month' end)::date;
  end if;
  return new;
end $$;

drop trigger if exists contas_preparar on public.contas;
create trigger contas_preparar before insert or update on public.contas
  for each row execute function public.preparar_conta();

-- Conta avulsa no cartão (compra à vista): cai na fatura certa
create or replace function public.preparar_conta_mes()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  k public.cartoes;
begin
  if new.forma_pagamento <> 'cartao' then
    new.cartao_id := null;
  end if;
  if new.conta_id is null then
    new.tipo := 'avulsa';
    if new.cartao_id is not null then
      select * into k from public.cartoes where id = new.cartao_id;
      new.data_compra := coalesce(new.data_compra, current_date);
      new.competencia := public.competencia_fatura(k.dia_fechamento, k.dia_vencimento, new.data_compra);
      new.vencimento := public.dia_no_mes(new.competencia, k.dia_vencimento);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists contas_mes_preparar on public.contas_mes;
create trigger contas_mes_preparar before insert on public.contas_mes
  for each row execute function public.preparar_conta_mes();

-- Gasto no cartão: em qual fatura entra
create or replace function public.preparar_gasto()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  k public.cartoes;
begin
  if new.forma_pagamento <> 'cartao' then
    new.cartao_id := null;
    new.fatura_competencia := null;
  else
    select * into k from public.cartoes where id = new.cartao_id;
    new.fatura_competencia := public.competencia_fatura(k.dia_fechamento, k.dia_vencimento, new.data);
  end if;
  return new;
end $$;

drop trigger if exists gastos_preparar on public.gastos;
create trigger gastos_preparar before insert or update on public.gastos
  for each row execute function public.preparar_gasto();

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------

-- Gera as contas do mês: fixas ativas + a parcela do mês das parceladas
create or replace function public.gerar_contas_mes(fid uuid, p_competencia date)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  comp date := date_trunc('month', p_competencia)::date;
  qtd int;
begin
  if not public.eh_membro(fid) then
    raise exception 'Sem acesso a esta família.';
  end if;

  insert into public.contas_mes (familia_id, conta_id, nome, categoria, competencia, vencimento, valor,
                                 tipo, forma_pagamento, cartao_id, parcela_num, parcelas_total, dono_id, observacao)
  select c.familia_id, c.id, c.nome, c.categoria, comp,
         public.dia_no_mes(comp, coalesce(k.dia_vencimento, c.dia_vencimento)),
         c.valor_previsto, c.tipo, c.forma_pagamento, c.cartao_id,
         case when c.tipo = 'parcelada' then c.parcela_inicial + public.meses_entre(c.primeira_competencia, comp) end,
         c.parcelas_total, c.dono_id, c.observacao
  from public.contas c
  left join public.cartoes k on k.id = c.cartao_id
  where c.familia_id = fid
    and c.ativa
    and (
      (c.tipo = 'fixa' and date_trunc('month', c.criado_em)::date <= comp)
      or (c.tipo = 'parcelada'
          and comp >= c.primeira_competencia
          and c.parcela_inicial + public.meses_entre(c.primeira_competencia, comp) <= c.parcelas_total)
    )
  on conflict (conta_id, competencia) do nothing;

  get diagnostics qtd = row_count;
  return qtd;
end $$;

-- Paga (ou desfaz) a fatura de um cartão num mês
create or replace function public.pagar_fatura(p_cartao uuid, p_competencia date, p_pagar boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare
  fid uuid;
  comp date := date_trunc('month', p_competencia)::date;
begin
  select familia_id into fid from public.cartoes where id = p_cartao;
  if fid is null or not public.pode_editar(fid) then
    raise exception 'Você não tem permissão para fazer isso.';
  end if;

  insert into public.faturas (cartao_id, competencia, familia_id, status, pago_em, pago_por)
  values (p_cartao, comp, fid,
          case when p_pagar then 'paga' else 'pendente' end,
          case when p_pagar then now() end,
          case when p_pagar then auth.uid() end)
  on conflict (cartao_id, competencia) do update
    set status = excluded.status, pago_em = excluded.pago_em, pago_por = excluded.pago_por;

  update public.contas_mes
     set status = case when p_pagar then 'paga' else 'pendente' end
   where cartao_id = p_cartao and competencia = comp;
end $$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.cartoes enable row level security;
alter table public.faturas enable row level security;

drop policy if exists cartoes_select on public.cartoes;
create policy cartoes_select on public.cartoes for select to authenticated
  using (public.eh_membro(familia_id));
drop policy if exists cartoes_insert on public.cartoes;
create policy cartoes_insert on public.cartoes for insert to authenticated
  with check (public.pode_editar(familia_id));
drop policy if exists cartoes_update on public.cartoes;
create policy cartoes_update on public.cartoes for update to authenticated
  using (public.pode_editar(familia_id)) with check (public.pode_editar(familia_id));
drop policy if exists cartoes_delete on public.cartoes;
create policy cartoes_delete on public.cartoes for delete to authenticated
  using (public.pode_editar(familia_id));

drop policy if exists faturas_select on public.faturas;
create policy faturas_select on public.faturas for select to authenticated
  using (public.eh_membro(familia_id));

revoke execute on function public.pagar_fatura(uuid, date, boolean) from public, anon;
grant  execute on function public.pagar_fatura(uuid, date, boolean) to authenticated;
