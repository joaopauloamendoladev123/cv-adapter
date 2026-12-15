-- CV mestre de cada usuário, para não precisar importar de novo (e gastar IA) ao reinstalar ou trocar de navegador.
create table public.cv_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cv jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.cv_profiles enable row level security;
create policy "ler meu cv" on public.cv_profiles for select using (auth.uid() = user_id);
grant select, insert, update, delete on public.cv_profiles to service_role;
