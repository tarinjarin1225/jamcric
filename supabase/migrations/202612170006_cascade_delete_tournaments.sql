-- Tournament deletion removes fixtures and their match-scoped score history.
do $$
declare
  fk record;
  definition text;
begin
  for fk in
    select con.conname, con.conrelid::regclass as child_table,
           pg_get_constraintdef(con.oid) as definition
    from pg_constraint con
    where con.contype = 'f' and con.confrelid = 'public.tournaments'::regclass
  loop
    definition := regexp_replace(fk.definition, '\s+ON DELETE\s+(NO ACTION|RESTRICT|CASCADE|SET NULL|SET DEFAULT)(\s*\([^)]*\))?', '', 'i');
    if definition ~* '\s+DEFERRABLE' then
      definition := regexp_replace(definition, '\s+DEFERRABLE', ' ON DELETE CASCADE DEFERRABLE', 'i');
    else
      definition := definition || ' ON DELETE CASCADE';
    end if;
    execute format('alter table %s drop constraint %I', fk.child_table, fk.conname);
    execute format('alter table %s add constraint %I %s', fk.child_table, fk.conname, definition);
  end loop;

  -- Add the standard match-to-tournament foreign key if an older deployment
  -- has the column but no FK constraint yet.
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'matches' and column_name = 'tournament_id'
  ) and not exists (
    select 1 from pg_constraint con
    where con.contype = 'f' and con.conrelid = 'public.matches'::regclass
      and con.confrelid = 'public.tournaments'::regclass
  ) then
    alter table public.matches add constraint matches_tournament_id_fkey
      foreign key (tournament_id) references public.tournaments (id) on delete cascade;
  end if;

  if to_regclass('public.tournament_teams') is not null
     and not exists (
       select 1 from pg_constraint con
       where con.contype = 'f' and con.conrelid = 'public.tournament_teams'::regclass
         and con.confrelid = 'public.tournaments'::regclass
     ) then
    alter table public.tournament_teams add constraint tournament_teams_tournament_id_fkey
      foreign key (tournament_id) references public.tournaments (id) on delete cascade;
  end if;
end
$$;

-- Use owner_id, which is the current tournament ownership column. Rebuild the
-- table policies so a legacy created_by policy cannot grant broader access.
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'tournaments'
  loop execute format('drop policy if exists %I on public.tournaments', p.policyname); end loop;
end
$$;

create policy jamcric_tournaments_owner_read on public.tournaments
  for select to authenticated using (owner_id = auth.uid());
create policy jamcric_tournaments_owner_insert on public.tournaments
  for insert to authenticated with check (owner_id = auth.uid());
create policy jamcric_tournaments_owner_update on public.tournaments
  for update to authenticated using (owner_id = auth.uid()) with check (
    owner_id = auth.uid()
    and (active_match_id is null or exists (
      select 1 from public.matches m where m.id = active_match_id
        and m.tournament_id = tournaments.id and m.created_by = auth.uid()
    ))
  );
create policy jamcric_tournaments_owner_delete on public.tournaments
  for delete to authenticated using (owner_id = auth.uid());
create policy jamcric_tournaments_public_overlay_read on public.tournaments
  for select to anon using (true);
