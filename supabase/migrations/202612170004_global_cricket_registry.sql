create sequence if not exists public.player_code_seq start with 1001;

alter table public.players
  add column if not exists player_code text,
  add column if not exists created_by uuid references auth.users (id) on delete set null default auth.uid();
alter table public.teams
  add column if not exists created_by uuid references auth.users (id) on delete set null default auth.uid();
alter table public.team_players
  add column if not exists added_by uuid references auth.users (id) on delete set null default auth.uid();

alter table public.players alter column created_by set default auth.uid();
alter table public.teams alter column created_by set default auth.uid();
alter table public.team_players alter column added_by set default auth.uid();

-- Preserve existing JamCric ownership where possible when upgrading old rows.
update public.teams set created_by = owner_id where created_by is null;
update public.players p set created_by = coalesce(t.created_by, t.owner_id)
from public.team_players tp join public.teams t on t.id = tp.team_id
where tp.player_id = p.id and p.created_by is null;
update public.team_players tp set added_by = coalesce(t.created_by, t.owner_id)
from public.teams t where t.id = tp.team_id and tp.added_by is null;

alter table public.players alter column player_code set default ('JC-' || nextval('public.player_code_seq')::text);
select setval(
  'public.player_code_seq',
  greatest(
    1001,
    coalesce(max(substring(player_code from '^JC-([0-9]+)$')::bigint) + 1, 1001)
  ),
  false
)
from public.players
where player_code ~ '^JC-[0-9]+$';
update public.players
set player_code = 'JC-' || nextval('public.player_code_seq')::text
where player_code is null;
alter table public.players alter column player_code set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.players'::regclass and conname = 'players_player_code_key'
  ) then
    alter table public.players add constraint players_player_code_key unique (player_code);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.players'::regclass and conname = 'players_created_by_fkey'
  ) then
    alter table public.players add constraint players_created_by_fkey
      foreign key (created_by) references auth.users (id) on delete set null;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.teams'::regclass and conname = 'teams_created_by_fkey'
  ) then
    alter table public.teams add constraint teams_created_by_fkey
      foreign key (created_by) references auth.users (id) on delete set null;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.team_players'::regclass and conname = 'team_players_added_by_fkey'
  ) then
    alter table public.team_players add constraint team_players_added_by_fkey
      foreign key (added_by) references auth.users (id) on delete set null;
  end if;
end
$$;

create index if not exists players_full_name_search_idx on public.players (lower(full_name));
create index if not exists players_player_code_search_idx on public.players (player_code);
create index if not exists teams_created_by_idx on public.teams (created_by);
create index if not exists team_players_added_by_idx on public.team_players (added_by);

alter table public.players enable row level security;
alter table public.teams enable row level security;
alter table public.team_players enable row level security;

-- Replace earlier owner/match policies so no broader legacy write policy can
-- bypass the creator-only registry rules.
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'players'
  loop execute format('drop policy if exists %I on public.players', p.policyname); end loop;
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'teams'
  loop execute format('drop policy if exists %I on public.teams', p.policyname); end loop;
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'team_players'
  loop execute format('drop policy if exists %I on public.team_players', p.policyname); end loop;
end
$$;

create policy jamcric_registry_teams_public_read on public.teams
  for select to anon, authenticated using (true);
create policy jamcric_registry_teams_creator_insert on public.teams
  for insert to authenticated with check (auth.uid() is not null and created_by = auth.uid() and owner_id = auth.uid());
create policy jamcric_registry_teams_creator_update on public.teams
  for update to authenticated using (auth.uid() = created_by) with check (auth.uid() = created_by);
create policy jamcric_registry_teams_creator_delete on public.teams
  for delete to authenticated using (
    auth.uid() = created_by
    and not exists (select 1 from public.team_players tp where tp.team_id = teams.id and tp.added_by is distinct from auth.uid())
  );

create policy jamcric_registry_players_public_read on public.players
  for select to anon, authenticated using (true);
create policy jamcric_registry_players_creator_insert on public.players
  for insert to authenticated with check (auth.uid() is not null and created_by = auth.uid());
create policy jamcric_registry_players_creator_update on public.players
  for update to authenticated using (auth.uid() = created_by) with check (auth.uid() = created_by);
create policy jamcric_registry_players_creator_delete on public.players
  for delete to authenticated using (
    auth.uid() = created_by
    and not exists (select 1 from public.team_players tp where tp.player_id = players.id and tp.added_by is distinct from auth.uid())
  );

create policy jamcric_registry_team_players_public_read on public.team_players
  for select to anon, authenticated using (true);
create policy jamcric_registry_team_players_authenticated_insert on public.team_players
  for insert to authenticated with check (auth.uid() is not null and added_by = auth.uid());
create policy jamcric_registry_team_players_creator_update on public.team_players
  for update to authenticated using (auth.uid() = added_by) with check (auth.uid() = added_by);
create policy jamcric_registry_team_players_creator_delete on public.team_players
  for delete to authenticated using (auth.uid() = added_by);

grant usage, select on sequence public.player_code_seq to authenticated;
grant select on public.teams, public.players, public.team_players to anon, authenticated;
grant insert, update, delete on public.teams, public.players, public.team_players to authenticated;
revoke insert, update, delete on public.teams, public.players, public.team_players from anon;
