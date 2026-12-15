-- Histórico de CVs adaptados: guarda a vaga (resumo) e o resultado de cada adaptação bem-sucedida.
-- "hidden" permite o usuário remover da lista sem perder o registro de uso/custo.
alter table public.adaptations add column job jsonb;
alter table public.adaptations add column result jsonb;
alter table public.adaptations add column hidden boolean not null default false;
create index adaptations_user_created on public.adaptations (user_id, created_at desc);
grant select, insert, update on public.adaptations to service_role;
