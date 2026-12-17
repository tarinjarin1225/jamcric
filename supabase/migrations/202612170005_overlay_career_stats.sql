alter table public.overlay_configs
  add column if not exists show_career_runs boolean not null default false,
  add column if not exists show_career_wickets boolean not null default false;
