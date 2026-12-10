begin;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
do $$ begin
 if not exists(select 1 from vault.secrets where name='northbridge_notification_worker') then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'northbridge_notification_worker','Authentication for the Northbridge notification worker');
 end if;
end $$;
create function public.dispatch_support_email_jobs() returns void language plpgsql security definer set search_path='' as $$
declare worker_secret text;
begin
 if not exists(select 1 from public.support_settings where notifications_enabled) then return;end if;
 if not exists(select 1 from public.support_email_jobs where status in ('pending','sending') and available_at<=now()) then return;end if;
 select decrypted_secret into worker_secret from vault.decrypted_secrets where name='northbridge_notification_worker';
 perform net.http_post(url:='https://qecfnoagpylveztniqal.supabase.co/functions/v1/support-notifications',headers:=jsonb_build_object('Content-Type','application/json','x-worker-secret',worker_secret),body:='{}'::jsonb,timeout_milliseconds:=10000);
end;$$;
revoke all on function public.dispatch_support_email_jobs() from public,anon,authenticated;
select cron.schedule('northbridge-email-alerts','* * * * *','select public.dispatch_support_email_jobs()');
commit;
