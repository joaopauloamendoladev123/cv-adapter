-- Uso gratuito reduzido de 3 para 1 adaptação por conta nova (decisão de 18/12/2026).
-- Contas já existentes mantêm o saldo que têm.
create or replace function public.grant_signup_bonus() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.credits (user_id, balance) values (new.id, 1);
  insert into public.credit_ledger (user_id, delta, reason) values (new.id, 1, 'signup_bonus');
  return new;
end $$;
