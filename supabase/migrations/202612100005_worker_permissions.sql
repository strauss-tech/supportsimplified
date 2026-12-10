begin;
grant select on public.support_staff,public.support_settings to service_role;
grant select,insert on public.support_managed_users to service_role;
grant select,update on public.support_email_jobs to service_role;
create or replace function public.dispatch_support_email_jobs() returns void language plpgsql security definer set search_path='' as $$
declare worker_secret text;gateway_key text;
begin
 if not exists(select 1 from public.support_settings where notifications_enabled) then return;end if;
 if not exists(select 1 from public.support_email_jobs where status in ('pending','sending') and available_at<=now()) then return;end if;
 select decrypted_secret into worker_secret from vault.decrypted_secrets where name='northbridge_notification_worker';
 select decrypted_secret into gateway_key from vault.decrypted_secrets where name='northbridge_gateway_key';
 if gateway_key is null then return;end if;
 perform net.http_post(url:='https://qecfnoagpylveztniqal.supabase.co/functions/v1/support-notifications',headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||gateway_key,'x-worker-secret',worker_secret),body:='{}'::jsonb,timeout_milliseconds:=10000);
end;$$;
commit;
