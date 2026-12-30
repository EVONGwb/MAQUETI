create policy ads_admin_read on public.ad_campaigns
  for select to authenticated using ((select public.is_platform_admin()));

-- Keep only metadata. Audit events commit or roll back with the original write.
create function public.record_admin_change() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor bigint;
  target text;
begin
  if not public.is_platform_admin() then return null; end if;
  actor := public.current_profile_id();
  if tg_op = 'UPDATE' then
    if (to_jsonb(old) - 'updated_at') = (to_jsonb(new) - 'updated_at') then return null; end if;
    if tg_table_name = 'conversations' then
      if old.status is not distinct from new.status then return null; end if;
    end if;
  end if;
  if tg_table_name = 'global_settings' then
    target := case when tg_op='DELETE' then old.key else new.key end;
  else
    target := case when tg_op='DELETE' then old.id else new.id end;
  end if;
  insert into public.audit_logs(actor_user_id,actor_is_admin,action,entity_type,entity_id)
    values(actor,true,case tg_op when 'INSERT' then 'Creación' when 'UPDATE' then 'Edición' else 'Eliminación' end,
      tg_argv[0],target);
  return null;
end $$;
revoke all on function public.record_admin_change() from public, anon, authenticated;

create trigger audit_profiles after update on public.profiles
  for each row execute function public.record_admin_change('Usuarios');
create trigger audit_products after insert or update or delete on public.products
  for each row execute function public.record_admin_change('Productos');
create trigger audit_stores after insert or update or delete on public.stores
  for each row execute function public.record_admin_change('Tiendas');
create trigger audit_conversations after update of status on public.conversations
  for each row execute function public.record_admin_change('Chats');
create trigger audit_campaigns after insert or update or delete on public.ad_campaigns
  for each row execute function public.record_admin_change('Publicidad');
create trigger audit_promotions after insert or update or delete on public.product_promotions
  for each row execute function public.record_admin_change('Promociones');
create trigger audit_settings after insert or update or delete on public.global_settings
  for each row execute function public.record_admin_change('Configuración');
