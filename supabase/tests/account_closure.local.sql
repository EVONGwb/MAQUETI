-- Only for the disposable PGlite mock schema, never hosted Storage.
begin;
do $$ begin
  if current_setting('maqueti.test_storage',true) is distinct from 'mock' then
    raise exception 'mock_storage_only';
  end if;
end $$;
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  x bigint; y bigint; item bigint; thread bigint;
begin
  insert into auth.users(id,email,email_confirmed_at)
    values(a,a::text||'@example.invalid',now()),(b,b::text||'@example.invalid',now());
  select id into strict x from public.profiles where auth_user_id=a;
  select id into strict y from public.profiles where auth_user_id=b;
  insert into public.products(user_id,title,price) values(x,'test',1) returning id into item;
  insert into public.conversations(product_id,buyer_id,seller_id) values(item,y,x) returning id into thread;
  perform set_config('request.jwt.claim.sub',b::text,true);
  insert into public.messages(conversation_id,sender_id,text) values(thread,y,'test');
  insert into storage.objects(bucket_id,name) values
    ('product-images',a||'/products/1.jpg'),('chat-media',thread||'/'||b||'/2.jpg'),
    ('store-media',b||'/store/3.jpg');
  if (select count(*) from public.closure_files(a)) <> 2 then raise exception 'wrong_scope'; end if;
  if has_function_privilege('authenticated','public.closure_files(uuid)','execute') then raise exception 'exposed'; end if;
  begin
    delete from auth.users where id=a;
    raise exception 'missing_guard';
  exception when raise_exception then
    if sqlerrm <> 'remove_account_files_via_storage_first' then raise; end if;
  end;
  -- Fixture table only: simulate the Storage API in the isolated test database.
  delete from storage.objects where bucket_id in ('product-images','chat-media');
  delete from auth.users where id=a;
  if exists(select from public.profiles where id=x)
     or exists(select from public.public_profiles where id=x)
     or exists(select from public.products where id=item)
     or exists(select from public.messages where conversation_id=thread)
     or exists(select from public.conversations where id=thread)
     or not exists(select from public.profiles where id=y)
     or not exists(select from storage.objects where name=b||'/store/3.jpg')
  then raise exception 'cascade_scope'; end if;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  insert into public.profiles(name,email,is_admin) values('admin','admin-test@example.invalid',true);
  b := gen_random_uuid();
  insert into auth.users(id,email,email_confirmed_at) values(b,'admin-test@example.invalid',now());
  begin
    delete from auth.users where id=b;
    raise exception 'missing_admin_guard';
  exception when raise_exception then
    if sqlerrm <> 'protected_account' then raise; end if;
  end;
end;
$$;
rollback;
