-- Usos grátis limitados por dia (prévia da pontuação, carta de apresentação) e números do painel de admin.
create table public.usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);
create index usage_events_user_kind_day on public.usage_events (user_id, kind, created_at desc);
alter table public.usage_events enable row level security;

create function public.register_usage(p_user uuid, p_kind text, p_daily_limit integer) returns integer
language plpgsql security definer set search_path = public as $$
declare used integer;
begin
  if exists (select 1 from public.credits where user_id = p_user and unlimited) then return -1; end if;
  select count(*) into used from public.usage_events where user_id = p_user and kind = p_kind and created_at > now() - interval '1 day';
  if used >= p_daily_limit then raise exception 'usage_limit'; end if;
  insert into public.usage_events (user_id, kind) values (p_user, p_kind);
  return p_daily_limit - used - 1;
end $$;

-- Painel de admin: tudo agregado no banco, só a função do servidor (service_role) chama.
create function public.admin_stats(p_days integer) returns jsonb
language sql security definer set search_path = public as $$
  with since as (select now() - make_interval(days => p_days) as t),
  ad as (select * from public.adaptations, since where created_at > since.t),
  sales as (
    select l.* from public.credit_ledger l, since where l.reason = 'purchase' and l.created_at > since.t
  )
  select jsonb_build_object(
    'days', p_days,
    'users', jsonb_build_object(
      'total', (select count(*) from public.credits),
      'new', (select count(*) from public.credit_ledger l, since where l.reason = 'signup_bonus' and l.created_at > since.t)),
    'sales', jsonb_build_object(
      'count', (select count(*) from sales),
      'credits', (select coalesce(sum(delta), 0) from sales),
      -- quantidade de vendas por tamanho de pacote (créditos); o servidor converte em R$ pela tabela de pacotes
      'byCredits', coalesce((select jsonb_object_agg(delta, n) from (select delta, count(*) n from sales group by delta) g), '{}'::jsonb)),
    'adaptations', jsonb_build_object(
      'ok', (select count(*) from ad where status = 'ok'),
      'failed', (select count(*) from ad where status = 'failed'),
      'inputTokens', (select coalesce(sum(input_tokens), 0) from ad),
      'outputTokens', (select coalesce(sum(output_tokens), 0) from ad)),
    'perDay', coalesce((
      select jsonb_agg(d order by d->>'day') from (
        select jsonb_build_object('day', to_char(day, 'YYYY-MM-DD'),
          'ok', (select count(*) from ad where status = 'ok' and created_at::date = day),
          'failed', (select count(*) from ad where status = 'failed' and created_at::date = day),
          'sales', (select count(*) from sales where created_at::date = day)) as d
        from generate_series((now() - make_interval(days => p_days - 1))::date, now()::date, interval '1 day') as day
      ) x), '[]'::jsonb),
    'recentErrors', coalesce((
      select jsonb_agg(jsonb_build_object('at', created_at, 'jobUrl', job_url) order by created_at desc)
      from (select created_at, job_url from ad where status = 'failed' order by created_at desc limit 20) e), '[]'::jsonb)
  );
$$;

revoke execute on function public.register_usage(uuid, text, integer), public.admin_stats(integer) from public, anon, authenticated;
grant execute on function public.register_usage(uuid, text, integer), public.admin_stats(integer) to service_role;
grant select, insert on public.usage_events to service_role;
