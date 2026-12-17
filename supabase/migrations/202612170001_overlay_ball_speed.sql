alter table public.overlay_configs
  add column if not exists speed_kph integer,
  add column if not exists speed_event_ts bigint,
  add column if not exists graphic_request text,
  add column if not exists graphic_request_ts bigint;

alter table public.overlay_configs
  add constraint overlay_configs_speed_kph_check
  check (speed_kph is null or speed_kph in (80, 100, 115, 120, 130, 140));
