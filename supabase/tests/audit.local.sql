begin;
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  admin_id bigint; owner_id bigint; item bigint; campaign bigint;
begin
  if current_setting('maqueti.test_storage',true) is distinct from 'mock' then raise exception 'mock only'; end if;
  insert into public.profiles(name,email,is_admin) values('Admin',a::text||'@example.invalid',true) returning id into admin_id;
  insert into auth.users(id,email,email_confirmed_at)
    values(a,a::text||'@example.invalid',now()),(b,b::text||'@example.invalid',now());
  select id into strict owner_id from public.profiles where auth_user_id=b;
  perform set_config('request.jwt.claim.sub',b::text,true);
  set local role authenticated;
  insert into public.products(user_id,title,price) values(owner_id,'test',1) returning id into item;
  perform set_config('request.jwt.claim.sub',a::text,true);
  update public.products set price=2 where id=item;
  if not exists(select from public.products where id=item and price=2) then raise exception 'edit'; end if;
  update public.products set price=2 where id=item;
  delete from public.products where id=item;
  if not found or exists(select from public.products where id=item) then raise exception 'delete'; end if;
  insert into public.ad_campaigns(name) values('test') returning id into campaign;
  perform set_config('request.jwt.claim.sub',b::text,true);
  if exists(select from public.ad_campaigns where id=campaign) then raise exception 'draft visible'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  update public.ad_campaigns set name='edited' where id=campaign;
  delete from public.ad_campaigns where id=campaign;
  insert into public.global_settings(key,value) values('test','{}');
  update public.global_settings set value='{"test":true}' where key='test';
  begin
    delete from public.global_settings where key='test';
    raise exception 'undo';
  exception when raise_exception then
    if sqlerrm <> 'undo' then raise; end if;
  end;
  if (select count(*) from public.audit_logs)<>7 or
     (select count(*) from public.audit_logs where action='Eliminación')<>2 or
     (select count(*) from public.audit_logs where action='Edición')<>3 or
     exists(select from public.audit_logs where actor_user_id<>admin_id or before_data is not null or after_data is not null or actor_email is not null)
    then raise exception 'audit mismatch'; end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  if exists(select from public.audit_logs) then raise exception 'audit visible'; end if;
  begin
    delete from public.audit_logs;
    raise exception 'audit writable';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
