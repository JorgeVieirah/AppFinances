-- =====================================================================
-- Home Finance Family — 0003: nome do perfil vindo do Google
-- Quem entra com Google traz o nome em full_name/name (não em "nome").
-- Rode DEPOIS da 0002, no SQL Editor do Supabase.
-- =====================================================================

create or replace function public.criar_perfil_novo_usuario()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, nome)
  values (
    new.id,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'nome'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      split_part(new.email, '@', 1)
    ), 60)
  )
  on conflict (id) do nothing;
  return new;
end $$;
