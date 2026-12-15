-- Contas admin: uso ilimitado (não debita crédito nem tem limite diário de importação).
-- Marcar uma conta como admin só é possível pelo SQL Editor do Supabase (veja server/README.md);
-- a API pública não escreve nesta coluna (RLS só permite leitura do próprio saldo).

alter table public.credits add column unlimited boolean not null default false;

-- Devolve -1 para contas ilimitadas (o servidor traduz isso para "ilimitado").
create or replace function public.consume_credit(p_user uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare remaining integer;
begin
  if exists (select 1 from public.credits where user_id = p_user and unlimited) then
    insert into public.credit_ledger (user_id, delta, reason) values (p_user, 0, 'adaptation');
    return -1;
  end if;
  update public.credits set balance = balance - 1, updated_at = now()
    where user_id = p_user and balance > 0
    returning balance into remaining;
  if remaining is null then raise exception 'no_credits'; end if;
  insert into public.credit_ledger (user_id, delta, reason) values (p_user, -1, 'adaptation');
  return remaining;
end $$;

create or replace function public.refund_credit(p_user uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare remaining integer;
begin
  if exists (select 1 from public.credits where user_id = p_user and unlimited) then return -1; end if;
  update public.credits set balance = balance + 1, updated_at = now() where user_id = p_user returning balance into remaining;
  insert into public.credit_ledger (user_id, delta, reason) values (p_user, 1, 'refund');
  return remaining;
end $$;

create or replace function public.register_cv_import(p_user uuid, p_daily_limit integer) returns integer
language plpgsql security definer set search_path = public as $$
declare used integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  if exists (select 1 from public.credits where user_id = p_user and unlimited) then
    insert into public.cv_imports (user_id) values (p_user);
    return -1;
  end if;
  select count(*) into used from public.cv_imports where user_id = p_user and created_at > now() - interval '1 day';
  if used >= p_daily_limit then raise exception 'import_limit'; end if;
  insert into public.cv_imports (user_id) values (p_user);
  return p_daily_limit - used - 1;
end $$;

-- Liga ou desliga o modo admin pelo e-mail da conta Google. Uso (SQL Editor):
--   select public.set_admin('seu-email@gmail.com', true);
create function public.set_admin(p_email text, p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(p_email);
  if uid is null then raise exception 'usuário não encontrado: faça login na extensão uma vez antes'; end if;
  update public.credits set unlimited = p_on, updated_at = now() where user_id = uid;
  return p_on;
end $$;

revoke execute on function public.consume_credit(uuid), public.refund_credit(uuid),
  public.register_cv_import(uuid, integer), public.set_admin(text, boolean) from public, anon, authenticated;
