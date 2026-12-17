begin;

-- Optional fields keep every existing support message fully compatible.
alter table public.support_messages
  add column if not exists tracking_number text,
  add column if not exists tracking_update text,
  add column if not exists tracking_url text;

alter table public.support_messages
  drop constraint if exists support_messages_tracking_url_check;
alter table public.support_messages
  add constraint support_messages_tracking_url_check
  check (tracking_url is null or tracking_url ~* '^https://(www\\.)?tracklify\\.live(/|$)');

commit;
