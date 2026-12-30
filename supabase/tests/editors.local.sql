begin;
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  x bigint; item bigint;
begin
  if current_setting('maqueti.test_storage',true) is distinct from 'mock' then raise exception 'mock only'; end if;
  insert into public.profiles(name,email,store_subscription_status) values('Alba',a::text||'@example.invalid','active');
  insert into auth.users(id,email,email_confirmed_at)
    values(a,a::text||'@example.invalid',now()),(b,b::text||'@example.invalid',now());
  select id into strict x from public.profiles where auth_user_id=a;
  perform set_config('request.jwt.claim.sub',a::text,true);
  set local role authenticated;
  update public.profiles set name='Alba Nguema' where id=x;
  if not found then raise exception 'profile'; end if;
  insert into public.products(user_id,title,price) values(x,'Cesta',12) returning id into item;
  update public.products set price=13,stock=4 where id=item;
  if not found then raise exception 'stock'; end if;
  insert into public.stores(owner_id,slug,name) values(x,'test','Test');
  update public.stores set featured_ids=array[item] where owner_id=x;
  if not exists(select from public.stores where owner_id=x and featured_ids=array[item]) then raise exception 'selection'; end if;
  begin
    update public.stores set featured_ids=array_fill(item,array[9]) where owner_id=x;
    raise exception 'missing limit';
  exception when check_violation then null;
  end;
  perform set_config('request.jwt.claim.sub',b::text,true);
  update public.stores set featured_ids='{}' where owner_id=x;
  if found then raise exception 'foreign store'; end if;
  update public.products set stock=0 where id=item;
  if found then raise exception 'foreign stock'; end if;
end $$;
rollback;
