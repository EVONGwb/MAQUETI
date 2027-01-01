begin;
grant usage on schema storage to authenticated;
grant select,delete on storage.objects to authenticated;
alter table storage.objects enable row level security;
do $$
declare
  path1 text:=gen_random_uuid()::text||'/campaigns/'||gen_random_uuid()::text||'.jpg';
  url text:='https://jmarhqzsvidibhrvcomm.supabase.co/storage/v1/object/public/store-media/'||path1;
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

  insert into storage.objects(bucket_id,name) values('store-media',path1);
  perform set_config('request.jwt.claim.sub',a::text,true);
  set local role authenticated;
  insert into public.ad_campaigns(name,creative) values
    ('one',jsonb_build_object('imageUrl',url)),('two',jsonb_build_object('imageUrl',url)),
    ('external',jsonb_build_object('imageUrl','https://example.invalid/'||path1));
  delete from public.ad_campaigns where name='one';
  if exists(select from public.pending_campaign_images()) then raise exception 'shared'; end if;
  delete from public.ad_campaigns where name='two';
  if not exists(select from public.pending_campaign_images() where path=path1) then raise exception 'not queued'; end if;
  delete from public.ad_campaigns where name='external';
  perform set_config('request.jwt.claim.sub',b::text,true);
  if exists(select from storage.objects where name=path1) then raise exception 'non admin'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  delete from storage.objects where name=path1;
  if not found then raise exception 'storage denied'; end if;
  perform * from public.pending_campaign_images();
  if exists(select from public.campaign_image_cleanup) then raise exception 'cleanup'; end if;
end $$;
rollback;
