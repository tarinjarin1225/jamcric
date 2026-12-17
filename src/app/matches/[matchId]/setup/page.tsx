import Link from "next/link";
import { notFound } from "next/navigation";
import MatchSetupForm, { type SetupPlayer, type SetupTeam, type TossDecision } from "@/components/matches/MatchSetupForm";
import { createClient } from "@/lib/supabase/server";

interface MatchRow {
  id: string;
  tournament_id?: string | null;
  created_by: string | null;
  team_a_id: string;
  team_b_id: string;
  team_a: Omit<SetupTeam, "players"> | null;
  team_b: Omit<SetupTeam, "players"> | null;
  venue: string | null;
  cricket_format: "Tape Ball" | "Leather Ball";
  total_overs: number;
  toss_winner_id: string | null;
  toss_decision: TossDecision | null;
  rules_config: { max_players_per_side?: number } | null;
}

interface LinkedPlayer {
  id: string;
  full_name: string;
  player_code: string;
  jersey_number: number | null;
  playing_role: string | null;
}

interface PlayerRow {
  team_id: string;
  player_id: string;
  is_playing_xi?: boolean;
  players: LinkedPlayer | LinkedPlayer[] | null;
}

function normalizePlayer(value: PlayerRow["players"]): LinkedPlayer | null {
  return Array.isArray(value) ? value[0] ?? null : value;
}

function buildTeam(team: Omit<SetupTeam, "players">, teamId: string, rosterRows: PlayerRow[], matchRows: PlayerRow[]): SetupTeam {
  const roster = rosterRows.filter((row) => row.team_id === teamId);
  const matchSquad = matchRows.filter((row) => row.team_id === teamId);
  const matchByPlayer = new Map(matchSquad.map((row) => [row.player_id, row]));
  const players = roster.flatMap((row): SetupPlayer[] => {
    const player = normalizePlayer(row.players);
    if (!player) return [];
    const matchRow = matchByPlayer.get(player.id);
    return [{
      ...player,
      is_playing_xi: matchRow?.is_playing_xi === true,
      has_match_row: Boolean(matchRow),
    }];
  });
  return { ...team, players };
}

export default async function MatchSetupPage({ params }: { params: { matchId: string } }) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <section className="rounded-2xl border border-amber-400/20 bg-[#111a2b] p-6 text-sm text-amber-100">Add Supabase credentials to <code>.env.local</code> to set up the match.</section>;
  }

  const supabase = await createClient();
  const [{ data: matchData, error: matchError }, { data: { user } }] = await Promise.all([
    supabase.from("matches")
      .select("id, created_by, tournament_id, team_a_id, team_b_id, team_a:teams!team_a_id(id, name, short_name, logo_url), team_b:teams!team_b_id(id, name, short_name, logo_url), venue, cricket_format, total_overs, toss_winner_id, toss_decision, rules_config")
      .eq("id", params.matchId)
      .maybeSingle(),
    supabase.auth.getUser(),
  ]);

  if (matchError || !matchData) notFound();
  const match = matchData as unknown as MatchRow;
  if (!match.team_a || !match.team_b) notFound();
  if (!user || user.id !== match.created_by) {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-amber-300/20 bg-[#111a2b] p-6 sm:p-8">
        <p className="text-xs font-black uppercase tracking-[0.16em] text-amber-300">View only</p>
        <h1 className="mt-2 text-2xl font-black text-white">Only the match creator can set up this match.</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">You can still follow the public live scorecard and open its broadcast overlay.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href={`/scorer/${match.id}`} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#10B981] px-4 text-sm font-bold text-[#052016]">View scorecard</Link>
          <Link href={`/overlay/${match.id}`} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/10 px-4 text-sm font-bold text-slate-200">Open public overlay</Link>
        </div>
      </section>
    );
  }

  const [{ data: rosterData }, { data: matchSquadData }] = await Promise.all([
    supabase.from("team_players")
      .select("team_id, player_id, players(id, full_name, player_code, jersey_number, playing_role)")
      .in("team_id", [match.team_a_id, match.team_b_id]),
    supabase.from("match_squads")
      .select("team_id, player_id, is_playing_xi, players(id, full_name, player_code, jersey_number, playing_role)")
      .eq("match_id", match.id),
  ]);

  const rosterRows = (rosterData ?? []) as unknown as PlayerRow[];
  const matchRows = (matchSquadData ?? []) as unknown as PlayerRow[];
  const teamA = buildTeam(match.team_a, match.team_a_id, rosterRows, matchRows);
  const teamB = buildTeam(match.team_b, match.team_b_id, rosterRows, matchRows);
  const configuredMax = match.rules_config?.max_players_per_side;

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <header className="rounded-2xl border border-emerald-400/15 bg-gradient-to-r from-emerald-950/50 to-[#111a2b] p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-300">{match.cricket_format} · {match.total_overs} overs</p>
        <h1 className="mt-2 text-2xl font-black text-white sm:text-3xl">{teamA.name} <span className="text-slate-500">vs</span> {teamB.name}</h1>
        {match.venue && <p className="mt-1 text-sm text-slate-400">{match.venue}</p>}
      </header>
      <MatchSetupForm
        matchId={match.id}
        tournamentId={match.tournament_id}
        teamA={teamA}
        teamB={teamB}
        maxPlayers={configuredMax && configuredMax >= 2 && configuredMax <= 15 ? configuredMax : 11}
        userId={user.id}
        initialTossWinnerId={match.toss_winner_id}
        initialTossDecision={match.toss_decision}
      />
    </section>
  );
}
