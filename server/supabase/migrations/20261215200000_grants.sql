-- Projetos novos do Supabase não dão mais acesso automático às tabelas novas (nem para a service_role).
-- Só o servidor (Edge Function, com a service_role) lê e escreve; anon/authenticated continuam sem acesso.
grant usage on schema public to service_role;
grant select, insert, update on public.credits, public.credit_ledger, public.adaptations, public.cv_imports to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function public.consume_credit(uuid), public.refund_credit(uuid),
  public.add_purchase_credits(uuid, integer, text), public.register_cv_import(uuid, integer) to service_role;
