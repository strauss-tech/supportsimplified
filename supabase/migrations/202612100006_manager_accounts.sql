begin;

alter table public.support_staff
 add column role text not null default 'manager' check(role in ('admin','manager'));
update public.support_staff set role='admin';

create function public.is_support_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.support_staff where user_id=auth.uid() and role='admin');
$$;
revoke all on function public.is_support_admin() from public;
grant execute on function public.is_support_admin() to authenticated;

drop policy settings_staff on public.support_settings;
create policy settings_admin on public.support_settings for all to authenticated
 using(public.is_support_admin()) with check(public.is_support_admin());

drop policy managed_users_staff on public.support_managed_users;
create policy managed_users_admin on public.support_managed_users for select to authenticated
 using(public.is_support_admin());
create policy managed_users_chat_identity on public.support_managed_users for select to authenticated
 using(public.is_support_staff() and exists(
  select 1 from public.support_conversations c where c.customer_id=support_managed_users.user_id
 ));

drop policy email_jobs_staff on public.support_email_jobs;
create policy email_jobs_admin on public.support_email_jobs for select to authenticated
 using(public.is_support_admin());

create table public.support_manager_notifications (
 user_id uuid primary key references public.support_staff(user_id) on delete cascade,
 email text not null check(email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
 enabled boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.support_manager_notifications enable row level security;
revoke all on public.support_manager_notifications from anon,authenticated;
grant select,update on public.support_manager_notifications to authenticated;
grant select,insert on public.support_manager_notifications to service_role;
create policy manager_notifications_admin on public.support_manager_notifications for all to authenticated
 using(public.is_support_admin()) with check(public.is_support_admin());

do $$
declare constraint_name text;
begin
 for constraint_name in
  select conname from pg_constraint
  where conrelid='public.support_settings'::regclass
   and contype='c'
   and pg_get_constraintdef(oid) like '%notifications_enabled%'
   and pg_get_constraintdef(oid) like '%notification_email%'
 loop
  execute format('alter table public.support_settings drop constraint %I',constraint_name);
 end loop;
end $$;

commit;
