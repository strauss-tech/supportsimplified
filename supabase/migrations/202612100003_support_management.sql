begin;
create table public.support_settings (
 id boolean primary key default true check(id),
 auto_reply_enabled boolean not null default true,
 auto_reply_text text not null default 'Thanks for contacting Northbridge. We have received your message and a member of our team will reply here shortly.' check(length(trim(auto_reply_text)) between 1 and 2000),
 notifications_enabled boolean not null default false,
 notification_email text not null default '' check(notification_email='' or notification_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
 admin_url text not null default '' check(admin_url='' or admin_url ~ '^https://[^[:space:]]+$'),
 check(not notifications_enabled or notification_email<>'')
);
insert into public.support_settings default values;
alter table public.support_settings enable row level security;
revoke all on public.support_settings from anon,authenticated;
grant select,update on public.support_settings to authenticated;
create policy settings_staff on public.support_settings for all to authenticated using(public.is_support_staff()) with check(public.is_support_staff());

create table public.support_managed_users (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email text not null,
 display_name text not null default '',
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
alter table public.support_managed_users enable row level security;
revoke all on public.support_managed_users from anon,authenticated;
grant select on public.support_managed_users to authenticated;
create policy managed_users_staff on public.support_managed_users for select to authenticated using(public.is_support_staff());

alter table public.support_conversations add column auto_replied boolean not null default false;
alter table public.support_conversations add column last_notification_at timestamptz;
alter table public.support_messages alter column sender_id drop not null;
alter table public.support_messages drop constraint support_messages_role_check;
alter table public.support_messages add constraint support_messages_role_check check(role in ('customer','team','automation'));
alter table public.support_messages add constraint support_messages_sender_required check((role='automation' and sender_id is null) or (role<>'automation' and sender_id is not null));

create table public.support_email_jobs (
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references public.support_conversations(id) on delete cascade,
 message_id uuid not null unique references public.support_messages(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','sending','sent','failed','cancelled')),
 attempts integer not null default 0,
 available_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 last_error text,
 sent_at timestamptz
);
alter table public.support_email_jobs enable row level security;
revoke all on public.support_email_jobs from anon,authenticated;
grant select on public.support_email_jobs to authenticated;
create policy email_jobs_staff on public.support_email_jobs for select to authenticated using(public.is_support_staff());
create index support_email_jobs_queue on public.support_email_jobs(status,available_at);

create or replace function public.prepare_support_message() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if pg_trigger_depth()>1 and new.role='automation' then new.sender_id:=null;
 else new.sender_id:=auth.uid();new.role:=case when public.is_support_staff() then 'team' else 'customer' end;
 end if;
 new.created_at:=now();return new;
end;$$;

create or replace function public.reopen_support_conversation() returns trigger language plpgsql security definer set search_path='' as $$
declare c public.support_conversations; s public.support_settings;
begin
 if new.role='automation' then return new;end if;
 select * into c from public.support_conversations where id=new.conversation_id for update;
 update public.support_conversations set status='open' where id=c.id;
 if new.role<>'customer' then return new;end if;
 select * into s from public.support_settings where id=true;
 if s.auto_reply_enabled and (not c.auto_replied or c.status='resolved') then
  update public.support_conversations set auto_replied=true where id=c.id;
  insert into public.support_messages(conversation_id,role,body) values(c.id,'automation',s.auto_reply_text);
 end if;
 if s.notifications_enabled and (c.last_notification_at is null or c.last_notification_at<now()-interval '5 minutes') then
  insert into public.support_email_jobs(conversation_id,message_id) values(c.id,new.id);
  update public.support_conversations set last_notification_at=now() where id=c.id;
 end if;
 return new;
end;$$;

create function public.claim_support_email_jobs() returns setof public.support_email_jobs language sql security definer set search_path='' as $$
 update public.support_email_jobs set status='failed',last_error='Delivery attempts exhausted.' where status='sending' and attempts>=5 and available_at<=now();
 update public.support_email_jobs set status='sending',attempts=attempts+1,available_at=now()+interval '5 minutes'
 where id in(select id from public.support_email_jobs where status in ('pending','sending') and available_at<=now() and attempts<5 order by created_at for update skip locked limit 10)
 returning *;
$$;
revoke all on function public.claim_support_email_jobs() from public,anon,authenticated;
grant execute on function public.claim_support_email_jobs() to service_role;
commit;
