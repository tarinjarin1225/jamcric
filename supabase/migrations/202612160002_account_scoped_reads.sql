-- Account scoped application reads with anonymous read access for OBS overlays.
-- The overlay runs as an anonymous Browser Source, so its data tables must stay
-- readable to the anon role. Authenticated app sessions are restricted below.

do $$
declare
  p record;
begin
  for p in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = any (array[
        'matches', 'teams', 'innings', 'ball_events', 'match_squads',
        'overlay_configs', 'players', 'team_players'
      ])
  loop
    execute format('drop policy if exists %I on %I.%I', p.policyname, p.schemaname, p.tablename);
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

-- Matches are private to their creator in the app. Anonymous read is used by
-- the public /overlay/[matchId] Browser Source.
create policy jamcric_matches_anon_overlay_read on public.matches
  for select to anon using (true);
create policy jamcric_matches_creator_read on public.matches
  for select to authenticated using (created_by = auth.uid());
create policy jamcric_matches_creator_insert on public.matches
  for insert to authenticated with check (created_by = auth.uid());
create policy jamcric_matches_creator_update on public.matches
  for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());
create policy jamcric_matches_creator_delete on public.matches
  for delete to authenticated using (created_by = auth.uid());

-- Team management is scoped to the account that owns the team.
create policy jamcric_teams_anon_overlay_read on public.teams
  for select to anon using (true);
create policy jamcric_teams_owner_read on public.teams
  for select to authenticated using (owner_id = auth.uid());
create policy jamcric_teams_owner_insert on public.teams
  for insert to authenticated with check (owner_id = auth.uid());
create policy jamcric_teams_owner_update on public.teams
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy jamcric_teams_owner_delete on public.teams
  for delete to authenticated using (owner_id = auth.uid());

create policy jamcric_innings_anon_overlay_read on public.innings
  for select to anon using (true);
