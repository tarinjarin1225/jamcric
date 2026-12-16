-- Match creator ownership is the authoritative permission boundary.
-- JamCric's match schema uses matches.created_by and ball_events.
alter table public.matches
  add column if not exists created_by uuid references auth.users (id);

alter table public.matches
  alter column created_by set default auth.uid();

-- Replace any earlier broad policies on match-controlled tables so a legacy
-- authenticated-write policy cannot grant access around the creator checks.
do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = any (array['matches', 'innings', 'ball_events', 'match_squads', 'overlay_configs', 'players', 'team_players'])
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  end loop;
end
$$;

alter table public.matches enable row level security;
alter table public.teams enable row level security;
alter table public.innings enable row level security;
alter table public.ball_events enable row level security;
alter table public.match_squads enable row level security;
alter table public.overlay_configs enable row level security;
alter table public.players enable row level security;
alter table public.team_players enable row level security;

create policy jamcric_public_matches_read on public.matches
  for select to anon, authenticated using (true);
create policy jamcric_creator_matches_insert on public.matches
  for insert to authenticated with check (auth.uid() = created_by);
create policy jamcric_creator_matches_update on public.matches
  for update to authenticated using (auth.uid() = created_by)
  with check (auth.uid() = created_by);
create policy jamcric_creator_matches_delete on public.matches
  for delete to authenticated using (auth.uid() = created_by);

drop policy if exists jamcric_public_teams_read on public.teams;
create policy jamcric_public_teams_read on public.teams
  for select to anon, authenticated using (true);

create policy jamcric_public_innings_read on public.innings
  for select to anon, authenticated using (true);
create policy jamcric_creator_innings_insert on public.innings
  for insert to authenticated with check (
    exists (select 1 from public.matches m where m.id = innings.match_id and m.created_by = auth.uid())
  );
create policy jamcric_creator_innings_update on public.innings
  for update to authenticated using (
    exists (select 1 from public.matches m where m.id = innings.match_id and m.created_by = auth.uid())
  ) with check (
    exists (select 1 from public.matches m where m.id = innings.match_id and m.created_by = auth.uid())
  );
create policy jamcric_creator_innings_delete on public.innings
  for delete to authenticated using (
    exists (select 1 from public.matches m where m.id = innings.match_id and m.created_by = auth.uid())
  );

create policy jamcric_public_ball_events_read on public.ball_events
  for select to anon, authenticated using (true);
create policy jamcric_creator_ball_events_insert on public.ball_events
  for insert to authenticated with check (
    exists (select 1 from public.matches m where m.id = ball_events.match_id and m.created_by = auth.uid())
  );
create policy jamcric_creator_ball_events_update on public.ball_events
  for update to authenticated using (
    exists (select 1 from public.matches m where m.id = ball_events.match_id and m.created_by = auth.uid())
  ) with check (
    exists (select 1 from public.matches m where m.id = ball_events.match_id and m.created_by = auth.uid())
  );
create policy jamcric_creator_ball_events_delete on public.ball_events
  for delete to authenticated using (
    exists (select 1 from public.matches m where m.id = ball_events.match_id and m.created_by = auth.uid())
  );

create policy jamcric_public_match_squads_read on public.match_squads
  for select to anon, authenticated using (true);
create policy jamcric_creator_match_squads_insert on public.match_squads
  for insert to authenticated with check (
    exists (select 1 from public.matches m where m.id = match_squads.match_id and m.created_by = auth.uid())
  );
create policy jamcric_creator_match_squads_update on public.match_squads
  for update to authenticated using (
    exists (select 1 from public.matches m where m.id = match_squads.match_id and m.created_by = auth.uid())
  ) with check (
    exists (select 1 from public.matches m where m.id = match_squads.match_id and m.created_by = auth.uid())
  );
create policy jamcric_creator_match_squads_delete on public.match_squads
  for delete to authenticated using (
    exists (select 1 from public.matches m where m.id = match_squads.match_id and m.created_by = auth.uid())
  );

create policy jamcric_public_overlay_configs_read on public.overlay_configs
  for select to anon, authenticated using (true);
create policy jamcric_creator_overlay_configs_insert on public.overlay_configs
  for insert to authenticated with check (
    exists (select 1 from public.matches m where m.id = overlay_configs.match_id and m.created_by = auth.uid())
  );
create policy jamcric_creator_overlay_configs_update on public.overlay_configs
  for update to authenticated using (
    exists (select 1 from public.matches m where m.id = overlay_configs.match_id and m.created_by = auth.uid())
  ) with check (
    exists (select 1 from public.matches m where m.id = overlay_configs.match_id and m.created_by = auth.uid())
  );
create policy jamcric_creator_overlay_configs_delete on public.overlay_configs
  for delete to authenticated using (
    exists (select 1 from public.matches m where m.id = overlay_configs.match_id and m.created_by = auth.uid())
  );

-- Public read access is required for live squad cards and overlay portraits.
create policy jamcric_public_players_read on public.players
  for select to anon, authenticated using (true);
create policy jamcric_public_team_players_read on public.team_players
  for select to anon, authenticated using (true);

create policy jamcric_player_insert_own on public.players
  for insert to authenticated with check (created_by = auth.uid());
create policy jamcric_player_update_own_or_team_owner on public.players
  for update to authenticated using (
    created_by = auth.uid()
    or exists (
      select 1 from public.team_players tp
      join public.teams t on t.id = tp.team_id
      where tp.player_id = players.id and t.owner_id = auth.uid()
    )
  ) with check (
    created_by = auth.uid()
    or exists (
      select 1 from public.team_players tp
      join public.teams t on t.id = tp.team_id
      where tp.player_id = players.id and t.owner_id = auth.uid()
    )
  );
create policy jamcric_player_delete_own_or_team_owner on public.players
  for delete to authenticated using (
    created_by = auth.uid()
    or exists (
      select 1 from public.team_players tp
      join public.teams t on t.id = tp.team_id
      where tp.player_id = players.id and t.owner_id = auth.uid()
    )
  );

create policy jamcric_team_players_insert_manager on public.team_players
  for insert to authenticated with check (
    exists (select 1 from public.teams t where t.id = team_players.team_id and t.owner_id = auth.uid())
    or exists (
      select 1 from public.matches m
      where m.created_by = auth.uid()
        and (m.team_a_id = team_players.team_id or m.team_b_id = team_players.team_id)
    )
  );
create policy jamcric_team_players_update_manager on public.team_players
  for update to authenticated using (
    exists (select 1 from public.teams t where t.id = team_players.team_id and t.owner_id = auth.uid())
    or exists (
      select 1 from public.matches m
      where m.created_by = auth.uid()
        and (m.team_a_id = team_players.team_id or m.team_b_id = team_players.team_id)
    )
  ) with check (
    exists (select 1 from public.teams t where t.id = team_players.team_id and t.owner_id = auth.uid())
    or exists (
      select 1 from public.matches m
      where m.created_by = auth.uid()
        and (m.team_a_id = team_players.team_id or m.team_b_id = team_players.team_id)
    )
  );
create policy jamcric_team_players_delete_manager on public.team_players
  for delete to authenticated using (
    exists (select 1 from public.teams t where t.id = team_players.team_id and t.owner_id = auth.uid())
    or exists (
      select 1 from public.matches m
      where m.created_by = auth.uid()
        and (m.team_a_id = team_players.team_id or m.team_b_id = team_players.team_id)
    )
  );
