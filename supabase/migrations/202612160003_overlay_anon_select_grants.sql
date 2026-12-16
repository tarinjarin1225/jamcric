-- Anonymous OBS / PRISM Browser Sources connect with the public anon key.
-- RLS SELECT policies are defined in 202612160002_account_scoped_reads.sql;
-- these grants make those policies reachable through the Supabase API.
grant select on table
  public.matches,
  public.teams,
  public.players,
  public.innings,
  public.ball_events,
  public.match_squads,
  public.overlay_configs,
  public.team_players
to anon;

revoke insert, update, delete on table
  public.matches,
  public.teams,
  public.players,
  public.innings,
  public.ball_events,
  public.match_squads,
  public.overlay_configs,
  public.team_players
from anon;
