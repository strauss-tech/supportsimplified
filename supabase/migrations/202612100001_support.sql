begin;
create table public.support_staff (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.support_staff enable row level security;
revoke all on public.support_staff from anon, authenticated;

create function public.is_support_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.support_staff where user_id = auth.uid());
$$;
revoke all on function public.is_support_staff() from public;
grant execute on function public.is_support_staff() to authenticated;

create table public.support_conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null unique references auth.users(id) on delete cascade,
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now()
);
create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.support_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id),
  role text not null check(role in ('customer','team')),
  body text not null check(length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index support_messages_conversation_time on public.support_messages(conversation_id,created_at,id);
alter table public.support_conversations enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_conversations, public.support_messages from anon, authenticated;
grant select,insert on public.support_conversations to authenticated;
grant update(status) on public.support_conversations to authenticated;
grant select,insert on public.support_messages to authenticated;
create policy conversations_read on public.support_conversations for select to authenticated using(customer_id=auth.uid() or public.is_support_staff());
create policy conversations_create on public.support_conversations for insert to authenticated with check(customer_id=auth.uid() and status='open');
create policy conversations_update on public.support_conversations for update to authenticated using(public.is_support_staff()) with check(public.is_support_staff());
create policy messages_read on public.support_messages for select to authenticated using(exists(select 1 from public.support_conversations c where c.id=conversation_id and (c.customer_id=auth.uid() or public.is_support_staff())));
create policy messages_send on public.support_messages for insert to authenticated with check(sender_id=auth.uid() and exists(select 1 from public.support_conversations c where c.id=conversation_id and (c.customer_id=auth.uid() or public.is_support_staff())) and role=case when public.is_support_staff() then 'team' else 'customer' end);

create function public.prepare_support_message() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  new.sender_id := auth.uid();
  new.role := case when public.is_support_staff() then 'team' else 'customer' end;
  new.created_at := now();
  return new;
end;
$$;
create trigger prepare_support_message before insert on public.support_messages for each row execute function public.prepare_support_message();
create function public.reopen_support_conversation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.support_conversations set status='open' where id=new.conversation_id;
  return new;
end;
$$;
create trigger reopen_support_conversation after insert on public.support_messages for each row execute function public.reopen_support_conversation();
revoke all on function public.prepare_support_message(),public.reopen_support_conversation() from public;
commit;
