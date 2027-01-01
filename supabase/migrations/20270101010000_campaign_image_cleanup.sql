-- Keep only object IDs. Never delete storage metadata directly.
create table public.campaign_image_cleanup (
  object_id uuid primary key,
  queued_at timestamptz not null default now()
);
alter table public.campaign_image_cleanup enable row level security;
revoke all on public.campaign_image_cleanup from public, anon, authenticated;
grant select on public.campaign_image_cleanup to authenticated;
create policy cleanup_admin_read on public.campaign_image_cleanup
  for select to authenticated using ((select public.is_platform_admin()));

create function private.queue_campaign_image() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  prefix constant text := 'https://jmarhqzsvidibhrvcomm.supabase.co/storage/v1/object/public/store-media/';
  url text := old.creative->>'imageUrl';
  path text := substr(url,length(prefix)+1);
begin
  if starts_with(url,prefix) and path ~ '^[0-9a-f-]{36}/campaigns/[0-9a-f-]{36}\.jpg$' then
    insert into public.campaign_image_cleanup(object_id)
      select id from storage.objects where bucket_id='store-media' and name=path
        and not exists(select from public.ad_campaigns where starts_with(creative->>'imageUrl',url))
      on conflict do nothing;
  end if;
  return old;
end $$;
revoke all on function private.queue_campaign_image() from public,anon,authenticated;
create trigger queue_campaign_image after delete on public.ad_campaigns
  for each row execute function private.queue_campaign_image();

create policy campaign_cleanup_read on storage.objects for select to authenticated
  using (bucket_id='store-media' and (select public.is_platform_admin())
    and id in (select object_id from public.campaign_image_cleanup));
create policy campaign_cleanup_delete on storage.objects for delete to authenticated
  using (bucket_id='store-media' and (select public.is_platform_admin())
    and id in (select object_id from public.campaign_image_cleanup));

-- Recheck references even when the uploader has an independent owner policy.
create policy campaign_keep_shared on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'store-media' or name not like '%/campaigns/%'
    or not exists(select from public.ad_campaigns a where starts_with(a.creative->>'imageUrl','https://jmarhqzsvidibhrvcomm.supabase.co/storage/v1/object/public/store-media/'||storage.objects.name)));

create function public.pending_campaign_images() returns table(path text)
language plpgsql security definer set search_path='' as $$
begin
  if public.is_platform_admin() is not true then raise exception 'Acceso denegado'; end if;
  delete from public.campaign_image_cleanup q where not exists(
    select from storage.objects o where o.id=q.object_id and o.bucket_id='store-media'
      and not exists(select from public.ad_campaigns a where starts_with(a.creative->>'imageUrl','https://jmarhqzsvidibhrvcomm.supabase.co/storage/v1/object/public/store-media/'||o.name))
  );
  return query select o.name from public.campaign_image_cleanup q join storage.objects o on o.id=q.object_id
    where o.bucket_id='store-media' and o.name ~ '^[0-9a-f-]{36}/campaigns/[0-9a-f-]{36}\.jpg$'
    order by q.queued_at limit 50;
end $$;
revoke all on function public.pending_campaign_images() from public,anon;
grant execute on function public.pending_campaign_images() to authenticated;
