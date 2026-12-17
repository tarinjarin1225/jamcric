-- Match deletion owns all match-specific history, including each ball event,
-- innings, squad, and overlay configuration. Player deletion also removes rows
-- tied to that exact global player (and therefore removes those events).
do $$
declare
  fk record;
  definition text;
begin
  for fk in
    select con.oid, con.conname, con.conrelid::regclass as child_table,
           pg_get_constraintdef(con.oid) as definition
    from pg_constraint con
    where con.contype = 'f'
      and con.confrelid = 'public.matches'::regclass
      and not (
        con.conrelid = 'public.tournaments'::regclass
        and exists (
          select 1 from unnest(con.conkey) cols(attnum)
          join pg_attribute a on a.attrelid = con.conrelid and a.attnum = cols.attnum
          where a.attname = 'active_match_id'
        )
      )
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

  -- Remove a match-linked tournament reference without deleting its tournament.
  if to_regclass('public.tournaments') is not null then
    for fk in
      select con.oid, con.conname, con.conrelid::regclass as child_table,
             pg_get_constraintdef(con.oid) as definition
      from pg_constraint con
      where con.contype = 'f'
        and con.confrelid = 'public.matches'::regclass
        and con.conrelid = 'public.tournaments'::regclass
        and exists (
          select 1 from unnest(con.conkey) cols(attnum)
          join pg_attribute a on a.attrelid = con.conrelid and a.attnum = cols.attnum
          where a.attname = 'active_match_id'
        )
    loop
      definition := regexp_replace(fk.definition, '\s+ON DELETE\s+(NO ACTION|RESTRICT|CASCADE|SET NULL|SET DEFAULT)(\s*\([^)]*\))?', '', 'i');
      if definition ~* '\s+DEFERRABLE' then
        definition := regexp_replace(definition, '\s+DEFERRABLE', ' ON DELETE SET NULL DEFERRABLE', 'i');
      else
        definition := definition || ' ON DELETE SET NULL';
      end if;
      execute format('alter table %s drop constraint %I', fk.child_table, fk.conname);
      execute format('alter table %s add constraint %I %s', fk.child_table, fk.conname, definition);
    end loop;
  end if;

  -- Removing a creator-owned demo player cleans its event and squad rows too.
  for fk in
    select con.conname, con.conrelid::regclass as child_table,
           pg_get_constraintdef(con.oid) as definition
    from pg_constraint con
    where con.contype = 'f' and con.confrelid = 'public.players'::regclass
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
end
$$;

do $$
begin
  if to_regclass('public.tournaments') is not null
     and exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'tournaments' and column_name = 'active_match_id'
     )
     and not exists (
       select 1 from pg_constraint con
       where con.contype = 'f'
         and con.conrelid = 'public.tournaments'::regclass
         and con.confrelid = 'public.matches'::regclass
         and exists (
           select 1 from unnest(con.conkey) cols(attnum)
           join pg_attribute a on a.attrelid = con.conrelid and a.attnum = cols.attnum
           where a.attname = 'active_match_id'
         )
     ) then
    alter table public.tournaments add constraint tournaments_active_match_id_fkey
      foreign key (active_match_id) references public.matches (id) on delete set null;
  end if;
end
$$;

-- Match ownership is represented by created_by in JamCric.
drop policy if exists jamcric_matches_creator_delete on public.matches;
drop policy if exists jamcric_creator_matches_delete on public.matches;
create policy jamcric_matches_creator_delete on public.matches
  for delete to authenticated using (created_by = auth.uid());
