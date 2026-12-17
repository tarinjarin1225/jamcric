import Link from "next/link";
import { notFound } from "next/navigation";
import ScorerConsole, {
  type ScorerEvent,
  type ScorerInnings,
  type ScorerMatch,
  type ScorerPlayer,
  type ScorerTeam,
} from "@/components/matches/ScorerConsole";
import { createClient } from "@/lib/supabase/server";
import MatchDeleteMenu from "@/components/matches/MatchDeleteMenu";

interface PlayerRelation {
  id: string;
  full_name: string;
  player_code: string;
  jersey_number: number | null;
  avatar_url: string | null;
  batting_style: string | null;
  bowling_style: string | null;
  playing_role: string | null;
}

interface PlayerLink {
  team_id: string;
  player_id: string;
  is_playing_xi?: boolean;
  players: PlayerRelation | PlayerRelation[] | null;
}

interface TeamRelation {
  id: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
}

function relationPlayer(value: PlayerLink["players"]): PlayerRelation | null {
  return Array.isArray(value) ? value[0] ?? null : value;
}

function teamPlayers(teamId: string, rosterLinks: PlayerLink[], matchLinks: PlayerLink[]): ScorerPlayer[] {
  const roster = rosterLinks.filter((link) => link.team_id === teamId);
  const matchRows = matchLinks.filter((link) => link.team_id === teamId);
  const matchByPlayer = new Map(matchRows.map((link) => [link.player_id, link]));
  const combined = new Map<string, ScorerPlayer>();

  for (const link of roster) {
    const player = relationPlayer(link.players);
    if (!player) continue;
    const matchRow = matchByPlayer.get(player.id);
    combined.set(player.id, {
      ...player,
      is_playing_xi: matchRows.length === 0 || matchRow?.is_playing_xi === true,
      has_match_row: Boolean(matchRow),
    });
  }

  for (const link of matchRows) {
    const player = relationPlayer(link.players);
    if (!player || combined.has(player.id)) continue;
    combined.set(player.id, {
      ...player,
      is_playing_xi: link.is_playing_xi === true,
      has_match_row: true,
    });
  }

  return Array.from(combined.values()).sort((a, b) => {
    const jerseyA = a.jersey_number ?? Number.MAX_SAFE_INTEGER;
    const jerseyB = b.jersey_number ?? Number.MAX_SAFE_INTEGER;
    return jerseyA - jerseyB || a.full_name.localeCompare(b.full_name);
  });
}

export default async function MatchScorerPage({
  params,
}: {
  params: { matchId: string };
}) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <div className="rounded-xl border border-amber-400/20 bg-[#111a2b] p-5 text-sm text-amber-100">Configure Supabase credentials in <code>.env.local</code> to open the scorer.</div>;
  }

  const supabase = await createClient();
  const [{ data: matchData, error: matchError }, { data: inningsData }, { data: { user } }] = await Promise.all([
    supabase.from("matches")
      .select("id, created_by, team_a_id, team_b_id, total_overs, balls_per_over, cricket_format, venue, match_date, status, rules_config, winner_team_id, result_summary, team_a:teams!team_a_id(id, name, short_name, logo_url), team_b:teams!team_b_id(id, name, short_name, logo_url)")
      .eq("id", params.matchId)
      .maybeSingle(),
    supabase.from("innings").select("*").eq("match_id", params.matchId).order("innings_number", { ascending: false }).limit(1).maybeSingle(),
    supabase.auth.getUser(),
  ]);

  if (matchError || !matchData) notFound();

  const match = matchData as unknown as ScorerMatch & {
    team_a_id: string;
    team_b_id: string;
    team_a: TeamRelation | null;
    team_b: TeamRelation | null;
  };
  const canControl = Boolean(user && match.created_by === user.id);
  if (!match.team_a || !match.team_b) notFound();

  if (!inningsData) {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-white/10 bg-[#111a2b] p-6 text-center sm:p-8">
        <h1 className="text-2xl font-bold text-white">Match setup is not complete</h1>
        <p className="mt-2 text-sm text-slate-400">{canControl ? "Choose the toss details before opening the scorer." : "This match has no live innings yet. Only its creator can complete match setup."}</p>
        {canControl ? <div className="mt-5 flex items-center justify-center gap-2"><Link href={`/matches/${params.matchId}/setup`} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#10B981] px-4 text-sm font-bold text-[#052016]">Go to Match Setup</Link><MatchDeleteMenu matchId={params.matchId} /></div> : <Link href={`/overlay/${params.matchId}`} className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg border border-white/10 px-4 text-sm font-bold text-slate-200">Open public overlay</Link>}
      </section>
    );
  }

  const innings = inningsData as unknown as ScorerInnings;
  const [{ data: rosterData }, { data: matchSquadData }, { data: eventData }] = await Promise.all([
    supabase.from("team_players")
      .select("team_id, player_id, players(id, full_name, player_code, jersey_number, avatar_url, batting_style, bowling_style, playing_role)")
      .in("team_id", [match.team_a_id, match.team_b_id]),
    supabase.from("match_squads")
      .select("team_id, player_id, is_playing_xi, players(id, full_name, player_code, jersey_number, avatar_url, batting_style, bowling_style, playing_role)")
      .eq("match_id", params.matchId),
    supabase.from("ball_events").select("*").eq("innings_id", innings.id).order("ball_sequence", { ascending: true }),
  ]);

  const rosterLinks = (rosterData ?? []) as unknown as PlayerLink[];
  const matchLinks = (matchSquadData ?? []) as unknown as PlayerLink[];
  const teamA: ScorerTeam = { ...match.team_a, players: teamPlayers(match.team_a_id, rosterLinks, matchLinks) };
  const teamB: ScorerTeam = { ...match.team_b, players: teamPlayers(match.team_b_id, rosterLinks, matchLinks) };
  const events = (eventData ?? []) as unknown as ScorerEvent[];

  return (
    <ScorerConsole
      match={match}
      innings={innings}
      teamA={teamA}
      teamB={teamB}
      initialEvents={events}
      userId={user?.id ?? ""}
      canControl={canControl}
    />
  );
}
