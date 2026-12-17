begin;
alter table public.support_messages drop constraint if exists support_messages_tracking_url_check;
alter table public.support_messages add constraint support_messages_tracking_url_check
  check (tracking_url is null or tracking_url ~* '^https://(www\.)?tracklify\.live(/|$)');
commit;