create policy jamcric_innings_creator_read on public.innings
  for select to authenticated using (exists (
    select 1 from public.matches m where m.id = innings.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_innings_creator_insert on public.innings
  for insert to authenticated with check (exists (
    select 1 from public.matches m where m.id = innings.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_innings_creator_update on public.innings
  for update to authenticated using (exists (
    select 1 from public.matches m where m.id = innings.match_id and m.created_by = auth.uid()
  )) with check (exists (
    select 1 from public.matches m where m.id = innings.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_innings_creator_delete on public.innings
  for delete to authenticated using (exists (
    select 1 from public.matches m where m.id = innings.match_id and m.created_by = auth.uid()
  ));

create policy jamcric_ball_events_anon_overlay_read on public.ball_events
  for select to anon using (true);
create policy jamcric_ball_events_creator_read on public.ball_events
  for select to authenticated using (exists (
    select 1 from public.matches m where m.id = ball_events.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_ball_events_creator_insert on public.ball_events
  for insert to authenticated with check (exists (
    select 1 from public.matches m where m.id = ball_events.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_ball_events_creator_update on public.ball_events
  for update to authenticated using (exists (
    select 1 from public.matches m where m.id = ball_events.match_id and m.created_by = auth.uid()
  )) with check (exists (
    select 1 from public.matches m where m.id = ball_events.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_ball_events_creator_delete on public.ball_events
  for delete to authenticated using (exists (
    select 1 from public.matches m where m.id = ball_events.match_id and m.created_by = auth.uid()
  ));

create policy jamcric_match_squads_anon_overlay_read on public.match_squads
  for select to anon using (true);
create policy jamcric_match_squads_creator_read on public.match_squads
  for select to authenticated using (exists (
    select 1 from public.matches m where m.id = match_squads.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_match_squads_creator_insert on public.match_squads
  for insert to authenticated with check (exists (
    select 1 from public.matches m where m.id = match_squads.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_match_squads_creator_update on public.match_squads
  for update to authenticated using (exists (
    select 1 from public.matches m where m.id = match_squads.match_id and m.created_by = auth.uid()
  )) with check (exists (
    select 1 from public.matches m where m.id = match_squads.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_match_squads_creator_delete on public.match_squads
  for delete to authenticated using (exists (
    select 1 from public.matches m where m.id = match_squads.match_id and m.created_by = auth.uid()
  ));

create policy jamcric_overlay_configs_anon_overlay_read on public.overlay_configs
  for select to anon using (true);
create policy jamcric_overlay_configs_creator_read on public.overlay_configs
  for select to authenticated using (exists (
    select 1 from public.matches m where m.id = overlay_configs.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_overlay_configs_creator_insert on public.overlay_configs
  for insert to authenticated with check (exists (
    select 1 from public.matches m where m.id = overlay_configs.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_overlay_configs_creator_update on public.overlay_configs
  for update to authenticated using (exists (
    select 1 from public.matches m where m.id = overlay_configs.match_id and m.created_by = auth.uid()
  )) with check (exists (
    select 1 from public.matches m where m.id = overlay_configs.match_id and m.created_by = auth.uid()
  ));
create policy jamcric_overlay_configs_creator_delete on public.overlay_configs
  for delete to authenticated using (exists (
    select 1 from public.matches m where m.id = overlay_configs.match_id and m.created_by = auth.uid()
  ));

-- Anonymous overlay cards need player portraits and roster records. Signed-in
-- users see only players attached to a team or match they own.
create policy jamcric_players_anon_overlay_read on public.players
  for select to anon using (true);
create policy jamcric_players_account_read on public.players
  for select to authenticated using (
    created_by = auth.uid()
    or exists (
      select 1 from public.team_players tp join public.teams t on t.id = tp.team_id
      where tp.player_id = players.id and t.owner_id = auth.uid()
    )
    or exists (
      select 1 from public.match_squads ms join public.matches m on m.id = ms.match_id
      where ms.player_id = players.id and m.created_by = auth.uid()
    )
  );
create policy jamcric_players_creator_insert on public.players
  for insert to authenticated with check (created_by = auth.uid());
create policy jamcric_players_owner_update on public.players
  for update to authenticated using (
    created_by = auth.uid() or exists (
      select 1 from public.team_players tp join public.teams t on t.id = tp.team_id
      where tp.player_id = players.id and t.owner_id = auth.uid()
    )
  ) with check (
    created_by = auth.uid() or exists (
      select 1 from public.team_players tp join public.teams t on t.id = tp.team_id
      where tp.player_id = players.id and t.owner_id = auth.uid()
    )
  );
create policy jamcric_players_owner_delete on public.players
  for delete to authenticated using (
    created_by = auth.uid() or exists (
      select 1 from public.team_players tp join public.teams t on t.id = tp.team_id
      where tp.player_id = players.id and t.owner_id = auth.uid()
    )
  );

create policy jamcric_team_players_anon_overlay_read on public.team_players
  for select to anon using (true);
create policy jamcric_team_players_account_read on public.team_players
  for select to authenticated using (
    exists (select 1 from public.teams t where t.id = team_players.team_id and t.owner_id = auth.uid())
    or exists (
      select 1 from public.matches m where m.created_by = auth.uid()
        and (m.team_a_id = team_players.team_id or m.team_b_id = team_players.team_id)
    )
  );
create policy jamcric_team_players_owner_insert on public.team_players
  for insert to authenticated with check (
    exists (select 1 from public.teams t where t.id = team_players.team_id and t.owner_id = auth.uid())
    or exists (select 1 from public.matches m where m.created_by = auth.uid()
      and (m.team_a_id = team_players.team_id or m.team_b_id = team_players.team_id))
  );
create policy jamcric_team_players_owner_update on public.team_players
  for update to authenticated using (
    exists (select 1 from public.teams t where t.id = team_players.team_id and t.owner_id = auth.uid())
    or exists (select 1 from public.matches m where m.created_by = auth.uid()
      and (m.team_a_id = team_players.team_id or m.team_b_id = team_players.team_id))
  ) with check (
    exists (select 1 from public.teams t where t.id = team_players.team_id and t.owner_id = auth.uid())
    or exists (select 1 from public.matches m where m.created_by = auth.uid()
      and (m.team_a_id = team_players.team_id or m.team_b_id = team_players.team_id))
  );
create policy jamcric_team_players_owner_delete on public.team_players
  for delete to authenticated using (
    exists (select 1 from public.teams t where t.id = team_players.team_id and t.owner_id = auth.uid())
    or exists (select 1 from public.matches m where m.created_by = auth.uid()
      and (m.team_a_id = team_players.team_id or m.team_b_id = team_players.team_id))
  );

-- Tournaments are optional in older installations. When present, their list
-- is visible only to the account named in created_by.
do $$
declare p record;
begin
  if to_regclass('public.tournaments') is not null then
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'tournaments'
    loop execute format('drop policy if exists %I on public.tournaments', p.policyname); end loop;
    execute 'alter table public.tournaments enable row level security';
    execute 'create policy jamcric_tournaments_owner_read on public.tournaments for select to authenticated using (created_by = auth.uid())';
    execute 'create policy jamcric_tournaments_owner_insert on public.tournaments for insert to authenticated with check (created_by = auth.uid())';
    execute 'create policy jamcric_tournaments_owner_update on public.tournaments for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid())';
    execute 'create policy jamcric_tournaments_owner_delete on public.tournaments for delete to authenticated using (created_by = auth.uid())';
  end if;
end
$$;
