revoke all privileges on table public.audit_logs from public, anon, authenticated;
grant select on table public.audit_logs to authenticated;
alter table public.audit_logs enable row level security;
