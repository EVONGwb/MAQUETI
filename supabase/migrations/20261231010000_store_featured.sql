alter table public.stores add column featured_ids bigint[] not null default '{}'
  check (cardinality(featured_ids) <= 8);
