create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete cascade not null,
  name text not null,
  logo_url text,
  overs_per_innings integer default 10,
  active_match_id uuid,
  overlay_mode text default 'live_score',
  created_at timestamptz default now()
);

alter table public.tournaments
  add column if not exists owner_id uuid references auth.users (id) on delete cascade,
  add column if not exists name text,
  add column if not exists logo_url text,
  add column if not exists overs_per_innings integer default 10,
  add column if not exists active_match_id uuid,
  add column if not exists overlay_mode text default 'live_score',
  add column if not exists created_at timestamptz default now();

-- Earlier JamCric builds used created_by for tournament ownership.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tournaments' and column_name = 'created_by'
  ) then
    execute 'update public.tournaments set owner_id = created_by where owner_id is null';
    execute 'alter table public.tournaments alter column created_by set default auth.uid()';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tournaments' and column_name = 'title'
  ) then
    execute 'update public.tournaments set name = coalesce(name, title) where name is null';
    execute 'alter table public.tournaments alter column title drop not null';
  end if;
end
$$;

update public.tournaments set name = 'Tournament' where name is null;
update public.tournaments set overs_per_innings = 10 where overs_per_innings is null;
update public.tournaments set overlay_mode = 'live_score' where overlay_mode is null;
update public.tournaments set overlay_mode = 'live_score'
where overlay_mode not in ('live_score', 'point_table', 'top_batsmen', 'top_bowlers', 'most_sixes', 'most_fours');
alter table public.tournaments alter column name set not null;
alter table public.tournaments alter column owner_id set not null;
alter table public.tournaments alter column overs_per_innings set default 10;
alter table public.tournaments alter column overlay_mode set default 'live_score';

alter table public.tournaments drop constraint if exists tournaments_overlay_mode_check;
alter table public.tournaments add constraint tournaments_overlay_mode_check check (
  overlay_mode in ('live_score', 'point_table', 'top_batsmen', 'top_bowlers', 'most_sixes', 'most_fours')
);

create table if not exists public.tournament_teams (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tournament_id, team_id)
);

alter table public.matches
  add column if not exists tournament_id uuid references public.tournaments (id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'tournaments_active_match_id_fkey'
      and conrelid = 'public.tournaments'::regclass
  ) then
    alter table public.tournaments add constraint tournaments_active_match_id_fkey
      foreign key (active_match_id) references public.matches (id) on delete set null;
  end if;
end
$$;

create index if not exists tournaments_owner_id_idx on public.tournaments (owner_id);
create index if not exists tournament_teams_team_id_idx on public.tournament_teams (team_id);
create index if not exists matches_tournament_id_idx on public.matches (tournament_id);

alter table public.tournaments enable row level security;
alter table public.tournament_teams enable row level security;

do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'tournaments'
  loop execute format('drop policy if exists %I on public.tournaments', p.policyname); end loop;
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'tournament_teams'
  loop execute format('drop policy if exists %I on public.tournament_teams', p.policyname); end loop;
end
$$;

create policy jamcric_tournaments_owner_all on public.tournaments
  for all to authenticated using (owner_id = auth.uid()) with check (
    owner_id = auth.uid()
    and (tournaments.active_match_id is null or exists (
      select 1 from public.matches m where m.id = tournaments.active_match_id
        and m.tournament_id = tournaments.id and m.created_by = auth.uid()
    ))
  );
create policy jamcric_tournaments_public_overlay_read on public.tournaments
  for select to anon using (true);

create policy jamcric_tournament_teams_owner_read on public.tournament_teams
  for select to authenticated using (
    exists (select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = auth.uid())
  );
create policy jamcric_tournament_teams_owner_insert on public.tournament_teams
  for insert to authenticated with check (
    exists (select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = auth.uid())
    and exists (select 1 from public.teams tm where tm.id = team_id and tm.owner_id = auth.uid())
  );
create policy jamcric_tournament_teams_owner_update on public.tournament_teams
  for update to authenticated using (
    exists (select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = auth.uid())
    and exists (select 1 from public.teams tm where tm.id = team_id and tm.owner_id = auth.uid())
  );
create policy jamcric_tournament_teams_owner_delete on public.tournament_teams
  for delete to authenticated using (
    exists (select 1 from public.tournaments t where t.id = tournament_id and t.owner_id = auth.uid())
  );
create policy jamcric_tournament_teams_public_overlay_read on public.tournament_teams
  for select to anon using (true);

-- Keep match ownership checks and prevent linking a user's match to another
-- account's tournament through a direct Supabase API request.
drop policy if exists jamcric_matches_creator_insert on public.matches;
create policy jamcric_matches_creator_insert on public.matches
  for insert to authenticated with check (
    created_by = auth.uid()
    and (matches.tournament_id is null or exists (
      select 1 from public.tournaments t where t.id = matches.tournament_id and t.owner_id = auth.uid()
    ))
  );
drop policy if exists jamcric_matches_creator_update on public.matches;
create policy jamcric_matches_creator_update on public.matches
  for update to authenticated using (created_by = auth.uid()) with check (
    created_by = auth.uid()
    and (matches.tournament_id is null or exists (
      select 1 from public.tournaments t where t.id = matches.tournament_id and t.owner_id = auth.uid()
    ))
  );

grant select, insert, update, delete on public.tournaments, public.tournament_teams to authenticated;
grant select on public.tournaments, public.tournament_teams to anon;

-- The tournament overlay listens for mode and active-match changes.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tournaments'
     ) then
    alter publication supabase_realtime add table public.tournaments;
  end if;
end
$$;
