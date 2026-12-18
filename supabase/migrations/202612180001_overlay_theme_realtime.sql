-- The active broadcast theme is stored on overlay_configs and must reach an
-- already-open OBS / PRISM source immediately after a scorer changes it.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'overlay_configs'
     ) then
    alter publication supabase_realtime add table public.overlay_configs;
  end if;
end
$$;
