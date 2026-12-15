-- Créditos de adaptação por usuário. 3 grátis no cadastro; compras somam créditos.
-- Só funções SECURITY DEFINER (chamadas pelo servidor com a service role) mudam saldo.

create table public.credits (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table public.credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null,
  reason text not null check (reason in ('signup_bonus', 'adaptation', 'refund', 'purchase')),
  ref text,                       -- id do pagamento ou da adaptação
  created_at timestamptz not null default now()
);
-- Um pagamento credita uma única vez, mesmo se o webhook chegar repetido.
create unique index credit_ledger_purchase_once on public.credit_ledger (ref) where reason = 'purchase';

create table public.adaptations (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  job_url text,
  model text not null,
  input_tokens integer,
  output_tokens integer,
  status text not null check (status in ('ok', 'failed')),
  created_at timestamptz not null default now()
);

alter table public.credits enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.adaptations enable row level security;
-- O usuário só lê os próprios dados; ninguém escreve pela API pública.
create policy "ler meu saldo" on public.credits for select using (auth.uid() = user_id);
create policy "ler meu extrato" on public.credit_ledger for select using (auth.uid() = user_id);
create policy "ler minhas adaptacoes" on public.adaptations for select using (auth.uid() = user_id);

-- Bônus de cadastro: 3 adaptações grátis por conta.
create function public.grant_signup_bonus() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.credits (user_id, balance) values (new.id, 3);
  insert into public.credit_ledger (user_id, delta, reason) values (new.id, 3, 'signup_bonus');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.grant_signup_bonus();

-- Debita 1 crédito de forma atômica. Sem saldo: erro 'no_credits'. Devolve o saldo restante.
create function public.consume_credit(p_user uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare remaining integer;
begin
  update public.credits set balance = balance - 1, updated_at = now()
    where user_id = p_user and balance > 0
    returning balance into remaining;
  if remaining is null then raise exception 'no_credits'; end if;
  insert into public.credit_ledger (user_id, delta, reason) values (p_user, -1, 'adaptation');
  return remaining;
end $$;

-- Devolve o crédito quando a adaptação falha do nosso lado.
create function public.refund_credit(p_user uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare remaining integer;
begin
  update public.credits set balance = balance + 1, updated_at = now() where user_id = p_user returning balance into remaining;
  insert into public.credit_ledger (user_id, delta, reason) values (p_user, 1, 'refund');
  return remaining;
end $$;

-- Credita uma compra aprovada. Idempotente pelo id do pagamento.
create function public.add_purchase_credits(p_user uuid, p_credits integer, p_payment_id text) returns integer
language plpgsql security definer set search_path = public as $$
declare remaining integer;
begin
  insert into public.credit_ledger (user_id, delta, reason, ref) values (p_user, p_credits, 'purchase', p_payment_id);
  update public.credits set balance = balance + p_credits, updated_at = now() where user_id = p_user returning balance into remaining;
  return remaining;
exception when unique_violation then
  select balance into remaining from public.credits where user_id = p_user;
  return remaining;
end $$;

-- Só o servidor (service role) chama as funções que mexem no saldo.
revoke execute on function public.consume_credit(uuid), public.refund_credit(uuid), public.add_purchase_credits(uuid, integer, text) from public, anon, authenticated;

-- Importações de CV (PDF/DOCX -> JSON) não gastam crédito, mas têm limite diário para conter custo.
create table public.cv_imports (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.cv_imports enable row level security;
create index cv_imports_user_day on public.cv_imports (user_id, created_at);

create function public.register_cv_import(p_user uuid, p_daily_limit integer) returns integer
language plpgsql security definer set search_path = public as $$
declare used integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  select count(*) into used from public.cv_imports where user_id = p_user and created_at > now() - interval '1 day';
  if used >= p_daily_limit then raise exception 'import_limit'; end if;
  insert into public.cv_imports (user_id) values (p_user);
  return p_daily_limit - used - 1;
end $$;
revoke execute on function public.register_cv_import(uuid, integer) from public, anon, authenticated;
