-- Disposable PGlite only. Simulate distinct authenticated users sequentially.
begin;
do $$
declare
  ids uuid[] := '{}';
  profile_ids bigint[] := '{}';
  items bigint[] := '{}';
  chats bigint[] := '{}';
  uid uuid; pid bigint; item bigint; thread bigint; seller int; msg bigint;
begin
  if current_setting('maqueti.test_storage',true) is distinct from 'mock' then raise exception 'mock only'; end if;
  for i in 1..200 loop
    uid := gen_random_uuid();
    insert into auth.users(id,email,email_confirmed_at) values(uid,uid::text||'@example.invalid',now());
    select id into strict pid from public.profiles where auth_user_id=uid;
    ids[i] := uid; profile_ids[i] := pid;
  end loop;
  set local role authenticated;
  for i in 1..200 loop
    perform set_config('request.jwt.claim.sub',ids[i]::text,true);
    update public.profiles set name='Tienda '||i where id=profile_ids[i];
    if not found then raise exception 'profile %',i; end if;
    for j in 1..6 loop
      insert into public.products(user_id,title,price,location,stock)
      values(profile_ids[i],'Producto '||i||'/'||j,j*10,case when i%2=0 then 'Malabo' else 'Bata' end,5)
      returning id into item;
      items[i] := item;
    end loop;
  end loop;
  if (select count(*) from public.products where status='published')<>1200 then raise exception 'catalog'; end if;
  for i in 1..200 loop
    perform set_config('request.jwt.claim.sub',ids[i]::text,true);
    seller := i%200+1;
    update public.products set price=0 where id=items[seller];
    if found then raise exception 'foreign update'; end if;
    delete from public.products where id=items[seller];
    if found then raise exception 'foreign delete'; end if;
    insert into public.conversations(product_id,buyer_id,seller_id)
      values(items[seller],profile_ids[i],profile_ids[seller]) returning id into thread;
    chats[i] := thread;
    insert into public.messages(conversation_id,sender_id,text) values(thread,profile_ids[i],'Disponible?') returning id into msg;
    perform set_config('request.jwt.claim.sub',ids[seller]::text,true);
    update public.messages set read_by=array[profile_ids[seller]] where id=msg;
    if not found then raise exception 'read'; end if;
    insert into public.messages(conversation_id,sender_id,text) values(thread,profile_ids[seller],'Sí');
    if not exists(select from public.conversations where id=thread and last_message='Sí') then raise exception 'preview'; end if;
    perform set_config('request.jwt.claim.sub',ids[seller%200+1]::text,true);
    if exists(select from public.messages where conversation_id=thread) then raise exception 'private chat visible'; end if;
  end loop;
  for i in 1..200 loop
    perform set_config('request.jwt.claim.sub',ids[i]::text,true);
    update public.products set stock=4,price=15 where id=items[i];
    if not exists(select from public.products where id=items[i] and stock=4 and price=15) then raise exception 'stock'; end if;
    delete from public.products where user_id=profile_ids[i] and title='Producto '||i||'/1' returning id into strict item;
  end loop;
  if (select count(*) from public.products)<>1000 then raise exception 'delete'; end if;
end $$;
rollback;
