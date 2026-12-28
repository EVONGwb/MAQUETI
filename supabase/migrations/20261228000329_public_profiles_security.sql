drop view public.public_profiles;

create table public.public_profiles (
  id bigint primary key references public.profiles (id) on delete cascade,
  name text not null,
  avatar_url text,
  banner_url text,
  theme_color text,
  status text not null default 'active'
);
alter table public.public_profiles enable row level security;
create policy public_profiles_read_active on public.public_profiles
  for select to anon, authenticated using (status = 'active');
grant select on public.public_profiles to anon, authenticated;

create or replace function public.sync_public_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.public_profiles (id, name, avatar_url, banner_url, theme_color, status)
  values (new.id, new.name, new.avatar_url, new.banner_url, new.theme_color, new.status)
  on conflict (id) do update
    set name = excluded.name,
        avatar_url = excluded.avatar_url,
        banner_url = excluded.banner_url,
        theme_color = excluded.theme_color,
        status = excluded.status;
  return new;
end;
$$;
revoke all on function public.sync_public_profile() from public, anon, authenticated;
create trigger sync_public_profile
  after insert or update on public.profiles
  for each row execute function public.sync_public_profile();

insert into public.public_profiles (id, name, avatar_url, banner_url, theme_color, status)
select id, name, avatar_url, banner_url, theme_color, status
from public.profiles
on conflict (id) do update
  set name = excluded.name,
      avatar_url = excluded.avatar_url,
      banner_url = excluded.banner_url,
      theme_color = excluded.theme_color,
      status = excluded.status;
